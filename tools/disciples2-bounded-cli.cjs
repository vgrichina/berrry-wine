'use strict';
const assert = require('node:assert/strict');

function credits(input) {
  assert(Array.isArray(input) && input.length, 'nonempty command list required');
  let total = 0;
  for (const c of input) {
    assert(c && typeof c === 'object' && !Array.isArray(c), 'command object required');
    if (c.action === 'step') {
      assert(Number.isSafeInteger(c.n) && c.n > 0, 'positive integer steps required');
      total += c.n;
      assert(total <= 5, 'at most five total guest steps per ACK');
    } else if (c.cmd !== undefined) {
      assert(c.action === undefined && /^(?:(?:keydown|keyup):(?:9|13|27|37|38|39|40)|(?:mousemove|mousedown|mouseup):\d{1,3}:\d{1,3})$/.test(c.cmd), 'ordinary guest controls required');
      if (/^mouse/.test(c.cmd)) {
        const [, x, y] = c.cmd.split(':').map(Number);
        assert(x < 800 && y < 600, 'point outside guest canvas');
      }
    } else assert(['png', 'ping', 'snapshot-save', 'snapshot-status', 'quit'].includes(c.action), 'unsupported action');
  }
  return total;
}

function createController({url, nonce, isClosed, fetchImpl = fetch, onAck = () => {}}) {
  assert(typeof nonce === 'string' && nonce.length > 0, 'scope nonce required');
  assert(typeof isClosed === 'function', 'local terminal-scope check required');
  const endpoint = new URL(url);
  assert(endpoint.hostname === '127.0.0.1' && endpoint.pathname === '/ctl', 'loopback CLI endpoint required');
  let closed = false, busy = false;
  function live() { assert(!closed && !isClosed(), 'closed scope; no endpoint contact'); }
  async function post(commands) {
    live();
    const r = await fetchImpl(url, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(commands), signal: AbortSignal.timeout(45000)});
    const reply = await r.json();
    assert(r.status === 200 && Array.isArray(reply) && reply.length === commands.length &&
      reply.every(x => x.ok === true), 'incomplete CLI ACK');
    return reply;
  }
  async function send(input) {
    const commands = JSON.parse(JSON.stringify(Array.isArray(input) ? input : [input]));
    const count = credits(commands);
    live();
    assert(!busy, 'another ACK is pending');
    busy = true;
    try {
      const identity = await post([{action: 'eval', code: 'globalThis.__disciplesTaskNonce'}]);
      assert.equal(identity[0].value, nonce, 'scope nonce mismatch');
      live();
      const reply = await post(commands);
      onAck({nonce, commands, credits: count, reply});
      if (commands.some(c => c.action === 'quit')) closed = true;
      return reply;
    } catch (e) { closed = true; throw e; }
    finally { busy = false; }
  }
  return {send};
}
module.exports = {credits, createController};
