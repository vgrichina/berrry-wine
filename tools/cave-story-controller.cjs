'use strict';
// Ordinary emulated guest keys only. One request grants at most five batches,
// including when the caller groups several step commands before its ACK.
const assert = require('node:assert/strict');

function requestCredits(commands) {
  assert(Array.isArray(commands) && commands.length > 0, 'nonempty command list required');
  let credits = 0;
  for (const c of commands) {
    assert(c && typeof c === 'object' && !Array.isArray(c), 'command object required');
    if (c.action === 'step') {
      assert(Number.isSafeInteger(c.n) && c.n > 0, 'explicit positive integer steps required');
      credits += c.n;
      assert(credits <= 5, 'external ACK request must grant at most five total steps');
    } else if (c.cmd !== undefined) {
      assert(c.action === undefined && /^(keydown|keyup):(37|38|39|40|90)$/.test(c.cmd),
        'only ordinary Cave Story guest keys allowed');
    } else {
      assert(['eval', 'png', 'ping', 'snapshot-status', 'snapshot-save', 'quit'].includes(c.action),
        'unsupported control action');
    }
  }
  return credits;
}

function createController({url, nonce, isClosed = () => false, fetchImpl = fetch, onAck = () => {}}) {
  assert(typeof nonce === 'string' && nonce.length > 0, 'nonce required');
  let busy = false, closed = false;
  async function send(input) {
    // Copy and validate the ENTIRE actual outbound request before any transport.
    // Do not truncate or split a rejected request into smaller guest actions.
    const list = JSON.parse(JSON.stringify(Array.isArray(input) ? input : [input]));
    const credits = requestCredits(list);
    assert(!closed && !isClosed(), 'closed scope');
    assert(!busy, 'another external ACK is pending');
    busy = true;
    const post = async commands => {
      assert(!isClosed(), 'closed scope');
      const r = await fetchImpl(url, {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(commands), signal: AbortSignal.timeout(55000)});
      const j = await r.json();
      assert.equal(r.status, 200);
      assert(Array.isArray(j) && j.length === commands.length && j.every(x => x.ok === true),
        'incomplete or failed control ACK');
      return j;
    };
    try {
      // Check identity before granting credits, rather than discovering a wrong
      // nonce after that request has already run guest code.
      const identity = await post([{action: 'eval', code: 'globalThis.__caveTaskNonce'}]);
      assert.equal(identity[0].value, nonce, 'scope nonce mismatch');
      const reply = await post(list);
      onAck({commands: list, credits, reply});
      if (list.some(c => c.action === 'quit')) closed = true;
      return reply;
    } catch (e) {
      closed = true; // An unknown transport outcome closes this scope; never retry.
      throw e;
    } finally { busy = false; }
  }
  // Every short movement ends with physical release and one guest batch to
  // consume it, within the same five-credit bound.
  function pulse(keys, n = 4) {
    assert(Array.isArray(keys) && new Set(keys).size === keys.length);
    assert(Number.isInteger(n) && n >= 1 && n <= 4);
    return send([...keys.map(k => ({cmd: `keydown:${k}`})), {action: 'step', n},
      ...keys.map(k => ({cmd: `keyup:${k}`})), {action: 'step', n: 1}]);
  }
  async function move(keys, steps) {
    assert(Array.isArray(keys) && new Set(keys).size === keys.length);
    assert(Number.isInteger(steps) && steps >= 1 && steps <= 40);
    // Holding a jump across ACKs is legitimate. Each actual HTTP request still
    // needs its own ACK before the next five credits; release at action end.
    await send([...keys.map(k => ({cmd: `keydown:${k}`})),
      {action: 'step', n: Math.min(steps, 5)}]);
    for (let left = steps - 5; left > 0; left -= 5)
      await send({action: 'step', n: Math.min(left, 5)});
    return send([...keys.map(k => ({cmd: `keyup:${k}`})), {action: 'step', n: 1}]);
  }
  return {send, pulse, move};
}

module.exports = {requestCredits, createController};
