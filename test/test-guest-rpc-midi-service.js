#!/usr/bin/env node
'use strict';

// Service is bounded and other callers can enqueue at the same guest time.
// Exercise production RPC/audio functions with authored events, no guest or
// Worker process. Same-time calls must preserve progress and error semantics;
// MIDI service may still preserve the cached window rect.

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
assert.deepStrictEqual(serviced, [100, 100, 100], 'same-time service calls reach the host');
host.midi_stream_service(101);
assert.deepStrictEqual(serviced, [100, 100, 100, 101], 'a new millisecond is serviced');
assert.strictEqual(host.fs_get_file_size(1), 2);
host.midi_stream_service(101);
assert.deepStrictEqual(serviced, [100, 100, 100, 101, 101],
  'another blocking import in between forces the same millisecond to be serviced again');
host.midi_stream_service(0xffffffff);
host.midi_stream_service(-1);
assert.deepStrictEqual(serviced, [100, 100, 100, 101, 101, 0xffffffff, 0xffffffff],
  'both signed and unsigned DWORD inputs are serviced');
console.log('PASS  midi_stream_service preserves each invocation');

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

let failures = 0;
const failingBroker = RPC.createMainBroker(memory, {
  midi_stream_service: () => { failures++; throw new Error('authored service failure'); },
}, {midi_stream_service: sigs.midi_stream_service});
const failing = RPC.createWorkerImports(memory,
  {midi_stream_service: sigs.midi_stream_service}, msg => failingBroker.serveRpc(msg.slot),
  {slot: 4}).imports.host;
for (let i = 0; i < 2; i++) {
  assert.throws(() => failing.midi_stream_service(300), /host import midi_stream_service threw/);
}
assert.strictEqual(failures, 2, 'a failed service is never cached as completed');
console.log('PASS  same-time host failures remain failures');

let posts = 0;
const postError = new Error('authored post failure');
const broken = RPC.createWorkerImports(memory,
  {midi_stream_service: sigs.midi_stream_service}, () => { posts++; throw postError; },
  {slot: 5}).imports.host;
for (let i = 0; i < 2; i++) {
  assert.throws(() => broken.midi_stream_service(300), error => error === postError);
  assert.strictEqual(Atomics.load(RPC.views(memory, 5).i32, RPC.SLOT.STATUS), RPC.STATUS_IDLE);
}
assert.strictEqual(posts, 2, 'a transport failure cannot suppress the next attempt');
console.log('PASS  same-time transport failures remain failures');

const {createAudioHost} = require('../lib/host-audio');
const ctx = {getMemory: () => memory.buffer, exports: {}};
const audio = createAudioHost(ctx, {getHost: () => ({}), profileNow: () => 0, profileEvent: () => {}});
const midiSigs = {
  midi_stream_service: sigs.midi_stream_service,
  midi_stream_open: {params: ['i32', 'i32', 'i32', 'i32'], results: ['i32']},
  midi_stream_control: {params: ['i32', 'i32', 'i32'], results: ['i32']},
  midi_header: {params: ['i32', 'i32', 'i32', 'i32', 'i32', 'i32'], results: ['i32']},
};
const midiBroker = RPC.createMainBroker(memory, audio.imports, midiSigs);
const make = slot => RPC.createWorkerImports(memory, midiSigs,
  msg => midiBroker.serveRpc(msg.slot), {slot}).imports.host;
const a = make(6), b = make(7), dv = new DataView(memory.buffer);
function queue(guest, wa, count, now) {
  const handle = guest.midi_stream_open(0, 0, 0, 0), data = wa + 80;
  assert(handle > 0);
  dv.setUint32(wa + 4, count * 12, true);
  dv.setUint32(wa + 8, count * 12, true);
  for (let i = 0; i < count; i++) {
    dv.setUint32(data + i * 12, 0, true);
    dv.setUint32(data + i * 12 + 8, 0x02000000, true); // zero-delta NOP, no audio output
  }
  assert.strictEqual(guest.midi_header(handle, wa, wa, data, 64, 0), 0);
  assert.strictEqual(guest.midi_header(handle, wa, wa, data, 64, 2), 0);
  assert.strictEqual(guest.midi_stream_control(handle, 2, now), 0);
  return handle;
}
const wa = 8192, handle = queue(a, wa, 129, 400);
assert.strictEqual(a.midi_stream_service(400), undefined, 'the JS import remains void');
assert.strictEqual(ctx._midiOut.devices.get(handle).stream.queue[0].pos, 128);
assert.strictEqual(dv.getUint32(wa + 16, true), 18, 'first service leaves due work queued');
a.midi_stream_service(400);
assert.strictEqual(dv.getUint32(wa + 16, true), 3, 'second same-time service returns the header');
assert.strictEqual(ctx._midiOut.devices.get(handle).stream.queue.length, 0);
console.log('PASS  same-time service advances the production host backlog');

a.midi_stream_service(500);
const siblingWa = 12288;
queue(b, siblingWa, 1, 500);
assert.strictEqual(dv.getUint32(siblingWa + 16, true), 18);
a.midi_stream_service(500);
assert.strictEqual(dv.getUint32(siblingWa + 16, true), 3,
  'a sibling factory can queue new work without advancing the clock');
console.log('PASS  sibling same-time stream mutations remain visible');
