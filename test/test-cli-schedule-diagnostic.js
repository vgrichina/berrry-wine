'use strict';
const assert = require('node:assert/strict');
const {createScheduleDiagnostic} = require('../lib/cli-schedule-diagnostic');
const {createServiceClock} = require('../lib/batch-clock');
// Former eager implementation is an independent read/clock-order oracle.
function original(instance, threadManager) {
  const hex = v => '0x' + ((v >>> 0).toString(16));
  const stateOf = (e, thread) => {
    if (thread && thread.state !== 'active') return thread.state;
    if (thread && thread.suspendCount > 0) return 'susp';
    const yr = e.get_yield_reason ? (e.get_yield_reason() | 0) : 0;
    if (yr === 1) return `wait(${hex(e.get_wait_handle ? e.get_wait_handle() : 0)})`;
    if (yr === 2) return 'exited';
    if (yr === 7) return 'msgwait';
    if (yr === 8) return 'netwait';
    if (thread && thread.sleepUntil && Date.now() < thread.sleepUntil) return 'sleep';
    return 'run';
  };
  const parts = [];
  const sig = [];
  const mainState = stateOf(instance.exports, null);
  parts.push(`M:${mainState}@${hex(instance.exports.get_eip())}`);
  sig.push(`M:${mainState}`);
  if (threadManager && threadManager.threads) {
    for (const [, t] of threadManager.threads) {
      const e = t.instance ? t.instance.exports : null;
      if (!e) {
        // Worker-backed (--threads): the registers are in another OS thread, so
        // the state comes from what its last slice reported. Skipping these would
        // make a threaded hang look like a system with no threads in it.
        if (!t.link) continue;
        const yr = t.lastYield | 0;
        const st = t.state !== 'active' ? t.state
          : t.suspendCount > 0 ? 'susp'
          : yr === 1 ? 'wait'
          : yr === 2 ? 'exited'
          : yr === 7 ? 'msgwait'
          : yr === 8 ? 'netwait'
          : (t.sleepUntil && Date.now() < t.sleepUntil) ? 'sleep'
          : t.inFlight ? 'run' : 'idle';
        parts.push(`T${t.tid}:${st}@${hex(t.lastEip || 0)}`);
        sig.push(`T${t.tid}:${st}`);
        continue;
      }
      const st = stateOf(e, t);
      parts.push(`T${t.tid}:${st}@${hex(e.get_eip())}`);
      sig.push(`T${t.tid}:${st}`);
    }
  }
  return { text: parts.join('  '), sig: sig.join('|') };
}

const ex = (pc, yr = 0, handle = 0) => ({get_eip:()=>pc, get_yield_reason:()=>yr, get_wait_handle:()=>handle});
const inspect = createScheduleDiagnostic();
const main = {exports:ex(-1)}, threads = new Map(), tm = {threads};
assert.deepEqual(inspect(main,tm,false), {text:'M:run@0xffffffff',sig:'M:run',changed:true});
main.exports = ex(123);
assert.equal(inspect(main,tm,false),null,'PC alone must not emit');
assert.deepEqual(inspect(main,tm,true),{text:'M:run@0x7b',sig:'M:run',changed:false},'periodic line uses latest PC');
const t = {tid:4,state:'active',suspendCount:0,instance:{exports:ex(0x20,1,-1)}};
threads.set(4,t);
assert.deepEqual(inspect(main,tm,false),{text:'M:run@0x7b  T4:wait(0xffffffff)@0x20',sig:'M:run|T4:wait(0xffffffff)',changed:true});
t.instance.exports = ex(0x21,1,7);
assert.equal(inspect(main,tm,false).sig,'M:run|T4:wait(0x7)','handle change emits');
t.suspendCount = 1;
assert.equal(inspect(main,tm,false).sig,'M:run|T4:susp');
t.state = 'exited';
assert.equal(inspect(main,tm,false).sig,'M:run|T4:exited','state precedes suspend');
threads.clear(); assert.equal(inspect(main,tm,false).sig,'M:run','removal emits');
threads.set(4,{tid:4,link:{},state:'active',inFlight:false});
assert.equal(inspect(main,tm,false).sig,'M:run|T4:idle');
threads.get(4).inFlight=true;
assert.equal(inspect(main,tm,false).sig,'M:run|T4:run');
for (const [yr,state] of [[1,'wait'],[2,'exited'],[7,'msgwait'],[8,'netwait']]) {
  threads.get(4).lastYield=yr;
  assert.equal(inspect(main,tm,false).sig,'M:run|T4:'+state);
}
// Explicit sleep boundary oracle: a second Date.now during formatting would
// cross the deadline and incorrectly print run instead of the observed sleep.
const dateNow=Date.now;
try {
  let calls=0; Date.now=()=>{calls++;return calls===1?99:100;};
  const sleep=createScheduleDiagnostic();
  threads.clear();threads.set(1,{tid:1,state:'active',sleepUntil:100,instance:{exports:ex(9)}});
  assert.equal(sleep(main,tm,false).text,'M:run@0x7b  T1:sleep@0x9');
  assert.equal(calls,1);
  assert.equal(sleep(main,tm,false).sig,'M:run|T1:run');
  assert.equal(calls,2);
} finally {Date.now=dateNow;}
// Real clock facades + side-effectful live getters. Compare all reads, service
// observations, state changes and periodic emissions to the former CLI, while
// replacing exports, growing memory and adding/removing native/worker rows.
function scenario(optimized) {
  const clock=createServiceClock(5000), events=[], output=[];
  const memory=new WebAssembly.Memory({initial:1,maximum:2});
  let blocks=0, step=0, wall=99;
  const native={get_blocks_now:()=>{events.push(['blocks',blocks]);return blocks;},
    get_yield_reason:()=>{events.push(['yield',step,clock.getTicks()]);return step%9;},
    get_wait_handle:()=>{events.push(['handle',clock.getTicks()]);return new Uint32Array(memory.buffer)[0];},
    get_eip:()=>{events.push(['eip',step,clock.getTicks()]);blocks++;return step+0x100;},
    run:()=>{blocks+=1000;}};
  const main=clock.wrapInstance({exports:native});
  const nativeThread={tid:1,state:'active',sleepUntil:100,instance:main};
  const worker={tid:2,state:'active',link:{},lastYield:0,lastEip:50,sleepUntil:100,inFlight:true};
  const threads=new Map([[1,nativeThread],[2,worker],[3,{tid:3}]]);
  const inspect=createScheduleDiagnostic(); let sig=null;
  const saved=Date.now;
  Date.now=()=>{events.push(['now',wall]);return wall++;};
  try {
    for(step=0;step<24;step++) {
      main.exports.run();
      new Uint32Array(memory.buffer)[0]=step;
      if(step===3)memory.grow(1);
      if(step===5)main.exports.get_eip=()=>{events.push(['replacement',clock.getTicks()]);return -step;};
      if(step===8)nativeThread.suspendCount=1;
      if(step===10)nativeThread.state='exited';
      if(step===11)threads.delete(1);
      if(step===12)threads.set(1,{...nativeThread,state:'active',suspendCount:0});
      if(step===13)threads.get(1).instance={exports:ex(123,1,9)};
      worker.lastYield=step%9;worker.lastEip=step+50;worker.inFlight=!!(step%2);
      const periodic=step%3===0;
      if(optimized) {const row=inspect(main,{threads},periodic);if(row)output.push([step,row.text,row.sig,row.changed]);}
      else {const row=original(main,{threads});if(row.sig!==sig||periodic)output.push([step,row.text,row.sig,row.sig!==sig]);sig=row.sig;}
      events.push(['observed',String(clock.retiredBlocks()),clock.getTicks()]);
    }
  } finally {Date.now=saved;}
  return {events,output};
}
assert.deepEqual(scenario(true),scenario(false));
// Formatting is observable host work: an unprinted inspection must never
// convert a PC/handle to hex. Guest getters still run on every inspection.
let reads=0, formats=0;
const formatting=createScheduleDiagnostic(), live={exports:{get_yield_reason:()=>1,get_wait_handle:()=>7,get_eip:()=>{reads++;return 42;}}};
const toString=Number.prototype.toString;
try {
  Number.prototype.toString=function(radix){if(radix===16)formats++;return toString.call(this,radix);};
  formatting(live,null,false); assert.equal(formats,2);
  formats=0;for(let i=0;i<100;i++)assert.equal(formatting(live,null,false),null);
  assert.equal(formats,0); assert.equal(reads,101);
  formatting(live,null,true);assert.equal(formats,2);
} finally {Number.prototype.toString=toString;}
console.log('PASS exact text/signatures; transitions/periodic latest PC; native/worker/suspend/sleep/deadline; ordered live reads and real service clock; zero unprinted hex formatting');
// A custom guest clock may itself be observed by register getters. A skipped
// line must still make both calls; the exact trace is independently specified.
function customClockScenario(optimized) {
  const {createBatchClock}=require('../lib/batch-clock');
  const clock=createBatchClock(20),trace=[];
  const main={exports:{get_yield_reason:()=>{trace.push(['yield',clock.getTicks()]);return 0;},get_eip:()=>{trace.push(['eip',clock.getTicks()]);return 16;}}};
  const inspect=createScheduleDiagnostic();
  for(let batch=0;batch<3;batch++) {
    clock.state.batch=batch;clock.state.callsInBatch=0;
    if(optimized)inspect(main,null,false);else original(main,null);
    trace.push(['after',clock.getTicks()]);
  }
  return trace;
}
const expectedClock=[['yield',0],['eip',1],['after',2],['yield',20],['eip',21],['after',22],['yield',40],['eip',41],['after',42]];
assert.deepEqual(customClockScenario(true),expectedClock);
assert.deepEqual(customClockScenario(false),expectedClock);
// Replacing a thread ID without changing the map key must emit the new label.
const ids=createScheduleDiagnostic(),idThread={tid:1,link:{},state:'active',inFlight:true};
ids(main,{threads:new Map([[1,idThread]])},false);idThread.tid=2;
assert.equal(ids(main,{threads:new Map([[1,idThread]])},false).sig,'M:run|T2:run');
console.log('PASS explicit custom-clock/read-order oracle and live thread ID replacement');
