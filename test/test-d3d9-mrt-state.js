'use strict';
const assert=require('node:assert/strict');
const {bootRenderHarness}=require('./render-helper');
(async()=>{
 const {exports:e}=await bootRenderHarness({fonts:'none',extraWat:`
 (func (export "mrt_cache_save") (param $a i32) (param $b i32) (param $c i32)
   (drop (call $d9g_m))
   (global.set $d9r_c1 (local.get $a)) (global.set $d9r_c2 (local.get $b)) (global.set $d9r_c3 (local.get $c))
   (call $d9g_state_save))
 (func (export "mrt_cache_restore") (param $index i32) (result i32)
   (global.set $d9r_c1 (i32.const -1)) (global.set $d9r_c2 (i32.const -1)) (global.set $d9r_c3 (i32.const -1))
   (call $d9g_state_load)
   (if (result i32) (i32.eqz (local.get $index)) (then (global.get $d9r_c1))
     (else (select (global.get $d9r_c2) (global.get $d9r_c3) (i32.eq (local.get $index) (i32.const 1))))))`});
 for(const colors of [[11,22,33],[0,7,0],[0,0,0]]){
  e.mrt_cache_save(...colors);
  assert.deepEqual([0,1,2].map(i=>e.mrt_cache_restore(i)),colors,'shared frontend state preserves secondary attachment cache');
 }
 console.log('PASS MRT target cache survives frontend state handoff');
})().catch(error=>{console.error(error);process.exitCode=1;});
