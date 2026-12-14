'use strict';
// Authored guest DLL TLS, through the production primary CPU Worker.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { createHostImports } = require('../lib/host-imports');
const fixture = require('./helpers/startup-dll-tls-callbacks-5576.cjs');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const EPOCH = 5592;
// Test-only observation of the existing native child-primary loader. Its CLI
// primary is cooperative; the separate cases below use the real CPU Worker.
if((process.env.TLS5592_PRELOAD || process.execArgv.includes(__filename)) &&
    require('node:worker_threads').isMainThread && process.env.WINE_NATIVE_PROCESS_OBJECT) {
  const receipts=process.argv.find(a=>a.startsWith('--tls5592-receipts='))?.slice('--tls5592-receipts='.length);
  if(receipts)process.env.DLL_TLS_WORKER_RECEIPTS=receipts;
  const instantiate=WebAssembly.instantiate;
  WebAssembly.instantiate=async function(...args){
    const result=await instantiate.apply(this,args),e=(result.instance||result).exports;
    assert.equal(e.pending_context_arm_profile(EPOCH,2,0x400000),1);return result;
  };
  const loader=require('../lib/dll-loader'),load=loader.loadDllsAsync;
  loader.loadDllsAsync=async function(e,...args){
    const rows=await load(e,...args);
    assert.equal(e.get_current_thread_id(),1);
    assert.equal(e.pending_context_status(EPOCH),1,'native child-primary TLS loader coverage');
    assert.equal(e.pending_context_callback_entries(),2);assert.equal(e.pending_context_callback_returns(),2);
    console.log('5592:native-primary:sealed-TLS-and-DllMain-authenticated');return rows;
  };
}
const cases=['startup','target-zero','target-in-image','target-entry','generation','module','reason','reserved',
  'ordinal','kind','epoch','owner','duplicate','skipped','saved-eip','saved-esp','saved-ordinal','saved-token','saved-reason','saved-reserved','saved-module','armed-snapshot','snapshot','native-normal','native-suspended'];
async function nativePrimary(suspended){
  const os=require('node:os'),{spawn}=require('node:child_process');
  const workerEvents=()=>process.env.DLL_TLS_WORKER_RECEIPTS ?
    fs.readdirSync(process.env.DLL_TLS_WORKER_RECEIPTS).flatMap(f=>fs.readFileSync(path.join(process.env.DLL_TLS_WORKER_RECEIPTS,f),'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s))) : [];
  const priorWorkers=new Set(workerEvents().filter(e=>e.type==='created').map(e=>e.pid+':'+e.id));
  const directory=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'tls5592-primary-'));
  fs.mkdirSync(directory,{recursive:true});const spec=fixture(),exe=path.join(directory,'PARENT.EXE'),tree=path.join(directory,'vfs');fs.mkdirSync(tree);
  fs.writeFileSync(exe,require('./helpers/native-suspended-primary-pe.cjs')({flags:suspended?4:0,code:37}));
  fs.writeFileSync(path.join(tree,'CHILD.EXE'),spec.bytes);fs.writeFileSync(path.join(tree,'TLS5576.dll'),spec.dlls[0].bytes);
  try{
    const args=['--require',__filename,'--require',path.resolve(__dirname,'helpers/startup-dll-tls-worker-observer-5548.cjs'),'test/run.js','--exe='+exe,'--vfs-tree='+tree,'--spawn-processes','--no-build',
      '--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--trace-api=OutputDebugStringA',
      '--max-seconds=30','--max-batches=1000000','--stuck-after=0','--pipe-child-args=--threads --threads-serial --dlls='+path.join(tree,'TLS5576.dll')+' --trace-api=OutputDebugStringA'+
        (process.env.DLL_TLS_WORKER_RECEIPTS?' --tls5592-receipts='+process.env.DLL_TLS_WORKER_RECEIPTS:'')];
    const protocol=path.join(directory,'protocol');fs.mkdirSync(protocol);
    const p=spawn(process.execPath,args,{env:{...process.env,TLS5592_PRELOAD:'1',WINE_COM_PROTOCOL_DIR:protocol,NODE_OPTIONS:'--require='+__filename+' --require='+path.resolve(__dirname,'helpers/startup-dll-tls-worker-observer-5548.cjs')},stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
    const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
    fs.writeFileSync(path.join(directory,'terminal.json'),JSON.stringify({terminal,args,stdout,stderr},null,2));
    assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    assert.doesNotMatch(stdout+stderr,/5400:FAIL:|5576:FAIL:|CRASH|\[max-seconds\]/);
    assert.match(stdout,/5592:native-primary:sealed-TLS-and-DllMain-authenticated/);assert.match(stdout,/5576:PASS/);assert.match(stdout,/5400:parent:done/);
    const waits=fs.readdirSync(protocol).filter(n=>/^native-child-.*-wait.json$/.test(n));assert(waits.length);
    for(const file of waits){const wait=JSON.parse(fs.readFileSync(path.join(protocol,file)));assert(wait.actualWait&&wait.closed&&wait.stdoutEOF&&wait.stderrEOF);}
    if(process.env.DLL_TLS_WORKER_RECEIPTS){
      const events=workerEvents();
      const created=events.filter(e=>e.type==='created'&&!priorWorkers.has(e.pid+':'+e.id));assert.equal(created.length,15);
      for(const c of created)for(const type of['exit','joined'])assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type===type),'labelled guest Worker '+type);
    }
    console.log('PASS native child-primary TLS',suspended?'public suspended/resume':'normal','TIDs1..16');
  }finally{if(!process.env.EVIDENCE_DIR)fs.rmSync(directory,{recursive:true,force:true});}
}
// A diagnostic-only driver control on primary TID1. It restores the authored
// primary TLS template/counters before scheduling reason2; this is not a new
// claim about Windows primary-thread lifecycle semantics.
async function armedSnapshot() {
  const wasm=require('../lib/snapshot/wasm-state'),base=require('./test-startup-dll-tls-5548.cjs');
  const dll=require('../lib/dll-loader'),codec=require('../lib/snapshot/codec');
  const bytes=wasm.prepareModuleBytes(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
  const globals=wasm.mutableGlobals(bytes),module=await WebAssembly.compile(bytes),spec=fixture();
  const boot=()=>base.runtime(module,spec,e=>assert.equal(e.pending_context_arm_profile(EPOCH,2,0x400000),1));
  const f=await boot(),e=f.e,r=f.loaded[0],d=spec.dlls[0];
  const table=e.get_dll_static_tls_table()+r.index*16,view=new DataView(f.memory.buffer);
  const block=view.getUint32(table+4,true);
  for(let i=0;i<20;i++)new Uint8Array(f.memory.buffer,e.guest_to_wasm(block+i),1)[0]=i<13?0x20+i:0;
  for(let i=0;i<32;i+=4)e.guest_write32(r.loadAddr+d.rowsRva+32+i,0);
  const opts={exports:e,memoryBuffer:f.memory.buffer},op=dll.beginDllThreadNotification(opts,2,f.loaded);
  for(let i=0;i<1000&&!(op.frame?.phase==='parked'&&e.get_sleep_yielded());i++)op.advance(1000);
  assert.equal(op.frame?.phase,'parked');assert.equal(op.row.dllTls,true);assert(op.frame.coverageToken);
  assert.equal(e.pending_context_status(EPOCH),1);
  const encoded=codec.encode(op),savedMemory=wasm.saveMemory(f.memory).data,savedGlobals=wasm.saveGlobals([e],globals);
  // The native frame, rather than a second mutable host field, binds reason.
  for(const [name,mutate] of [
    ['dual-reason',s=>{s.reason=3;s.frame.reason=3;}],
    ['native-epoch',s=>{s.frame.nativeEpoch++;}],
    ['native-token',s=>{s.frame.coverageToken++;}],
    ['native-saved-parent',s=>{s.frame.savedEip++;}],
  ]) {
    const state=codec.decode(encoded.json,encoded.blobs);mutate(state);
    assert.throws(()=>dll.restoreDllThreadNotification(opts,state),/DLL notification snapshot/,name);
    wasm.restoreMemory(f.memory,savedMemory);wasm.restoreGlobals([e],globals,savedGlobals);
  }
  const complete=(f,op)=>{
    for(let i=0;i<1000&&!op.terminal;i++){f.e.clear_yield();op.advance(1000);}
    assert.equal(op.terminal?.status,'completed');assert.equal(f.e.pending_context_status(EPOCH),1);
    assert.equal(f.e.pending_context_callback_entries(),4);assert.equal(f.e.pending_context_callback_returns(),4);
    assert.equal(f.e.guest_read32(r.loadAddr+d.failureRva),0);
  };
  complete(f,op);const memory=wasm.saveMemory(f.memory).data,final=wasm.saveGlobals([e],globals);
  const fresh=await boot();wasm.restoreMemory(fresh.memory,savedMemory);wasm.restoreGlobals([fresh.e],globals,savedGlobals);
  const restored=dll.restoreDllThreadNotification({exports:fresh.e,memoryBuffer:fresh.memory.buffer},codec.decode(encoded.json,encoded.blobs));
  complete(fresh,restored);assert.deepEqual(wasm.saveMemory(fresh.memory).data,memory);assert.deepEqual(wasm.saveGlobals([fresh.e],globals),final);
  console.log('PASS armed primary diagnostic Sleep continuation/fresh exact memory/globals and four native metadata controls');
}
async function snapshot() {
  const wasm=require('../lib/snapshot/wasm-state'),base=require('./test-startup-dll-tls-5548.cjs');
  const dll=require('../lib/dll-loader'),codec=require('../lib/snapshot/codec');
  const bytes=wasm.prepareModuleBytes(fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm'));
  const globals=wasm.mutableGlobals(bytes),module=await WebAssembly.compile(bytes),spec=fixture();
  const f=await base.runtime(module,spec);let t;
  // Destroy the original callback array after the recipe is sealed.
  f.e.guest_write32(f.loaded[0].loadAddr+spec.dlls[0].arrayRva,f.loaded[0].dllMain);
  for(let i=0;i<2000&&!t;i++){f.step();t=[...f.manager.threads.values()].find(t=>t.sleepUntil>f.clock.now&&t._dllAttachOperation?.row?.dllTls);}
  assert(t,'actual Sleep in a scheduled TLS attach');const op=t._dllAttachOperation;
  for(const [name,mutate] of [
    ['ordinal',s=>{s.row.tlsOrdinal++;}],['kind',s=>{s.row.dllTls=false;s.frame.callbackKind='dll-main';s.frame.tlsIdentity=null;}],
    ['missing-kind',s=>{delete s.frame.callbackKind;}],['missing-identity',s=>{delete s.frame.tlsIdentity;}],
    ['target',s=>{s.row.dllMain++;s.frame.dllMain++;}],['generation',s=>{s.row.generation++;}],
    ['cursor-skipped',s=>{s.cursor++;}],['cursor-duplicate',s=>{s.cursor=-1;}],
    ['context',s=>{delete s.frame.savedEsp;}],['owner',s=>{s.owner++;}],
    ['module',s=>{s.frame.loadAddr++;}],['reason',s=>{s.frame.reason=3;}],['reserved',s=>{s.frame.lpReserved=1;}],
  ]) {
    const encoded=codec.encode(op),s=codec.decode(encoded.json,encoded.blobs);mutate(s);
    assert.throws(()=>dll.restoreDllThreadNotification({exports:t.instance.exports,memoryBuffer:f.memory.buffer},s),/DLL.*snapshot/,name);
  }
  const saved=base.capture(f,globals),at=f.notes.length;
  const finish=require('./test-startup-dll-tls-callbacks-5576.cjs').finish;
  finish(f);const suffix=f.notes.slice(at),memory=wasm.saveMemory(f.memory).data,final=wasm.saveGlobals(f.list(),globals);
  const fresh=await base.restore(module,spec,saved,globals),freshAt=fresh.notes.length;finish(fresh);
  assert.deepEqual(fresh.notes.slice(freshAt),suffix);assert.deepEqual(wasm.saveMemory(fresh.memory).data,memory);
  assert.deepEqual(wasm.saveGlobals(fresh.list(),globals),final);
  console.log('PASS actual sleeping cooperative TLS snapshot, exact fresh suffix/memory/globals/TIDs1..16 and 13 invalid continuations');
}
async function main() {
  if(process.env.TLS5592_CASE?.startsWith('native-'))return nativePrimary(process.env.TLS5592_CASE==='native-suspended');
  if(process.env.TLS5592_CASE==='snapshot')return snapshot();
  if(process.env.TLS5592_CASE==='armed-snapshot')return armedSnapshot();
  const module = await WebAssembly.compile(fs.readFileSync(process.env.QUERY_WASM || 'build/wine-assembly.wasm'));
  const spec = fixture(), memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const ctx = {getMemory:()=>memory.buffer, resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}, onExit(){}};
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const host = new GuestThreadHost({module,memory,hostImports:imports.host,sigs,
    workerUrl:path.resolve(__dirname,'../lib/guest-worker.js'),clockIntervalMs:0,log(){}});
  try {
    await host.start();
    assert.equal(await host.callExport('pending_context_arm_profile',EPOCH,2,0x400000),1);
    const entry = await host.loadPe(spec.bytes,'TLS5592.EXE',5592);
    assert(entry); assert.equal(await host.callExport('get_current_thread_id'),1);
    const rows = await host.loadDlls(spec.dlls,spec.bytes);
    assert.equal(rows.length,1);
    const r=rows[0],d=spec.dlls[0],tail=await host.callExport('get_startup_dll_tls_callbacks',r.index,r.generation);
    assert(tail); assert.equal(await host.callExport('guest_read32',tail),1);
    assert.equal((await host.callExport('guest_read32',tail+4))>>>0,r.loadAddr+d.callbackRva);
    assert.equal(await host.callExport('guest_read32',r.loadAddr+d.failureRva),0);
    const actual={entry,tid:await host.callExport('get_current_thread_id'),generation:r.generation,
      target:r.loadAddr+d.callbackRva,recipeTarget:(await host.callExport('guest_read32',tail+4))>>>0,
      status:await host.callExport('pending_context_status',EPOCH),reason:await host.callExport('pending_context_reason'),
      entries:await host.callExport('pending_context_callback_entries'),returns:await host.callExport('pending_context_callback_returns')};
    console.log(JSON.stringify(actual));
    assert.equal(actual.status,1,'live TLS callback denied despite matching sealed recipe and generation');
    assert.equal(actual.entries,2); assert.equal(actual.returns,2);
    const mode=process.env.TLS5592_CASE || 'startup';
    if(mode!=='startup') {
      const target=actual.target,args=[EPOCH,r.loadAddr,target,2,0,r.generation,0];
      const call=(name,...args)=>host.callExport(name,...args);
      if(mode==='target-zero')args[2]=0;
      if(mode==='target-in-image')args[2]=target+1;
      if(mode==='target-entry')args[2]=r.dllMain;
      if(mode==='generation')args[5]++;
      if(mode==='module')args[1]+=4096;
      if(mode==='reason')args[3]=0;
      if(mode==='reserved')args[4]=1;
      if(mode==='ordinal')args[6]=1;
      if(mode==='epoch')args[0]++;
      if(mode==='owner')await call('set_current_thread_id',2);
      if(mode==='kind')await call('pending_context_loader_begin',...args.slice(0,5));
      else if(mode==='duplicate')assert.equal(await call('pending_context_loader_finish',BigInt(r.generation)<<32n|1n,1),0);
      else {
        const savedEip=await call('get_eip'),savedEsp=await call('get_esp');
        const atomic=mode.startsWith('target-') ? {
          depth:await call('pending_context_depth'),entries:await call('pending_context_callback_entries'),
          returns:await call('pending_context_callback_returns'),
          stack:await Promise.all([4,8,12,16].map(n=>call('guest_read32',savedEsp-n)))
        } : null;
        // The production scalar command intentionally omits i64 results. The
        // expected third serial is independently checked by native validate;
        // no transport/schema relaxation is needed to exercise this frame.
        await call('pending_context_loader_tls_begin',...args);
        if(atomic){
          assert.equal(await call('get_eip'),savedEip,'bad target leaves EIP unchanged');
          assert.equal(await call('get_esp'),savedEsp,'bad target leaves ESP unchanged');
          assert.equal(await call('pending_context_depth'),atomic.depth,'bad target adds no frame');
          assert.equal(await call('pending_context_callback_entries'),atomic.entries);
          assert.equal(await call('pending_context_callback_returns'),atomic.returns);
          assert.deepEqual(await Promise.all([4,8,12,16].map(n=>call('guest_read32',savedEsp-n))),atomic.stack,'bad target writes no callback arguments');
        }
        const token=BigInt(r.generation)<<32n|3n;
        if(mode==='skipped') {await call('pending_context_loader_finish',token,1);}
        else if(mode.startsWith('saved-')) {
          assert.equal(await call('pending_context_loader_validate',EPOCH,token,r.loadAddr,target,r.generation,0,savedEip,savedEsp,2,0),1);
          const v=[EPOCH,token,r.loadAddr,target,r.generation,0,savedEip,savedEsp,2,0];
          if(mode==='saved-eip')v[6]++;
          if(mode==='saved-esp')v[7]+=4;
          if(mode==='saved-ordinal')v[5]++;
          if(mode==='saved-token')v[1]++;
          if(mode==='saved-reason')v[8]=3;
          if(mode==='saved-reserved')v[9]=1;
          if(mode==='saved-module')v[2]+=4096;
          assert.equal(await call('pending_context_loader_validate',...v),0);
        } else assert.equal(await call('pending_context_callback_entries'),2,mode+' cannot enter');
      }
      assert.equal(await call('pending_context_status',EPOCH),0,mode+' must fail closed');
      assert.notEqual(await call('pending_context_reason'),0);
      console.log('PASS negative',mode);
    }
  } finally { const link=host.link; await host.stop(); assert(link._retirementComplete,'primary Worker retirement joined'); }
}
async function suite(){
  const {spawn}=require('node:child_process');
  for(const name of cases){
    const p=spawn(process.execPath,[...process.execArgv,__filename],{env:{...process.env,TLS5592_CASE:name,
      ...(process.env.EVIDENCE_DIR?{EVIDENCE_DIR:path.join(process.env.EVIDENCE_DIR,name)}:{})},stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
    const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
    assert.equal(terminal.code,0,name+'\n'+stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    console.log('PASS primary Worker',name,stdout.trim());
  }
}
if(require.main===module)require('./helpers/tls-fixture-cleanup-5864.cjs')(()=>process.env.TLS5592_CASE?main():suite()).catch(e=>{console.error(e);process.exitCode=1;});
