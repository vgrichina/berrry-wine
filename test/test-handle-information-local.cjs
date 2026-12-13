'use strict';
// Public API calls against the standalone typed host owner. Snapshot observation
// is supplemental; no acceptance assertion reads or writes a private flag map.
const assert=require('node:assert/strict');
const {bootRenderHarness}=require('./render-helper');
const {createHostImports}=require('../lib/host-imports');
const codec=require('../lib/snapshot/codec');
const extraWat=`
 (func (export "hf_call") (param $op i32) (param $h i32) (param $a i32) (param $b i32) (result i32)
  (i32.store offset=16 (global.get $reg_base) (i32.const 0x074ff000))
  (if (i32.eq (local.get $op) (i32.const 0)) (then (call $handle_GetHandleInformation (local.get $h) (local.get $a) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
  (if (i32.eq (local.get $op) (i32.const 1)) (then (call $handle_SetHandleInformation (local.get $h) (local.get $a) (local.get $b) (i32.const 0) (i32.const 0) (i32.const 0))))
  (if (i32.eq (local.get $op) (i32.const 2)) (then (call $handle_CloseHandle (local.get $h) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
  (if (i32.eq (local.get $op) (i32.const 3)) (then (call $handle_CreateEventA (i32.const 0) (i32.const 1) (i32.const 1) (local.get $a) (i32.const 0) (i32.const 0))))
  (if (i32.eq (local.get $op) (i32.const 4)) (then (call $handle_OpenEventA (i32.const 0x1f0003) (local.get $b) (local.get $a) (i32.const 0) (i32.const 0) (i32.const 0))))
  (if (i32.eq (local.get $op) (i32.const 5)) (then (call $handle_SetEvent (local.get $h) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
  (i32.load (global.get $reg_base)))`;
(async()=>{
 let local;const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat,beforeInstantiate(ctx,h){delete ctx.closeSyncHandle;delete ctx.duplicateSyncHandle;local=createHostImports(ctx);for(const n of ['create_event','open_event','set_event','reset_event','wait_single','fs_close_handle','process_ctl'])h[n]=local.host[n];}});
 const wa=p=>e.guest_to_wasm(p)>>>0,view=new DataView(memory.buffer),name=0x00490000,out=0x00490100;new Uint8Array(memory.buffer).set(Buffer.from('5376-local-event\0'),wa(name));
 const k=(op,h=0,a=0,b=0)=>e.hf_call(op,h,a,b)>>>0;
 const flags=(h,v)=>{view.setUint32(wa(out-4),0xa5a5a5a5,true);view.setUint32(wa(out+4),0x5a5a5a5a,true);assert.equal(k(0,h,out),1);assert.equal(view.getUint32(wa(out),true),v);assert.equal(view.getUint32(wa(out-4),true),0xa5a5a5a5);assert.equal(view.getUint32(wa(out+4),true),0x5a5a5a5a);};
 const h=k(3,0,name);assert(h);flags(h,0);assert.equal(k(1,h,3,3),1);flags(h,3);
 const alias=k(4,0,name,1);assert(alias&&alias!==h);flags(alias,1);flags(h,3);
 const encoded=codec.encode(local.gdi.processReferences.save());
 assert.equal(k(1,h,3,0),1);assert.equal(k(2,alias),1);
 local.gdi.processReferences.restore(codec.decode(encoded.json,encoded.blobs));
 flags(h,3);flags(alias,1);assert.equal(k(2,h),0);assert.equal(k(5,h),1);assert.equal(k(2,alias),1);assert.equal(k(0,alias,out),0);flags(h,3);
 assert.equal(k(1,h,2,0),1);assert.equal(k(2,h),1);assert.equal(k(0,h,out),0);
 const next=k(3,0,name);assert(next&&next!==h);flags(next,0);assert.equal(k(0,h,out),0);assert.equal(k(2,next),1);
 console.log('PASS standalone public flags/independent named refs/protected usability/codec restore/retirement');
})().catch(e=>{console.error(e);process.exitCode=1;});
