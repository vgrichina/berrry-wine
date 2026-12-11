#!/usr/bin/env node
'use strict';

// A PeekMessage poll in Worker mode under an ARMED input guard (host.js /
// test/run.js replace host-window's constant check_input_token with
// token(this slot's event)) made a blocking check_input_token round trip even
// when nothing was pending, and that round trip emptied rectCache, so the
// next get_window_rect asked the page too. Heroes III walking a hero: ~860K
// each (scratch/runs/20261207-h3-midi-skip). Checks the Worker-side rule:
//  - check_input_token is 0 locally unless this thread's check_input took an
//    event, and asks the page while one is open;
//  - neither it nor the batched input_pump_idle empties rectCache, so
//    get_window_rect stays local between publishes.

const assert = require('assert/strict');
const RPC = require('../lib/guest-rpc');

const memory = { buffer: new SharedArrayBuffer(8192 * 65536) };
const sigs = {
  check_input: { params: [], results: ['i32'] },
  check_input_token: { params: [], results: ['i32'] },
  input_pump_idle: { params: ['i32','i32','i32','i32'], results: [] },
  get_window_rect: { params: ['i32', 'i32'], results: [] },
};
const calls = [];
let pending = [];
const broker = RPC.createMainBroker(memory, {
  check_input: () => { calls.push('check_input'); return pending.shift() || 0; },
  check_input_token: () => { calls.push('token'); return 77; },
  input_pump_idle: (...args) => { calls.push('idle:' + args.join(':')); },
  get_window_rect: (hwnd, ptr) => {
    calls.push('rect');
    const dv = new DataView(memory.buffer);
    [1, 2, 3, 4].forEach((v, i) => dv.setInt32(ptr + 4 * i, v, true));
  },
}, sigs);
const w = RPC.createWorkerImports(memory, sigs, msg => {
  if (msg.t === 'rpc') broker.serveRpc(msg.slot);
  else if (msg.t === 'calls') broker.serveCalls(msg);
}, { slot: 9 });
const h = w.imports.host;
const take = () => { const n = calls.length; return () => calls.slice(n); };

broker.publish({ tickMs: 1 });
let seen = take();
assert.equal(h.check_input(), 0);      // nothing pending: answered locally
assert.equal(h.check_input_token(), 0, 'no event taken: token is 0 without asking');
h.get_window_rect(0x10001, 0x1000);    // first rect asks (and flushes nothing)
h.input_pump_idle(3,0,0,0);                  // batched: no round trip
assert.equal(h.check_input_token(), 0);
h.get_window_rect(0x10001, 0x1000);    // token and idle kept rectCache: local
assert.deepEqual(seen(), ['rect'], 'one round trip for the whole idle poll');

// An event arrives: the check_input round trip takes it, the token must ask.
seen = take();
pending = [0x0201];
broker.publish({ tickMs: 3, inputPending: 1 });
assert.equal(h.check_input(), 0x0201);
assert.equal(h.check_input_token(), 77, 'an open event asks the page for its token');
assert.deepEqual(seen(), ['idle:3:0:0:0', 'check_input', 'token'], 'the queued idle reaches the page first');

// The next empty poll clears the event remotely; tokens go local again.
seen = take();
broker.publish({ tickMs: 4, inputPending: 0 });
assert.equal(h.check_input(), 0);
assert.equal(h.check_input_token(), 0);
assert.deepEqual(seen(), ['check_input']);
// Only identical full query scopes collapse; changes to hwnd, range or
// native thread must reach the broker in order before the next input poll.
seen=take();
const scopes=[[3,0,0,0],[3,0,0,0],[3,65537,0,0],[3,65537,0x200,0x209],
 [3,65537,0x100,0x109],[4,65537,0x100,0x109]];
for(const scope of scopes)h.input_pump_idle(...scope);
w.flushAsync();
assert.deepEqual(seen(),scopes.filter((_,i)=>i!==1).map(a=>'idle:'+a.join(':')));
console.log('PASS  idle input polls stay in the Worker; tokens still reach the page while an event is open');
