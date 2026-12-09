#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');

// Setup exports only. strcmp itself is resolved by public GetProcAddress and
// entered by actual x86 PUSH/CALL with cdecl caller cleanup, never a WAT call.
const extraWat = String.raw`
 (func (export "sc_regs") (result i32) (global.get $reg_base))
 (func (export "sc_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
 (func (export "sc_commit") (param i32) (result i32)
  (call $handle_VirtualAlloc (local.get 0) (i32.const 4096) (i32.const 12288)
   (i32.const 4) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
`;
const u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24];

async function main() {
 const { exports: e, memory } = await bootRenderHarness({ extraWat, fonts: 'none' });
 const fixture = makeFixture();
 new Uint8Array(memory.buffer).set(fixture, e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
 const bytes = new Uint8Array(memory.buffer), view = new DataView(memory.buffer);
 const regs = e.sc_regs() >>> 0, wa = p => e.guest_to_wasm(p) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const write = (p, data) => data.forEach((v, i) => e.guest_write8(p+i, v));
 const name = alloc(7); write(name, Buffer.from('strcmp\0'));
 const stackBase = alloc(256), stack = stackBase + 96;
 view.setUint32(regs+16, stack, true);
 const thunk = e.sc_resolve(e.get_image_base(), name) >>> 0;
 const api = apiTable.find(x => x.name === 'strcmp');
 assert.equal(api.convention, 'cdecl'); assert.equal(api.nargs, 2);
 assert.ok(thunk); assert.equal(e.guest_read32(thunk+4), api.id);
 const savedEsp = alloc(4), code = alloc(32);
 // push [esp+8] (b); push [esp+8] (a); mov eax,thunk; call eax;
 // mov [savedEsp],esp; add esp,8; ret. Record ESP before caller cleanup.
 const machine = [0xff,0x74,0x24,8, 0xff,0x74,0x24,8,
  0xb8,...u32(thunk),0xff,0xd0, 0x89,0x25,...u32(savedEsp),
  0x83,0xc4,8,0xc3];
 write(code, machine);
 const left = 0x30000000, right = 0x31000000, decoys = [];
 const pages = [];
 for (const [op, base] of [left,right].entries()) {
  for (let page=0; page<2; page++) {
   const guest = base+page*4096, decoy = 0x28000000+op*0x10000+page*0x2000;
   assert.equal(e.sc_commit(guest)>>>0, guest);
   assert.equal(e.sc_commit(decoy)>>>0, decoy);
   assert.equal(wa(decoy), wa(guest)+4096, 'physical neighbor is an unrelated guest page');
   bytes.fill(0x5b+op+page, wa(decoy), wa(decoy)+4096);
   decoys.push(decoy); pages.push(guest,decoy);
  }
  assert.notEqual(wa(base+4096), wa(base)+4096, 'adjacent guest pages have nonadjacent backing');
 }
 const directA = alloc(128), directB = alloc(128);
 let calls = 0;
 function call(a,b) {
  bytes.fill(0x6d, wa(stackBase), wa(stackBase)+256);
  [0,a,b].forEach((v,i) => e.guest_write32(stack+i*4,v));
  const before = Buffer.from(bytes.subarray(wa(stackBase),wa(stackBase)+256));
  const unchanged = [...pages, directA, directB, code].map(p =>
   [p, Buffer.from(bytes.subarray(wa(p),wa(p)+(pages.includes(p)?4096:p===code?machine.length:128)))]);
  const seed = [0x81234567,0x12345678,0x23456789,0x3456789a,stack,0x456789ab,0x56789abc,0x6789abcd];
  seed.forEach((v,i) => view.setUint32(regs+i*4,v,true));
  e.clear_yield(); e.set_eip(code);
  for(let i=0;i<32 && e.get_eip();i++) e.run(32);
  assert.equal(e.get_eip(),0,'x86 caller returned');
  assert.equal(e.get_esp(),stack+4,'caller cleaned arguments and RET popped outer return');
  assert.equal(e.guest_read32(savedEsp)>>>0,stack-8,'strcmp pops only its return address');
  for(const i of [1,2,3,5,6,7]) assert.equal(view.getUint32(regs+i*4,true),seed[i], 'register '+i);
  // PUSH/CALL may write exactly twelve bytes below the original stack.
  for(let i=0;i<256;i++) if(i<84 || i>=96)
   assert.equal(bytes[wa(stackBase)+i],before[i],'stack guard '+i);
  assert.equal(e.guest_read32(stack-12)>>>0,code+15,'actual CALL return address');
  assert.equal(e.guest_read32(stack-8)>>>0,a); assert.equal(e.guest_read32(stack-4)>>>0,b);
  for(const [p,data] of unchanged) assert.deepEqual(bytes.subarray(wa(p),wa(p)+data.length),new Uint8Array(data),'comparison preserves memory');
  calls++; return e.get_eax()|0;
 }
 function check(label,ap,bp,a,b) {
  write(ap,a); write(bp,b);
  let expected=0;
  for(let i=0;;i++) { const x=a[i],y=b[i]; if(x!==y){expected=x-y;break;} if(x===0)break; }
  const observed=call(ap,bp);
  console.log(JSON.stringify({case:label,left:ap,right:bp,expected,observed}));
  assert.equal(observed,expected,label);
 }
 check('direct contiguous baseline',directA,directB,[97,98,0],[97,98,0]);
 // Separate from the strncmp/game reproducer: both have NUL on page two.
 check('left crossing equal',left+4094,right+64,[65,66,67,0],[65,66,67,0]);
 const samples = [
  [[97,98,99,0],[97,98,99,0]],
  [[97,98,0],[97,98,120,0]],
  [[97,98,0xff,0],[97,98,0x7f,0]],
  [[97,98,0x80,0],[97,98,0xff,0]],
  [[97,0,255],[97,0,1]], [[0,255],[0,1]],
 ];
 for(const aCross of [false,true]) for(const bCross of [false,true])
  for(const offset of [1,2,3]) for(const [a,b] of samples)
   check(`cross=${aCross}/${bCross} offset=${offset}`,aCross?left+4096-offset:directA,
    bCross?right+4096-offset:directB,a,b);
 // Next guest pages are absent, and strict unmapped mode traps if touched.
 // Poisoned physical neighbors also catch accidental consecutive host reads.
 e.set_fault_unmapped(2);
 assert.throws(()=>e.guest_read8(left+8192), WebAssembly.RuntimeError,'strict guard is active');
 assert.throws(()=>e.guest_read8(right+8192), WebAssembly.RuntimeError,'both next pages are inaccessible');
 for(const [a,b] of [[[0],[0]],[[97,0],[97,0]],[[0xff],[0x7f]]]) {
  const offset=a.length;
  check('stop before inaccessible page',left+8192-offset,right+8192-offset,a,b);
 }
 console.log('PASS strcmp sparse-page contract, '+calls+' public x86 cdecl calls');
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
