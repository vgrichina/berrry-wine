'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {MiniPe}=require('./helpers/mini-pe');
const {create}=require('./helpers/populous-cursor-writer-5924.cjs');
const {ThreadManager}=require('../lib/thread-manager');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {createHostImports}=require('../lib/host-imports');
const apiObserver=require('../tools/jig-owning-api-observer');
const apis=require('../src/api_table.json');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture({hold=false}={}){
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','WaitForSingleObject','CreateSemaphoreA','CreateEventA','CloseHandle','ExitProcess','Sleep'],
    'DINPUT.dll':['DirectInputCreateA']}}),words=a=>{const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeUInt32LE(v>>>0,i*4));return b;};
  const object=p.data('object',80),x=object+32,y=x+4,dx=x+8,dy=x+12;
  const state=p.data('state',80),root=state,mouse=state+4,event=state+8,sem=state+12,count=state+16,
    ready=state+20,wait=state+24,pre=state+28,done=state+36,tid=state+40,readStatus=state+44,motion=state+48,gate=state+52;
  const output=p.data('output',160),absolute=p.data('absolute',words([320,240]));
  const guid=p.data('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
  const objects=p.data('objects',words(Array.from({length:7},(_,i)=>[0,i<3?i*4:i+9,i<3?0xffff03:0xffff0c,0]).flat()));
  const format=p.data('format',words([24,16,2,16,7,objects])),property=p.data('property',words([20,16,0,0,32]));
  const m=a=>({at:a}),push=a=>a?.at?p.pushMem(a.at):p.push(a);
  const call=(name,args=[])=>{[...args].reverse().forEach(push);p.callImport(name);};
  const com=(slot,args=[],at=mouse)=>{[...args].reverse().forEach(push);p.pushMem(at);p.loadEax(at);p._b(0x8b,0x10,0xff,0x52,slot*4);};
  const store=(a,n)=>{p.movEax(n);p.storeEax(a);};
  p.label('entry');p.push(tid);p.push(0);p.push(object);p.pushLabel('worker');p.push(0);p.push(0);p.callImport('CreateThread');
  p.push(-1);p.pushEax();p.callImport('WaitForSingleObject');
  if(hold){p.label('hold');call('Sleep',[100]);p.jmp('hold');}else call('ExitProcess',[37]);
  p.label('worker');call('DirectInputCreateA',[0,0x500,root,0]);com(3,[guid,mouse,0],root);com(11,[format]);com(13,[0,10]);
  call('CreateEventA',[0,0,0,0]);p.storeEax(event);com(12,[m(event)]);com(6,[1,property]);com(7);
  call('CreateSemaphoreA',[0,1,1,0]);p.storeEax(sem);
  call('CreateEventA',[0,0,0,0]);p.storeEax(gate);
  store(x,320);store(y,240);store(object+56,0);store(object+60,0);store(object+64,639);store(object+68,479);
  p.call('readyHook');p.label('ready');call('WaitForSingleObject',[m(gate),-1]);p.movEax(10);p.storeEax(count);com(10,[16,output,count,0]);p.label('postRead');p.storeEax(readStatus);
  p.testEax();p.jnz('finished');p.loadEax(count);p.testEax();p.jz('finished');
  store(dx,0);store(dy,0);store(motion,0);p._b(0xbe);p._d(output);p._b(0x8b,0x0d);p._d(count);
  p.label('parse');p._b(0x8b,0x06);p.cmpEax(0);p.jz('axisX');p.cmpEax(4);p.jnz('next');
  p._b(0x8b,0x46,4,0x01,0x05);p._d(dy);store(motion,dx);p.jmp('next');
  p.label('axisX');p._b(0x8b,0x46,4,0x01,0x05);p._d(dx);store(motion,dx);
  p.label('next');p._b(0x83,0xc6,16);p.decEcx();p.jnz('parse');p.loadEax(motion);p.testEax();p.jz('finished');
  // The fixture does not use timestamps. Retire these ordinary guest scratch
  // fields itself so two real-clock runs have comparable architectural data.
  store(output+8,0);store(output+24,0);
  call('WaitForSingleObject',[m(sem),5]);p.label('postWait');p.storeEax(wait);p.testEax();p.jnz('finished');
  p._b(0xb9);p._d(object);p.push(dx);p.call('commit');p.loadEax(x);p.storeEax(pre);p.loadEax(y);p.storeEax(pre+4);
  p._b(0xb9);p._d(object);p.push(absolute);p.call('setter');
  p.label('finished');store(done,1);call('CloseHandle',[m(sem)]);call('CloseHandle',[m(event)]);call('CloseHandle',[m(gate)]);com(2);com(2,[],root);p.ret(4);
  p.label('readyHook');store(ready,1);p.ret();
  // Independently authored instruction shapes: stack temporaries, signed
  // additions, bounds checks, a clamping callee, then object stores.
  p.label('commit');p._b(0x83,0xec,8,0x56,0x57,0x8b,0x51,0x24,0x8d,0x71,0x20,0x8b,0x06,0x89,0x44,0x24,8,
    0x8b,0x44,0x24,0x14,0x89,0x54,0x24,12,0x8b,0x10,0x8b,0x78,4,0x01,0x54,0x24,8,0x01,0x7c,0x24,12,
    0x8d,0x44,0x24,8,0x50);p.call('clamp');p._b(0x8b,0x44,0x24,8,0x8b,0x4c,0x24,12,0x5f,0x89,0x06,0x89,0x4e,4,0x5e,0x83,0xc4,8);p.ret(4);
  p.label('setter');p._b(0x8b,0x44,0x24,4,0x56,0x8b,0xf1,0x50);p.call('clamp');p._b(0x33,0xc0,0x89,0x46,0x28,0x89,0x46,0x2c,0x5e);p.ret(4);
  p.label('clamp');p._b(0x56,0x57,0x8b,0x7c,0x24,12,0x8b,0xf1);
  for(const [offset,min,max] of [[0,56,64],[4,60,68]]){
    p._b(0x8b,0x47,offset,0x3b,0x46,min);p._b(0x0f,0x8d);p._rel('low'+offset);p._b(0x8b,0x46,min);
    p.label('low'+offset);p._b(0x3b,0x46,max,0x0f,0x8e);p._rel('high'+offset);p._b(0x8b,0x46,max);
    p.label('high'+offset);p._b(0x89,0x47,offset);
  }
  p._b(0x8b,0x0f,0x8b,0x47,4);p.label('clampX');p._b(0x89,0x4e,0x20);p.label('clampY');p._b(0x89,0x46,0x24,0x5f,0x5e);p.ret(4);
  const bytes=p.build('entry'),base=0x400000+bytes.readUInt32LE(0x68),pc=n=>base+p.labels.get(n)-p.labels.get('entry');
  return {bytes,object,x,y,dx,dy,state,count,ready,wait,pre,done,tid,readStatus,motion,output,event,gate,pc};
}
function controls(){
  let live=true,val=320,halt=0,wa=0,foreign=0;const regs={eip:102,esp:200,ebp:200,eax:336,ebx:0,ecx:0,edx:0,esi:500,edi:0};
  const e={get_current_thread_id:()=>2,get_watch_addr:()=>wa,set_instruction_watchpoint:a=>{wa=a;},set_watchpoint:a=>{wa=a;},
    get_last_run_halt:()=>halt,get_dbg_prev_eip:()=>100,guest_read8:()=>0x90,guest_read32:a=>a===500?val:0,get_callstack_depth:()=>0};
  for(const k in regs)e['get_'+k]=()=>regs[k];
  const manager={mainInstance:{exports:{...e,get_current_thread_id:()=>1}},threads:new Map([[1,{get state(){return live?'active':'exited';},instance:{exports:e}}]])};
  // Separate banks, including separate watch globals.
  manager.mainInstance.exports.get_watch_addr=()=>foreign;manager.mainInstance.exports.set_instruction_watchpoint=a=>{foreign=a;};manager.mainInstance.exports.set_watchpoint=a=>{foreign=a;};
  const off=create({manager});assert.equal(off.arm(e,500),false);assert.equal(wa,0);off.close();
  const o=create({enabled:true,manager,capacity:1,maxResumes:1});o.arm(e,500);halt=5;val=336;
  assert.equal(o.sample(e).old,320);assert.equal(o.sample(e),null);assert(o.resume());assert(!o.resume());assert.equal(o.snapshot().records.length,1);assert.equal(wa,0);
  assert.deepEqual(o.close(),o.close());
  const stale=create({enabled:true,manager});stale.arm(e,500);live=false;assert.equal(stale.sample(e),null);assert.deepEqual(stale.snapshot().errors,['stale owning instance']);stale.close();live=true;wa=0;
  const foreignWatch=create({enabled:true,manager});foreignWatch.arm(e,500);wa=700;foreignWatch.close();assert.equal(wa,700,'foreign watch survives');wa=0;
  const cap=create({enabled:true,manager,maxResumes:0});cap.arm(e,500);val=320;cap.sample(e);assert.throws(()=>cap.resume(),/resume cap/);cap.close();
  assert.throws(()=>create({capacity:3}),/capacity/);assert.throws(()=>create({maxResumes:5}),/resumes/);
  console.log('PASS default off, exact current-instance admission, stale cancellation, two-hit cap, resume cap, foreign watch retirement');
}
async function actual(wasm){
  const raw=fs.readFileSync(wasm),module=new WebAssembly.Module(raw),spec=fixture(),runs=[];
  for(const enabled of [false,true]){
    const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});let tm,watch,exit=null;const observers=[],counts={},banks=[];
    function imports(){const ctx={getMemory:()=>memory.buffer,onExit:c=>{exit=c;}};const imp=createHostImports(ctx);imp.host.memory=memory;let e,ordinal=null;
      Object.assign(imp.host,{create_thread:(...a)=>tm.createThread(...a),wait_single:(h,t,tid)=>tm.waitSingle(h,t,tid),
        create_semaphore:(...a)=>tm.createSemaphore(...a),create_event:(...a)=>tm.createEvent(...a),close_event:h=>tm.closeEvent(h),exit_thread:c=>tm.exitThread(c)});
      imp.host.log_i32=v=>{if((v>>>16)===0xc0de)ordinal=v&65535;};imp.host.log=(p,n)=>{const name=ordinal===null?Buffer.from(memory.buffer,p,n).toString():apis[ordinal]?.name;ordinal=null;if(name)counts[name]=(counts[name]||0)+1;};
      const obs=apiObserver({apis,names:apis.filter(a=>a.name.startsWith('IDirectInput')||a.name==='DirectInputCreateA'||a.name==='WaitForSingleObject').map(a=>a.name),host:imp.host,getExports:()=>e,
        getBuffer:()=>memory.buffer,g2w:a=>e.guest_to_wasm(a),onExit:r=>{
          if(r.name.endsWith('GetDeviceData')){assert(r.completed);assert.equal(r.exit.eax,0);assert.equal(e.guest_read32(spec.count),2);
            assert.deepEqual(Array.from({length:2},(_,i)=>[e.guest_read32(spec.output+i*16)>>>0,e.guest_read32(spec.output+i*16+4)>>>0]),[[0,16],[4,0xfffffff0]]);
            assert.equal(e.get_current_thread_id(),2);assert(watch);if(enabled)watch.arm(e,spec.x);
          }
        }});observers.push(obs);
      imp.__setInstance=i=>{e=i.exports;ctx.exports=e;banks.push(e);obs.bindBaseline();obs.arm();};return imp;
    }
    const mainImports=imports(),main=new WebAssembly.Instance(module,mainImports);mainImports.__setInstance(main);const e=main.exports;
    new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.init_dx_com_thunks();e.set_api_log(1);
    tm=new ThreadManager(module,memory,main,imports,{});tm._log=()=>{};watch=create({enabled,manager:tm});
    // Sample before the scheduler can advance another instance, using its
    // existing post-run callback. No new run-loop or production watch code.
    tm._profileThreadRun=row=>{const c=tm.threads.get(row.handle)?.instance?.exports;if(c){const hit=watch.sample(c);if(hit)assert(watch.resume());}};
    let injected=false;
    try{
      for(let n=0;n<2000&&exit===null;n++){
        if(e.get_yield_reason()===1)tm.checkMainYield();if(!e.get_yield_reason())e.run(1);
        await tm.spawnPending();for(const t of tm.threads.values())if(t.state==='active')t.instance.exports.set_api_log(1);
        if(!injected&&e.guest_read32(spec.ready)){
          const {Win98Renderer}=require('../lib/renderer'),{createCanvas}=require('../lib/canvas-compat');
          const renderer=new Win98Renderer(createCanvas(640,480));renderer.wasm=main;renderer.wasmMemory=memory;
          // This windowless PE has no pointer target. Use the same production
          // bounded DI FIFO producer that handleMouseMove uses, not a guest
          // buffer/state patch or a fabricated API result.
          assert(renderer._queueDirectInputMouseEvent(memory,5,16));assert(renderer._queueDirectInputMouseEvent(memory,6,-16));tm.setEvent(e.guest_read32(spec.gate));injected=true;
        }
        tm.runSlice(injected?1000:1);
      }
      assert.equal(exit,37,'bounded public process exit');assert(injected);assert.equal(e.guest_read32(spec.tid),2);
      assert.deepEqual([spec.wait,spec.readStatus,spec.pre,spec.pre+4,spec.x,spec.y,spec.done].map(a=>e.guest_read32(a)>>>0),[0,0,336,224,320,240,1]);
      const diagnostic=watch.close();assert.deepEqual(diagnostic.errors,[]);
      if(enabled){assert.equal(diagnostic.records.length,2);assert.equal(diagnostic.resumes,2);
        assert.deepEqual(diagnostic.records.map(r=>[r.old,r.value]),[[320,336],[336,320]]);
        for(const r of diagnostic.records){assert.equal(r.tid,2);assert.equal(r.instance,r.ownerInstance);assert.equal(r.previousInstruction,spec.pc('clampX'));
          assert.equal(r.registers.eip,spec.pc('clampY'));assert.deepEqual(r.instructionBytes.slice(0,3),[0x89,0x4e,0x20]);}
        assert.deepEqual(diagnostic.records.map(r=>r.y),[240,224]);
      }
      const retirement=observers.map(o=>o.close());assert(retirement.every(r=>!r.ambiguous&&r.errors.length===0));
      const regions=Object.values(require('../lib/region-map.generated').REGIONS).filter(r=>r.within===null);
      const memoryRegions=Object.fromEntries(regions.map(r=>[r.name,sha(new Uint8Array(memory.buffer,r.base,r.size))]));
      const debugRegions=new Set(['PAGE_INDEX_ARENA','PAGE_DIR_BASE','OP_INDEX_REGION','THREAD_CACHE_BASE']);
      const architecture={memoryRegions:Object.fromEntries(Object.entries(memoryRegions).filter(([k])=>!debugRegions.has(k))),banks:banks.map(b=>({registers:['eax','ebx','ecx','edx','esp','ebp','esi','edi','eip'].map(k=>b['get_'+k]()>>>0),
        globals:WebAssembly.Module.exports(module).filter(x=>x.kind==='global').map(x=>[x.name,String(b[x.name].value)]),apiCalls:b.get_api_calls()>>>0})),counts,exit};
      runs.push({enabled,architecture,memoryRegions,fullMemorySHA256:sha(new Uint8Array(memory.buffer)),diagnostic,api:retirement.map(r=>r.records)});
    }finally{watch.close();for(const o of observers)o.close();tm.closeNamedEventAuthority();}
  }
  const differentRegions=Object.keys(runs[0].memoryRegions).filter(k=>runs[0].memoryRegions[k]!==runs[1].memoryRegions[k]);
  assert.deepEqual(runs[0].architecture,runs[1].architecture,'all non-debug memory regions/registers/public globals/perAPI final-state equality after normal resumes');
  console.log(JSON.stringify({gate:'authored copied cooperative TID2 instruction watch',moduleSHA256:sha(raw),fixtureSHA256:sha(spec.bytes),differentRegions,runs}));
  console.log('PASS actual public DI count2, Wait5 success, independent parse/math/clamp+setter, exact two store PCs and ON/OFF final state');
}
module.exports={fixture};
if(require.main===module){controls();if(process.argv.includes('--real-wasm'))actual(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm').catch(e=>{console.error(e);process.exitCode=1;});}
