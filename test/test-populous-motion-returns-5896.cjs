'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {create,fixture}=require('./helpers/populous-motion-returns-5896.cjs');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {ThreadManager}=require('../lib/thread-manager');
const apis=require('../src/api_table.json');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');

// Small scalar controls run without any WASM allocation.
function controls() {
  const buffer=new ArrayBuffer(8192),dv=new DataView(buffer);
  const r={esp:1024,eip:0x1234,eax:0,calls:0,tid:9,ebp:2048,yield:0};
  const e={get_esp:()=>r.esp,get_eip:()=>r.eip,get_eax:()=>r.eax,
    get_api_calls:()=>r.calls,get_current_thread_id:()=>r.tid,get_ebp:()=>r.ebp,
    get_yield_reason:()=>r.yield,get_image_base:()=>0,guest_to_wasm:a=>a};
  const host={log(){},log_i32(){},log_api_exit(){}},original={...host};
  const off=create({host,getExports:()=>e,getBuffer:()=>buffer});
  assert.deepEqual(host,original);assert.equal(off.snapshot().enabled,false);
  const o=create({enabled:true,host,getExports:()=>e,getBuffer:()=>buffer});o.arm();
  function read() {
    r.calls++;r.esp=1024;dv.setUint32(1024,0x4fbb90,true);
    [0x11111111,16,4096,3000,0].forEach((v,i)=>dv.setUint32(1028+i*4,v,true));
    dv.setUint32(3000,2,true);
    [0,16,123,1,4,0xfffffff0,123,2].forEach((v,i)=>dv.setUint32(4096+4*i,v,true));
    host.log_i32(0xc0de0000|1094);Buffer.from('<ord>').copy(Buffer.from(buffer),256);host.log(256,5);
    r.esp+=24;host.log_api_exit();
  }
  read();const copied=o.snapshot().records[0];dv.setUint32(4096,99,true);
  assert.equal(copied.tid,9);assert.equal(copied.returnPC,0x4fbb90);assert.equal(copied.ebp,2048);
  assert.deepEqual(copied.records.map(x=>x.slice(0,2)),[[0,16],[4,0xfffffff0]]);
  assert.deepEqual(o.snapshot().records[0].records,copied.records,'caller rewrite cannot change copy');
  for(let i=0;i<30;i++)read();assert.equal(o.snapshot().records.length,24);
  assert.equal(o.snapshot().pairing.dropped.IDirectInputDevice_GetDeviceData,7);
  const close=o.close();assert(Object.values(close.restored).every(Boolean));assert.deepEqual(host,original);
  assert.deepEqual(o.close(),close,'duplicate close is idempotent');
  const before=JSON.stringify(o.snapshot());host.log_api_exit();assert.equal(JSON.stringify(o.snapshot()),before);
  const c=create({enabled:true,host,getExports:()=>e,getBuffer:()=>buffer});c.arm();
  const foreign=()=>{};host.log=foreign;const retired=c.close();assert.equal(host.log,foreign);
  assert.equal(retired.restored.log,false,'retirement never removes a foreign hook');host.log=original.log;
  console.log('PASS scalar copy, real TID, caps, disabled identity, exact retirement and foreign replacement controls');
}

function actual(wasm) {
  const bytes=fs.readFileSync(wasm),module=new WebAssembly.Module(bytes),spec=fixture();
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const view=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),results=[];
  for(const enabled of [false,true]) {
    view.fill(0);let e,manager,exit=null;
    const host={memory};for(const item of WebAssembly.Module.imports(module))if(item.kind==='function')host[item.name]=()=>0;
    host.get_ticks=()=>100;
    host.create_semaphore=(initial,max)=>manager.createSemaphore(initial,max);
    host.create_event=(manual,initial)=>manager.createEvent(manual,initial);
    host.wait_single=(handle,timeout)=>manager.waitSingle(handle,timeout,e.get_current_thread_id());
    host.close_event=handle=>manager.closeEvent(handle);
    host.exit=code=>{exit=code;};
    const original={log:host.log,log_i32:host.log_i32,log_api_exit:host.log_api_exit};
    const observer=create({enabled,host,getExports:()=>e,getBuffer:()=>memory.buffer});
    try {
      e=new WebAssembly.Instance(module,{host}).exports;
      manager=new ThreadManager(module,memory,{exports:e},()=>({host}),{});
      view.set(spec.bytes,e.get_staging());const entry=checkLoadPeEntry(e.load_pe(spec.bytes.length));
      e.init_dx_com_thunks();
      const stack=e.guest_alloc(16384)>>>0;assert(stack);e.set_esp(stack+8192);
      e.guest_write32(stack+8192,0);e.set_eip(entry);
      const read=a=>e.guest_read32(a)>>>0;
      if(enabled){observer.bindBaseline();observer.arm();}
      let n=0;while(!read(spec.ready)&&n++<100)e.run(1);
      assert.equal(read(spec.ready),1,'ordinary authored call reached after DI Acquire '+JSON.stringify({entry,
        eip:e.get_eip()>>>0,esp:e.get_esp()>>>0,eax:e.get_eax()>>>0,
        yield:e.get_yield_reason(),calls:e.get_api_calls(),halt:e.get_last_run_halt(),observer:observer.snapshot()}));
      // Authored driver supplies guest DI input. Observer never writes memory.
      const base=require('../lib/region-map.generated').BASE.DI_MOUSE_INPUT_STATE;
      dv.setUint32(base+16,0x50000010,true);dv.setUint32(base+20,0x6ffffff0,true);
      dv.setUint32(base+12,2,true);
      e.run(1000);assert.equal(e.get_yield_reason(),1,'second 5ms wait parked naturally');
      const pendingESP=e.get_esp()>>>0,pendingEAX=e.get_eax()>>>0;
      const before=observer.snapshot();
      if(enabled) {
        assert.deepEqual(before.pairing.errors,[]);
        const setup=before.records.filter(r=>r.name.startsWith('IDirectInput'));
        assert(setup.every(r=>r.completedHandler&&r.eax===0),'DI setup/data handler returns completed successfully');
        const data=setup.find(r=>r.name.endsWith('GetDeviceData'));
        assert.equal(data.count,2);assert.equal(data.tid,e.get_current_thread_id()>>>0);
        assert.deepEqual(data.records.map(r=>r.slice(0,2)),[[0,16],[4,0xfffffff0]]);
        const waits=before.records.filter(r=>r.name==='WaitForSingleObject');
        assert.equal(waits.length,2);assert.equal(waits[0].completedHandler,true);assert.equal(waits[0].eax,0);
        assert.equal(waits[1].completedHandler,false,'FIRST return gate: parked handler is not final wait return');
        assert.equal(waits[1].yieldReason,1);assert.equal(waits[1].esp,waits[1].entryESP);
      }
      // Ordinary scheduler completion is outside log_api_exit. Deterministic
      // test clock is supplied by the DRIVER, never read by the observer.
      let now=100;manager._waitNow=()=>now;
      const request={waitHandle:e.get_wait_handle(),waitTimeout:e.get_wait_timeout(),waitStackBytes:e.get_wait_stack_bytes()};
      const state={waitStartedAt:0,waitPolls:0};
      assert.equal(manager.resolveWait(request,state,{threadId:e.get_current_thread_id()}),null);
      now=106;const done=manager.resolveWait(request,state,{threadId:e.get_current_thread_id()});
      assert.equal(done.result,0x102);manager._completeWait(e,done.result,done.waitStackBytes);
      assert.equal(e.get_eax()>>>0,0x102);assert.equal(e.get_esp()>>>0,pendingESP+12);
      const afterCompletion=observer.snapshot();
      assert.deepEqual(afterCompletion,before,'actual parked completion emitted no new exit callback');
      e.run(1000);assert.equal(exit,37);assert.equal(read(spec.first),0);assert.equal(read(spec.second),0x102);
      const architecture={publicState:Array.from({length:10},(_,i)=>read(spec.state+4*i)),
        registers:['eax','ecx','edx','ebx','esp','ebp','esi','edi','eip'].map(k=>e['get_'+k]()>>>0),
        apiCalls:e.get_api_calls()>>>0,globalValues:WebAssembly.Module.exports(module)
          .filter(x=>x.kind==='global').map(x=>[x.name,String(e[x.name].value)]),
        memorySHA256:sha(view),exit};
      const retirement=observer.close();for(const key of Object.keys(original))assert.equal(host[key],original[key]);
      results.push({enabled,pendingESP,pendingEAX,architecture,observer:retirement,
        driverCompletion:{result:done.result,stackBytes:done.waitStackBytes}});
    } finally {observer.close();manager=null;e=null;}
  }
  assert.deepEqual(results[0].architecture,results[1].architecture,'on/off full memory, public globals, CPU, call counts and guest once-results');
  console.log(JSON.stringify({moduleSHA256:sha(bytes),fixtureSHA256:sha(spec.bytes),
    gate:'BLOCKED: handler callback does not observe final parked wait',originalEligible:false,results}));
  console.log('PASS authored public DI setup/+16,-16 output, real semaphore pass/park/timeout, default-off equivalence');
}
controls();
if(process.argv.includes('--real-wasm'))actual(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm');
