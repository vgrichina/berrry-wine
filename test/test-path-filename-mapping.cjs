#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');

// Setup/inspection only: actual x86 enters a mapped SHLWAPI fixture PE export,
// checked against GetProcAddress, then JMPs to the API-by-name thunk.
// SHLWAPI has no built-in module identity; assert that instead of claiming EAT.
const extraWat = String.raw`
 (func (export "tc_error") (result i32) (global.get $last_error))
 (func (export "tc_seed_error") (param i32) (global.set $last_error (local.get 0)))
 (func (export "tc_regs") (result i32) (global.get $reg_base))
 (func (export "tc_thread") (result i32) (global.get $current_thread_id))
 (func (export "tc_alias") (param i32 i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096)
   (local.get 1) (local.get 2)))
 (func (export "tc_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "tc_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
`;

async function run({ expectParent = false, moduleBytes = null } = {}) {
 const prebuiltModule = moduleBytes ? await WebAssembly.compile(moduleBytes) : null;
 const { exports: e, memory } = await bootRenderHarness({ extraWat: prebuiltModule ? '' : extraWat,
  prebuiltModule, fonts: 'none', width: 640, height: 480 });
 const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture, e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length)), 'fresh actual PE load'); e.set_api_log(0);
 const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
 const regs = e.tc_regs() >>> 0, wa = p => e.guest_to_wasm(p >>> 0) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length);
  b.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
 const stackBase = alloc(256), stack = stackBase + 64, entries = new Map();
 const stats = { calls: 0, queries: 0, rejectedRanges: 0, mappingFailures: 0, controlFailures: 0, examples: [] };
 for (const [dll, names] of [['SHLWAPI.DLL', ['PathFindFileNameA']], ['KERNEL32.DLL', ['VirtualAlloc', 'VirtualFree']]]) {
  dv.setUint32(regs + 16, stack, true); let mod = e.tc_module(str(dll)) >>> 0;
  if (dll === 'SHLWAPI.DLL') {
   assert.equal(mod, 0, 'SHLWAPI has no built-in module identity/EAT');
   dv.setUint32(regs + 16, stack, true); mod = e.tc_module(0) >>> 0;
  }
  assert.ok(mod);
  assert.equal(e.guest_read32(mod) & 0xffff, 0x5a4d, dll + ' PE module');
  const nt = mod + (e.guest_read32(mod + 0x3c) >>> 0);
  assert.equal(e.guest_read32(nt), 0x4550, 'public PE signature');
  if (dll === 'SHLWAPI.DLL') {
   // The EXE-handle API-by-name fallback supplies the implementation thunk.
   dv.setUint32(regs + 16, stack, true);
   const thunk = e.tc_resolve(mod, str('PathFindFileNameA')) >>> 0;
   const row = apiTable.find(r => r.name === 'PathFindFileNameA');
   assert.ok(thunk); assert.equal(row.nargs, 1); assert.equal(row.convention, 'stdcall');
   assert.equal(e.guest_read32(thunk + 4), row.id, 'built-in SHLWAPI thunk ID');
   // Local deterministic DLL fixture: no imports or DllMain; one real EAT.
   const dllBytes = makeFixture(), opt = 0x98, base = e.get_next_dll_addr() >>> 0;
   dllBytes.writeUInt16LE(0x210e, 0x96); dllBytes.writeUInt32LE(0, opt + 16);
   dllBytes.writeUInt32LE(base, opt + 28);
   dllBytes.writeUInt32LE(0, opt + 104); dllBytes.writeUInt32LE(0, opt + 108);
   dllBytes.fill(0, 0x380, 0x3b0); dllBytes.write('shlwapi.dll\0', 0x380);
   dllBytes.write('PathFindFileNameA\0', 0x390);
   mem.set(dllBytes, e.get_staging());
   assert.equal(e.load_dll(dllBytes.length, base), 0, 'entryless DLL');
   assert.ok(e.get_last_loaded_dll_index() >= 0, 'SHLWAPI fixture DLL actually mapped');
   e.mark_dll_initialized(base);
   assert.equal(e.guest_read32(base) & 0xffff, 0x5a4d);
   const pe = base + (e.guest_read32(base + 60) >>> 0);
   assert.equal(e.guest_read32(pe), 0x4550);
   const dir = base + (e.guest_read32(pe + 120) >>> 0);
   assert.equal(e.guest_read32(dir + 20), 1); assert.equal(e.guest_read32(dir + 24), 1);
   const names = base + (e.guest_read32(dir + 32) >>> 0);
   const np = base + (e.guest_read32(names) >>> 0);
   assert.equal(Buffer.from(Array.from({length: 18}, (_,i) => e.guest_read8(np+i))).toString(), 'PathFindFileNameA\0');
   const funcs = base + (e.guest_read32(dir + 28) >>> 0);
   const ords = base + (e.guest_read32(dir + 36) >>> 0);
   assert.equal(e.guest_read8(ords) | (e.guest_read8(ords+1)<<8), 0);
   const entry = base + (e.guest_read32(funcs) >>> 0);
   dv.setUint32(regs + 16, stack, true);
   assert.equal(e.tc_resolve(base, str('PathFindFileNameA')) >>> 0, entry, 'SHLWAPI fixture public PE EAT == GPA');
   e.guest_write8(entry, 0xe9); e.guest_write32(entry+1, (thunk-entry-5) >>> 0);
   assert.equal((entry+5+(e.guest_read32(entry+1)|0))>>>0, thunk, 'real x86 JMP to API thunk');
   entries.set('PathFindFileNameA', {entry, nargs: 1}); continue;
  }
  const directory = mod + (e.guest_read32(nt + 120) >>> 0);
  const count = e.guest_read32(directory + 24) >>> 0;
  assert.ok(count > 0 && count < 4096, 'public named exports');
  const functions = mod + (e.guest_read32(directory + 28) >>> 0);
  const namesTable = mod + (e.guest_read32(directory + 32) >>> 0);
  const ordinals = mod + (e.guest_read32(directory + 36) >>> 0);
  for (const name of names) {
   dv.setUint32(regs + 16, stack, true);
   const entry = e.tc_resolve(mod, str(name)) >>> 0, row = apiTable.find(r => r.name === name);
   assert.ok(entry); assert.equal(row.convention, 'stdcall');
   let publicEntry = 0;
   for (let i = 0; i < count; i++) {
    const p = mod + (e.guest_read32(namesTable + i * 4) >>> 0);
    let exportedName = '';
    for (let j = 0; j < 128; j++) {
     const c = e.guest_read8(p + j); if (!c) break;
     exportedName += String.fromCharCode(c);
    }
    if (exportedName === name) {
     const ordinal = e.guest_read8(ordinals + i * 2) | (e.guest_read8(ordinals + i * 2 + 1) << 8);
     publicEntry = mod + (e.guest_read32(functions + ordinal * 4) >>> 0); break;
    }
   }
   assert.equal(entry, publicEntry, name + ' actual public PE export');
   const thunk = e.guest_read8(entry) === 0xe9 ? (entry + 5 + (e.guest_read32(entry + 1) | 0)) >>> 0 : entry;
   assert.equal(e.guest_read32(thunk + 4), row.id, name + ' resolved thunk ID');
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
  const thread = e.tc_thread(); e.clear_yield(); e.set_eip(row.entry);
  for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
  stats.calls++;
  assert.equal(e.get_eip() >>> 0, 0, name + ' x86 return');
  assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, name + ' ESP (PathFindFileNameA +8)');
  assert.equal(e.tc_thread(), thread, name + ' thread');
  for (const i of [1, 2, 3, 5, 6, 7]) assert.equal(dv.getUint32(regs + i * 4, true), seed[i], name + ' register ' + i);
  assert.deepEqual(mem.subarray(wa(stackBase), wa(stackBase) + 256), new Uint8Array(frame), name + ' stack guards');
  return e.get_eax() >>> 0;
 }
 const pages = new Map(), spans = [];
 const register = (g, n) => {
  for (let i = 0; i < n; i += 4096) pages.set(g + i, wa(g + i));
  spans.push([wa(g), n]);
 };
 const commit = (p, n) => {
  assert.equal(call('VirtualAlloc', [p, n, 0x3000, 4]), p); register(p, n);
 };
 const separate = 0x30000000, adjacent = 0x31000000, alias = 0x32000000, reuse = 0x33000000;
 const decoys = [0x28000000, 0x28010000];
 for (let i = 0; i < 2; i++) { commit(separate + i * 4096, 4096); commit(decoys[i], 4096); }
 commit(adjacent, 8192); commit(reuse, 4096);
 for (let i = 0; i < 2; i++) assert.equal(wa(decoys[i]), wa(separate + i * 4096) + 4096);
 assert.notEqual(wa(separate + 4096), wa(separate) + 4096, 'nonadjacent backing');
 assert.equal(wa(adjacent + 4096), wa(adjacent) + 4096);
 const direct = (alloc(12288) + 4095) & ~4095; register(direct, 8192);
 assert.equal(wa(0), 0xf0, 'existing NULL physical sentinel');
 spans.push([0xb0, 160]);
 const views = spans.map(([p, n]) => Buffer.from(memory.buffer, p, n));
 const expected = views.map(b => Buffer.alloc(b.length));
 // The oracle routes bytes using this independent page map, never guest_read,
 // guest_write, a production struct helper, or the handler's packing logic.
 const physical = g => pages.get(g & ~4095) + (g & 4095);
 const put = (g, v) => { mem[physical(g)] = v; };
 const publish = (g, backing, protection = 4) => {
  assert.equal(e.tc_alias(g, pages.get(backing), protection), 1);
  pages.set(g, pages.get(backing)); assert.equal(wa(g), pages.get(g));
 };
 publish(alias, separate); publish(alias + 4096, separate);


 // Literal offsets are independent of the scan being tested. In particular,
 // colon/high bytes are ordinary bytes, and trailing separators select NUL.
 const literals = [
  [[],0], [[0x61],0], [[0x61,0x62,0x63],0],
  [[0x63,0x3a,0x61],0], [[0x2f],1], [[0x5c],1],
  [[0x61,0x2f,0x62],2], [[0x61,0x5c,0x62,0x2f,0x63],4],
  [[0x2f,0x2f,0x61,0x5c],4], [[0x63,0x3a,0x5c,0x61,0x5c],5],
  [[0x80,0xff,0x5c,0xfe,0x81],3], [[0x80,0xff,0x3a,0xfe],0],
  [[0x5c,0x5c,0x73,0x5c,0x66],4],
  [[0x61,0,0x2f,0x62],0], // bytes after NUL cannot affect result
 ];
 function query(p, bytes, offset, label, mapped) {
  // Decoys after each first physical page include separators and an early NUL.
  // Every physical page, including inactive/reused/alias backing, is guarded.
  views.forEach(b => b.fill(0xa7));
  for(const g of decoys) {const a=physical(g);mem[a]=0x2f;mem[a+1]=0x58;mem[a+2]=0;}
  for(let i=0;i<bytes.length;i++)put((p+i)>>>0,bytes[i]);
  put((p+bytes.length)>>>0,0);
  views.forEach((b,i) => b.copy(expected[i]));
  e.tc_seed_error(0x87654321);
  const result=call('PathFindFileNameA',[p]);stats.queries++;
  let failure=result!==((p+offset)>>>0)||(e.tc_error()>>>0)!==0x87654321;
  // A correct numeric result must also be a usable pointer into this guest
  // string, including aliases and the terminating NUL after a trailing slash.
  if(result===((p+offset)>>>0)) {
   for(let i=offset;i<=bytes.length;i++) {
    const want=i===bytes.length?0:bytes[i];
    assert.equal(e.guest_read8(result+i-offset),want,label+' filename byte '+i);
    if(!want)break;
   }
  }
  for(let i=0;i<views.length;i++)if(!views[i].equals(expected[i]))failure=true;
  if(failure){stats[mapped?'mappingFailures':'controlFailures']++;
   if(stats.examples.length<8)stats.examples.push({p,label,result,expected:(p+offset)>>>0});}
  assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
 }
 for(const[base,mapped,label]of[[direct,false,'direct'],[adjacent,false,'adjacent'],
  [separate,true,'nonadjacent'],[alias,true,'same-backing-alias']])
  for(let phase=0;phase<4096;phase++)for(const[bytes,offset]of literals)
   query(base+phase,bytes,offset,label+'/'+phase,mapped);
 for(const[a,b,protection]of[[reuse,separate,4],[separate+4096,reuse,2],[separate,reuse,2]]){
  publish(alias,a,protection);publish(alias+4096,b,protection);
  for(let phase=0;phase<4096;phase++)for(const[bytes,offset]of literals)
   query(alias+phase,bytes,offset,'remap/readonly/'+phase,true);
 }
 const old=wa(reuse);
 assert.equal(call('VirtualFree',[reuse,4096,0x4000]),1);
 assert.equal(call('VirtualAlloc',[reuse,4096,0x1000,4]),reuse);assert.equal(wa(reuse),old);
 assert.equal(call('VirtualFree',[reuse,0,0x8000]),1);commit(reuse,4096);
 assert.equal(wa(reuse),old,'release/reallocate reuse');
 publish(alias,reuse);publish(alias+4096,separate+4096);
 for(let phase=0;phase<4096;phase++)for(const[bytes,offset]of literals)
  query(alias+phase,bytes,offset,'reuse/'+phase,true);
 // Strict terminal reads: final NUL is the last mapped byte. The next guest
 // page has no mapping; reading one byte too far is an actual fault.
 e.set_fault_unmapped(2);
 for(const[bytes,offset]of literals)query(reuse+4095-bytes.length,bytes,offset,'terminal',false);
 e.set_fault_unmapped(0);
 // Existing NULL maps to the zero sentinel and returns guest NULL. Never
 // invent a host string at the sentinel: guard all 160 surrounding bytes.
 views.forEach(b=>b.fill(0xa7));mem.fill(0,0xf0,0xf4);
 views.forEach((b,i)=>b.copy(expected[i]));e.tc_seed_error(0x87654321);
 assert.equal(call('PathFindFileNameA',[0]),0);stats.queries++;
 assert.equal(e.tc_error()>>>0,0x87654321);
 views.forEach((b,i)=>assert.ok(b.equals(expected[i]),'NULL sentinel/read-only guard'));
 // Rejected allocations never expose host backing. In compatibility mode an
 // unmapped byte reads the existing zero sentinel, retaining the input pointer.
 // Do not assert Windows semantics for invalid strings; seal our mapper policy.
 // 0x80000000 is an authority-managed shared-heap address, never a linear
 // unmapped sentinel. Its allocation rejection remains a separate assertion.
 assert.equal(call('VirtualAlloc',[0x80000000,8192,0x3000,4]),0,
  'shared-heap range cannot acquire private backing');
 stats.rejectedRanges++;
 for(const p of [0x7ffff000,0xfffff000,0xffffffff]) {
  assert.equal(call('VirtualAlloc',[p,8192,0x3000,4]),0,'rejected guest range');
  assert.equal(wa(p),0xf0,'rejected range stays unmapped');
  views.forEach(b=>b.fill(0xa7));mem.fill(0,0xf0,0xf4);
  views.forEach((b,i)=>b.copy(expected[i]));e.tc_seed_error(0x87654321);
  assert.equal(call('PathFindFileNameA',[p]),p,'unmapped sentinel pointer policy');
  assert.equal(e.tc_error()>>>0,0x87654321);
  views.forEach((b,i)=>assert.ok(b.equals(expected[i]),'rejected range guards'));
  stats.queries++;stats.rejectedRanges++;
 }
 console.log(JSON.stringify(stats));
 assert.equal(stats.controlFailures,0,'literal offsets, guest result, read-only guards, NULL, lastError and ABI');
 if(expectParent)assert.ok(stats.mappingFailures>0,'published parent must fail mapping oracle');
 else assert.equal(stats.mappingFailures,0,'all mapped scans and full backing guards');
 return stats;
}
if(require.main===module)run({expectParent:process.argv.includes('--expect-parent')})
 .catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run,extraWat};

