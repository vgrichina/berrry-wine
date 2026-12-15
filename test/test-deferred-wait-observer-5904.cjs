'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {create}=require('./helpers/deferred-wait-observer-5904.cjs');
const {ThreadManager}=require('../lib/thread-manager');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {MiniPe}=require('./helpers/mini-pe');
const diProbe=require('./helpers/populous-motion-returns-5896.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const waitId=require('../src/api_table.json').find(a=>a.name==='WaitForSingleObject').id;

function controls(){
  const buffer=new ArrayBuffer(8192),dv=new DataView(buffer);
  function bank(tid){const r={tid,esp:1024,eip:0x1000,eax:0,yield:0,calls:0};
    const e={guest_to_wasm:a=>a,get_image_base:()=>0,get_api_calls:()=>r.calls,
      get_current_thread_id:()=>r.tid,get_wait_handle:()=>44,get_wait_timeout:()=>5,get_wait_stack_bytes:()=>12,
      clear_yield:()=>{r.yield=0;}};
    for(const k of ['esp','eip','eax']){e['get_'+k]=()=>r[k];e['set_'+k]=v=>{r[k]=v;};}
    e.get_yield_reason=()=>r.yield;
    const host={log(){},log_i32(){},log_api_exit(){}};return {r,e,host,original:{...host}};
  }
  const a=bank(1),manager={memory:{buffer},mainInstance:{exports:a.e},threads:new Map(),
    _readWaitReturnAddress:e=>dv.getUint32(e.get_esp(),true),_completeWait:ThreadManager.prototype._completeWait};
  const original=manager._completeWait;
  const off=create({manager});off.attach();off.close();assert.equal(manager._completeWait,original);assert.deepEqual(a.host,a.original);
  const o=create({enabled:true,manager,capacity:8});
  const attach=b=>o.attach({host:b.host,getExports:()=>b.e,getBuffer:()=>buffer});attach(a);
  function entry(b,park=true){Object.assign(b.r,{esp:1024,eip:0x1000,eax:0,yield:0});
    [0x1234,44,5].forEach((v,i)=>dv.setUint32(1024+i*4,v,true));b.r.calls++;
    b.host.log_i32(0xc0de0000|waitId);Buffer.from('<ord>').copy(Buffer.from(buffer),256);b.host.log(256,5);
    if(park)b.r.yield=1;else b.r.esp+=12;b.host.log_api_exit();}
  entry(a);assert.equal(o.snapshot().records[0].state,'PENDING');assert.equal(o.snapshot().records[0].final,null);
  a.r.tid=7;manager._completeWait(a.e,258,12);assert.equal(o.snapshot().records[0].final,null,'wrong public TID cannot finalize');
  a.r.tid=1;Object.assign(a.r,{esp:1024,yield:1});
  dv.setUint32(1032,6,true);manager._completeWait(a.e,258,12);assert.equal(o.snapshot().records[0].final,null,'changed frame rejected');
  dv.setUint32(1032,5,true);Object.assign(a.r,{esp:1024,yield:1});manager._completeWait(a.e,258,12);
  assert.equal(o.snapshot().records[0].final.value,258);assert.equal(o.snapshot().records[0].final.poppedESP,1036);
  manager._completeWait(a.e,258,12);assert.equal(o.snapshot().records.filter(r=>r.final).length,1,'duplicate completion cannot duplicate FINAL');
  const b=bank(2);manager.threads.set(99,{tid:1,state:'active',instance:{exports:b.e}});const idB=attach(b);entry(b);
  const c=bank(2);manager.threads.set(99,{tid:1,state:'active',instance:{exports:c.e}});const idC=attach(c);
  manager._completeWait(b.e,258,12);assert.equal(o.snapshot().records[1].final,null,'stale same-TID instance rejected');
  entry(c);manager._completeWait(c.e,0,12);const restored=o.snapshot().records.at(-1);
  assert.equal(restored.tid,2);assert.equal(restored.instance,idC);assert.notEqual(idB,idC);assert.equal(restored.final.value,0);
  const unknown=bank(2);manager._completeWait(unknown.e,0,12);assert.equal(o.snapshot().records.length,3,'unknown callback cannot create identity');
  const closed=o.close();assert.equal(manager._completeWait,original);assert.deepEqual(o.close(),closed);
  assert.deepEqual(a.host,a.original);assert.deepEqual(b.host,b.original);assert.deepEqual(c.host,c.original);
  const before=JSON.stringify(o.snapshot());manager._completeWait(a.e,0,12);assert.equal(JSON.stringify(o.snapshot()),before);
  const cap=create({enabled:true,manager,capacity:1});cap.attach({host:a.host,getExports:()=>a.e,getBuffer:()=>buffer});
  entry(a,false);entry(a,false);assert.equal(cap.snapshot().records.length,1);assert.equal(cap.snapshot().suppressed,1);cap.close();
  const cancellation=create({enabled:true,manager});cancellation.attach({host:a.host,getExports:()=>a.e,getBuffer:()=>buffer});entry(a);
  const wrapper=manager._completeWait, foreign=()=>97;a.host.log=foreign;manager._completeWait=foreign;
  const cancelled=cancellation.close();assert.equal(cancelled.restored,false);assert.equal(manager._completeWait,foreign);assert.equal(a.host.log,foreign);
  assert.equal(cancelled.records[0].state,'CANCELLED');
  wrapper.call(manager,a.e,258,12);assert.equal(cancelled.records[0].final,null,'cancelled pending cannot finalize');
  assert.deepEqual(cancellation.close(),cancelled);manager._completeWait=original;
  console.log('PASS immediate/PENDING/FINAL, wrong TID/frame/stale instance/unknown/duplicate/cap/cancellation/exact retirement controls');
}

function fixture({threaded=false,hold=false}={}){
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateSemaphoreA','CreateEventA','WaitForSingleObject','CloseHandle','ExitProcess','CreateThread','Sleep'],
    'DINPUT.dll':['DirectInputCreateA']}});
  const words=a=>{const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeUInt32LE(v>>>0,4*i));return b;};
  const state=p.data('state',80),root=state,mouse=state+4,event=state+8,sem=state+12,count=state+16,
    ready=state+20,results=state+24,x=state+36,y=state+40,commits=state+44,setters=state+48,preSetter=state+52;
  const output=p.data('output',160),guid=p.data('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
  const objects=p.data('objects',words(Array.from({length:7},(_,i)=>[0,i<3?i*4:i+9,i<3?0xffff03:0xffff0c,0]).flat()));
  const format=p.data('format',words([24,16,2,16,7,objects])),property=p.data('property',words([20,16,0,0,32]));
  const mem=at=>({at}),push=a=>a?.at?p.pushMem(a.at):p.push(a);
  const call=(name,args)=>{[...args].reverse().forEach(push);p.callImport(name);};
  const com=(slot,args,object=mouse)=>{[...args].reverse().forEach(push);p.pushMem(object);p.loadEax(object);p._b(0x8b,0x10,0xff,0x52,slot*4);};
  const add=(at,n)=>{p._b(0x81,0x05);p._d(at);p._d(n);};
  p.label('entry');
  if(threaded){p.push(0);p.push(0);p.push(0);p.pushLabel('worker');p.push(0);p.push(0);p.callImport('CreateThread');
    p.push(0xffffffff);p.pushEax();p.callImport('WaitForSingleObject');
    if(hold){p.label('hold');call('Sleep',[100]);p.jmp('hold');}else call('ExitProcess',[37]);}
  p.label('worker');call('DirectInputCreateA',[0,0x500,root,0]);com(3,[guid,mouse,0],root);
  com(11,[format]);com(13,[0,10]);call('CreateEventA',[0,0,0,0]);p.storeEax(event);com(12,[mem(event)]);com(6,[1,property]);com(7,[]);
  p.movEax(320);p.storeEax(x);p.movEax(240);p.storeEax(y);p.call('ready');
  p.movEax(10);p.storeEax(count);com(10,[16,output,count,0]);
  call('CreateSemaphoreA',[0,1,1,0]);p.storeEax(sem);
  for(let i=0;i<3;i++){
    call('WaitForSingleObject',[mem(sem),5]);p.label('return'+i);p.storeEax(results+4*i);p.testEax();p.jnz('skip'+i);p.call('commit');p.label('skip'+i);
  }
  p.loadEax(x);p.storeEax(preSetter);p.loadEax(y);p.storeEax(preSetter+4);p.call('setter');
  call('CloseHandle',[mem(sem)]);call('CloseHandle',[mem(event)]);com(2,[]);com(2,[],root);if(threaded)p.ret();else call('ExitProcess',[37]);
  p.label('ready');p.movEax(1);p.storeEax(ready);p.ret();
  p.label('commit');add(x,16);add(y,-16);p.incMem(commits);p.ret();
  p.label('setter');p.movEax(320);p.storeEax(x);p.movEax(240);p.storeEax(y);p.incMem(setters);p.ret();
  p.label('waitonly');
  call('WaitForSingleObject',[mem(sem),5]);p.storeEax(results);
  call('WaitForSingleObject',[mem(sem),5]);p.storeEax(results+4);p.ret();
  const bytes=p.build('entry'),base=bytes.readUInt32LE(0x68)+0x400000;
  const pc=label=>base+p.labels.get(label)-p.labels.get('entry');
  return {bytes,state,ready,results,x,y,commits,setters,preSetter,sem,count,output,pc};
}
function identity(wasm){
  const raw=fs.readFileSync(wasm),snapshot=require('../lib/snapshot/wasm-state');
  // The existing snapshot export transform adds global exports only; no code edit.
  const bytes=require('../tools/wasm-replay/gexport').gexport(raw).bytes;
  const module=new WebAssembly.Module(bytes),globals=snapshot.mutableGlobals(bytes),spec=fixture();
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  let main,manager,observer,current,prepared;
  function imports(){let e;const host={memory};for(const x of WebAssembly.Module.imports(module))if(x.kind==='function')host[x.name]=()=>0;
    host.get_ticks=()=>100;host.wait_single=(h,t)=>manager.waitSingle(h,t,e.get_current_thread_id());
    const pending=observer?.prepare({host,getExports:()=>e,getBuffer:()=>memory.buffer});
    return {host,__setInstance(i){e=i.exports;current=i;prepared=pending;}};
  }
  const mainImports=imports();main=new WebAssembly.Instance(module,mainImports);mainImports.__setInstance(main);
  const m=main.exports;new Uint8Array(memory.buffer).set(spec.bytes,m.get_staging());checkLoadPeEntry(m.load_pe(spec.bytes.length));m.init_dx_com_thunks();
  manager=new ThreadManager(module,memory,main,imports,{});observer=create({enabled:true,manager});
  manager.snapshotCreateInstances([{kind:'coop',tid:1}]);const old=current,oldPrepared=prepared;
  const e=old.exports;e.init_thread(1,m.get_image_base(),m.get_code_start(),m.get_code_end(),m.get_thunk_base(),m.get_thunk_end(),m.get_num_thunks(),m.get_rsrc_rva());
  manager.threads.set(99,{tid:1,state:'active',instance:old});const oldId=oldPrepared.arm();
  const stack=m.guest_alloc(16384)>>>0;e.set_esp(stack+8192);e.guest_write32(stack+8192,0);e.set_eip(spec.pc('waitonly'));
  const sem=manager.createSemaphore(0,1);e.guest_write32(spec.sem,sem);e.run(100);assert.equal(e.get_yield_reason(),1);assert.equal(e.get_current_thread_id(),2);
  const savedMemory=snapshot.saveMemory(memory),savedGlobals=snapshot.saveGlobals([e],globals);
  manager.snapshotCreateInstances([{kind:'coop',tid:1}]);const restored=current,restorePrepared=prepared;
  snapshot.restoreMemory(memory,savedMemory.data);snapshot.restoreGlobals([restored.exports],globals,savedGlobals);
  manager.threads.set(99,{tid:1,state:'active',instance:restored});const newId=restorePrepared.arm();assert.notEqual(newId,oldId);
  manager._completeWait(e,258,12);assert.equal(observer.snapshot().records[0].final,null,'actual stale same-TID instance rejected');
  const c=restored.exports;manager._completeWait(c,258,12);
  assert.equal(observer.snapshot().records.length,1,'restored unknown parked call cannot inherit old identity');
  c.run(100);assert.equal(c.get_yield_reason(),1);manager.releaseSemaphore(sem,1);
  // Release grants this unit to the parked cooperative thread. The production
  // scheduler consumes that grant; polling waitSingle again would miss it.
  manager.runSlice(100);
  const rows=observer.snapshot().records;assert.equal(rows.length,2);assert.equal(rows[1].instance,newId);assert.equal(rows[1].tid,2);assert.equal(rows[1].final.value,0);
  assert.deepEqual([c.guest_read32(spec.results),c.guest_read32(spec.results+4)],[258,0]);
  console.log(JSON.stringify({identity:'actual snapshotCreateInstances/global+memory restore',moduleSHA256:sha(raw),snapshotExportModuleSHA256:sha(bytes),observer:observer.close()}));
  console.log('PASS actual restored cooperative public TID2/new instance, stale instance and unknown parked completion rejection');
}

function actual(wasm){
  const bytes=fs.readFileSync(wasm),module=new WebAssembly.Module(bytes),spec=fixture();
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),view=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),runs=[];
  for(const enabled of [false,true]){
    view.fill(0);let e,manager,exit=null,ordinal=null;const apiCounts={};
    const host={memory};for(const item of WebAssembly.Module.imports(module))if(item.kind==='function')host[item.name]=()=>0;
    host.get_ticks=()=>100;host.create_semaphore=(a,b)=>manager.createSemaphore(a,b);host.create_event=(a,b)=>manager.createEvent(a,b);
    host.wait_single=(h,t)=>manager.waitSingle(h,t,e.get_current_thread_id());host.close_event=h=>manager.closeEvent(h);host.exit=code=>{exit=code;};
    host.log_i32=v=>{if((((v>>>0)&0xffff0000)>>>0)===0xc0de0000)ordinal=v&65535;};
    host.log=(p,n)=>{const a=require('../src/api_table.json');const name=ordinal===null?Buffer.from(memory.buffer,p,n).toString():a.find(x=>x.id===ordinal)?.name;
      ordinal=null;if(name)apiCounts[name]=(apiCounts[name]||0)+1;};
    const di=diProbe.create({enabled,host,getExports:()=>e,getBuffer:()=>memory.buffer});
    const observer=create({enabled}),prepared=observer.prepare({host,getExports:()=>e,getBuffer:()=>memory.buffer});
    e=new WebAssembly.Instance(module,{host}).exports;manager=new ThreadManager(module,memory,{exports:e},()=>({host}),{});
    const original=manager._completeWait;observer.bindManager(manager);
    try{
      view.set(spec.bytes,e.get_staging());const entry=checkLoadPeEntry(e.load_pe(spec.bytes.length));e.init_dx_com_thunks();
      const stack=e.guest_alloc(16384)>>>0;e.set_esp(stack+8192);e.guest_write32(stack+8192,0);e.set_eip(entry);
      if(enabled){di.bindBaseline();di.arm();prepared.arm();}
      const read=a=>e.guest_read32(a)>>>0;let n=0;while(!read(spec.ready)&&n++<100)e.run(1);assert.equal(read(spec.ready),1);
      const base=require('../lib/region-map.generated').BASE.DI_MOUSE_INPUT_STATE;
      dv.setUint32(base+16,0x50000010,true);dv.setUint32(base+20,0x6ffffff0,true);dv.setUint32(base+12,2,true);
      e.run(1000);assert.equal(e.get_yield_reason(),1);assert.equal(read(spec.commits),1);
      let now=100;manager._waitNow=()=>now;
      const complete=signal=>{
        const esp=e.get_esp()>>>0,stale=e.get_eax()>>>0,request={waitHandle:e.get_wait_handle(),waitTimeout:e.get_wait_timeout(),waitStackBytes:e.get_wait_stack_bytes()},state={waitStartedAt:0,waitPolls:0};
        const before=observer.snapshot();assert.equal(manager.resolveWait(request,state,{threadId:1}),null);
        assert.deepEqual(observer.snapshot(),before,'early pending poll cannot emit FINAL');
        if(enabled){const row=before.records.at(-1);assert.equal(row.state,'PENDING');assert.equal(row.final,null);assert.equal(row.handler.registers.eax,0);}
        if(signal)manager.releaseSemaphore(request.waitHandle,1);else now+=6;
        const done=manager.resolveWait(request,state,{threadId:1});assert.equal(done.result,signal?0:258);
        manager._completeWait(e,done.result,done.waitStackBytes);assert.equal(e.get_esp()>>>0,esp+12);
        if(enabled){const row=observer.snapshot().records.at(-1);assert.equal(row.state,'FINAL');assert.equal(row.final.value,done.result);assert.equal(row.final.returnPC,e.get_eip()>>>0);assert.equal(row.final.poppedESP,esp+12);assert.equal(row.tid,1);}
        return {stale,result:done.result,esp,poppedESP:e.get_esp()>>>0};
      };
      const success=complete(true);e.run(1000);assert.equal(e.get_yield_reason(),1);assert.equal(read(spec.commits),2);
      const timeout=complete(false);e.run(1000);assert.equal(exit,37);
      assert.deepEqual([0,4,8].map(n=>read(spec.results+n)),[0,0,258]);
      assert.equal(read(spec.commits),2,'timeout conditional skips commit');assert.equal(read(spec.setters),1);
      assert.deepEqual([read(spec.preSetter),read(spec.preSetter+4),read(spec.x),read(spec.y)],[352,208,320,240]);
      if(enabled){
        assert(di.snapshot().records.filter(r=>r.name.startsWith('IDirectInput')).every(r=>r.completedHandler&&r.eax===0));
        const d=di.snapshot().records.find(r=>r.name.endsWith('GetDeviceData'));assert.equal(d.count,2);assert.equal(d.eax,0);
        assert.deepEqual(d.records.map(r=>r.slice(0,2)),[[0,16],[4,0xfffffff0]]);
        const rows=observer.snapshot().records;assert.equal(rows.length,3);assert.equal(rows[0].state,'IMMEDIATE');
        assert.deepEqual(rows.map(r=>r.returnPC),[0,1,2].map(n=>spec.pc('return'+n)));
        assert.deepEqual(rows.map(r=>r.savedFrame),rows.map(r=>[r.returnPC,read(spec.sem),5]));
        assert.deepEqual(observer.snapshot().apiPairing.map(r=>r.errors),[[]]);
      }
      const architecture={publicState:Array.from({length:20},(_,i)=>read(spec.state+4*i)),registers:['eax','ecx','edx','ebx','esp','ebp','esi','edi','eip'].map(k=>e['get_'+k]()>>>0),
        globals:WebAssembly.Module.exports(module).filter(x=>x.kind==='global').map(x=>[x.name,String(e[x.name].value)]),memorySHA256:sha(view),apiCalls:e.get_api_calls()>>>0,apiCounts,exit};
      const retired=observer.close();assert.equal(manager._completeWait,original);di.close();
      runs.push({enabled,success,timeout,architecture,observer:retired,di:di.snapshot()});
    }finally{observer.close();di.close();}
  }
  assert.deepEqual(runs[0].architecture,runs[1].architecture,'full 512MiB/architectural globals/registers/results/API once-count equivalence');
  console.log(JSON.stringify({moduleSHA256:sha(bytes),fixtureSHA256:sha(spec.bytes),gate:'authored actual deferred return PASS',runs}));
  console.log('PASS actual public DI, immediate+deferred success/timeout, known conditional commits/setter and ON/OFF full-state equivalence');
}
module.exports={fixture};
if(require.main===module){controls();const wasm=process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm';
  if(process.argv.includes('--real-wasm'))actual(wasm);
  if(process.argv.includes('--identity-wasm'))identity(wasm);}
