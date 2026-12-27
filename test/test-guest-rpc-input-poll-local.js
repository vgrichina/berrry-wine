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

// The browser may revalidate the last main-thread top-level rect and
// packed screen dimensions at each publication. Use real broker requests.
{
  const renderer = { canvas: { width: 800, height: 600 },
    windows: { 8: { x: -5, y: 20, w: 640, h: 480 }, 9: { x: 0, y: 2, w: 8, h: 9, isChild: true } } };
  const table = { get_window_rect: sigs.get_window_rect,
    get_screen_size: { params: [], results: ['i32'] },
    fs_get_file_size: { params: ['i32'], results: ['i32'] } };
  let screens = 0, rects = 0;
  const main = RPC.createMainBroker(memory, {
    get_screen_size() { screens++; return renderer.canvas.width | renderer.canvas.height << 16; },
    get_window_rect(id, p) {
      rects++;
      const { x, y, w, h } = renderer.windows[id];
      new Int32Array(memory.buffer, p, 4).set([x, y, x + w, y + h]);
    },
    fs_get_file_size() { return 1; },
  }, table);
  const make = slot => RPC.createWorkerImports(memory, table, m => main.serveRpc(m.slot), { slot }).imports.host;
  const primary = make(0);
  function read(api, id = 8) {
    const { x, y, w, h } = renderer.windows[id];
    const dst = new Int32Array(memory.buffer, 0x2000, 4);
    dst.fill(-999);
    api.get_window_rect(id, 0x2000);
    assert.deepEqual([...dst], [x, y, x + w, y + h]);
    assert.equal(api.get_screen_size(), renderer.canvas.width | renderer.canvas.height << 16);
  }
  main.publish({geometryRenderer: renderer});
  read(primary);
  main.publish({tickMs: 20});
  read(primary);
  assert.deepEqual([screens, rects], [1, 1]);
  renderer.windows[8].x = 42;
  main.publish({inputPending: 1});
  read(primary);
  assert.deepEqual([screens, rects], [1, 2]);
  renderer.canvas.width = 1024;
  main.publish({tickMs: 30});
  read(primary);
  assert.deepEqual([screens, rects], [2, 2]);
  primary.fs_get_file_size(1);
  main.publish({tickMs: 40});
  read(primary);
  assert.deepEqual([screens, rects], [3, 3], 'discarded replies stay discarded');
  read(primary, 9);
  main.publish({tickMs: 50});
  read(primary, 9);
  assert.equal(rects, 5, 'child rect depends on its parent');
  const other = make(2);
  read(other);
  main.publish({tickMs: 60});
  read(other);
  assert.deepEqual([screens, rects], [5, 7], 'no cross-thread reuse');
  read(primary);
  main.publish({geometryRenderer: null});
  read(primary);
  assert.deepEqual([screens, rects], [6, 9], 'disabling drops retained geometry');
  main.publish({geometryRenderer: renderer});
  read(primary);
  const start = rects;
  renderer.windows[8].w++;
  main.publish({tickMs: 70});
  renderer.windows[8].w--;
  main.publish({tickMs: 80});
  read(primary);
  assert.equal(rects, start + 1, 'a later tick cannot re-arm an invalid rectangle');
  renderer.windows[8].isChild = true;
  main.publish({tickMs: 90});
  read(primary);
  assert.equal(rects, start + 2, 'reparenting requires a fresh answer');
  console.log('PASS  published browser geometry revalidates only the main top-level answer');
}
