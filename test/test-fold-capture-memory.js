'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {hashMemory}=require('../tools/fold-capture-endpoints.cjs');
const PAGE=4096,sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function memm(pages,rows=[]){
 const bitmap=Buffer.alloc(Math.ceil(pages/8)),head=Buffer.alloc(8);
 head.writeUInt32LE(pages);head.writeUInt32LE(rows.length,4);
 for(const [page]of rows)bitmap[page>>3]|=1<<(page&7);
 return Buffer.concat([head,bitmap,...rows.map(([,bytes])=>bytes)]);
}
// Independent expanded fixture covers leading, internal and trailing zeros,
// bitmap-byte transitions, high-address changes and actual stored zero pages.
const expanded=Buffer.alloc(17*PAGE),a=Buffer.alloc(PAGE,0xa5),b=Buffer.alloc(PAGE,0x71);
a.copy(expanded,PAGE);b.copy(expanded,15*PAGE);
const sparse=memm(17,[[1,a],[8,Buffer.alloc(PAGE)],[15,b]]),before=Buffer.from(sparse);
assert.equal(hashMemory(sparse).sha256,sha(expanded));assert(sparse.equals(before));
assert.equal(hashMemory(memm(17,[[1,a],[15,b]])).sha256,sha(expanded));
const changed=Buffer.from(sparse);changed[changed.length-1]^=1;
assert.notEqual(hashMemory(changed).sha256,sha(expanded));
// Full-size logical memory needs only its bitmap plus one reusable zero page.
const full=memm(131072),expected=crypto.createHash('sha256'),zero=Buffer.alloc(65536);
for(let i=0;i<8192;i++)expected.update(zero);
const report=hashMemory(full);assert.equal(report.sha256,expected.digest('hex'));
assert.equal(report.bytes,536870912);assert.equal(report.pages,131072);
assert.equal(report.allLogicalBytesIncludingUnlistedZeroPagesHashed,true);
assert.equal(report.noRangeMasks,true);assert.equal(report.noFullSizeDuplicateAllocation,true);
// Reject every framing ambiguity before hashing logical memory.
for(const bad of [Buffer.alloc(0),Buffer.alloc(7),memm(0),memm(131073),
 sparse.subarray(0,sparse.length-1),Buffer.concat([sparse,Buffer.from([0])])])assert.throws(()=>hashMemory(bad));
const count=Buffer.from(sparse);count.writeUInt32LE(18,4);assert.throws(()=>hashMemory(count),/stored page count/);
const population=Buffer.from(sparse);population[8]^=1;assert.throws(()=>hashMemory(population),/population/);
const padding=memm(9);padding[9]=128;assert.throws(()=>hashMemory(padding),/padding/);
assert.throws(()=>hashMemory(new Uint8Array(sparse)),/header/);
console.log('PASS maintained full logical MEMM hash: sparse/dense equality, full512 zeros, corruption and framing');
