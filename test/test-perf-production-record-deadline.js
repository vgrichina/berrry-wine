'use strict';
// Exercise the real private production child/pipe join with authored children.
// Fake child signals and accelerated timers grant no runtime/game acceptance.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const vm=require('node:vm'),{EventEmitter}=require('node:events'),{PassThrough}=require('node:stream');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'production-record-deadline-'));
const file=path.resolve(__dirname,'../tools/perf-production-runner.cjs'),tools=path.dirname(file);
const source=fs.readFileSync(file,'utf8')+'\nmodule.exports.authoredRunRecording=runRecording;module.exports.authoredCloseRecording=closeRecording;';
async function scenario(mode){
 const events=[],child=new EventEmitter();child.pid=123;child.exitCode=null;child.signalCode=null;
 child.stdout=new PassThrough();child.stderr=new PassThrough();let ended=false;
 const finish=(code,signal)=>{if(ended)return;ended=true;child.exitCode=code;child.signalCode=signal;child.stdout.end('authored stdout EOF\n');child.stderr.end('authored stderr EOF\n');queueMicrotask(()=>child.emit('close',code,signal));};
 child.kill=signal=>{events.push(signal);if(signal==='SIGKILL'||mode==='cooperative')finish(null,signal);return true;};
 const mod={exports:{}},scope={module:mod,exports:mod.exports,__dirname:tools,__filename:file,Buffer,process,console,clearTimeout,setTimeout(fn,ms){return setTimeout(fn,ms===5000?5:ms);},require(n){if(n==='node:child_process')return {spawn(){if(mode==='normal')setTimeout(()=>finish(0,null),1);if(mode==='log-limit')setTimeout(()=>child.stdout.write(Buffer.alloc(2*1024*1024+1,65)),1);return child;}};return n.startsWith('.')?require(path.resolve(tools,n)):require(n);}};
 vm.runInNewContext(source,scope,{filename:file});
 const prefix=root+'/'+mode;let outcome,raceTimer;
 const running=mod.exports.authoredRunRecording('AUTHORED_UNUSED_RUNNER',[],prefix,mode==='normal'||mode==='log-limit'?10000:20).then(()=>null,e=>e);
 try{
  outcome=await Promise.race([running,new Promise(resolve=>{raceTimer=setTimeout(()=>resolve('missing-hard-close'),2000);})]);
  clearTimeout(raceTimer);
  assert.notEqual(outcome,'missing-hard-close','SIGTERM refusal must have a finite hard close');
  const receipt=JSON.parse(fs.readFileSync(prefix+'.closure.json'));
  assert(receipt.streams.every(r=>r.status==='fulfilled'&&r.value.eof&&r.value.finish&&r.value.fsync),'both real stream EOF/gzip finish/fsync required');
  if(mode==='normal'){assert.equal(outcome,null);assert.equal(receipt.code,0);assert.equal(receipt.overflow,false);assert.deepEqual(events,[]);}
  else{assert.match(outcome.message,/record child\/BOTH EOF/);assert.equal(receipt.overflow,true);assert.equal(receipt.failure,mode==='log-limit'?'log-limit':'deadline');assert.equal(receipt.signal,mode==='cooperative'?'SIGTERM':'SIGKILL');assert.deepEqual(events,mode==='cooperative'?['SIGTERM']:['SIGTERM','SIGKILL']);}
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(events,mode==='normal'?[]:mode==='cooperative'?['SIGTERM']:['SIGTERM','SIGKILL'],'no late kill after joined closure');
 }finally{clearTimeout(raceTimer);finish(null,'SIGKILL');await running;}
}
async function scanners(){
 const {compile}=require('../tools/watx.js'),{gexport}=require('../tools/wasm-replay/gexport.js'),Recorder=require('../tools/wasm-replay/record.js');
 const wasm=gexport(Buffer.from(compile('(import "host" "memory" (memory 16 16 shared)) (import "host" "write" (func $write)) (global $n (mut i32) (i32.const 0)) (func (export "step") (call $write) (global.set $n (i32.add (global.get $n) (i32.const 1))) (i32.store (i32.const 600000) (global.get $n)))',new Map(),{mode:'production'}).wasmBinary)).bytes;
 const mod={exports:{}},scope={module:mod,exports:mod.exports,__dirname:tools,__filename:file,Buffer,process,console,setTimeout,clearTimeout,require(n){return n.startsWith('.')?require(path.resolve(tools,n)):require(n);}};
 vm.runInNewContext(source,scope,{filename:file});const captures=[];
 for(const count of [0,4]){
  const dir=root+'/scanners-'+count;fs.mkdirSync(dir);const memory=new WebAssembly.Memory({initial:16,maximum:16,shared:true}),bytes=new Uint8Array(memory.buffer),log=dir+'/window.warp';
  const recorder=Recorder.create({file:log,memory,wasmBytes:wasm,maxPages:16,from:1,to:2,sync:'all',scanThreads:count,guest:null});
  try{
   const instance=recorder.instantiate(new WebAssembly.Module(wasm),{host:{memory,write(){for(const offset of [0,262144,524288,786432])bytes[offset]++;}}});
   recorder.mark(1,1);for(let n=0;n<3;n++)instance.exports.step();recorder.mark(1,2);
   await mod.exports.authoredCloseRecording(recorder,dir);const report=JSON.parse(fs.readFileSync(dir+'/recorder.json'));
   assert.equal(report.scannerRows.length,count);assert(report.scannerRows.every(r=>r.joined&&r.code===0));
   captures.push({bytes:fs.readFileSync(log),report});
  }finally{await recorder.close();}
 }
 assert(captures[0].bytes.equals(captures[1].bytes),'four real scanners must preserve EVERY WARP byte');
 for(const key of ['hash','exportCounts','importCounts'])assert.deepEqual(captures[0].report[key],captures[1].report[key]);
}
(async()=>{for(const mode of ['ignore-term','normal','cooperative','log-limit'])await scenario(mode);await scanners();console.log('PASS production record deadline: normal EOF, cooperative termination, ignored TERM/log-limit hard close, fsynced failure receipts and no late signals; actual four-scanner join and serial-identical WARP bytes; authored controls only');})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
