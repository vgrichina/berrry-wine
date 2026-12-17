'use strict';
const assert=require('node:assert/strict'), crypto=require('node:crypto'), vm=require('node:vm');
const {create}=require('../tools/perf-sha256-stream.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const text of ['', 'abc', 'a'.repeat(1000000)]) {
  const h=create();for(let i=0;i<text.length;i+=137)h.update(text.slice(i,i+137));
  assert.equal(h.hex(),sha(text));assert.equal(h.hex(),sha(text));
}
for(const length of [1,54,55,56,57,63,64,65,119,120,127,128,129,1048593]) {
  const b=crypto.randomBytes(length), h=create();let at=0, step=1;
  while(at<b.length){const end=Math.min(b.length,at+step);h.update(b.subarray(at,end));at=end;step=step*7%997+1;}
  assert.equal(h.hex(),sha(b),'chunked length '+length);
}
const prefix=crypto.randomBytes(73), h=create().update(prefix), left=h.copy(), right=h.copy();
const expected=h.hex();assert.equal(h.hex(),expected);
assert.equal(left.update('left').hex(),sha(Buffer.concat([prefix,Buffer.from('left')])));
assert.equal(right.update('right').hex(),sha(Buffer.concat([prefix,Buffer.from('right')])));
assert.equal(h.update('continued').hex(),sha(Buffer.concat([prefix,Buffer.from('continued')])));
const before=h.hex();
for(const bad of ['valid-prefix\u0080', new Uint16Array(2), [1,2], null, 3]) {
  assert.throws(()=>h.update(bad),TypeError);assert.equal(h.hex(),before,'rejection must not change state');
}
// Exercise the real high 32-bit bit-length carry with the actual byte stream.
// One fixed 64 KiB block, no injected state/length and no corpus-sized buffer.
const block=Buffer.alloc(65536);for(let i=0;i<block.length;i++)block[i]=(i*37+(i>>>8))&255;
const long=create(), native=crypto.createHash('sha256');
for(let i=0;i<8191;i++){long.update(block);native.update(block);}
long.update(block.subarray(0,65519));native.update(block.subarray(0,65519)); // 2^29 - 17 bytes
assert.equal(long.hex(),native.copy().digest('hex'),'before high bit-length carry');
const fork=long.copy(), nativeFork=native.copy();
for(const n of [9,16]){long.update(block.subarray(0,n));native.update(block.subarray(0,n));}
assert.equal(long.hex(),native.copy().digest('hex'),'after high bit-length carry');
assert.equal(long.update('continued').hex(),native.update('continued').copy().digest('hex'),'carry continuation');
assert.equal(fork.update('fork').hex(),nativeFork.update('fork').digest('hex'),'pre-carry copy continuation');
// Raw FP words include both zero signs, infinities and noncanonical NaN payloads;
// this transport hashes their original bytes without scalar conversion.
const raw=Buffer.alloc(32);[0,0x80000000,0x7f800000,0xff800000,0x7fc00001,0x7fa00002,0xffffffff,0x12345678].forEach((v,i)=>raw.writeUInt32LE(v,i*4));
assert.equal(create().update('raw-fp-v1').update(raw).hex(),crypto.createHash('sha256').update('raw-fp-v1').update(raw).digest('hex'));
// The identical implementation runs without Node globals in native shells.
const sandbox={};vm.createContext(sandbox);
const result=vm.runInContext('('+create.toString()+')().update(new Uint8Array([0,128,255,1])).update("ascii").hex()',sandbox);
assert.equal(result,sha(Buffer.concat([Buffer.from([0,128,255,1]),Buffer.from('ascii')])));
console.log('PASS incremental exact SHA-256, chunk/copy/rejection/native-source controls');
