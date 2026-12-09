#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');

// Inspect the real identity PE. An empty ADVAPI32 EAT means GPA fallback,
// not a native export. The resolved public thunk is executed by the x86 CPU.
const extraWat = String.raw`
 (func (export "rk_error") (result i32) (global.get $last_error))
 (func (export "rk_seed_error") (param i32) (global.set $last_error (local.get 0)))
 (func (export "rk_regs") (result i32) (global.get $reg_base))
 (func (export "rk_thread") (result i32) (global.get $current_thread_id))
 (func (export "rk_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096)
   (local.get 1) (i32.const 4)))
 (func (export "rk_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "rk_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
`;

async function run({ expectParent = false, moduleBytes = null } = {}) {
 let activeHostCall = null, hostCalls = 0;
 const prebuiltModule = moduleBytes ? await WebAssembly.compile(moduleBytes) : null;
 const { exports: e, memory } = await bootRenderHarness({
  extraWat: prebuiltModule ? '' : extraWat, prebuiltModule, fonts: 'none',
  extraHostOverrides: { reg_open_key: (key, input, wide) => {
   hostCalls++;
   assert.ok(activeHostCall, 'no unplanned registry host calls');
   return activeHostCall(key >>> 0, input >>> 0, wide);
  } }
 });
 const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture, e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length)), 'fresh fixture PE load'); e.set_api_log(0);
 const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
 const regs = e.rk_regs() >>> 0, wa = p => e.guest_to_wasm(p >>> 0) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length);
  b.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
 const stackBase = alloc(256), stack = stackBase + 64, entries = new Map();
 const stats = { calls: 0, queries: 0, mappingFailures: 0, controlFailures: 0, routes: [], examples: [] };
 let advapi = 0;
 for (const [dll, names] of [
  ['KERNEL32.DLL', ['GetProcAddress', 'VirtualAlloc', 'VirtualFree']],
  ['ADVAPI32.DLL', ['RegOpenKeyExW']]
 ]) {
  dv.setUint32(regs + 16, stack, true); const mod = e.rk_module(str(dll)) >>> 0; assert.ok(mod);
  if (dll === 'ADVAPI32.DLL') advapi = mod;
  assert.equal(e.guest_read32(mod) & 0xffff, 0x5a4d);
  const nt = mod + (e.guest_read32(mod + 0x3c) >>> 0);
  assert.equal(e.guest_read32(nt), 0x4550);
  const rva = e.guest_read32(nt + 120) >>> 0, directory = mod + rva;
  const count = rva ? e.guest_read32(directory + 24) >>> 0 : 0;
  assert.ok(count < 4096);
  const functions = count ? mod + (e.guest_read32(directory + 28) >>> 0) : 0;
  const namesTable = count ? mod + (e.guest_read32(directory + 32) >>> 0) : 0;
  const ordinals = count ? mod + (e.guest_read32(directory + 36) >>> 0) : 0;
  for (const name of names) {
   dv.setUint32(regs + 16, stack, true);
   const entry = e.rk_resolve(mod, str(name)) >>> 0, row = apiTable.find(r => r.name === name);
   assert.ok(entry); assert.equal(row.convention, 'stdcall');
   let eatEntry = 0;
   for (let i = 0; i < count; i++) {
    const p = mod + (e.guest_read32(namesTable + i * 4) >>> 0);
    let exportedName = '';
    for (let j = 0; j < 128; j++) {
     const c = e.guest_read8(p + j); if (!c) break;
     exportedName += String.fromCharCode(c);
    }
    if (exportedName === name) {
     const ordinal = e.guest_read8(ordinals + i * 2) | (e.guest_read8(ordinals + i * 2 + 1) << 8);
     eatEntry = mod + (e.guest_read32(functions + ordinal * 4) >>> 0); break;
    }
   }
   if (eatEntry) assert.equal(entry, eatEntry, name + ' PE EAT == GPA');
   else assert.equal(dll, 'ADVAPI32.DLL', 'KERNEL32 must expose public EAT entries');
   const thunk = e.guest_read8(entry) === 0xe9 ? (entry + 5 + (e.guest_read32(entry + 1) | 0)) >>> 0 : entry;
   assert.equal(e.guest_read32(thunk + 4), row.id, name + ' thunk ID');
   stats.routes.push({ dll, name, module: mod, exportRva: rva, namedExports: count,
    eatEntry, entry, thunk, route: eatEntry ? 'PE EAT == GPA -> x86/thunk' : 'identity PE; no matching EAT -> GPA fallback -> x86/thunk' });
   entries.set(name, { entry, nargs: row.nargs });
  }
 }
 function call(name, args) {
  const row = entries.get(name); assert.equal(args.length, row.nargs);
  mem.fill(0x6d, wa(stackBase), wa(stackBase) + 256);
  e.guest_write32(stack, 0); args.forEach((v, i) => e.guest_write32(stack + 4 + i * 4, v));
  const frame = Buffer.from(mem.subarray(wa(stackBase), wa(stackBase) + 256));
  const seed = [0x81234567, 0x12345678, 0x23456789, 0x3456789a, stack, 0x456789ab, 0x56789abc, 0x6789abcd];
  seed.forEach((v, i) => dv.setUint32(regs + i * 4, v, true));
  const thread = e.rk_thread(); e.clear_yield(); e.set_eip(row.entry);
  for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
  stats.calls++;
  assert.equal(e.get_eip() >>> 0, 0, name + ' x86 return');
  assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, name + ' stdcall ESP');
  assert.equal(e.rk_thread(), thread, name + ' thread');
  for (const i of [1, 2, 3, 5, 6, 7]) assert.equal(dv.getUint32(regs + i * 4, true), seed[i], name + ' register ' + i);
  assert.deepEqual(mem.subarray(wa(stackBase), wa(stackBase) + 256), new Uint8Array(frame), name + ' stack guards');
  return e.get_eax() >>> 0;
 }
 // Also resolve the registry API through GetProcAddress's public x86 entry.
 const publicEntry = call('GetProcAddress', [advapi, str('RegOpenKeyExW')]);
 const publicThunk = e.guest_read8(publicEntry) === 0xe9
  ? (publicEntry + 5 + (e.guest_read32(publicEntry + 1) | 0)) >>> 0 : publicEntry;
 assert.equal(e.guest_read32(publicThunk + 4), apiTable.find(r => r.name === 'RegOpenKeyExW').id);
 // Fallback GPA may allocate another thunk for a new name pointer.
 entries.get('RegOpenKeyExW').entry = publicEntry;
 stats.routes.push({ name: 'RegOpenKeyExW', route: 'public x86 GetProcAddress -> x86/thunk', entry: publicEntry, thunk: publicThunk });
 const pages = new Map(), spans = [];
 const register = (g, n) => {
  for (let i = 0; i < n; i += 4096) pages.set(g + i, wa(g + i));
  spans.push([wa(g), n]);
 };
 const commit = (p, n) => { assert.equal(call('VirtualAlloc', [p, n, 0x3000, 4]), p); register(p, n); };
 const separate = 0x30000000, adjacent = 0x31000000, alias = 0x32000000, reuse = 0x33000000;
 const decoys = [0x28000000, 0x28010000];
 for (let i = 0; i < 2; i++) { commit(separate + i * 4096, 4096); commit(decoys[i], 4096); }
 commit(adjacent, 8192); commit(reuse, 4096);
 const reuseGuard = 0x34000000; commit(reuseGuard, 4096);
 assert.equal(wa(reuseGuard), wa(reuse) + 4096, 'whole physical neighbor guard for remap');
 for (let i = 0; i < 2; i++) assert.equal(wa(decoys[i]), wa(separate + i * 4096) + 4096);
 assert.notEqual(wa(separate + 4096), wa(separate) + 4096, 'nonadjacent backing');
 assert.equal(wa(adjacent + 4096), wa(adjacent) + 4096);
 const direct = (alloc(12288) + 4095) & ~4095; register(direct, 8192);
 assert.equal(wa(0), 0xf0, 'existing NULL sentinel');
 const sentinelGuest = (e.get_image_base() - e.get_guest_base() + 0xf0) >>> 0;
 assert.equal(wa(sentinelGuest), 0xf0, 'direct alias of physical sentinel');
 const sentinelOutputs = new Set([0, sentinelGuest, 0x6f000000,
  0x6f000ffc, 0x6f000ffd, 0x6f000ffe, 0x6f000fff, 0x6f001000]);
 spans.push([0xb0, 160]);
 const views = spans.map(([p, n]) => Buffer.from(memory.buffer, p, n));
 const expected = views.map(b => Buffer.alloc(b.length));
 // Independent byte oracle: explicitly recorded page bases and literal DWORD
 // bytes, never guest_read/write, gs32, or production registry packing.
 const physical = g => { assert.ok(pages.has(g & ~4095)); return pages.get(g & ~4095) + (g & 4095); };
 const publish = (g, backing) => {
  assert.equal(e.rk_alias(g, pages.get(backing)), 1);
  pages.set(g, pages.get(backing)); assert.equal(wa(g), pages.get(g));
 };
 publish(alias, separate); publish(alias + 4096, separate);
 const input = alloc(64), inputBytes = Buffer.from('Software\\Mapping\0', 'utf16le');
 mem.set(inputBytes, wa(input)); const inputPhysical = wa(input);
 function expectedByte(addr, value) {
  const j = spans.findIndex(([start, n]) => addr >= start && addr < start + n);
  assert.ok(j >= 0); expected[j][addr - spans[j][0]] = value;
 }
 function query(p, label, mapped, result = 0x87654321, subkey = input) {
  views.forEach(b => b.fill(0xa7)); views.forEach((b, i) => b.copy(expected[i]));
  // g2w on a missing input clears the existing scratch sentinel before host.
  if (subkey === 0) for (let i = 0; i < 4; i++) expectedByte(0xf0 + i, 0);
  const expectedInput = subkey === 0 ? 0xf0 : subkey === input ? inputPhysical : physical(subkey);
  const inputBefore = Buffer.from(mem.subarray(inputPhysical, inputPhysical + 64));
  e.rk_seed_error(0xabcde012); const beforeCalls = hostCalls; let called = false;
  activeHostCall = (key, pointer, wide) => {
   assert.equal(called, false, 'exactly one host registry call'); called = true;
   assert.equal(key, 0x80000002); assert.equal(pointer, expectedInput, 'unchanged g2w input pointer');
   assert.equal(wide, 1, 'isWide=1');
   assert.equal(e.get_esp() >>> 0, stack, 'host precedes stdcall cleanup');
   assert.equal(e.get_eax() >>> 0, 0x81234567, 'host precedes return status');
   assert.equal(e.rk_error() >>> 0, 0xabcde012);
   views.forEach((b, i) => assert.ok(b.equals(expected[i]), 'host precedes output store: ' + label));
   return result;
  };
  const actual = call('RegOpenKeyExW', [0x80000002, subkey, 0xfeedcafe, 0xfedcba98, p]);
  activeHostCall = null; stats.queries++;
  assert.equal(hostCalls - beforeCalls, 1); assert.ok(called);
  assert.ok(inputBefore.equals(mem.subarray(inputPhysical, inputPhysical + 64)), 'host input unchanged');
  if (result) {
   const sentinel = sentinelOutputs.has(p);
   for (const [i, byte] of [0x21, 0x43, 0x65, 0x87].entries()) expectedByte(sentinel ? 0xf0 + i : physical(p + i), byte);
  }
  let failure = actual !== (result ? 0 : 2) || (e.rk_error() >>> 0) !== 0xabcde012;
  for (let i = 0; i < views.length; i++) if (!views[i].equals(expected[i])) failure = true;
  if (failure) { stats[mapped ? 'mappingFailures' : 'controlFailures']++;
   if (stats.examples.length < 8) stats.examples.push({ p, label, actual }); }
  assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
 }
 for (const p of sentinelOutputs) {
  query(p, 'sentinel-success', false); query(p, 'sentinel-failure', false, 0);
  query(p, 'NULL-input-success', false, 0x87654321, 0);
  query(p, 'NULL-input-failure', false, 0, 0);
 }
 for (const [base, mapped, label] of [[direct, false, 'direct'], [adjacent, false, 'adjacent'],
  [separate, true, 'nonadjacent'], [alias, true, 'alias']]) {
  for (let phase = 0; phase < 4096; phase++) query(base + phase, label + '/phase' + phase, mapped);
  for (let cut = 0; cut <= 4; cut++) {
   query(base + 4096 - cut, label + '/cut' + cut, mapped);
   query(base + 4096 - cut, label + '/failure-cut' + cut, false, 0);
  }
 }
 for (const [a, b] of [[reuse, separate], [separate + 4096, reuse], [separate, reuse]]) {
  publish(alias, a); publish(alias + 4096, b);
  for (let cut = 0; cut <= 4; cut++) query(alias + 4096 - cut, 'remap/' + cut, true);
 }
 // No size parameter: even caller payloads of 0..3 bytes get a full DWORD.
 for (let available = 0; available < 4; available++) {
  query(direct + 4096 - available, 'short-direct/' + available, false);
  query(separate + 4096 - available, 'short-mapped/' + available, true);
 }
 query(direct, 'mapped-input-pointer', false, 0x87654321, separate + 4080);
 query(direct, 'mapped-input-host-failure', false, 0, separate + 4080);
 assert.equal(stats.controlFailures, 0, JSON.stringify(stats));
 if (expectParent) assert.ok(stats.mappingFailures > 0, 'published parent must fail mapped output');
 else assert.equal(stats.mappingFailures, 0, JSON.stringify(stats));
 assert.equal(hostCalls, stats.queries);
 console.log(JSON.stringify({ expectParent, hostCalls, ...stats })); return stats;
}
if (require.main === module) run().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { run, extraWat };
