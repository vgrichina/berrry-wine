'use strict';
// Evaluated from authenticated published bytes by perf-full-scan-pool.cjs.
// This helper has no guest callback and writes only completion/flag storage.
const {workerData,threadId}=require('node:worker_threads');
const {memBuf,shadowBuf,ctlBuf,index,lo,hi,banks,dirtySource}=workerData;
const ctl=new Int32Array(ctlBuf),BLOCK=65536;
try{
 if(!(memBuf instanceof SharedArrayBuffer)||!(shadowBuf instanceof SharedArrayBuffer)||
  memBuf.byteLength!==banks*BLOCK||shadowBuf.byteLength!==memBuf.byteLength||
  !Number.isInteger(lo)||!Number.isInteger(hi)||lo<0||hi<=lo||hi>banks||![0,1].includes(index))throw Error('worker layout');
 const mem=Buffer.from(memBuf),shadow=Buffer.from(shadowBuf);
 const module={exports:{}};new Function('module',dirtySource)(module);const visit=module.exports;
 Atomics.store(ctl,12+index,threadId);Atomics.store(ctl,4+index,1);Atomics.add(ctl,2,1);Atomics.notify(ctl,2);
 let generation=0;
 for(;;){
  const next=Atomics.load(ctl,0);
  if(Atomics.load(ctl,1))break;
  if(next===generation){Atomics.wait(ctl,0,generation,100);continue;}
  if(next!==generation+1||next<=0||memBuf.byteLength!==banks*BLOCK)throw Error('worker generation/size');
  generation=next;
  visit(mem,shadow,BLOCK,lo,hi,c=>{Atomics.store(ctl,16+c,1);});
  Atomics.store(ctl,10+index,hi-lo);
  Atomics.store(ctl,6+index,generation);
  Atomics.add(ctl,2,1);Atomics.notify(ctl,2);
 }
}catch(error){Atomics.store(ctl,8+index,1);Atomics.add(ctl,2,1);Atomics.notify(ctl,2);throw error;}
