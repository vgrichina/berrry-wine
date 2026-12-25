'use strict';
// Small authored actual-reader/oracle checks. Operation counts, never timings.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const fs=require('node:fs'),vm=require('node:vm');
const B=require('../tools/perf-full-state-blocks.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const BLOCK=65536,PAGES=67,LENGTH=PAGES*BLOCK; // Includes a partial final group.
function oracle(raw){
  const domain=Buffer.from('full-state-blocks-sha256-v1\0'),meta=Buffer.alloc(12),hashes=[];
  meta.writeUInt32LE(raw.length,0);meta.writeUInt32LE(BLOCK,4);meta.writeUInt32LE(raw.length/BLOCK,8);
  for(let off=0;off<raw.length;off+=BLOCK)hashes.push(Buffer.from(sha(raw.subarray(off,off+BLOCK)),'hex'));
  return sha(Buffer.concat([domain,meta,...hashes]));
}
// Wrap the REAL native operations synchronously; do not replace their answers.
function operations(fn){
  const equals=Buffer.prototype.equals,compare=Buffer.prototype.compare,count={equals:0,compare:0};
  Buffer.prototype.equals=function(...args){count.equals++;return Reflect.apply(equals,this,args);};
  Buffer.prototype.compare=function(...args){count.compare++;return Reflect.apply(compare,this,args);};
  try{return {value:fn(),count};}finally{Buffer.prototype.equals=equals;Buffer.prototype.compare=compare;}
}
let cases=0;
for(const shared of [false,true])for(const flatCrossings of [false,true]){
  const memory=new WebAssembly.Memory({initial:PAGES,maximum:PAGES+1,shared});
  const raw=Buffer.from(memory.buffer),words=new Uint32Array(memory.buffer);
  const binding=B.bindNode(memory,'node-whole-shadow'),r=B.createNode(memory,{flatCrossings});
  assert.equal(B.readerIdentity(r),binding.authenticate());assert(Object.isFrozen(binding.metadata));
  assert.equal(binding.metadata.privateShadowBytes,LENGTH);
  assert.throws(()=>B.readerIdentity(JSON.parse(JSON.stringify(binding.metadata))),/actual Node reader/);
  let prior=null,priorHashes=null;
  const crossing=()=>flatCrossings?r.fullHex():r.crossHex();
  function verify(name,change){
    change();const expected=flatCrossings?sha(raw):oracle(raw),banks=r.coverageScan();
    assert.throws(()=>r.coverageAfter(),/did not consume/);
    const scans=r.statistics().scans;assert.equal(crossing(),expected,name);
    assert.equal(r.statistics().scans,scans,'parked scan consumed once');
    const after=r.coverageAfter();
    for(let i=0;i<PAGES;i++){
      assert.equal(after[i],banks[i]);assert(banks[i].equals(raw.subarray(i*BLOCK,(i+1)*BLOCK)),name);
      if(prior){assert.equal(sha(prior[i]),priorHashes[i],'prior immutable bytes');
        assert.equal(prior[i]===banks[i],priorHashes[i]===sha(banks[i]),'exact bank identity');}
    }
    prior=banks;priorHashes=banks.map(sha);cases++;
  }
  verify('all zeros',()=>{});
  verify('dense every byte',()=>raw.fill(0xa7));
  verify('dense unchanged',()=>{});
  verify('dense reversion including zeros',()=>raw.fill(0));
  verify('sparse group starts/ends and final partial group',()=>{
    for(const i of [0,15,16,31,32,63,64,66]){raw[i*BLOCK]=17;raw[(i+1)*BLOCK-1]=91;}
  });
  verify('raw unaligned aliases and final byte',()=>{raw.writeUInt32LE(0xfedcba98,17*BLOCK+3);raw[LENGTH-1]^=123;});
  verify('raw Uint32Array alias',()=>{words[65*BLOCK/4+9]=0x12345678;});
  verify('zero reversion',()=>raw.fill(0));
  verify('final byte only',()=>{raw[LENGTH-1]=73;});
  // Reusing the consumed parked scan would miss this unannounced raw write.
  const scans=r.statistics().scans;raw[BLOCK+7]=99;
  assert.equal(crossing(),flatCrossings?sha(raw):oracle(raw));
  assert.equal(r.statistics().scans,scans+1,'consumed/stale scan must not be reused');
  raw[BLOCK+7]=0;assert.equal(crossing(),flatCrossings?sha(raw):oracle(raw));
  // A coverage array is a snapshot, not an authority token for another reader.
  assert.throws(()=>B.createNode(memory),/already created/);
  memory.grow(0);Buffer.from(memory.buffer)[LENGTH-1]=0;
  assert.equal(crossing(),flatCrossings?sha(Buffer.from(memory.buffer)):oracle(Buffer.from(memory.buffer)));
  memory.grow(1);assert.throws(()=>crossing(),/size changed/);
  binding.close();assert.throws(()=>r.coverageScan(),/retired/);
}
const memory=new WebAssembly.Memory({initial:PAGES,maximum:PAGES,shared:true}),raw=Buffer.from(memory.buffer);
const grouped=B.createNode(memory,{backend:'node-whole-shadow'}),bank=B.createNode(memory,{backend:'node-bank'});
const counts=[];
function countCase(name,change,expectedGroups,expectedBanks){
  change();const expected=oracle(raw),g=operations(()=>grouped.crossHex()),b=operations(()=>bank.crossHex());
  assert.equal(g.value,expected);assert.equal(b.value,expected);
  assert.deepEqual(g.count,{equals:1+expectedBanks,compare:expectedGroups});
  assert.deepEqual(b.count,{equals:PAGES,compare:0});
  counts.push({name,grouped:g.count,bank:b.count});
}
countCase('whole equal',()=>{},0,0);
countCase('single full group changes',()=>{raw[17*BLOCK+3]=1;},5,16);
countCase('partial final group changes',()=>{raw[LENGTH-1]=1;},5,3);
countCase('dense changes',()=>raw.fill(0x5a),5,PAGES);
assert.equal(grouped.statistics().bankCopies,bank.statistics().bankCopies,'copy/hash only changed banks');
assert.equal(grouped.statistics().groupComparisons,15);
// Mutation controls: a clean-group shortcut omitting the final suffix and a
// reused parked scan MUST disagree with an independent complete-byte oracle.
const file=require.resolve('../tools/perf-full-state-blocks.cjs'),source=fs.readFileSync(file,'utf8');
function mutant(needle,replacement){
  assert.equal(source.split(needle).length,2);const module={exports:{}};
  vm.runInNewContext(source.replace(needle,replacement),
    {module,exports:module.exports,require,Buffer,WebAssembly,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView},
    {filename:file,timeout:5000});return module.exports;
}
const omitted=mutant('wholeView.compare(shadow,i*BLOCK,end*BLOCK,i*BLOCK,end*BLOCK)',
  'wholeView.compare(shadow,i*BLOCK,end*BLOCK-1,i*BLOCK,end*BLOCK-1)');
const last=new WebAssembly.Memory({initial:PAGES,maximum:PAGES,shared:true}),lastRaw=Buffer.from(last.buffer);
lastRaw[LENGTH-1]=91;
assert.notEqual(omitted.createNode(last,{backend:'node-whole-shadow'}).crossHex(),oracle(lastRaw),'omitted final byte detected');
const reused=mutant('if(!primed)scan();primed=false;return current;',
  'if(!primed)scan();return current;');
const staleMemory=new WebAssembly.Memory({initial:2,maximum:2,shared:true}),staleRaw=Buffer.from(staleMemory.buffer);
const stale=reused.createNode(staleMemory,{backend:'node-whole-shadow'});
stale.coverageScan();stale.crossHex();staleRaw[staleRaw.length-1]=3;
assert.notEqual(stale.crossHex(),oracle(staleRaw),'reused parked scan detected');
console.log(JSON.stringify({pass:true,cases,counts,negativeControls:2,bytes:LENGTH,cpu:null,gameGain:null}));
