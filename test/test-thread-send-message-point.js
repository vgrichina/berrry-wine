'use strict';
// Callback-owned USER incoming-send message points: exact epochs on both endpoints.
const assert = require('node:assert/strict');
const { fixture, args } = require('./test-thread-send-frame-ownership');
const { context } = require('../tools/repro-thread-send-wait-retirement');
const ThreadSendWaits = require('../lib/thread-send-waits');

function atomicControls() {
  const outer = { frameToken: 41 }, frames = [outer];
  const waits = new ThreadSendWaits(frames);
  let yieldReason = 17, incoming = 1, incomingClears = 0, yieldClears = 0;
  const ex = {
    get_yield_reason: () => yieldReason,
    set_incoming_send_pending(value) {
      assert.equal(yieldReason, 17, 'incoming flag clears before yield');
      assert.equal(value, 0); incoming = value; incomingClears++;
    },
    clear_yield() { assert.equal(incoming, 0); yieldReason = 0; yieldClears++; },
  };
  const token = { ...waits.observe(17), yield: 17 };
  assert(Number.isSafeInteger(token.waitEpoch), 'message point must publish an owning callback epoch');
  assert.equal(waits.releaseMainMessagePoint(ex).reason, 'callback-owned');
  assert(waits.scopedYield({ ...token, waitEpoch: token.waitEpoch + 1 }, ex, true).ownershipMismatch);
  assert.equal(incoming, 1);
  assert(waits.admission(token, 17));
  assert(!waits.admission({ ...token, frameToken: 42 }, 17));
  frames.push({ frameToken: 42 });
  assert(waits.scopedYield(token, ex, true).pending, 'outer cannot clear a nested frame');
  assert.equal(incoming, 1);
  frames.pop();
  assert(waits.scopedYield(token, ex, true).completed);
  assert.equal(incoming, 0);
  assert(!waits.admission(token, 17), 'completed point cannot admit another callback');
  assert(waits.scopedYield(token, ex, true).duplicate);
  assert.equal(incomingClears, 1);
  assert.equal(yieldClears, 1);
  assert(waits.beforeResume(token.frameToken, token.waitEpoch));
}

async function endpointControls(kind, module) {
  const c = await context(kind, module);
  try {
    const { link, host, manager } = c;
    host.threadManager = manager;
    const outer = await link.dispatchThreadSend(args(1, 17));
    assert(Number.isSafeInteger(outer.waitEpoch), 'endpoint must publish a message-point epoch');
    assert.equal((await host.releaseMainMessagePoint()).reason, 'callback-owned');
    assert((await link.scopedThreadSendYield({ ...outer, waitEpoch: outer.waitEpoch + 1 }, true)).ownershipMismatch);
    assert((await link.dispatchThreadSend({ ...args(2), requireMessagePoint: true,
      admission: { ...outer, frameToken: 123 } })).deferred);
    const nested = await link.dispatchThreadSend({ ...args(3, 13), requireMessagePoint: true, admission: outer });
    assert(!nested.deferred, 'exact unfinished message-point owner admits incoming sends');
    assert((await link.scopedThreadSendYield(outer, true)).pending);
    assert.equal(await manager.resolveThreadSendYield(link, nested, {}, new Set([link])), 'resume');
    assert((await link.resumeThreadSendDispatch(undefined, 3, nested.waitEpoch)).done);
    await link.acknowledgeThreadSendResume(3, nested.waitEpoch);
    assert.equal(await link.callExport('get_yield_reason'), 17, 'nested completion restores outer message point');
    assert.equal(await manager.resolveThreadSendYield(link, outer, {}, new Set([link])), 'resume');
    assert((await link.scopedThreadSendYield(outer, true)).duplicate);
    assert((await link.resumeThreadSendDispatch(undefined, 1, outer.waitEpoch)).done);
    await link.acknowledgeThreadSendResume(1, outer.waitEpoch);
    assert.equal(await link.callExport('get_depth'), 0);

    // Exercise the real driver too: incoming process sends must see an owned
    // wait before the resolver finishes, and the wait must leave before return.
    link.nextThreadSendFrameToken = 3;
    let entered = 0, left = 0;
    const processContext = {};
    host.processSendWait = (context, target, token) => {
      assert.equal(context, processContext);
      assert.equal(target, link);
      assert.equal(token.yield, 17);
      assert(Number.isSafeInteger(token.waitEpoch));
      entered++;
      return async () => { left++; };
    };
    await host._dispatchThreadSendToLink(link, args(0, 17), 0, null, processContext);
    assert.equal(entered, 1, 'driver publishes the callback message point to the process broker');
    assert.equal(left, 1);
    assert.equal(await link.callExport('get_depth'), 0);
  } finally { await c.close(); }
}

async function main() {
  atomicControls();
  const module = await fixture();
  for (const kind of ['local', 'Worker']) await endpointControls(kind, module);
  console.log('PASS callback message-point ownership, atomic incoming release, nested admission and exact resume on local/Worker');
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
