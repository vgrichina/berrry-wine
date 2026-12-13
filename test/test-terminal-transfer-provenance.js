'use strict';
// Real WASM, production ThreadManager, cooperative instances and actual Workers.
// NULL transfers must never count as the host-seeded ThreadProc return.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const {createHostImports} = require(root + '/lib/host-imports');
const {ThreadManager} = require(root + '/lib/thread-manager');
const {GuestThreadHost} = require(root + '/lib/guest-thread-host');
const {makeFixture, BASE, iat} = require(root + '/tools/kernel32-native-fixture');
const {loadDll, callDllMain} = require(root + '/lib/dll-loader');
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return [...b]; };
async function exercise(backend, module) {
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const ctx = {getMemory:()=>memory.buffer, resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}, onExit(){}};
  const imports = createHostImports(ctx); imports.host.memory = memory;
  let tm, host;
  Object.assign(imports.host, {
    exit_thread: code => tm.exitThread(code),
    get_exit_code_thread: handle => tm.getExitCodeThread(handle),
    process_ctl: (op, handle, tid) => { const q = tm.queryExitCodeThread(handle, tid); return op === 13 ? q.status : op === 14 ? q.code : -6; },
    wait_single: (handle, timeout) => tm.waitSingle(handle, timeout),
  });
  const instance = await WebAssembly.instantiate(module, imports), e=instance.exports; ctx.exports=e;
  const pe=makeFixture(); new Uint8Array(memory.buffer,e.get_staging(),pe.length).set(pe); assert(checkLoadPeEntry(e.load_pe(pe.length)));
  const logs=[];
  if (backend === 'worker') {
    host = new GuestThreadHost({memory,module,hostImports:imports.host,
      sigs:JSON.parse(fs.readFileSync(root+'/lib/host-import-sigs.generated.json')).sigs,
      terminalTransferDiagnostics:true, workerUrl:root+'/lib/guest-worker.js',localMainExports:()=>e,clockIntervalMs:0,log:s=>logs.push(s)});
    const p=require(root+'/lib/guest-thread-host').WorkerLink.prototype,original=p._onMessage;
    p._onMessage=function(m){if(m.t==='sliceDone'&&(!m.eip||m.trapped||m.yield===2))logs.push('wire '+JSON.stringify({endpoint:this.endpointIdentity,slot:this.slot,startEip:this.startEip,startEsp:this.startEsp,stackBase:this.stackBase,stackTop:this.stackTop,eip:m.eip,esp:m.esp,yield:m.yield,threadReturned:m.threadReturned,returnedDWORD:m.returnedDWORD,trapped:m.trapped,regs:m.regs,terminalTransfer:m.terminalTransfer}));return Reflect.apply(original,this,arguments);};
  }
  tm=new ThreadManager(module,memory,instance,()=>imports,{workerBackend:host,terminalTransferDiagnostics:true}); tm._log=s=>logs.push(s);
  const write = bytes => { const a=e.guest_alloc(bytes.length)>>>0; bytes.forEach((v,i)=>e.guest_write8(a+i,v)); return a; };
  const str = s=>write([...Buffer.from(s+'\0')]);
  const stack=e.get_esp();
  const call = (addr,args=[]) => {
    const code=write([...args.slice().reverse().flatMap(v=>[0x68,...u32(v)]),0xb8,...u32(addr),0xff,0xd0,0xc3]);
    e.clear_yield();e.set_esp(stack);e.call_func(code,0,0,0,0);e.run(10000);assert.equal(e.get_eip(),0);return e.get_eax()>>>0;
  };
  const k=call(e.guest_read32(iat('LoadLibraryA'))>>>0,[str('KERNEL32.DLL')]);
  const resolve = name => {const p=call(e.guest_read32(iat('GetProcAddress'))>>>0,[k,str(name)]);assert(p,name);return p;};
  const funcs=Object.fromEntries(['ExitThread','WaitForSingleObject','GetExitCodeThread'].map(n=>[n,resolve(n)]));
  const count=write([0,0,0,0]);
  // A real loaded DllMain counts only DLL_THREAD_DETACH in guest memory.
  const dll=makeFixture(), p=0x80,o=p+24;
  dll.writeUInt16LE(0x210e,p+22);dll.writeUInt32LE(0x10000000,o+28);
  dll.writeUInt32LE(0,o+96);dll.writeUInt32LE(0,o+100);
  Buffer.from([0x83,0x7c,0x24,8,3,0x75,6,0xff,5,...u32(count),0xb8,1,0,0,0,0xc2,12,0]).copy(dll,0x1200);
  const loaded=loadDll(e,memory.buffer,dll,'C:\\sentinel.dll');
  const attached=callDllMain(e,loaded.loadAddr,loaded.dllMain,null,{strictReturn:true}); assert(attached.completed);
  tm.setLoadedDlls([loaded],callDllMain);
  const output=[];
  try {
    if(host) await host.start();
    const cases=[
      ['ret0',[0x31,0xc0,0xc2,4,0]],
      ['retDWORD',[0xb8,...u32(0x87654321),0xc2,4,0]],
      ['fusedRetDWORD',[0x53,0xb8,...u32(0x12345678),0x5b,0xc2,4,0]],
      ['cdeclEntryReturn',[0xb8,...u32(0xffffffff),0xc3]],
      // Same terminal EIP/ESP/EAX as the plain return, without consuming RET.
      ['samePostNullJump',[0x83,0xc4,4,0xb8,...u32(0xffffffff),0x31,0xc9,0xff,0xe1]],
      ['nullCall',[0x31,0xc0,0xff,0xd0]],
      ['nullJump',[0x31,0xc0,0xff,0xe0]],
      ['balancedNullJump',[0x83,0xc4,8,0x31,0xc0,0xff,0xe0]],
      ['corruptReturn',[0x6a,0,0xc2,4,0]],
      ['wrongRetCleanup',[0x31,0xc0,0xc2,8,0]],
      ['corruptNonzeroReturn',[0xc7,4,0x24,0xff,0xff,0xff,0xff,0xc2,4,0]],
      ['trap',[0x0f,0x0b]],
      ['exitThread',[0x6a,37,0xb8,...u32(funcs.ExitThread),0xff,0xd0,0xcc]],
    ];
    for(const [name,bytes] of cases){
      const start=write(bytes), before=e.guest_read32(count)>>>0, offset=logs.length;
      const handle=tm.createThread(start,0x12345678,65536,0,0);assert(handle);
      const liveCode=write([0,0,0,0]);
      assert.equal(call(funcs.WaitForSingleObject,[handle,0]),258,'new thread is not signaled');
      assert.equal(call(funcs.GetExitCodeThread,[handle,liveCode]),1);
      assert.equal(e.guest_read32(liveCode)>>>0,259,'new thread is STILL_ACTIVE');
      await tm.spawnPending(); const thread=tm.threads.get(handle); const initialEsp=host?thread.link.startEsp:thread.instance.exports.get_esp()>>>0;assert(thread.tid>=1&&thread.tid<=16,'real bounded TID');
      for(let i=0;i<15&&thread.state!=='exited';i++){
        if(host) await tm.runWorkerSlices(1000);else tm.runSlice(1000);
      }
      const destination=write([0,0,0,0]);
      const wait=call(funcs.WaitForSingleObject,[handle,0]);
      const getExit=call(funcs.GetExitCodeThread,[handle,destination]);
      const detach=(e.guest_read32(count)>>>0)-before;
      const row={backend,name,handle,terminalTransfer:thread.terminalTransfer,state:thread.state,wait,getExit,returnedDWORD:e.guest_read32(destination)>>>0,
        detach,reason:thread._exitCleanup?.reason,logs:logs.slice(offset)};
      if(thread.instance){const ex=thread.instance.exports;row.regs={eip:ex.get_eip()>>>0,esp:ex.get_esp()>>>0,eax:ex.get_eax()>>>0,prev:ex.get_dbg_prev_eip()>>>0,halt:ex.get_last_run_halt()};}
      const wire=logs.slice(offset).find(s=>s.startsWith('wire '));
      const wr=wire?JSON.parse(wire.slice(5)):null, regs=wr?.regs||row.regs;
      if(regs)row.signature={eip:wr?.eip??regs.eip,relativeEsp:(wr?.esp??regs.esp)-initialEsp,eax:regs.eax,yield:wr?.yield??thread.instance.exports.get_yield_reason(),returned:wr?.threadReturned??!!thread.instance.exports.get_thread_returned(),trap:wr?.trapped||null};
      output.push(row);console.log(JSON.stringify({...row,logs:undefined}));
      if (!process.argv.includes('--legacy-only') && !['trap','exitThread','corruptNonzeroReturn'].includes(name)) {
        const t=row.terminalTransfer; assert(t,backend+' '+name+' terminal provenance missing');
        const kind=name.toLowerCase().includes('jump')?'JMP':name==='nullCall'?'CALL':'RET';
        assert.equal(t.kind,kind,backend+' '+name+' actual kind');
        const offset=name==='cdeclEntryReturn'?5:name==='samePostNullJump'?10:
          name==='ret0'?2:name==='retDWORD'?5:name==='fusedRetDWORD'?7:
          name==='nullCall'||name==='nullJump'?2:name==='balancedNullJump'?5:
          name==='corruptReturn'?2:name==='wrongRetCleanup'?2:null;
        if(offset!==null)assert.equal(t.sourceEip,(start+offset)>>>0,backend+' '+name+' exact consuming instruction');
        assert.equal(t.target,0); assert(t.incarnation>0); assert.equal(t.entry,start);
        assert.equal(t.ownerTid,thread.tid+1); assert(t.ownerTid>=1&&t.ownerTid<=16);
        if(kind==='RET')assert.equal(t.postEsp-t.preEsp,name==='wrongRetCleanup'?12:name==='cdeclEntryReturn'?4:8);
        if(kind==='JMP')assert.equal(t.postEsp,t.preEsp);
        if(kind==='CALL')assert.equal(t.postEsp,(t.preEsp-4)>>>0);
      }
      if (!process.argv.includes('--legacy-only') && name === 'corruptNonzeroReturn') {
        assert.equal(row.terminalTransfer.kind,'other');assert.equal(row.terminalTransfer.sourceEip,null);
        assert.equal(row.terminalTransfer.preEsp,null);assert.equal(row.terminalTransfer.entry,start);
        assert.equal(row.terminalTransfer.ownerTid,thread.tid+1);assert(row.terminalTransfer.incarnation>0);
      }
      if(['trap','exitThread'].includes(name))assert.equal(row.terminalTransfer,undefined,'no stale terminal proof from fault/ExitThread');
      assert.equal(thread.state,'exited',name);assert.equal(wait,0,name);assert.equal(getExit,1,name);
      // Exercise the actual allocator reclamation boundary, without replacing it.
      if(host && thread.link) await host.dropThread(thread.link);
      tm._allocWorkerSlot();
      row.stackAllocAfterReclaim=thread.stackAlloc>>>0;
      row.detachAfterReclaim=(e.guest_read32(count)>>>0)-before;
      if(!process.argv.includes('--baseline')){
        const normal=name.startsWith('ret')||name==='fusedRetDWORD';
        const expected=name==='retDWORD'?0x87654321:name==='fusedRetDWORD'?0x12345678:name==='exitThread'?37:normal?0:1;
        assert.equal(row.returnedDWORD,expected,backend+' '+name+' returned DWORD');
        assert.equal(detach,normal||name==='exitThread'?1:0,backend+' '+name+' detach');
        assert.equal(row.detachAfterReclaim,detach,backend+' '+name+' detach exactly once');
        assert.equal(row.stackAllocAfterReclaim,0,backend+' '+name+' reclaimed stack');
        if(normal)assert.equal(row.reason,'ThreadProc return');
        else if(name==='trap')assert.equal(row.reason,backend==='worker'?'trap':'crash');
        else if(name!=='exitThread')assert.equal(row.reason,'unexpected-eip=0');
      }
    }

    // Hold all fifteen actual secondary owners simultaneously, then run one
    // at a time through the production suspend/resume and retirement paths.
    const ownerStart=write([0xb8,...u32(0xffffffff),0xc3]);
    const owners=Array.from({length:15},()=>tm.createThread(ownerStart,0,65536,4,0));
    assert(owners.every(Boolean));await tm.spawnPending();
    assert.deepEqual(owners.map(h=>tm.threads.get(h).tid),Array.from({length:15},(_,i)=>i+1));
    for (const handle of owners) {
      const thread=tm.threads.get(handle);assert.equal(thread.suspendCount,1);
      assert.equal(tm.resumeThread(handle),1);
      for(let i=0;i<15&&thread.state!=='exited';i++){
        if(host)await tm.runWorkerSlices(1000);else tm.runSlice(1000);
      }
      assert.equal(thread.state,'exited');assert.equal(thread.exitCode,1);
      assert.equal(thread._exitCleanup.reason,'unexpected-eip=0');
      if(!process.argv.includes('--legacy-only')) {
        const t=thread.terminalTransfer;assert.equal(t.kind,'RET');
        assert.equal(t.ownerTid,thread.tid+1);assert.equal(t.entry,ownerStart);
        assert.equal(t.sourceEip,ownerStart+5);assert.equal(t.postEsp-t.preEsp,4);
        assert.equal(t.incarnation,host?thread.link.endpointIdentity:handle);
      }
      if(host)await host.dropThread(thread.link);
      tm._allocWorkerSlot();assert.equal(thread.stackAlloc,0);
      console.log(JSON.stringify({backend,ownerControl:true,tid:thread.tid+1,terminalTransfer:thread.terminalTransfer}));
    }
    console.log('PASS '+backend+' real secondary owners 2..16; main real TID1 covered by scalar controls');
  } finally { if(host) await host.stop(); ctx.stopAudio?.(); }
  return output;
}


function diagnosticGuardControls() {
  // Native production diagnostic closure; only context seeders are synthetic.
  const {parseSource,compile}=require('../tools/watx');
  const forms=parseSource(fs.readFileSync(root+'/src/13-exports.wat','utf8'),'terminal-controls');
  const render=n=>Array.isArray(n)?'('+n.slice(1).map(render).join(' ')+')':n;
  const names=new Set(['$null_terminal_source','$null_terminal_record','$null_terminal_decode','$null_terminal_move']);
  const functions=forms.filter(n=>n[1]==='func'&&(names.has(n[2])||n.some(x=>Array.isArray(x)&&x[1]==='export'&&['"configure_terminal_transfer"','"terminal_transfer_field"'].includes(x[2])))).map(render).join('\n');
  assert.equal(functions.match(/\(func /g).length,6);
  const text='(memory 1 1) (global $reg_base i32 (i32.const 0)) '+functions+String.raw`
  (func (export "context") (param $fault i32) (param $raising i32) (param $redirect i32)
    (global.set $eip (i32.const 0)) (global.set $yield_reason (i32.const 0))
    (global.set $current_thread_id (i32.const 1))
    (global.set $fault_sync_active (local.get $fault))
    (global.set $fault_raising (local.get $raising))
    (global.set $eip_redirected (local.get $redirect))
    (i32.store offset=16 (global.get $reg_base) (i32.const 132)))
  (func (export "decode") (param $cursor i32) (param $source i32)
    (global.set $nt_decode_source (local.get $source))
    (call $null_terminal_decode (i32.const 41) (local.get $cursor)))
  (func (export "record") (param $cursor i32)
    (call $null_terminal_record (i32.const 2) (i32.const 0) (i32.const 128) (i32.const 132) (local.get $cursor)))
  (func (export "move") (param $from i32) (param $to i32) (param $len i32)
    (call $null_terminal_move (local.get $from) (local.get $to) (local.get $len)))
  `;
  const built=compile(text+require('./helpers/wat-closure-fixture').complete(text),new Map(),{mode:'production'});
  assert(built.success,JSON.stringify(built.diagnostics));
  const e=new WebAssembly.Instance(new WebAssembly.Module(built.wasmBinary)).exports;
  e.configure_terminal_transfer(71,4198400);e.context(0,0,0);e.decode(1024,4198405);e.record(1024);
  assert.equal(e.terminal_transfer_field(0),2);assert.equal(e.terminal_transfer_field(1),4198405);
  for(const flags of [[1,0,0],[0,1,0],[0,0,1]]){
    e.context(...flags);e.record(1024);e.context(0,0,0);
    assert.equal(e.terminal_transfer_field(0),0,'active fault/SEH redirect cannot leave stale terminal provenance');
  }
  for(let i=0;i<9;i++)e.decode(2048+8*i,4198500+i);
  e.record(2048);assert.equal(e.terminal_transfer_field(0),2);assert.equal(e.terminal_transfer_field(1),0,'bounded eviction source UNKNOWN');
  e.record(2112);assert.equal(e.terminal_transfer_field(1),4198508);
  e.move(2112,3072,8);e.record(3072);assert.equal(e.terminal_transfer_field(1),4198508,'published relocation');
  console.log('PASS native diagnostic guards: active fault/SEH redirect, eviction UNKNOWN, exact cursor relocation');
}

async function scalarControls(module) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer,onExit(){},resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const e=(await WebAssembly.instantiate(module,imports)).exports;ctx.exports=e;
  const pe=makeFixture();new Uint8Array(memory.buffer,e.get_staging(),pe.length).set(pe);assert(checkLoadPeEntry(e.load_pe(pe.length)));
  const meta=[e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks()];
  const code=e.guest_alloc(16)>>>0,stack=e.guest_alloc(4096)>>>0;
  [0xb8,255,255,255,255,0xc3].forEach((v,i)=>e.guest_write8(code+i,v));
  for(let n=0;n<16;n++) {
    e.init_thread(n,...meta); assert.equal(e.get_current_thread_id(),n+1,'real initialized TID');
    if(process.argv.includes('--legacy-only'))continue;
    assert.equal(e.terminal_transfer_field(0),0,'rejoin clears prior owner');
    e.configure_terminal_transfer(100+n,code);
    e.guest_write32(stack+4088,0);e.set_esp(stack+4088);e.set_eip(code);e.clear_yield();e.run(50);
    assert.equal(e.terminal_transfer_field(0),2);assert.equal(e.terminal_transfer_field(1)>>>0,code+5);
    assert.equal(e.terminal_transfer_field(5),n+1);assert.equal(e.terminal_transfer_field(6),100+n);
    e.set_eip(0);assert.equal(e.terminal_transfer_field(0),0,'host injected zero cannot inherit transfer');
    // Same physical stack, fresh owner incarnation and entry; no stale metadata.
    e.init_thread(n,...meta);e.configure_terminal_transfer(200+n,code+5);
    e.guest_write32(stack+4088,0);e.set_esp(stack+4088);e.set_eip(code+5);e.clear_yield();e.run(50);
    assert.equal(e.terminal_transfer_field(7)>>>0,code+5);assert.equal(e.terminal_transfer_field(6),200+n);
    // Snapshot globals are private per-instance and carry no new memory region.
    const globals=Object.keys(e).filter(k=>k.startsWith('__wrg')).map(k=>[k,e[k].value]);
    e.configure_terminal_transfer(0,0);
    for(const [k,v] of globals)e[k].value=v;
    assert.equal(e.terminal_transfer_field(6),200+n,'snapshot scalar restoration');
    e.set_esp(stack+4088);e.set_eip(code+5);e.clear_yield();e.run(50);
    assert.equal(e.terminal_transfer_field(0),2,'warm cached RET remains actual RET');
    assert.equal(e.terminal_transfer_field(1)>>>0,code+5,'warm published cursor source');
    e.configure_terminal_transfer(300+n,code+5);
    e.set_esp(stack+4088);e.set_eip(code+5);e.clear_yield();e.run(50);
    assert.equal(e.terminal_transfer_field(0),2,'rearm retains consuming kind');
    assert.equal(e.terminal_transfer_field(1),0,'rearm cannot borrow old cached source association');
    assert.equal(e.terminal_transfer_field(6),300+n,'fresh incarnation on same stack');
    e.configure_terminal_transfer(0,0);assert.equal(e.terminal_transfer_field(0),0,'opt-out clears proof');
  }
  ctx.stopAudio?.();console.log(process.argv.includes('--legacy-only')?'PASS baseline initialized real TIDs 1..16 (new metadata checks unavailable)':'PASS real TIDs 1..16 / owner rejoin / stack reuse / warm cache / rearm unknown-source / host-zero invalidation / scalar snapshot / opt-out');
}

(async()=>{
  const module=await WebAssembly.compile(fs.readFileSync(process.env.TERMINAL_TRANSFER_MODULE || root+'/build/wine-assembly.wasm'));
  if(!process.argv.includes('--legacy-only'))diagnosticGuardControls();
  await scalarControls(await WebAssembly.compile(require('../lib/snapshot/wasm-state').prepareModuleBytes(fs.readFileSync(process.env.TERMINAL_TRANSFER_MODULE || root+'/build/wine-assembly.wasm'))));
  const all=[];for(const backend of (process.argv.includes('--cooperative-only')?['cooperative']:['cooperative','worker']))all.push(...await exercise(backend,module));
  if (process.env.THREAD_SENTINEL_OBSERVATIONS)
    fs.writeFileSync(process.env.THREAD_SENTINEL_OBSERVATIONS,JSON.stringify(all,null,2)+'\n');
  for(const backend of ['cooperative','worker']){
    const r=all.find(x=>x.backend===backend&&x.name==='cdeclEntryReturn'),j=all.find(x=>x.backend===backend&&x.name==='samePostNullJump');
    if(!r||!j)continue;
    assert.deepEqual(r.signature,j.signature,'legacy terminal signature cannot distinguish RET/JMP');
    console.log(JSON.stringify({backend,ambiguousLegacySignature:r.signature,ret:r.terminalTransfer,jmp:j.terminalTransfer}));
  }
  if(process.argv.includes('--expect-gap'))assert.equal(all.find(x=>x.name==='cdeclEntryReturn').terminalTransfer?.kind,'RET','RED: actual consuming transfer unavailable in baseline');
  console.log('PASS terminal transfer provenance; actual ThreadProc return/NULL/stack fault/ExitThread paths on cooperative and Worker backends');
})().catch(e=>{console.error(e);process.exitCode=1;});
