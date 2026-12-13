'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/tree-process-references-pe.cjs');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{
 const module=await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module});let count=0;
 for(const family of ['parent','siblings','lineage'])for(const role of family==='parent'?['root','a']:['root','a','b'])for(const code of [0,37,259,0xfedcba98])for(const exitThread of [true,false]){
  const pe=fixture({family,role,code,exitThread});new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));count++;
 }
 for(const options of [...[0,37,259,0xfedcba98].flatMap(code=>['root','a','b'].map(role=>({family:'lineage',ancestorExit:true,code,role}))),...['root','a'].map(role=>({family:'parent',isolation:true,role})),{role:'probe',probePid:1000},{role:'probe',probePid:0xfedcb123}]){
  const pe=fixture(options);new Uint8Array(memory.buffer).set(pe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(pe.length)));count++;
 }
 console.log('PASS checked tree process-reference PE entries',count);
})().catch(e=>{console.error(e);process.exitCode=1;});
