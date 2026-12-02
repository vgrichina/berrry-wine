#!/usr/bin/env node
'use strict';

// timeGetTime services MIDI streams on every call, and in Worker mode that
// was one blocking round trip per clock read (Heroes III walking a hero:
// 22.7k a second, ~40% of the guest worker, no MIDI stream open). Checks the
// worker sends at most one midi_stream_service per millisecond, still calls
// again after any other blocking import (which may have queued MIDI work),
// and that servicing MIDI keeps the cached window rect.

const assert = require('assert');
const RPC = require('../lib/guest-rpc');

const memory = { buffer: new SharedArrayBuffer(8192 * 65536) };
const sigs = {
  midi_stream_service: { params: ['i32'], results: [] },
  get_window_rect: { params: ['i32', 'i32'], results: [] },
  fs_get_file_size: { params: ['i32'], results: ['i32'] },
};
const serviced = [];
let rectCalls = 0;
const main = RPC.createMainBroker(memory, {
  midi_stream_service: now => { serviced.push(now >>> 0); },
  get_window_rect: (hwnd, ptr) => {
    rectCalls++;
    const dv = new DataView(memory.buffer);
    [10, 20, 650, 500].forEach((value, i) => dv.setInt32(ptr + 4 * i, value, true));
  },
  fs_get_file_size: h => h + 1,
}, sigs);
const worker = RPC.createWorkerImports(memory, sigs, message => {
  if (message.t === 'calls') main.serveCalls(message); else main.serveRpc(message.slot);
}, { slot: 2 });
const host = worker.imports.host;

host.midi_stream_service(100);
host.midi_stream_service(100);
host.midi_stream_service(100);
assert.deepStrictEqual(serviced, [100], 'repeats within one millisecond are dropped');
host.midi_stream_service(101);
assert.deepStrictEqual(serviced, [100, 101], 'a new millisecond is serviced');
assert.strictEqual(host.fs_get_file_size(1), 2);
host.midi_stream_service(101);
assert.deepStrictEqual(serviced, [100, 101, 101],
  'another blocking import in between forces the same millisecond to be serviced again');
host.midi_stream_service(0xffffffff);
host.midi_stream_service(-1);
assert.deepStrictEqual(serviced, [100, 101, 101, 0xffffffff], 'the u32 clock wraps as one value');
console.log('PASS  midi_stream_service is sent at most once per millisecond');

const ptr = 0x1000;
host.get_window_rect(7, ptr);
assert.strictEqual(rectCalls, 1);
host.midi_stream_service(200);
host.get_window_rect(7, ptr);
assert.strictEqual(rectCalls, 1, 'servicing MIDI keeps the cached window rect');
assert.deepStrictEqual([0, 4, 8, 12].map(o => new DataView(memory.buffer).getInt32(ptr + o, true)),
  [10, 20, 650, 500], 'the cached rect is written back');
host.fs_get_file_size(3);
host.get_window_rect(7, ptr);
assert.strictEqual(rectCalls, 2, 'any other blocking import still drops the rect cache');
console.log('PASS  midi_stream_service does not invalidate the window rect cache');
