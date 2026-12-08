'use strict';
// Full-byte oracle and adversarial mutations for the Node block scanner.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const B=require('../tools/perf-full-state-blocks.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function oracle(memory){const bytes=Buffer.from(memory.buffer),digests=Buffer.alloc(bytes.length/B.BLOCK*32);
 for(let bank=0;bank<bytes.length;bank+=B.BLOCK)Buffer.from(sha(bytes.subarray(bank,bank+B.BLOCK)),'hex').copy(digests,bank/B.BLOCK*32);
 return B.root(sha,digests,bytes.length);}
let checks=0;
for(const shared of [false,true]){
 const memory=new WebAssembly.Memory({initial:33,maximum:34,shared}),bytes=new Uint8Array(memory.buffer),r=B.createNode(memory);
 const verify=()=>{const copy=Buffer.from(bytes);assert.equal(r.crossHex(),oracle(memory));assert.equal(r.fullHex(),sha(bytes));assert.deepEqual(Buffer.from(bytes),copy);checks++;};
 verify();const original=r.coverageScan();r.crossHex();assert.deepEqual(r.coverageAfter(),original);checks++;
 // Every bank, including the final all-zero bank, and both sides of edges.
 for(let bank=0;bank<33;bank++)for(const offset of [0,15,16,65535]){
  const at=bank*65536+offset;bytes[at]=0x81;verify();assert.equal(original[bank][offset],0);bytes[at]=0;verify();
 }
 // An arbitrary synchronous host import writes and reverts. Neither its name
 // nor the previous unchanged answer is authority to reuse a root.
 const before=r.crossHex();bytes[bytes.length-1]=1;const during=r.crossHex();assert.notEqual(during,before);bytes[bytes.length-1]=0;assert.equal(r.crossHex(),before);checks++;
 // Coverage snapshots are immutable while newly dirty and later zero banks
 // must be rehashed. Multiple disjoint writes cannot hide behind an early hit.
 bytes[65535]=3;bytes[65536]=7;bytes[bytes.length-1]=11;
 const dirty=r.coverageScan();assert.equal(r.crossHex(),oracle(memory));assert.deepEqual(r.coverageAfter(),dirty);bytes.fill(0);verify();
 assert.equal(dirty[0][65535],3);assert.equal(dirty[1][0],7);assert.equal(dirty[32][65535],11);checks++;
 // A zero-page grow can replace/detach the buffer without changing length.
 memory.grow(0);const live=new Uint8Array(memory.buffer);live[live.length-1]=37;assert.equal(r.crossHex(),oracle(memory));assert.equal(r.fullHex(),sha(live));assert.equal(original[32][65535],0);checks++;
 memory.grow(1);assert.throws(()=>r.crossHex(),/memory size changed/);checks++;
}
console.log(JSON.stringify({checks,allBanksAndZeroBytes:true,arbitraryHostWrites:true,immutableCoverage:true}));
