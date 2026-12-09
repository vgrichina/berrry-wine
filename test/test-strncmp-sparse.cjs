#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');

// Setup exports only. The comparison enters the public GetProcAddress thunk
// through x86 with the real cdecl stack, across separately backed guest pages.
const extraWat = String.raw`
 (func (export "test_regs") (result i32) (global.get $reg_base))
 (func (export "test_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
 (func (export "test_commit") (param i32) (result i32)
  (call $handle_VirtualAlloc (local.get 0) (i32.const 4096) (i32.const 12288)
   (i32.const 4) (i32.const 0) (i32.const 0))
  (i32.load (global.get $reg_base)))
`;

async function main() {
 const { exports: e, memory } = await bootRenderHarness({ extraWat, fonts: 'none' });
 const fixture = makeFixture();
 new Uint8Array(memory.buffer).set(fixture, e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
 const view = new DataView(memory.buffer), bytes = new Uint8Array(memory.buffer);
 const regs = e.test_regs() >>> 0, wa = p => e.guest_to_wasm(p) >>> 0;
 const stackBase = e.guest_alloc(256) >>> 0, stack = stackBase + 64;
 const text = s => {
  const data = Buffer.from(s+'\0'), p = e.guest_alloc(data.length) >>> 0;
  data.forEach((v,i)=>e.guest_write8(p+i,v)); return p;
 };
 view.setUint32(regs+16,stack,true);
 const thunk = e.test_resolve(e.get_image_base(),text('strncmp')) >>> 0;
 assert.equal(e.guest_read32(thunk+4),apiTable.find(x=>x.name==='strncmp').id);
 const left = 0x30000000, right = 0x31000000, decoys = [];
 for (const [op, base] of [left,right].entries()) {
  for (let page=0;page<2;page++) {
   const guest=base+page*4096, decoy=0x28000000+op*0x10000+page*0x2000;
   assert.equal(e.test_commit(guest)>>>0,guest);
   assert.equal(e.test_commit(decoy)>>>0,decoy);
   assert.equal(wa(decoy),wa(guest)+4096,'physical neighbor is an unrelated page');
   decoys.push(decoy);
  }
  assert.notEqual(wa(base+4096),wa(base)+4096,'guest adjacency is not host adjacency');
 }
 function call(a,b,n) {
  bytes.fill(0x6d,wa(stackBase),wa(stackBase)+256);
  [0,a,b,n].forEach((v,i)=>e.guest_write32(stack+i*4,v));
  const guard = Buffer.from(bytes.subarray(wa(stackBase),wa(stackBase)+256));
  const seed=[0x81234567,0x12345678,0x23456789,0x3456789a,stack,0x456789ab,0x56789abc,0x6789abcd];
  seed.forEach((v,i)=>view.setUint32(regs+i*4,v,true));
  e.clear_yield(); e.set_eip(thunk);
  for(let i=0;i<16&&e.get_eip();i++)e.run(32);
  assert.equal(e.get_eip(),0,'public x86 call returned');
  assert.equal(e.get_esp(),stack+4,'cdecl removes only the return address');
  for(const i of [1,2,3,5,6,7])assert.equal(view.getUint32(regs+i*4,true),seed[i]);
  assert.deepEqual(bytes.subarray(wa(stackBase),wa(stackBase)+256),new Uint8Array(guard));
  return e.get_eax()|0;
 }
 const write=(p,data)=>data.forEach((v,i)=>e.guest_write8(p+i,v));
 // The final 'e' is the first byte on the next guest page. Contiguous host
 // reads encounter the zeroed decoy instead, returning -101 for equal input.
 const name=Buffer.from('StandardTitleTextTemplate\0');
 write(left+4096-24,name); write(right+64,name);
 const observed=call(left+4096-24,right+64,0x7fffffff);
 console.log(JSON.stringify({case:'equal-page-crossing',left:left+4096-24,right:right+64,expected:0,observed}));
 assert.equal(observed,0,'equal strings compare equal across separately committed guest pages');
 assert.equal(call(right+64,left+4096-24,0x7fffffff),0,'either operand may cross');
 let cases=2;
 const oracle=(a,b,n)=>{for(let i=0;i<n;i++){const x=a[i]||0,y=b[i]||0;if(x!==y)return x-y;if(!x)return 0;}return 0;};
 const samples=[
  [[0x61,0x62,0x63,0], [0x61,0x62,0x63,0],8],
  [[0x61,0x62,0xff,0], [0x61,0x62,0x80,0],8],
  [[0x61,0x62,0x63,0], [0x61,0x62,0x78,0],2],
  [[0x61,0,0xff], [0x61,0,1],3],
 ];
 for(const aCross of [false,true])for(const bCross of [false,true])
  for(const offset of [1,2,3,24])for(const [a,b,n] of samples) {
   const ap=left+(aCross?4096-offset:64),bp=right+(bCross?4096-offset:64);
   write(ap,a);write(bp,b);
   assert.equal(call(ap,bp,n),oracle(a,b,n));cases++;
  }
 assert.equal(call(0,0xffffffff,0),0,'zero count reads neither operand');cases++;
 // Reads must not mutate unrelated physical neighbors.
 for(const d of decoys)assert.ok(bytes.subarray(wa(d),wa(d)+4096).every(x=>x===0));
 console.log('PASS strncmp sparse-page contract, '+cases+' public cdecl calls');
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
