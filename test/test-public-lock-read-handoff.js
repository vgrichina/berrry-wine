'use strict';
// Authored PE/x86 only: public imports, production cooperative ThreadManager.
// This tests emulator compatibility, not the original MDK2 runtime or fairness.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { MiniPe } = require('./helpers/mini-pe');
const { createHostImports } = require('../lib/host-imports');
const { VirtualFS } = require('../lib/filesystem');
const { ThreadManager } = require('../lib/thread-manager');

const payload = Buffer.from([0x00, 0x81, 0x7f, 0x22, 0xfe, 0x13, 0xa5]);
function fixture(ms) {
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'InitializeCriticalSection', 'EnterCriticalSection', 'LeaveCriticalSection',
    'DeleteCriticalSection', 'CreateThread', 'CreateFileA', 'ReadFile',
    'CloseHandle', 'SleepEx', 'WaitForSingleObject', 'GetExitCodeThread',
  ] } });
  pe.data('cs', 24); pe.data('file', 'c:\\handoff.bin'); pe.data('buf', Buffer.alloc(16, 0xcc));
  for (const n of ['fh','th','tid','phase','request','attempt','entered','readOK','count','done','releasedOwner','releasedLock','releasedRecursion','polls',
    'observed','seq','readOrder','leaveOrder','doneOrder','seenOrder','exitCode',
    'closeFile','closeThread','waitResult','mStart','mEnd','wStart','wEnter','wRead','wEnd',
    'mEbx','mEsi','mEdi','mEbp','wEbx','wEsi','wEdi','wEbp','sleepResult']) pe.data(n, 4);
  const set = (n,v) => { pe.movEax(v); pe.storeEax(n); };
  const save = (n,reg) => { pe._b(0x89, 0x05 + reg*8); pe._d(pe.addr(n)); };
  const seed = () => { for (const [reg,v] of [[3,0x13572468],[6,0x24681357],[7,0x89abcdef],[5,0x76543210]]) { pe._b(0xb8+reg); pe._d(v); } };
  const regs = p => { for (const [n,r] of [['Ebx',3],['Esi',6],['Edi',7],['Ebp',5]]) save(p+n,r); };
  const cs = name => { pe.pushData('cs'); pe.callImport(name+'CriticalSection'); };
  const sleep = n => { pe.push(1); pe.push(n); pe.callImport('SleepEx'); pe.storeEax('sleepResult'); };
  const event = n => { pe.incMem('seq'); pe.loadEax('seq'); pe.storeEax(n); };
  pe.label('main'); save('mStart',4); seed();
  cs('Initialize'); cs('Enter'); cs('Enter');
  pe.push(0); pe.push(0); pe.push(3); pe.push(0); pe.push(1); pe.push(0x80000000); pe.pushData('file');
  pe.callImport('CreateFileA'); pe.storeEax('fh');
  set('request',1);
  pe.pushData('tid'); pe.push(0); pe.push(0); pe.pushLabel('worker'); pe.push(65536); pe.push(0);
  pe.callImport('CreateThread'); pe.storeEax('th');
  set('phase',1); sleep(ms);
  cs('Leave'); set('phase',2); sleep(ms);
  cs('Leave'); set('phase',3);
  pe.label('poll'); sleep(ms); pe.incMem('polls'); pe.loadEax('done'); pe.testEax(); pe.jz('poll');
  pe.storeEax('observed'); event('seenOrder');
  // Completion is separate from ThreadProc retirement; join before closing.
  pe.label('join'); pe.push(0); pe.pushMem('th'); pe.callImport('WaitForSingleObject');
  pe.storeEax('waitResult'); pe.testEax(); pe.jz('joined'); sleep(ms); pe.jmp('join');
  pe.label('joined'); pe.pushData('exitCode'); pe.pushMem('th'); pe.callImport('GetExitCodeThread');
  pe.pushMem('fh'); pe.callImport('CloseHandle'); pe.storeEax('closeFile');
  pe.pushMem('th'); pe.callImport('CloseHandle'); pe.storeEax('closeThread');
  cs('Delete'); regs('m'); save('mEnd',4); set('phase',4); pe.ret();
  pe.label('worker'); save('wStart',4); seed(); set('request',0); set('attempt',1);
  cs('Enter'); save('wEnter',4); pe.incMem('entered');
  pe.push(0); pe.pushData('count'); pe.push(payload.length); pe.pushData('buf'); pe.pushMem('fh');
  pe.callImport('ReadFile'); pe.storeEax('readOK'); save('wRead',4); event('readOrder');
  // A finite yield under the lock lets the harness inspect the read boundary.
  sleep(0); cs('Leave'); event('leaveOrder');
  pe.loadEax(pe.addr('cs')+12); pe.storeEax('releasedOwner');
  pe.loadEax(pe.addr('cs')+4); pe.storeEax('releasedLock');
  pe.loadEax(pe.addr('cs')+8); pe.storeEax('releasedRecursion');
  set('done',1); event('doneOrder'); regs('w'); save('wEnd',4); pe.movEax(0x42); pe.ret(4);
  return { pe, bytes: pe.build('main') };
}

async function exercise(module, ms, lazy = false) {
  const {pe,bytes} = fixture(ms);
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const vfs = new VirtualFS();
  let releaseFill, providerCalls = 0;
  if (lazy) {
    const fillGate = new Promise(resolve => { releaseFill = resolve; });
    vfs.setProviderFile('c:\\handoff.bin', {provider: {
      size: payload.length,
      readRange(offset, length) {
        providerCalls++;
        assert.equal(offset, 0); assert.equal(length, payload.length);
        return fillGate.then(() => payload);
      },
    }});
  } else vfs.files.set('c:\\handoff.bin', {data:payload,attrs:0x20});
  let tm, clock = 100;
  const contexts = [];
  const make = () => {
    const ctx = {vfs,getMemory:()=>memory.buffer,onExit(){},closeSyncHandle:h=>tm.closeSyncHandle(h)}; contexts.push(ctx);
    const im = createHostImports(ctx); im.host.memory = memory;
    Object.assign(im.host, {
      create_thread: (...a) => tm.createThread(...a),
      exit_thread: code => tm.exitThread(code),
      wait_single: (h,t) => tm.waitSingle(h,t),
      get_exit_code_thread: h => tm.getExitCodeThread(h),
      process_ctl: (op, h, tid) => { const q = tm.queryExitCodeThread(h, tid); return op === 13 ? q.status : op === 14 ? q.code : -6; },
    });
    im.__setInstance = instance => {ctx.exports=instance.exports;};
    return im;
  };
  const imports = make(), instance = await WebAssembly.instantiate(module,imports), e = instance.exports;
  imports.__setInstance(instance);
  new Uint8Array(memory.buffer,e.get_staging(),bytes.length).set(bytes); assert(checkLoadPeEntry(e.load_pe(bytes.length)));
  e.call_func(0x400000+bytes.readUInt32LE(0x40+24+16),0,0,0,0);
  tm = new ThreadManager(module,memory,instance,make,{now:()=>clock,sleepNow:()=>clock,waitNow:()=>clock,getVfs:()=>vfs});
  tm._log = () => {};
  const get = n => e.guest_read32(pe.addr(n))>>>0;
  const state = () => [4,8,12].map(off=>e.guest_read32(pe.addr('cs')+off)|0);
  // Bounds guard fixture execution only; no wall-clock/fairness assertion.
  const until = (predicate,step) => { for(let i=0;i<2000&&!predicate();i++) step(); assert(predicate(),
    'finite fixture guard '+JSON.stringify({phase:get('phase'),eip:e.get_eip()>>>0,yield:e.get_yield_reason(),esp:e.get_esp()>>>0,
      threads:[...tm.threads.values()].map(t=>({state:t.state,eip:t.instance?.exports.get_eip()>>>0,yield:t.instance?.exports.get_yield_reason(),sleep:t.sleepUntil,attempt:get('attempt'),wait:t.waitPolls}))})); };
  const mainStep = () => { clock+=10; if(!tm.checkMainYield()) {e.run(1);tm.noteMainSleep();} };
  const peer = () => tm.runSlice(100,{quantumSteps:100});
  try {
    until(()=>get('phase')===1,mainStep);
    tm.spawnPending(); const t = tm.threads.get(get('th')); assert(t);
    until(()=>t.instance.exports.get_cs_waits()>0,peer);
    const w=t.instance.exports, parkedEsp=w.get_esp(), thunk=w.get_eip();
    assert.equal(thunk>>>0,e.guest_read32(pe.iat.get('EnterCriticalSection'))>>>0);
    assert.equal(get('attempt'),1); assert.equal(get('entered'),0); assert.equal(get('readOrder'),0);
    assert.equal(get('request'),0); assert.equal(get('done'),0);
    assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(pe.addr('buf')),16)),Buffer.alloc(16,0xcc));
    assert.deepEqual(state(),[1,2,1]);
    assert.equal(e.guest_read32(parkedEsp+4)>>>0,pe.addr('cs'),'parked public import retains its argument');
    assert.equal(parkedEsp>>>0,get('wStart')-8,'one original stdcall frame while parked');
    peer(); assert.equal(w.get_esp(),parkedEsp); assert.equal(w.get_eip(),thunk);
    until(()=>get('phase')===2,mainStep); peer();
    assert.deepEqual(state(),[0,1,1]); assert.equal(get('entered'),0); assert.equal(get('count'),0);
    assert.equal(get('done'),0); assert.equal(w.get_esp(),parkedEsp);
    until(()=>get('phase')===3,mainStep);
    if (lazy) {
      until(()=>w.get_yield_reason()===12,peer);
      const readEsp=w.get_esp(), readThunk=w.get_eip();
      assert.equal(readThunk>>>0,e.guest_read32(pe.iat.get('ReadFile'))>>>0);
      assert.equal(readEsp>>>0,get('wStart')-24,'lazy read retains one stdcall frame');
      const pending=vfs.getPendingRead(t.tid+1);
      assert(pending,'real ReadFile publishes its own pending range');
      assert.equal(vfs.getPendingRead(1),null,'main polling owns no read');
      peer(); // production scheduler starts the async provider fill
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(providerCalls,1); assert.equal(typeof releaseFill,'function');
      const polls=get('polls');
      for(let i=0;i<4;i++) {mainStep();peer();}
      assert(get('polls')>polls,'main alertable polling continues while worker I/O is held');
      assert.equal(providerCalls,1,'held read is not restarted');
      assert.equal(w.get_eip(),readThunk); assert.equal(w.get_esp(),readEsp);
      assert.deepEqual(state(),[0,1,t.tid+1],'worker keeps descriptor ownership across I/O');
      assert.equal(get('entered'),1); assert.equal(get('count'),0);
      assert.equal(get('readOrder'),0); assert.equal(get('done'),0);
      assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(pe.addr('buf')),16)),Buffer.alloc(16,0xcc));
      releaseFill(); await t.ioFill;
      assert.equal(w.get_yield_reason(),12,'fill alone cannot execute the guest continuation');
      assert.equal(get('done'),0); assert.equal(vfs.getPendingRead(t.tid+1),null);
    }
    until(()=>get('readOrder')===1,peer);
    assert.deepEqual(state(),[0,1,t.tid+1]); assert.equal(get('entered'),1);
    assert.equal(get('readOK'),1); assert.equal(get('count'),payload.length); assert.equal(get('done'),0);
    assert.equal(get('wEnter'),get('wStart')); assert.equal(get('wRead'),get('wStart'));
    assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(pe.addr('buf')),16)),
      Buffer.concat([payload,Buffer.alloc(16-payload.length,0xcc)]));
    until(()=>get('phase')===4,()=>{ mainStep(); peer(); });
    assert.equal(get('observed'),1); assert.equal(get('sleepResult'),0);
    assert(get('polls')>0,'completion is observed after public alertable polling');
    assert.equal(get('releasedOwner'),0,'completion follows actual final leave');
    assert.equal(get('releasedLock'),0xffffffff); assert.equal(get('releasedRecursion'),0);
    assert.deepEqual(['readOrder','leaveOrder','doneOrder','seenOrder'].map(get),[1,2,3,4]);
    assert.equal(get('mEnd'),get('mStart')); assert.equal(get('wEnd'),get('wStart'));
    for(const p of ['m','w']) assert.deepEqual(['Ebx','Esi','Edi','Ebp'].map(n=>get(p+n)),
      [0x13572468,0x24681357,0x89abcdef,0x76543210]);
    assert.equal(t.state,'exited'); assert.equal(get('exitCode'),0x42); assert.equal(get('waitResult'),0);
    assert.equal(get('closeFile'),1); assert.equal(get('closeThread'),1);
    tm._allocWorkerSlot(); assert.equal(t.stackAlloc>>>0,0,'retired stack reclaimed');
    assert.equal(tm.threads.size,0); assert.equal(vfs.getOpenFile(get('fh')),null);
    assert.equal(w.get_cs_bad_leaves(),0); assert.equal(w.get_cs_steals(),0);
    assert.equal(tm.hasLiveThreads(),false); assert.equal(e.get_eip(),0);
    console.log(JSON.stringify({lazy,sleepExMs:ms,publicImportContinuation:'PASS',recursiveExclusion:'PASS',
      exactReadBytes:payload.toString('hex'),count:get('count'),publicationOrder:[1,2,3,4],cleanup:'PASS'}));
  } finally {
    // Retire a deliberately held provider even when an assertion fails.
    if (releaseFill) releaseFill();
    await tm.snapshotSettle();
    for(const [h,t] of tm.threads) if(t.state!=='exited') tm._markThreadExited(h,t,1,'fixture cleanup');
    tm._allocWorkerSlot(); tm.closeNamedEventAuthority(); vfs.closeAllDiskHandles();
    for(const ctx of contexts) ctx.stopAudio?.();
  }
}
(async()=>{
  for(const file of ['wine-assembly.wasm','wine-assembly.compat.wasm']) {
    const module = await WebAssembly.compile(fs.readFileSync(path.join(__dirname,'../build',file)));
    for(const ms of [0,10]) {
      await exercise(module,ms);
      await exercise(module,ms,true);
    }
  }
  console.log('PASS public x86 recursive-lock/read/completion handoff (cooperative, both modules)');
})().catch(error=>{console.error(error);process.exitCode=1;});
