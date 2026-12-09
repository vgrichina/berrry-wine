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
 (func (export "cn_error") (result i32) (global.get $last_error))
 (func (export "cn_seed_error") (param i32) (global.set $last_error (local.get 0)))
 (func (export "cn_regs") (result i32) (global.get $reg_base))
 (func (export "cn_thread") (result i32) (global.get $current_thread_id))
 (func (export "cn_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096)
   (local.get 1) (i32.const 4)))
 (func (export "cn_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "cn_resolve") (param i32 i32) (result i32)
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
 const regs = e.cn_regs() >>> 0, wa = p => e.guest_to_wasm(p >>> 0) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length);
  b.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
 const stackBase = alloc(256), stack = stackBase + 64, entries = new Map();
 const stats = { calls: 0, queries: 0, mappingFailures: 0, controlFailures: 0, examples: [] };
 for (const [dll, names] of [['KERNEL32.DLL', ['GetComputerNameA', 'GetComputerNameW', 'VirtualAlloc', 'VirtualFree']]]) {
  dv.setUint32(regs + 16, stack, true); const mod = e.cn_module(str(dll)) >>> 0; assert.ok(mod);
  assert.equal(e.guest_read32(mod) & 0xffff, 0x5a4d, dll + ' PE module');
  for (const name of names) {
   dv.setUint32(regs + 16, stack, true);
   const entry = e.cn_resolve(mod, str(name)) >>> 0, row = apiTable.find(r => r.name === name);
   assert.ok(entry); assert.equal(row.convention, 'stdcall');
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
  const thread = e.cn_thread(); e.clear_yield(); e.set_eip(row.entry);
  for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
  stats.calls++;
  assert.equal(e.get_eip() >>> 0, 0, name + ' x86 return');
  assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, name + ' ESP stdcall');
  assert.equal(e.cn_thread(), thread, name + ' thread');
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
  assert.equal(e.cn_alias(g, pages.get(backing)), 1);
  pages.set(g, pages.get(backing)); assert.equal(wa(g), pages.get(g));
 };
 publish(alias, separate); publish(alias + 4096, separate);

 // Literal contract, independent of the production string/transport helpers.
 // Snapshot whole backing pages, including physical-next-page decoys. Apply
 // output first and the final size last, so aliases retain their current order.
 function query(name, buf, size, capacity, label, mapped) {
  views.forEach(b => b.fill(0xa7));
  if(size) for(let i=0;i<4;i++) put(size+i,capacity >>> (i*8));
  views.forEach((b,i)=>b.copy(expected[i]));
  const write=(g,bytes)=>bytes.forEach((v,i)=>{
   const p=physical(g+i),j=spans.findIndex(([a,n])=>p>=a&&p<a+n);
   assert.ok(j>=0,'oracle backing'); expected[j][p-spans[j][0]]=v;
  });
  const success=!!size && !!buf && (capacity>>>0)>=3;
  const error=!size?87:success?0:111;
  if(size){
   if(success) write(buf,name.endsWith('W')?[80,0,67,0,0,0]:[80,67,0]);
   write(size,success?[2,0,0,0]:[3,0,0,0]);
  }
  e.cn_seed_error(0x87654321);
  const result=call(name,[buf,size]); stats.queries++;
  let failure=result!==Number(success)||(e.cn_error()>>>0)!==error;
  for(let i=0;i<views.length;i++) if(!views[i].equals(expected[i]))failure=true;
  if(failure){stats[mapped?'mappingFailures':'controlFailures']++;
   if(stats.examples.length<8)stats.examples.push({name,buf,size,capacity,label,result,error:e.cn_error()>>>0});}
  assert.equal(e.guest_span_cursor_bytes(),0); assert.equal(e.guest_span_overflow_count(),0);
 }
 const capacities=[0,1,2,3,4,0xffffffff,0x80000000];
 const layouts=[[direct,false,'direct'],[adjacent,false,'adjacent'],
  [separate,true,'separate'],[alias,true,'alias']];
 for(const name of ['GetComputerNameA','GetComputerNameW']){
  for(const [base,mapped,label]of layouts) for(let phase=0;phase<4096;phase++){
   for(const capacity of capacities){
    query(name,base+phase,direct+6000,capacity,label+'/buffer/'+phase,mapped);
    query(name,direct+512,base+phase,capacity,label+'/size/'+phase,mapped);
   }
   query(name,0,base+phase,3,label+'/NULL-buffer/'+phase,mapped);
   query(name,base+phase,0,3,label+'/NULL-size/'+phase,false);
  }
  query(name,0,0,0,'both-NULL',false);
  // Every DWORD cut and UTF16 cut together, then overlapping output/size in
  // both directions. Physical aliases exercise the same write order too.
  for(const [base,mapped,label]of layouts)for(let phase=4088;phase<4096;phase++){
   for(const capacity of capacities)for(let delta=-6;delta<=6;delta++)
    query(name,base+phase,base+phase+delta,capacity,label+'/overlap/'+delta,mapped);
   for(let sizePhase=4093;sizePhase<4096;sizePhase++)
    query(name,base+phase,separate+sizePhase,3,label+'/bothcuts',true);
  }
 }
 for(const [a,b]of [[reuse,separate],[separate+4096,reuse],[separate,reuse]]){
  publish(alias,a);publish(alias+4096,b);
  for(let phase=0;phase<4096;phase++)for(const name of ['GetComputerNameA','GetComputerNameW']){
   query(name,alias+phase,direct+6000,3,'remap-buffer',true);
   query(name,direct+512,alias+phase,0xffffffff,'remap-size',true);
  }
 }
 const old=wa(reuse);
 assert.equal(call('VirtualFree',[reuse,4096,0x4000]),1);
 assert.equal(call('VirtualAlloc',[reuse,4096,0x1000,4]),reuse);
 assert.equal(wa(reuse),old,'decommit/recommit reuse');
 assert.equal(call('VirtualFree',[reuse,0,0x8000]),1);commit(reuse,4096);
 assert.equal(wa(reuse),old,'release/reallocate reuse');
 publish(alias,reuse);publish(alias+4096,separate+4096);
 for(let phase=0;phase<4096;phase++)for(const name of ['GetComputerNameA','GetComputerNameW']){
  query(name,alias+phase,direct+6000,3,'reuse-buffer',true);
  query(name,direct+512,alias+phase,3,'reuse-size',true);
 }
 e.set_fault_unmapped(2);
 for(const name of ['GetComputerNameA','GetComputerNameW']){
  query(name,reuse+4096-(name.endsWith('W')?6:3),direct+6000,3,'terminal-output',false);
  query(name,direct+512,reuse+4092,3,'terminal-size',false);
 }
 e.set_fault_unmapped(0);
 console.log(JSON.stringify(stats));
 assert.equal(stats.controlFailures,0,'literal bytes, NULL precedence, lastError, ABI and full guards');
 if(expectParent)assert.ok(stats.mappingFailures>0,'fresh published parent fails sparse mapping');
 else assert.equal(stats.mappingFailures,0,'guest transport including overlaps and backing guards');
 return stats;
}
if(require.main===module)run({expectParent:process.argv.includes('--expect-parent')})
 .catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run,extraWat};

