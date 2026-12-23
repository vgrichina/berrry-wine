'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const B=require('../tools/perf-full-state-blocks.cjs'),P=require('../tools/perf-full-scan-pool.cjs');
const memory=()=>new WebAssembly.Memory({initial:4,maximum:5,shared:true});
(async()=>{
 for(const bad of [null,{},[],false,'parallel',2])assert.throws(()=>B.bindNode(memory(),bad),/unknown/);
 assert.throws(()=>B.bindNode(new WebAssembly.Memory({initial:4}),'node-parallel-full'),/shared/);
 for(const parts of [[[0,1],[2,4]],[[0,3],[2,4]],[[0,2],[2,3]],[[0,0],[0,4]],[[0,4]],[[0,2.1],[2.1,4]]])assert.throws(()=>P.validatePartitions(parts,4),/partition/);
 assert.throws(()=>P.create({buffer:new ArrayBuffer(262144)}),/actual shared/);
 assert.throws(()=>P.create(memory(),{threads:3}),/option/);
 const m=memory(),b=B.bindNode(m,'node-parallel-full');let r;
 try{assert.throws(()=>b.authenticate(),/one actual/);r=B.createNode(m);assert.equal(b.authenticate(),B.readerIdentity(r));assert.throws(()=>B.createNode(m),/already/);
  assert.throws(()=>B.readerIdentity(JSON.parse(JSON.stringify(b.metadata))),/actual/);r.coverageScan();r.crossHex();
 }finally{const pending=b.close();assert(pending instanceof Promise);await pending;await b.close();}
 assert(b.lifecycle().threads.every(t=>t.joined));assert.throws(()=>r.crossHex(),/retired/);
 // Mutate the worker bytes supplied by the actual source reader. The public
 // pool has no fixture/skip/failure switch and no serialized capability.
 const file=path.resolve(__dirname,'../tools/perf-full-scan-pool.cjs'),source=fs.readFileSync(file,'utf8');
 async function broken(transform,expected,workerFactory){const mod={exports:{}},real=fs.readFileSync;
  const fakeFS=Object.create(fs);fakeFS.readFileSync=(f,...args)=>String(f).endsWith('/perf-full-scan-worker.cjs')?transform(real(f,...args).toString()):real(f,...args);
  const req=n=>n==='node:fs'?fakeFS:n==='node:worker_threads'&&workerFactory?{Worker:workerFactory}:require(n);
  vm.runInNewContext(source,{module:mod,exports:mod.exports,require:req,__dirname:path.dirname(file),__filename:file,Buffer,WebAssembly,SharedArrayBuffer,Int32Array,Atomics,Date,Promise,setTimeout,clearTimeout,performance},{filename:file});
  const p=mod.exports.create(memory());let original;try{assert.throws(()=>{p.start();p.scan();},e=>{original=e;assert.match(e.message,expected);return true;});}finally{await p.close();}
  assert(p.lifecycle().retired);assert(p.lifecycle().threads.every(t=>t.joined));assert.throws(()=>p.scan(),e=>e===original);
 }
 await broken(s=>s.replace("const {workerData,threadId}=require('node:worker_threads');","throw Error('authored worker throw');"),/readiness|failed|timeout/);
 await broken(s=>"process.exit(3);\n"+s,/readiness|failed|timeout/);
 await broken(s=>s.replace('generation=next;','generation=next;process.exit(4);'),/scan|failed|timeout/);
 let launches=0;const actual=require('node:worker_threads').Worker;
 await broken(s=>s,/unavailable/,class extends actual{constructor(...args){if(++launches===2)throw Error('authored worker unavailable');super(...args);}});
 assert.equal(launches,2);
 await broken(s=>s.replace('Atomics.store(ctl,6+index,generation);','Atomics.store(ctl,6+index,generation-1);'),/generation|timeout/);
 await broken(s=>s.replace('Atomics.store(ctl,10+index,hi-lo);','Atomics.store(ctl,10+index,hi-lo-1);'),/completion|count/);
 await broken(s=>s.replace('for(;;){','for(;;){ Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5000);'),/timeout/);
 // A missing final partition and a wrong completion count refuse. A lying
 // final-bank omission must also fail the independent functional oracle.
 await broken(s=>s.replace('lo<0||hi<=lo||hi>banks','lo<0||hi<=lo||hi>=banks'),/failed|readiness|timeout/);
 const blockFile=path.resolve(__dirname,'../tools/perf-full-state-blocks.cjs');
 const actualSource=fs.readFileSync(blockFile,'utf8'),mod={exports:{}};
 const req=require('node:module').createRequire(blockFile);
 assert(actualSource.includes('for(const i of dirty){'));
 vm.runInNewContext(actualSource.replace('for(const i of dirty){','for(const i of dirty.filter(i=>i!==banks.length-1)){'),
  {module:mod,exports:mod.exports,require:req,__filename:blockFile,Buffer,WebAssembly,SharedArrayBuffer,ArrayBuffer,Uint8Array,Uint32Array,DataView},{filename:blockFile});
 const mm=memory(),bb=mod.exports.bindNode(mm,'node-parallel-full');
 try{new Uint8Array(mm.buffer)[mm.buffer.byteLength-1]=91;const rr=mod.exports.createNode(mm,{flatCrossings:true});
  assert.notEqual(rr.fullHex(),require('node:crypto').createHash('sha256').update(Buffer.from(mm.buffer)).digest('hex'),'final-bank omission is detected by independent oracle');
 }finally{await bb.close();}assert(bb.lifecycle().threads.every(t=>t.joined));
 // Actual shadow allocation failure occurs before any Worker can be launched.
 const alloc={exports:{}},FailShared=new Proxy(SharedArrayBuffer,{construct(target,args){if(args[0]===262144)throw Error('authored allocation failure');return new target(...args);}});
 vm.runInNewContext(source,{module:alloc,exports:alloc.exports,require,__dirname:path.dirname(file),__filename:file,Buffer,WebAssembly,SharedArrayBuffer:FailShared,Int32Array,Atomics,Date,Promise,setTimeout,clearTimeout,performance},{filename:file});
 assert.throws(()=>alloc.exports.create(memory()),/allocation failure/);
 console.log('PASS partitions, modes, shared memory, readiness/generation, failed worker and actual async exit joins');
})().catch(e=>{console.error(e);process.exitCode=1;});
