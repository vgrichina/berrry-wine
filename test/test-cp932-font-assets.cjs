#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const {createRequire}=require('node:module'),root=path.resolve(__dirname,'..'),subs=require('../lib/font-substitutions');
const manifest=JSON.parse(fs.readFileSync(root+'/fonts/substitutions.json')),provenance=JSON.parse(fs.readFileSync(root+'/fonts/Droid-CP932-provenance.json'));
const mounts=subs.optionalFontMounts(manifest,{codePage:932,isAvailable:()=>false});
assert.equal(mounts.length,1);const b=fs.readFileSync(root+'/fonts/'+mounts[0].file);
assert.equal(b.length,provenance.subset.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),provenance.subset.sha256);
let checksum=0;for(let i=0;i<b.length;i+=4)checksum=(checksum+b.readUInt32BE(i))>>>0;assert.equal(checksum,0xb1b0afba,'valid sfnt checksum including adjustment');
assert.equal(subs.optionalFontMounts(manifest,{codePage:1252,isAvailable:()=>true}).length,0);
assert.equal(subs.optionalFontMounts(manifest,{codePage:949,isAvailable:()=>true}).length,0,'CP949 navigation support is not a Korean font claim');
assert.equal(subs.optionalFontMounts(manifest,{codePage:950,isAvailable:()=>false}).length,0,'missing optional Ming remains missing');
async function browser(fetchImpl,codePage){
 const context={console,URL,URLSearchParams,Uint8Array,AbortController,setTimeout,clearTimeout,fetch:fetchImpl,require:createRequire(root+'/host.js')};
 vm.runInNewContext(fs.readFileSync(root+'/host.js','utf8')+'\n;globalThis.WineAssembly=WineAssembly;',context,{filename:'host.js'});
 context.window={fontSubstitutions:subs};const wine=Object.create(context.WineAssembly.prototype);wine.ansiCodePage=codePage;const loaded=[];
 wine.loadFiles=async rows=>loaded.push(...rows);await wine.loadOptionalCodePageFonts(manifest);return loaded;
}
(async()=>{
 for(const fetchImpl of [async()=>({ok:false,status:404}),async()=>{throw Error('listing absent');},async()=>({ok:true,json:async()=>({files:{}})})]){
  const rows=await browser(fetchImpl,932);assert.equal(rows.length,1);assert.equal(rows[0].url,'fonts/'+mounts[0].file);assert.equal(rows[0].vfsPath,mounts[0].vfsPath);
 }
 assert.equal((await browser(async()=>{throw Error('Western launch must not fetch');},1252)).length,0);
 console.log('PASS pinned CP932 subset provenance/checksum, explicit locale mounts, browser 404/network/empty-listing and Western isolation');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
