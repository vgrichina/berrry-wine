'use strict';
const assert=require('assert'),{bootRenderHarness}=require('./render-helper');
const names=['LoadLibraryA','GetProcAddress','XInputGetState','XInputSetState'];
const extraWat=`
 (func (export "xi_init") (global.set $image_base (i32.const 0x400000)) (global.set $last_error (i32.const 624)))
 (func (export "xi_error") (result i32) (global.get $last_error))
 (func (export "xi_alloc") (param $n i32) (result i32) (call $heap_alloc (local.get $n)))
`+names.map(name=>`
 (func (export "xi_${name}") (param $a i32) (param $b i32) (result i32)
  (local $sp i32) (local $result i32)
  (local.set $sp (i32.load offset=16 (global.get $reg_base)))
  (call $handle_${name} (local.get $a) (local.get $b) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
  (local.set $result (i32.load (global.get $reg_base)))
  (if (i32.ne (i32.load offset=16 (global.get $reg_base)) (i32.add (local.get $sp) (i32.const ${name==='LoadLibraryA'?8:12}))) (then (unreachable)))
  (i32.store offset=16 (global.get $reg_base) (local.get $sp))
  (local.get $result))
`).join('\n');
(async()=>{
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat});e.xi_init();
 const string=value=>{const bytes=Buffer.from(value+'\0'),p=e.xi_alloc(bytes.length)>>>0;new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,bytes.length).set(bytes);return p;};
 const module=e.xi_LoadLibraryA(string('xinput1_3.dll'),0)>>>0;assert.ok(module,'builtin DLL loads without a media file');
 for(const name of names.slice(2))assert.ok(e.xi_GetProcAddress(module,string(name))>>>0,name+' resolves to a callable thunk');
 const state=e.xi_alloc(32)>>>0,wa=e.guest_to_wasm(state)>>>0;new Uint8Array(memory.buffer,wa,32).fill(0xa5);
 const before=e.xi_error();
 for(const name of names.slice(2))for(let index=0;index<4;index++){
  assert.strictEqual(e['xi_'+name](index,state),1167,name+' no attached controller');
  assert.strictEqual(e.xi_error(),before,name+' preserves thread last error');
  assert.ok(new Uint8Array(memory.buffer,wa,32).every(x=>x===0xa5),name+' leaves failed-call output untouched');
 }
 console.log('PASS XInput DLL/exports, four disconnected slots, buffer and last-error preservation, stdcall frames');
})().catch(error=>{console.error(error);process.exitCode=1;});
