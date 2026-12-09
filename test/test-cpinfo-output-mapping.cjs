#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');

// Only setup/inspection exports: the API under test runs through the public
// KERNEL32 PE export, resolver, stdcall thunk and x86 interpreter.
const extraWat = String.raw`
 (func (export "ci_error") (result i32) (global.get $last_error))
 (func (export "ci_seed_error") (param i32) (global.set $last_error (local.get 0)))
 (func (export "ci_regs") (result i32) (global.get $reg_base))
 (func (export "ci_thread") (result i32) (global.get $current_thread_id))
 (func (export "ci_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096)
   (local.get 1) (i32.const 4)))
 (func (export "ci_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "ci_resolve") (param i32 i32) (result i32)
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
 const regs = e.ci_regs() >>> 0, wa = p => e.guest_to_wasm(p >>> 0) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length);
  b.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
 const stackBase = alloc(256), stack = stackBase + 64, entries = new Map();
 const stats = { calls: 0, queries: 0, mappingFailures: 0, controlFailures: 0, examples: [] };
 for (const [dll, names] of [['KERNEL32.DLL', ['GetCPInfo', 'VirtualAlloc', 'VirtualFree', 'SetConsoleOutputCP']]]) {
  dv.setUint32(regs + 16, stack, true); const mod = e.ci_module(str(dll)) >>> 0; assert.ok(mod);
  assert.equal(e.guest_read32(mod) & 0xffff, 0x5a4d, dll + ' PE module');
  const nt = mod + (e.guest_read32(mod + 0x3c) >>> 0);
  assert.equal(e.guest_read32(nt), 0x4550, 'public PE signature');
  const directory = mod + (e.guest_read32(nt + 120) >>> 0);
  const count = e.guest_read32(directory + 24) >>> 0;
  assert.ok(count > 0 && count < 4096, 'public named exports');
  const functions = mod + (e.guest_read32(directory + 28) >>> 0);
  const namesTable = mod + (e.guest_read32(directory + 32) >>> 0);
  const ordinals = mod + (e.guest_read32(directory + 36) >>> 0);
  for (const name of names) {
   dv.setUint32(regs + 16, stack, true);
   const entry = e.ci_resolve(mod, str(name)) >>> 0, row = apiTable.find(r => r.name === name);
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
  const thread = e.ci_thread(); e.clear_yield(); e.set_eip(row.entry);
  for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
  stats.calls++;
  assert.equal(e.get_eip() >>> 0, 0, name + ' x86 return');
  assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, name + ' ESP (GetCPInfo +12)');
  assert.equal(e.ci_thread(), thread, name + ' thread');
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
 spans.push([0xf0, 64]);
 const views = spans.map(([p, n]) => Buffer.from(memory.buffer, p, n));
 const expected = views.map(b => Buffer.alloc(b.length));
 // The oracle routes bytes using this independent page map, never guest_read,
 // guest_write, a production struct helper, or the handler's packing logic.
 const physical = g => pages.get(g & ~4095) + (g & 4095);
 const put = (g, v) => { mem[physical(g)] = v; };
 const publish = (g, backing) => {
  assert.equal(e.ci_alias(g, pages.get(backing)), 1);
  pages.set(g, pages.get(backing)); assert.equal(wa(g), pages.get(g));
 };
 publish(alias, separate); publish(alias + 4096, separate);


 // Independently written, exact 18-byte CPINFO expectations. No handler,
 // conversion table, struct packer or production guest read defines the oracle.
 const literals = new Map([
  [1252, Buffer.from([1,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0])],
  [437,  Buffer.from([1,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0])],
  [932,  Buffer.from([2,0,0,0,63,0,129,159,224,252,0,0,0,0,0,0,0,0])],
  [936,  Buffer.from([2,0,0,0,63,0,129,254,0,0,0,0,0,0,0,0,0,0])],
  [949,  Buffer.from([2,0,0,0,63,0,129,254,0,0,0,0,0,0,0,0,0,0])],
  [950,  Buffer.from([2,0,0,0,63,0,129,254,0,0,0,0,0,0,0,0,0,0])],
  [1361, Buffer.from([2,0,0,0,63,0,132,211,216,222,224,249,0,0,0,0,0,0])],
 ]);
 const legacyPages = [...literals.keys()];
 // UTF pages were added after this regression was first written. Their
 // existing handler branch clears the full, padded 20-byte CPINFO structure.
 literals.set(65000, Buffer.from([5,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]));
 literals.set(65001, Buffer.from([4,0,0,0,63,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]));
 function query(cp, resolved, p, label, mapped) {
  views.forEach(b => b.fill(0xa7));
  views.forEach((b, i) => b.copy(expected[i]));
  const literal = p === 0 ? null : literals.get(resolved);
  if(literal) for (let i=0;i<literal.length;i++) {
   const addr=physical(p+i), j=spans.findIndex(([start,n])=>addr>=start&&addr<start+n);
   assert.ok(j>=0); expected[j][addr-spans[j][0]]=literal[i];
  }
  e.ci_seed_error(0x87654321);
  const result=call('GetCPInfo',[cp,p]); stats.queries++;
  let failure=result!==(literal?1:0)||(e.ci_error()>>>0)!==(literal?0x87654321:87);
  for(let i=0;i<views.length;i++) if(!views[i].equals(expected[i])) failure=true;
  if(failure) {
   stats[mapped?'mappingFailures':'controlFailures']++;
   if(stats.examples.length<8) stats.examples.push({cp,resolved,p,label,result});
  }
  assert.equal(e.guest_span_cursor_bytes(),0); assert.equal(e.guest_span_overflow_count(),0);
 }
 // All 4096 alignments include every cut inside MaxCharSize, DefaultChar,
 // each LeadByte range/terminator and the complete 18-byte outer boundary.
 for(const cp of literals.keys()) {
  for(const [base,mapped,label] of [[direct,false,'direct'],[adjacent,false,'adjacent'],
   [separate,true,'separate'],[alias,true,'alias']])
   for(let phase=0;phase<4096;phase++) query(cp,cp,base+phase,label+'/'+phase,mapped);
  query(cp,cp,0,'NULL',false);
 }
 for(const [a,b] of [[reuse,separate],[separate+4096,reuse],[separate,reuse]]) {
  publish(alias,a); publish(alias+4096,b);
  for(const cp of literals.keys()) for(let phase=0;phase<4096;phase++)
   query(cp,cp,alias+phase,'remap/'+phase,true);
 }
 const old=wa(reuse);
 assert.equal(call('VirtualFree',[reuse,4096,0x4000]),1);
 assert.equal(call('VirtualAlloc',[reuse,4096,0x1000,4]),reuse);
 assert.equal(wa(reuse),old,'decommit/recommit reuse');
 assert.equal(call('VirtualFree',[reuse,0,0x8000]),1); commit(reuse,4096);
 assert.equal(wa(reuse),old,'release/reallocate reuse');
 publish(alias,reuse); publish(alias+4096,separate+4096);
 for(const cp of literals.keys()) for(let phase=0;phase<4096;phase++)
  query(cp,cp,alias+phase,'reuse/'+phase,true);
 // ACP/THREAD_ACP follow process ANSI page; OEMCP follows console output page.
 for(const acp of legacyPages) {
  e.set_ansi_code_page(acp);
  for(const oem of legacyPages) {
   assert.equal(call('SetConsoleOutputCP',[oem]),1);
   for(const [cp,resolved] of [[0,acp],[3,acp],[1,oem]]) {
    query(cp,resolved,direct+4087,'resolved direct',false);
    for(let cut=1;cut<18;cut++) query(cp,resolved,separate+4096-cut,'resolved sparse',true);
    query(cp,resolved,0,'resolved NULL',false);
   }
  }
 }
 e.set_ansi_code_page(1252); assert.equal(call('SetConsoleOutputCP',[437]),1);
 for(const cp of [2,42,99999,0xffffffff,1200,850]) {
  for(const [base,label] of [[direct,'direct'],[separate,'sparse'],[alias,'alias']])
   for(let phase=0;phase<4096;phase++) query(cp,cp,base+phase,'invalid/'+label,false);
  query(cp,cp,0,'invalid NULL',false);
 }
 // Terminal structure with trapping unmapped neighbors: no byte beyond 17.
 e.set_fault_unmapped(2);
 for(const cp of literals.keys()) query(cp,cp,reuse+4096-literals.get(cp).length,'terminal',false);
 e.set_fault_unmapped(0);
 console.log(JSON.stringify(stats));
 assert.equal(stats.controlFailures,0,'literal bytes, validation, lastError, ABI and full guards');
 if(expectParent) assert.ok(stats.mappingFailures>0,'fresh published parent fails mapping oracle');
 else assert.equal(stats.mappingFailures,0,'guest output and full backing guards');
 return stats;
}
if(require.main===module) run({expectParent:process.argv.includes('--expect-parent')})
 .catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run,extraWat};
