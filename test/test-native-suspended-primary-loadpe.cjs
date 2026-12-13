'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/native-suspended-primary-pe.cjs');
const {bootRenderHarness}=require('./render-helper'),{checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{
  const module=await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module});let count=0;
  for(const options of [{},{wide:true},{code:259},{code:0xfedcba98},{sibling:true},{pipe:true},{flags:0},{checkpoint:'pre'},{checkpoint:'live'},{checkpoint:'exited',sibling:true},{early:true},{exitThread:true},{dll:true}])
    for(const child of [false,true]) {
      const image=fixture({...options,child});new Uint8Array(memory.buffer).set(image,e.get_staging());
      assert(checkLoadPeEntry(e.load_pe(image.length)));count++;
    }
  console.log('PASS native primary checked LoadPE entries',count);
})().catch(error=>{console.error(error);process.exitCode=1;});
