'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),B=require('../tools/perf-full-state-blocks.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');let checks=0;
for(const shared of [false,true]){
 // Each lane must also be the FIRST write into an otherwise zero bank.
 for(const off of [0,15,16,31,32,47,48,63,64,79,80,95,96,111,112,127,128,65535]){
  const z=new WebAssembly.Memory({initial:1,maximum:1,shared}),zex=new WebAssembly.Instance(new WebAssembly.Module(B.scanner(65536,shared,true)),{input:{memory:z}}).exports;
  assert.equal(zex.scan(),0);new Uint8Array(z.buffer)[off]=71;assert.equal(zex.scan(),1);
  assert.equal(new Uint32Array(zex.private.buffer,65536,1)[0],0);assert.deepEqual(Buffer.from(zex.private.buffer,0,65536),Buffer.from(z.buffer));
  new Uint8Array(z.buffer)[off]=0;assert.equal(zex.scan(),1);assert.equal(zex.scan(),0);checks++;
 }
 const m=new WebAssembly.Memory({initial:9,maximum:10,shared});
 const code=B.scanner(m.buffer.byteLength,shared,true);assert.ok(WebAssembly.validate(code),'multi-memory Node required');
 const ex=new WebAssembly.Instance(new WebAssembly.Module(code),{input:{memory:m}}).exports;
 const list=new Uint32Array(ex.private.buffer,m.buffer.byteLength,9);let shadow=Buffer.alloc(m.buffer.byteLength);
 const verify=()=>{const live=Buffer.from(m.buffer),prior=Buffer.from(live),expected=[];
  for(let bank=0;bank<9;bank++)if(!live.subarray(bank*65536,(bank+1)*65536).equals(shadow.subarray(bank*65536,(bank+1)*65536)))expected.push(bank*65536);
  const count=ex.scan();assert.deepEqual([...list.subarray(0,count)],expected);assert.deepEqual(Buffer.from(m.buffer),prior);
  assert.deepEqual(Buffer.from(ex.private.buffer,0,live.length),live);shadow=Buffer.from(live);checks++;
 };
 verify();
 // Each unrolled vector, both endpoints, and each bank, first on the proven
 // zero branch, then the shadow branch, including disjoint last-byte writes.
 for(let bank=0;bank<9;bank++){
  const b=new Uint8Array(m.buffer);
  for(const off of [0,15,16,31,32,47,48,63,64,79,80,95,96,111,112,127,128,65535]){
   b[bank*65536+off]=97;verify();b[bank*65536+off]=0;verify();
  }
 }
 const reader=B.createNode(m),b=new Uint8Array(m.buffer),empty=reader.crossHex(),held=reader.coverageScan();reader.crossHex();
 b[0]=1;b[b.length-1]=13;const dirty=reader.coverageScan();const during=reader.crossHex();assert.notEqual(during,empty);
 b[0]=0;b[b.length-1]=0;assert.equal(reader.crossHex(),empty);assert.equal(dirty[8][65535],13);assert.equal(held[8][65535],0);checks++;
 verify();const before=m.buffer;m.grow(0);assert.notEqual(m.buffer,before);const replacement=new Uint8Array(m.buffer);replacement[replacement.length-1]=41;
 verify();assert.notEqual(reader.crossHex(),empty);assert.equal(reader.fullHex(),sha(replacement));checks++;
 replacement[replacement.length-1]=0;verify();assert.equal(reader.crossHex(),empty);checks++;
 m.grow(1);assert.throws(()=>reader.coverageScan(),/memory size changed/);assert.throws(()=>reader.crossHex(),/memory size changed/);checks++;
}
console.log(JSON.stringify({checks,allUnrolledLanes:true,zeroAndShadowPaths:true,hostWriteRevert:true,growZeroReplacement:true,finalByte:true,guestUntouched:true}));
