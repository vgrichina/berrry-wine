'use strict';
// Ordinary emulated guest keys only. One request grants at most five batches,
// including when the caller groups several step commands before its ACK.
const assert = require('node:assert/strict');

// Queue admission and a STEP ACK are not input-consumption acknowledgments.
// Observe the frozen CLI without calling check_input or modifying its queues.
const releaseClosureObservation = `({
  pending: renderer.inputQueue.length,
  releases: renderer.inputQueue.map(e => ({msg: e.msg, key: e.wParam})),
  physicalKeys: {...renderer._physicalKeys}
})`;

async function drainReleasedInput({send, maxSteps = 5}) {
  assert.equal(typeof send, 'function', 'checked scope send required');
  assert(Number.isSafeInteger(maxSteps) && maxSteps >= 0 && maxSteps <= 5,
    'closure drain must reserve zero to five ordinary batches');
  let previous, steps = 0;
  for (;;) {
    const state = await send({action: 'eval', code: releaseClosureObservation});
    assert(state && Array.isArray(state.releases) && state.pending === state.releases.length &&
      state.physicalKeys && typeof state.physicalKeys === 'object', 'invalid closure observation');
    assert(!Object.values(state.physicalKeys).some(Boolean), 'physical key still held');
    assert(state.releases.every(e => e.msg === 0x101 && [37,38,39,40,90].includes(e.key)),
      'closure queue contains something other than ordinary key releases');
    if (previous) {
      assert(state.releases.length <= previous.length, 'closure queue grew');
      assert.deepEqual(state.releases, previous.slice(previous.length - state.releases.length),
        'closure releases did not drain in FIFO order');
    }
    if (!state.releases.length) return {steps, pending: 0, physicalKeys: state.physicalKeys};
    assert(steps < maxSteps, 'release queue did not drain within reserved batches');
    previous = state.releases;
    const ack = await send({action: 'step', n: 1});
    assert(ack?.frozen === true && ack.ran === 1 && ack.steps === 1,
      'closure STEP acknowledgment missing');
    steps++;
  }
}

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
  // Every short movement ends with physical release and one guest batch in
  // which it may be consumed. Closure must observe consumption separately.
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
  const drain = async options => {
    try {
      return await drainReleasedInput({...options,
        send: async c => (await send(c))[0].value});
    } catch (e) {
      closed = true;
      throw e;
    }
  };
  return {send, pulse, move, drainReleasedInput: drain};
}

module.exports = {requestCredits, createController, drainReleasedInput};
