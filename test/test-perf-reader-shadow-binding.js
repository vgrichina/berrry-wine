'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const B=require('../tools/perf-full-state-blocks.cjs');
for(const backend of B.BACKENDS){
  const m=new WebAssembly.Memory({initial:2,maximum:3,shared:true});
  const binding=B.bindNode(m,backend);
  assert(Object.isFrozen(binding)&&Object.isFrozen(binding.metadata));
  assert.throws(()=>binding.authenticate(),/one actual bound reader/);
  assert.throws(()=>B.bindNode(m,backend),/already bound/);
  assert.throws(()=>B.createNode(m,{backend:'invalid'}),/drift/);
  const r=B.createNode(m,{flatCrossings:true});
  assert.equal(B.readerIdentity(r),binding.authenticate());
  assert.equal(binding.metadata.mode,backend==='auto'?'simd':backend);
  assert.throws(()=>{binding.metadata.mode='forged';},TypeError);
  assert.throws(()=>B.readerIdentity(JSON.parse(JSON.stringify(r))),/actual Node reader/);
  assert.throws(()=>B.createNode(m),/already created/);
  r.coverageScan();r.fullHex();r.coverageAfter();
  m.grow(0);new Uint8Array(m.buffer)[131071]=99;r.fullHex();
  m.grow(1);assert.throws(()=>binding.authenticate(),/size changed/);
  assert.throws(()=>r.coverageScan(),/size changed/);
  binding.close();binding.close();assert.equal(binding.statistics().active,false);
  for(const name of ['coverageScan','coverageAfter','fullHex'])assert.throws(()=>r[name](),/retired/);
  assert.throws(()=>B.createNode(m),/retired/);
  assert.throws(()=>binding.authenticate(),/retired/);
}
assert.throws(()=>B.createNode(new WebAssembly.Memory({initial:1}),{backend:'bogus'}),/unknown Node/);
assert.throws(()=>B.bindNode({buffer:new ArrayBuffer(65536)},'node-whole-shadow'),/actual memory/);
// A real helper-instantiation failure must not authenticate a reader.
const broken=new WebAssembly.Memory({initial:1}),failure=B.bindNode(broken,'simd');
assert.throws(()=>B.createNode(broken),WebAssembly.LinkError);
assert.throws(()=>failure.authenticate(),/one actual bound reader/);failure.close();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'perf-reader-shadow-binding-'));
try{
  const file=path.join(dir,'config.json');
  for(const originalReaderBackend of ['forged',null,false,{},[]]){
    fs.writeFileSync(file,JSON.stringify({originalReaderBackend}));
    assert.throws(()=>require('../tools/perf-production-runner.cjs').configure(['--perf-original='+file]),/unknown Node/);
  }
}finally{fs.rmSync(dir,{recursive:true});}
// Allocation failure cannot publish an authenticated reader.
const vm=require('node:vm'),sourceFile=path.resolve(__dirname,'../tools/perf-full-state-blocks.cjs');
const source=fs.readFileSync(sourceFile,'utf8'),mod={exports:{}};
const failingBuffer=new Proxy(Buffer,{get(target,key){if(key==='alloc')return n=>{if(n===262144)throw Error('authored shadow allocation failure');return Buffer.alloc(n);};return Reflect.get(target,key);}});
vm.runInNewContext(source,{module:mod,exports:mod.exports,require,Buffer:failingBuffer,WebAssembly,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView,__filename:sourceFile},{filename:sourceFile,timeout:5000});
const fm=new WebAssembly.Memory({initial:4,maximum:4,shared:true}),fb=mod.exports.bindNode(fm,'node-whole-shadow');
assert.throws(()=>mod.exports.createNode(fm),/authored shadow allocation failure/);
assert.throws(()=>fb.authenticate(),/one actual bound reader/);fb.close();
console.log('PASS actual immutable reader binding, tamper, refusal, growth and retirement');
