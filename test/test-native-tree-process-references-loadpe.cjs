'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/native-tree-process-references-pe.cjs');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
(async()=>{const module=await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));const {exports:e,memory}=await bootRenderHarness({fonts:'none',prebuiltModule:module});let count=0;
for(const family of ['parent','siblings','lineage'])for(const role of family==='parent'?['root','a']:['root','a','b'])for(const code of [0,37,259,0xfedcba98])for(const ancestorExit of [false,true]){const image=fixture({family,role,code,ancestorExit});new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));count++;}for(const options of [{family:'parent',pipe:true},{family:'parent',console:true},{family:'parent',isolation:true}])for(const role of ['root','a']){const image=fixture({...options,role});new Uint8Array(memory.buffer).set(image,e.get_staging());assert(checkLoadPeEntry(e.load_pe(image.length)));count++;}
const probe=fixture({role:'probe',probePid:0xfedcba98});new Uint8Array(memory.buffer).set(probe,e.get_staging());assert(checkLoadPeEntry(e.load_pe(probe.length)));count++;console.log('PASS checked native family PE entries '+count);})().catch(e=>{console.error(e);process.exitCode=1;});
