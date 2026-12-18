'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),z=require('node:zlib');
const S=require('../tools/wasm-replay/byte-spans.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const dict=crypto.randomBytes(256*1024),index=S.indexDictionary(dict);
const target=Buffer.concat([Buffer.from([0,255,1,128,255,255,255,127]),dict.subarray(300,12000),
 crypto.randomBytes(700),dict.subarray(8192,90000),Buffer.from([255,0,254])]);
const encoded=S.encode(target,index);
assert(S.decode(encoded.manifest,encoded.packed,dict).equals(target));
assert(encoded.manifest.spans.some(s=>s[1]!==null),'real shifted exact references');
assert(encoded.manifest.spans.some(s=>s[1]===null),'all unmatched opaque bytes retained');
assert(encoded.manifest.literals.bytes<target.length/10);
// Misalignment affects compression only: it can never remove target bytes.
for(const prefix of [1,2,3]){
 const b=Buffer.concat([Buffer.alloc(prefix,173),dict.subarray(300,9000)]),e=S.encode(b,index);
 assert(S.decode(e.manifest,e.packed,dict).equals(b));
}
const zero=Buffer.alloc(S.MAX_TARGET),zi=S.indexDictionary(zero),all=S.encode(zero,zi);
assert.equal(all.manifest.literals.bytes,0);assert(S.decode(all.manifest,all.packed,zero).equals(zero));
const small=S.encode(Buffer.from([0,1,255]),S.indexDictionary(Buffer.from([73])));
assert.equal(small.manifest.literals.bytes,3);assert(S.decode(small.manifest,small.packed,Buffer.from([73])).equals(Buffer.from([0,1,255])));
const negative=(change,re=/exact byte spans/)=>{const m=structuredClone(encoded.manifest);change(m);assert.throws(()=>S.decode(m,encoded.packed,dict),re);};
negative(m=>{m.schema=2;});negative(m=>{m.original.bytes=S.MAX_TARGET+1;});
negative(m=>{m.original.sha256='0'.repeat(64);});negative(m=>{m.dictionary.sha256='0'.repeat(64);});
negative(m=>{m.spans[0][0]=0;});negative(m=>{m.spans[0][0]=-1;});negative(m=>{m.spans[0][0]=1.5;});
negative(m=>{m.spans[0][0]=target.length+1;});negative(m=>{m.spans.push([1,null]);});
negative(m=>{m.spans=[];});negative(m=>{m.spans[0].push(3);});
for(const off of [-1,0.5,NaN,Number.MAX_SAFE_INTEGER])negative(m=>{m.spans.find(s=>s[1]!==null)[1]=off;});
negative(m=>{m.spans.find(s=>s[1]!==null)[1]=dict.length-1;});
negative(m=>{m.literals.bytes=target.length+1;});negative(m=>{m.literals.gzipSHA256='0'.repeat(64);});
assert.throws(()=>S.decode(encoded.manifest,encoded.packed.subarray(0,-1),dict),/packed literal identity/);
const unused=structuredClone(small.manifest),extra=Buffer.from([0,1,255,99]),gzip=z.gzipSync(extra,{level:9});
unused.literals={bytes:extra.length,sha256:sha(extra),gzipBytes:gzip.length,gzipSHA256:sha(gzip)};
// Enlarge original bound without accepting unconsumed literals.
unused.original.bytes=4;assert.throws(()=>S.decode(unused,gzip,Buffer.from([73])),/complete original identity/);
dict[17]^=1;assert.throws(()=>S.encode(target,index),/dictionary drift/);
assert.throws(()=>S.decode(encoded.manifest,encoded.packed,dict),/dictionary identity/);dict[17]^=1;
assert.throws(()=>S.encode(target,{...index}),/private dictionary index/);
assert.throws(()=>S.encode(Buffer.alloc(0),index),/target bound/);
assert.throws(()=>S.encode(Buffer.alloc(S.MAX_TARGET+1),index),/target bound/);
assert.throws(()=>S.indexDictionary(Buffer.alloc(0)),/dictionary bound/);
console.log('PASS exact opaque byte spans: shifted/aligned/unaligned/literal/zero/full-bound recovery; every unmatched byte retained; drift, corruption, bounds, shape, trailing and incomplete reconstruction refuse. Storage fixture only.');
