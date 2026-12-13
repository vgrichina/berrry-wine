'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/handle-information-pe.cjs');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{
 const module=await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module});
 const cases=['file','pipe','process','thread','event','mutex','semaphore'].flatMap(kind=>[false,true].map(extended=>({kind,extended}))).concat(['childprocess','primary'].flatMap(kind=>[false,true].map(child=>({kind,extended:true,child}))));
 for(const c of cases){const pe=fixture(c);new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));}
 const matrix=require('./helpers/handle-information-thread-matrix.cjs')();new Uint8Array(memory.buffer).set(matrix,e.get_staging());assert(checkLoadPeEntry(e.load_pe(matrix.length)));
 console.log('PASS nineteen checked authored handle-information PE entries');
})().catch(e=>{console.error(e);process.exitCode=1;});
