'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createServiceClock}=require('../lib/batch-clock');
const {createHostImports}=require('../lib/host-imports');
const {ThreadManager}=require('../lib/thread-manager');
const regions=require('../lib/region-map.generated'),apis=require('../src/api_table.json');
const source=fs.readFileSync('test/run.js','utf8');
const module_=new WebAssembly.Module(fs.readFileSync('build/wine-assembly.wasm'));
async function check(asyncPath,signalled,messageWait=false) {
  const clock=createServiceClock(5000000);
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer,guestNowMs:()=>clock.getTicks()};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  let tm;imports.host.wait_single=(h,t)=>tm.waitSingle(h,t,1);
  clock.wrapImports(imports.host);
  const instance=clock.wrapInstance(new WebAssembly.Instance(module_,imports));
  const e=ctx.exports=instance.exports;
  tm=new ThreadManager(module_,memory,instance,()=>({host:{}}),{now:()=>clock.getTicks(),strictServiceTime:true});
  const thunk=0x7500000,stack=0x510000,ret=0x401000;
  e.init_thread(0,0x400000,0x400000,0x600000,thunk,thunk+8,1,0);
  e.set_current_thread_id(1);
  new DataView(memory.buffer).setUint32(regions.BASE.THUNK_BASE+4,apis.find(a=>a.name===(messageWait?'GetMessageA':'WaitForSingleObject')).id,true);
  const event=tm.createEvent(false,false);
  clock.advanceIdle(1);
  const args=messageWait?[ret,0x520000,0,0,0]:[ret,event,5000];
  args.forEach((v,i)=>e.guest_write32(stack+i*4,v));
  e.set_esp(stack);e.set_eip(thunk);e.run(100);
  assert.equal(e.get_yield_reason(),messageWait?7:1,'authored public wait parks');
  assert.equal(tm.checkMainYield(),true);
  const started=clock.getTicks(),charged=clock.retiredBlocks();
  const owner={kind:'local',call:(name,...args)=>e[name](...args),optionalCall:(name,...args)=>e[name]?.(...args),
    resumeMessageWait:()=>({resumed:!!e.resume_message_wait()})};
  const sandbox={instance,threadManager:tm,mainOwner:owner,mainSchedulerObserver:null,serviceClock:true,
    batchClock:clock,tickState:clock.state,REAL_TICK_SLEEPS:false};
  const begin=source.indexOf(asyncPath?'  const mainExecutionSuspended = async':'  const mainExecutionSuspendedSync =');
  const end=source.indexOf(asyncPath?'  // The batch loop\'s synchronous fast path.':'\n\n  const describeSchedule',begin);
  const body=source.slice(begin,end);
  vm.createContext(sandbox);
  vm.runInContext(body+'\nthis.park='+(asyncPath?'mainExecutionSuspended':'mainExecutionSuspendedSync')+';',sandbox);
  for(let n=0;n<3;n++) {
    assert.equal(await sandbox.park(),true,'CLI must not re-enter an already observed blocked wait');
    assert.equal(e.get_esp(),stack,'park keeps the exact stdcall frame');
    assert.equal(clock.retiredBlocks(),charged,'park executes no guest instructions');
  }
  if(messageWait) {
    assert.equal(tm.serviceIdleDelay(),1,'empty message wait permits next observable millisecond');
    assert.equal(e.post_message_q(0,0x8001,9,10),1);
    assert.equal(await sandbox.park(),false,'real posted message resumes GetMessage');
    assert.equal(e.get_eax(),1);assert.equal(e.guest_read32(0x520004),0x8001);
    assert.equal(e.get_esp(),stack+20,'message wait frame completes once');
    assert.equal(clock.retiredBlocks(),charged,'native resumption never executes a polling thunk');
    return;
  }
  assert.equal(tm.serviceIdleDelay(),5000,'original deadline available to idle scheduler');
  // A runnable sibling still gets its turn before idle time may advance.
  tm.threads.set(7,{tid:1,state:'active',suspendCount:0,instance:{exports:{get_yield_reason:()=>0}}});
  assert.equal(tm.serviceIdleDelay(),0,'runnable sibling prevents idle advance');
  tm.threads.delete(7);
  if(signalled) {
    tm.setEvent(event);
    assert.equal(await sandbox.park(),false,'real signal wins before the deadline');
    assert.equal(e.get_eax(),0);
    assert.equal(clock.getTicks(),started,'signalling does not spend the timeout');
    assert.equal(tm.waitSingle(event,0,1),0x102,'auto-reset grant consumed once');
  } else {
    // Execute the maintained no-work idle block, rather than forging a wait result.
    const at=source.indexOf('    // Advance only after every admitted sibling');
    const stop=source.indexOf('    // A queued press held',at);
    sandbox.serviceAtBatchStart=charged;sandbox.ctx={sharedAudio:{waveDoneQueue:[]}};
    vm.runInContext(source.slice(at,stop),sandbox);
    assert.equal(clock.getTicks(),started+5000,'idle advances exactly to the real timeout');
    assert.equal(await sandbox.park(),false);
    assert.equal(e.get_eax(),0x102,'public WAIT_TIMEOUT');
    assert.equal(clock.retiredBlocks(),charged,'idle never discards or manufactures work');
  }
  assert.equal(e.get_eip(),ret);assert.equal(e.get_esp(),stack+12,'real wait completion balances frame');
}
(async()=>{
  for(const a of [false,true])for(const s of [false,true])await check(a,s);
  for(const a of [false,true])await check(a,false,true);
  console.log('PASS CLI sync/async local finite wait: exact idle deadline, real signal, one grant, runnable sibling');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
