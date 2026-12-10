#!/usr/bin/env node
'use strict';

// Worker mode: the page composites only between guest slices, so a frame the
// guest presents waits for its slice to end. Heroes III redraws its software
// cursor on a 33 ms timer and presents a small rect; the rest of a ~12 ms
// slice was a large share of its pointer-to-screen latency. The Worker now
// ends the slice (opts.endSlice -> WAT end_run_slice) at the guest's first
// EMPTY input poll after a present, i.e. once the guest is back in its
// message loop with the frame finished. Checks the rule:
//  - a present (gdi_surface_upload, dx_trace kind 5/6) followed by an empty
//    local check_input ends the slice once;
//  - an empty poll with no present since the last cut does not;
//  - a poll that takes an event (it goes to the page) does not, and the cut
//    waits for the empty poll that follows the guest's handling of it;
//  - at most one cut per 16 ms display frame;
//  - Lock/Unlock traces (kinds 1/2) are not presents;
//  - without opts.endSlice nothing changes.

const assert = require('assert/strict');
const RPC = require('../lib/guest-rpc');

const memory = { buffer: new SharedArrayBuffer(8192 * 65536) };
const sigs = {
  check_input: { params: [], results: ['i32'] },
  gdi_surface_upload: { params: ['i32', 'i32', 'i32', 'i32', 'i32'], results: ['i32'] },
  dx_trace: { params: ['i32', 'i32', 'i32', 'i32', 'i32'], results: [] },
};
const sleepMs = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function makeWorker(withCut) {
  let pending = [];
  const uploads = [];
  const broker = RPC.createMainBroker(memory, {
    check_input: () => pending.shift() || 0,
    gdi_surface_upload: (...args) => { uploads.push(args); return 1; },
    dx_trace: () => {},
  }, sigs);
  let cuts = 0;
  const opts = { slot: 0, dxTraceLocal: true };
  if (withCut) opts.endSlice = () => { cuts++; };
  const w = RPC.createWorkerImports(memory, sigs, msg => {
    if (msg.t === 'rpc') broker.serveRpc(msg.slot);
    else if (msg.t === 'calls') broker.serveCalls(msg);
  }, opts);
  broker.publish({ tickMs: 1, inputPending: 0 });
  return { h: w.imports.host, broker, cuts: () => cuts, uploads,
    queue: code => { pending.push(code); } };
}

{
  const t = makeWorker(true);
  const { h } = t;
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 0, 'an empty poll with nothing presented runs on');

  h.gdi_surface_upload(0x200001, 10, 20, 10, 18);
  assert.equal(t.cuts(), 0, 'the present itself does not cut: the frame may not be finished');
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 1, 'the first empty poll after a present ends the slice');
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 1, 'once per present');

  // A second present inside the same display frame: no second cut.
  h.gdi_surface_upload(0x200001, 12, 22, 10, 18);
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 1, 'at most one cut per 16 ms');
  // ...but it is still owed, and the next empty poll a frame later takes it.
  sleepMs(18);
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 2, 'the owed present cuts once a display frame has passed');

  // A poll that takes an event goes to the page and does not cut; the empty
  // poll after the guest handled it does.
  sleepMs(18);
  h.dx_trace(1, 3, 0, 0, 0);            // Lock
  h.dx_trace(2, 3, 0, 0, 0);            // Unlock: not a present
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 2, 'Lock/Unlock traces are not presents');
  h.dx_trace(5, 3, 16, 0, 0);           // present
  t.queue(0x0200);
  t.broker.publish({ tickMs: 2, inputPending: 1 });
  assert.equal(h.check_input(), 0x0200);
  assert.equal(t.cuts(), 2, 'a poll that takes an event does not cut');
  t.broker.publish({ tickMs: 3, inputPending: 0 });
  assert.equal(h.check_input(), 0);      // clears the open event remotely
  assert.equal(t.cuts(), 2, 'the remote poll that closes the event does not cut');
  assert.equal(h.check_input(), 0);      // first local empty poll
  assert.equal(t.cuts(), 3, 'the next local empty poll does');

  sleepMs(18);
  h.dx_trace(6, 3, 16, 0, 0);           // Flip counts as a present too
  assert.equal(h.check_input(), 0);
  assert.equal(t.cuts(), 4, 'Flip (kind 6) is a present');
}

{
  const t = makeWorker(false);
  t.h.gdi_surface_upload(0x200001, 10, 20, 10, 18);
  assert.equal(t.h.check_input(), 0);
  assert.equal(t.cuts(), 0, 'no endSlice option: nothing to cut');
}

console.log('PASS  a present ends the Worker slice at the guest\'s next empty input poll, once per display frame');
