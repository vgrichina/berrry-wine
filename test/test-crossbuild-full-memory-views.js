'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {fullMemoryObserver}=require('../tools/perf-crossbuild-qualify.cjs');
// Exercise both 16-block group boundaries and a final one-block tail.
const blockBytes=65536,blocks=33,sha=b=>crypto.createHash('sha256').update(b).digest();
function eager(memory){const b=Buffer.from(memory),out=[];for(let i=0;i<blocks;i++)out.push(sha(b.subarray(i*blockBytes,(i+1)*blockBytes)));return Buffer.concat(out);}
for(const shared of [false,true]){
 const memory=new WebAssembly.Memory({initial:blocks,maximum:blocks,shared}),observe=fullMemoryObserver();
 const check=()=>assert(Buffer.from(observe(memory.buffer)).equals(eager(memory.buffer)),'identical full ordered block digest after every crossing');
 check();check();
 for(let i=0;i<blocks;i++){
  const b=Buffer.from(memory.buffer);b[i*blockBytes]=i+1;b[(i+1)*blockBytes-1]=255-i;check();
 }
 // Changes in already-cached views, including the very last guest byte.
 for(const i of [0,15,16,31,32])Buffer.from(memory.buffer)[i*blockBytes+17]=73;check();
 for(let i=blocks-1;i>=0;i--){Buffer.from(memory.buffer).fill(0,i*blockBytes,(i+1)*blockBytes);check();}
 memory.grow(0);check();Buffer.from(memory.buffer)[blocks*blockBytes-1]=99;check();
 // The same layout in another buffer must rebind the guest views.
 const another=new ArrayBuffer(blocks*blockBytes);Buffer.from(memory.buffer).copy(Buffer.from(another));
 assert(Buffer.from(observe(another)).equals(eager(another)));
 Buffer.from(another)[0]=147;assert(Buffer.from(observe(another)).equals(eager(another)));
 Buffer.from(memory.buffer).fill(238);assert(Buffer.from(observe(another)).equals(eager(another)),'old buffer is no longer observed');
 assert.throws(()=>observe(new ArrayBuffer((blocks+1)*blockBytes)),/layout changed/);
 assert.throws(()=>observe(new ArrayBuffer(blockBytes-1)),/memory layout/);
}
const tiers=require('../tools/test-tiers.js');assert(tiers.discoverTests().includes('test/test-crossbuild-full-memory-views.js'));assert.equal(tiers.classifyTest('test/test-crossbuild-full-memory-views.js'),'unit');
console.log('PASS all bytes/eager ordered SHA after every block mutation, cached-view writes, zeros, buffer replacement and memory.grow(0); unchanged layout refusals and unit discovery');
