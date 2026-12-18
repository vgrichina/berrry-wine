'use strict';
const fs=require('fs'),a=require('assert/strict'),wt=require('worker_threads');
const [mode,dir]=process.argv.slice(2),events=[],workers=[],NativeWorker=wt.Worker;
wt.Worker=new Proxy(NativeWorker,{construct(target,args){
 const id=workers.length,w=Reflect.construct(target,mode==='missing-scanner'&&id===0?['setInterval(()=>{},1000)',{eval:true}]:args);workers.push(w);
 events.push({event:'create',id});w.on('exit',code=>events.push({event:'exit',id,code}));
 const terminate=w.terminate;w.terminate=function(){events.push({event:'terminate-call',id});return terminate.call(this).then(code=>{events.push({event:'terminate-joined',id,code});return code;});};return w;
}});
const {compile}=require('../../tools/watx.js'),state=require('../../lib/snapshot/wasm-state.js');
const O=require('../../tools/wasm-replay/observe-state.cjs');
const base=compile('(import "host" "memory" (memory 4 4 shared)) (global $g (mut i32) (i32.const 0)) (func (export "run") (effects) (global.set $g (i32.const 9)))',new Map(),{mode:'production'}).wasmBinary;
const bytes=state.prepareModuleBytes(base),globals=O.globalExports(bytes),memory=new WebAssembly.Memory({initial:4,maximum:4,shared:true});
const r=require('../../tools/wasm-replay/record.js').create({file:dir+'/window.warp',memory,wasmBytes:bytes,from:1,to:3,sync:'all',scanThreads:4,scanTimeoutMs:500,joinTimeoutMs:100,guest:{}});
const instances=[],labels=[];let producerError,closeError;
O.boundaries(r,{from:1,to:3,save(label){labels.push(label);O.readRows(instances,globals);if(mode==='observer-'+label.toLowerCase())throw Error('injected observer '+label);}});
(async()=>{try{
 const instance=r.instantiate(new WebAssembly.Module(bytes),{host:{memory}});instances.push(instance.exports);
 r.mark(1,1);instance.exports.run();r.mark(1,2);
 if(mode==='cancel'){await new Promise(resolve=>{process.once('SIGTERM',()=>{events.push({event:'self-cancel'});resolve();});process.kill(process.pid,'SIGTERM');});throw Error('self-cancelled');}
 r.mark(1,3);
}catch(e){producerError=e.message;}finally{
 try{await r.close();}catch(e){closeError=e.message;}
 events.push({event:'owner-close-awaited'});
 const report=r.report();a.equal(workers.length,4);a.equal(events.filter(e=>e.event==='exit').length,4);a(report.scannerRows.every(e=>e.joined));
 const calls=events.filter(e=>e.event==='terminate-call'),joins=events.filter(e=>e.event==='terminate-joined');a.equal(calls.length,joins.length);
 for(const c of calls)a(joins.some(j=>j.id===c.id));
 a(events.filter(e=>e.event==='exit'||e.event==='terminate-joined').every(e=>events.indexOf(e)<events.length-1));
 if(mode.startsWith('observer-')){a.equal(producerError,'injected observer '+mode.slice(9).toUpperCase());a.equal(closeError,producerError);}
 else if(mode==='normal'){a(!producerError&&!closeError&&!report.error&&report.finalMark);a.deepEqual(labels,['START','MARK','END']);}
 else if(mode==='missing-scanner'){a(producerError||closeError);a(calls.length>0);}
 else a.equal(producerError,'self-cancelled');
 fs.writeFileSync(dir+'/proof.json',JSON.stringify({pass:true,mode,events,producerError,closeError,report,globals},null,2));
}})().catch(e=>{console.error(e);process.exitCode=1;});
