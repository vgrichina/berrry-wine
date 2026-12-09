#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');
const { createAudioHost } = require('../lib/host-audio');

// Real PE exports, stdcall thunks and x86 execution, with the production host.
// The oracle uses literal MIDIHDR bytes and the independently recorded page
// backing inventory, never guest_read32 or the implementation's field helpers.
const extraWat = String.raw`
 (func (export "mh_regs") (result i32) (global.get $reg_base))
 (func (export "mh_thread") (result i32) (global.get $current_thread_id))
 (func (export "mh_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096) (local.get 1) (i32.const 4)))
 (func (export "mh_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "mh_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
`;

async function run({ expectParent = false } = {}) {
 const h = await bootRenderHarness({ extraWat, fonts: 'none', width: 8, height: 8 });
 const { exports: e, memory, host, hostCtx } = h;
 const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
 const fixture = makeFixture(); mem.set(fixture, e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
 e.test_wnd_table_set(0x1234, 0xffff0001);
 assert.equal(e.get_window_thread(0x1234), e.mh_thread(), 'live callback window owner');
 const regs = e.mh_regs() >>> 0, wa = p => e.guest_to_wasm(p) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const stackBase = alloc(256), stack = stackBase + 64, entries = new Map(), resume = alloc(16);
 mem.set([0xeb, 0xfe], wa(resume)); // Finite slices leave a live process invocation.
 const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); mem.set(b, wa(p)); return p; };
 const names = ['midiStreamOpen', 'midiStreamOut', 'midiStreamRestart', 'midiStreamStop',
  'midiStreamClose', 'midiOutPrepareHeader', 'midiOutUnprepareHeader', 'midiOutLongMsg',
  'midiOutReset', 'midiOutOpen', 'midiOutClose'];
 for (const [dll, list] of [['WINMM.DLL', names], ['KERNEL32.DLL', ['VirtualAlloc', 'VirtualFree']]]) {
  dv.setUint32(regs + 16, stack, true); const mod = e.mh_module(str(dll)) >>> 0;
  assert.equal(e.guest_read32(mod) & 0xffff, 0x5a4d, 'public DLL PE');
  for (const name of list) {
   dv.setUint32(regs + 16, stack, true); const entry = e.mh_resolve(mod, str(name)) >>> 0;
   const row = apiTable.find(r => r.name === name); assert.ok(entry);
   const thunk = e.guest_read8(entry) === 0xe9 ? (entry + 5 + e.guest_read32(entry + 1)) >>> 0 : entry;
   assert.equal(e.guest_read32(thunk + 4), row.id); assert.equal(row.convention, 'stdcall');
   entries.set(name, { entry, nargs: row.nargs });
  }
 }
 const stats = { calls: 0, queries: 0, comparisons: 0, mappingFailures: 0, controlFailures: 0, examples: [] };
 function call(name, args) {
  const row = entries.get(name); assert.equal(args.length, row.nargs);
  mem.fill(0x6d, wa(stackBase), wa(stackBase) + 256);
  e.guest_write32(stack, resume); args.forEach((v, i) => e.guest_write32(stack + 4 + i * 4, v));
  const frame = Buffer.from(mem.slice(wa(stackBase), wa(stackBase) + 256));
  const seed = [0x81234567, 0x12345678, 0x23456789, 0x3456789a, stack, 0x456789ab, 0x56789abc, 0x6789abcd];
  seed.forEach((v, i) => dv.setUint32(regs + i * 4, v, true));
  const thread = e.mh_thread(); e.clear_yield(); e.set_eip(row.entry);
  for (let i = 0; i < 16 && (e.get_eip() >>> 0) !== resume; i++) e.run(1);
  stats.calls++; assert.equal(e.get_eip() >>> 0, resume, name + ' x86 return');
  assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, name + ' ESP');
  assert.equal(e.mh_thread(), thread);
  for (const i of [1, 2, 3, 5, 6, 7]) assert.equal(dv.getUint32(regs + i * 4, true), seed[i], name + ' register');
  assert.deepEqual(Buffer.from(mem.slice(wa(stackBase), wa(stackBase) + 256)), frame, name + ' stack');
  return e.get_eax() >>> 0;
 }
 const commit = (p, n) => assert.equal(call('VirtualAlloc', [p, n, 0x3000, 4]), p);
 const fragmented = 0x30000000, adjacent = 0x31000000, alias = 0x32000000, replacement = 0x33000000;
 const decoys = [0x28000000, 0x28010000];
 for (let i = 0; i < 2; i++) { commit(fragmented + i * 4096, 4096); commit(decoys[i], 4096); }
 commit(adjacent, 8192); commit(replacement, 8192);
 assert.notEqual(wa(fragmented + 4096), wa(fragmented) + 4096);
 decoys.forEach((p, i) => assert.equal(wa(p), wa(fragmented + i * 4096) + 4096));
 const direct = (alloc(16384) + 4095) & ~4095, payload = alloc(64), out = alloc(4), deviceId = alloc(4);
 e.guest_write32(deviceId, 0);
 // Contiguous payload remains a physical host contract: one 12-byte NOP.
 mem.set([0,0,0,0, 0,0,0,0, 0,0,0,2], wa(payload));
 const pages = new Map();
 for (const [p, n] of [[direct, 8192], [fragmented, 8192], [adjacent, 8192], [replacement, 8192], ...decoys.map(p => [p, 4096])])
  for (let i = 0; i < n; i += 4096) {
   const base = (p + i) & ~4095; pages.set(base >>> 0, wa(base));
  }
 // Heap allocation may start mid-page; include its final partial page.
 pages.set((direct + 8191) & ~4095, wa((direct + 8191) & ~4095));
 const physicalPages = [...new Set(pages.values())];
 const views = physicalPages.map(p => Buffer.from(memory.buffer, p, 4096));
 const expected = views.map(v => Buffer.alloc(v.length));
 const locate = p => { const base = pages.get((p & ~4095) >>> 0); assert.notEqual(base, undefined); return base + (p & 4095); };
 const byte = (p, value, oracle = false) => {
  const addr = locate(p), j = physicalPages.indexOf(addr & ~4095);
  assert.ok(j >= 0); (oracle ? expected[j] : mem)[oracle ? addr & 4095 : addr] = value;
 };
 const word = (p, value, oracle = false) => { for (let i = 0; i < 4; i++) byte(p + i, (value >>> (8 * i)) & 255, oracle); };
 let bucket = 'controlFailures';
 function compare(actual, wanted, label) {
  stats.comparisons++;
  if (Buffer.isBuffer(actual) ? actual.equals(wanted) : actual === wanted) return;
  stats[bucket]++; if (stats.examples.length < 8) stats.examples.push({ label, actual: String(actual).slice(0, 80), expected: String(wanted).slice(0, 80) });
 }
 function check(label) { views.forEach((v, i) => compare(v, expected[i], label + ' full page ' + i)); }
 function invoke(name, args, result, label) {
  try { compare(call(name, args), result, label); }
  catch (error) { if (!expectParent || bucket !== 'mappingFailures') throw error; compare(String(error), 'no exception', label); }
 }
 const initialFlags = 0x80000100;
 function setup(p) {
  views.forEach((v, j) => { for (let i = 0; i < v.length; i++) v[i] = (i * 73 + j * 41 + 0x53) & 255; });
  // Fill the entire header literally, including reserved and user bytes.
  for (let i = 0; i < 64; i++) byte(p + i, (i * 19 + 0x37) & 255);
  word(p, payload); word(p + 4, 12); word(p + 8, 12); word(p + 16, initialFlags);
  views.forEach((v, i) => v.copy(expected[i]));
 }
 function query(p, mapped, mode = 0, remap = false) {
  bucket = mapped ? 'mappingFailures' : 'controlFailures';
  e.set_post_queue_count(0);
  assert.equal(call('midiStreamOpen', [out, deviceId, 1, 0x1234, 0x12345678, 0x10000]), 0);
  const handle = e.guest_read32(out) >>> 0; setup(p);
  const step = (name, result, flags) => {
   if (flags !== undefined) word(p + 16, flags, true);
   invoke(name, [handle, p, 64], result, name); check(name);
  };
  step('midiOutPrepareHeader', 0, initialFlags | 2);
  step('midiOutPrepareHeader', 0, initialFlags | 2);
  step('midiStreamOut', 0, initialFlags | 18);
  step('midiOutUnprepareHeader', 65);
  step('midiStreamOut', 65);
  step('midiOutLongMsg', 65);
  if (remap) {
   // Move only the header's second page after queueing. Completion must resolve
   // its CURRENT backing, not retain any synchronous copy or physical flags.
   const base = ((p & ~4095) + 4096) >>> 0, old = pages.get(base), next = pages.get(replacement);
   Buffer.from(memory.buffer, next, 4096).set(Buffer.from(memory.buffer, old, 4096));
   assert.equal(e.mh_alias(base, next), 1); pages.set(base, next);
   views.forEach((v, i) => v.copy(expected[i]));
  }
  word(p + 16, initialFlags | 3, true);
  if (mode === 0) {
   invoke('midiStreamRestart', [handle], 0, 'restart'); host.midi_stream_service(host.get_ticks() >>> 0);
  } else invoke(mode === 1 ? 'midiStreamStop' : mode === 2 ? 'midiOutReset' : 'midiStreamClose', [handle], 0, 'drain');
  check('complete'); compare(hostCtx._midiOut.pending.size, 0, 'pending retired');
  // Check the real production window-callback queue and original guest HDR.
  const count = e.get_post_queue_count(); compare(count, mode === 3 ? 3 : 2, 'callback count');
  for (const [i, msg, hdr] of [[0, 0x3c7, 0], [1, 0x3c9, p]]) {
   compare(e.post_queue_peek(i, 0) >>> 0, 0x1234, 'callback HWND');
   compare(e.post_queue_peek(i, 1) >>> 0, msg, 'callback message');
   compare(e.post_queue_peek(i, 2) >>> 0, handle, 'callback handle');
   compare(e.post_queue_peek(i, 3) >>> 0, hdr, 'callback guest header');
  }
  if (mode !== 3) { step('midiOutUnprepareHeader', 0, initialFlags | 1); invoke('midiStreamClose', [handle], 0, 'close'); }
  else step('midiOutUnprepareHeader', 5);
  compare(hostCtx._midiOut.headers.size, 0, 'owners retired');
  assert.equal(e.guest_span_cursor_bytes(), 0); stats.queries++;
 }
 // Every byte phase covers whole-field separation and all DWORD page cuts.
 for (const base of [adjacent, fragmented]) for (let phase = 0; phase < 4096; phase++) query(base + phase, base === fragmented, phase % 4);
 for (const phase of [0, 1, 4080, 4093, 4094, 4095]) query(direct + phase, false);
 for (const target of [fragmented, replacement, fragmented + 4096]) {
  for (let i = 0; i < 2; i++) { const backing = pages.get(target); assert.equal(e.mh_alias(alias + i * 4096, backing), 1); pages.set(alias + i * 4096, backing); }
  for (const phase of [4077, 4078, 4079, 4080, 4085, 4089, 4093, 4094, 4095]) query(alias + phase, true);
 }
 for (const phase of [4077, 4078, 4079, 4080, 4085, 4093, 4094, 4095]) {
  for (let i = 0; i < 2; i++) { const backing = pages.get(fragmented + i * 4096); assert.equal(e.mh_alias(alias + i * 4096, backing), 1); pages.set(alias + i * 4096, backing); }
  query(alias + phase, true, 1, true);
 }
 // Validation precedence, exact 64-byte threshold, foreign ownership,
 // nowrite on every error and unsupported SysEx. These use a split HDR too.
 for (const p of [direct + 16, fragmented + 4077, fragmented + 4093]) {
  bucket = p >= fragmented ? 'mappingFailures' : 'controlFailures'; setup(p);
  const a = host.midi_stream_open(0, 0, 0, 0), b = host.midi_stream_open(0, 0, 0, 0);
  for (const name of ['midiOutPrepareHeader', 'midiOutUnprepareHeader', 'midiStreamOut', 'midiOutLongMsg']) {
   for (const size of [0, 1, 63]) { invoke(name, [a, p, size], 11, name + ' size'); check('size nowrite'); }
   invoke(name, [0xdead, p, 64], 5, 'bad handle'); check('bad handle nowrite');
   invoke(name, [a, 0, 64], 11, 'null header'); check('null nowrite');
  }
  invoke('midiStreamOut', [a, p, 64], 64, 'unprepared'); check('unprepared nowrite');
  word(p + 16, initialFlags | 2, true); invoke('midiOutPrepareHeader', [a, p, 64], 0, 'prepare'); check('prepare');
  for (const name of ['midiOutPrepareHeader', 'midiOutUnprepareHeader', 'midiStreamOut', 'midiOutLongMsg']) {
   invoke(name, [b, p, 64], 11, 'foreign'); check('foreign nowrite');
  }
  try { assert.throws(() => call('midiOutLongMsg', [a, p, 64]), /SysEx transport unsupported/); }
  catch (error) { if (!expectParent || bucket !== 'mappingFailures') throw error; compare('missed SysEx', 'unsupported', 'SysEx'); }
  check('SysEx nowrite');
  word(p + 8, 13); views.forEach((v, i) => v.copy(expected[i]));
  invoke('midiStreamOut', [a, p, 64], 11, 'length exceeds buffer'); check('length nowrite');
  word(p + 8, 0); word(p + 4, 11); views.forEach((v, i) => v.copy(expected[i]));
  invoke('midiStreamOut', [a, p, 64], 11, 'partial event'); check('partial nowrite');
  word(p, 0); views.forEach((v, i) => v.copy(expected[i]));
  invoke('midiOutPrepareHeader', [a, p, 64], 11, 'null data'); check('data nowrite');
  host.midi_stream_control(a, 0, 0); host.midi_stream_control(b, 0, 0);
 }
 // Standalone host imports still take physical header/payload addresses.
 const buffer = new ArrayBuffer(65536), d = new DataView(buffer), signals = [];
 const ctx = { getMemory: () => buffer };
 const standalone = createAudioHost(ctx, { getHost: () => ({ set_event: n => { signals.push(n); return 1; } }), profileNow: () => 0, profileEvent: () => {} }).imports;
 const a = standalone.midi_stream_open(0, 77, 0, 0x50000), b = standalone.midi_stream_open(0, 0, 0, 0);
 d.setUint32(1024, 2048, true); d.setUint32(1028, 12, true); d.setUint32(2056, 0x02000000, true);
 assert.equal(standalone.midi_header(a, 1024, 0xabc000, 2048, 64, 0), 0);
 assert.equal(standalone.midi_header(b, 1024, 0xabc000, 2048, 64, 1), 11);
 assert.equal(standalone.midi_header(a, 1024, 0xabc000, 2048, 64, 2), 0);
 assert.equal(ctx._midiOut.pending.size, 1);
 standalone.midi_stream_control(a, 3, 0); assert.equal(d.getUint32(1040, true), 3); assert.deepEqual(signals, [77]);
 assert.equal(standalone.midi_header(a, 1024, 0xabc000, 2048, 64, 1), 0);
 assert.equal(d.getUint32(1040, true), 1); assert.equal(ctx._midiOut.headers.size, 0);
 standalone.midi_stream_control(a, 0, 0); standalone.midi_stream_control(b, 0, 0);
 console.log(JSON.stringify(stats));
 assert.equal(stats.controlFailures, 0, 'direct/contiguous/ABI controls');
 if (expectParent) assert.ok(stats.mappingFailures > 0, 'fresh parent public MIDI mapping failure');
 else assert.equal(stats.mappingFailures, 0, 'MIDIHDR field transport');
}
if (require.main === module) run({ expectParent: process.argv.includes('--expect-parent') }).catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { run, extraWat };
