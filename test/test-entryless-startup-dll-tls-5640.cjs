'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const fixture=require('./helpers/entryless-startup-dll-tls-5640.cjs');
const base=require('./test-startup-dll-tls-5548.cjs'),dll=require('../lib/dll-loader'),wasm=require('../lib/snapshot/wasm-state');
const EPOCH=5640;
// Test-only observation of the public native child-primary loader.
if(process.env.TLS5640_PRELOAD&&require('node:worker_threads').isMainThread&&process.env.WINE_NATIVE_PROCESS_OBJECT){
  const receipts=process.argv.find(a=>a.startsWith('--tls5640-receipts='))?.slice('--tls5640-receipts='.length);
  if(receipts)process.env.DLL_TLS_WORKER_RECEIPTS=receipts;
  const instantiate=WebAssembly.instantiate;
  WebAssembly.instantiate=async function(...args){const result=await instantiate.apply(this,args);assert.equal((result.instance||result).exports.pending_context_arm_profile(EPOCH,2,0x400000),1);return result;};
  const load=dll.loadDllsAsync;dll.loadDllsAsync=async function(e,...args){const rows=await load(e,...args);assert.equal(rows.length,1);assert.equal(rows[0].dllMain,0);assert.equal(e.pending_context_status(EPOCH),1);assert.equal(e.pending_context_callback_entries(),1);assert.equal(e.pending_context_callback_returns(),1);console.log('5640:child:entryless-sealed-TLS-authenticated');return rows;};
}
function verify(f,complete=false){
  const e=f.e,r=f.loaded[0],d=f.spec.dlls[0],read=o=>e.guest_read32(r.loadAddr+o)>>>0;
  assert.equal(r.dllMain,0);assert.equal(read(d.failureRva),0,d.failures[read(d.failureRva)-1]);
  const view=new DataView(f.memory.buffer),life=e.get_dll_lifecycle_table()+r.index*64;
  assert.equal(view.getUint32(life,true),2,'entryless module LIVE');
  assert.equal(view.getUint32(life+24,true),0,'no invented entry');assert.equal(view.getUint32(life+48,true),0,'no DllMain attach transaction');
  if(complete){
    assert.equal(view.getUint32(life+32,true),0,'balanced pins');
    const blocks=new Set();for(let tid=1;tid<=f.spec.count+1;tid++){
      assert.deepEqual(Array.from({length:5},(_,i)=>read(d.rowsRva+tid*32+i*4)),tid===1?[1,1,1,0,0]:[1,1,1,1,1],'exact once counters TID '+tid);
      assert.equal(read(d.rowsRva+tid*32+24),tid===1?1:2);assert.equal(read(d.rowsRva+tid*32+28),0);
      const block=read(d.rowsRva+tid*32+20);assert(block);assert(!blocks.has(block),'private clones');blocks.add(block);
    }
    for(const t of f.manager.threads.values()){assert.equal(t.state,'exited');assert.equal(t.exitCode>>>0,0xf5640001);assert.equal(t.instance.exports.get_dll_tls_owned_blocks(),0);}
  }
}
function finish(f){for(let i=0;i<8000&&f.clock.exit===undefined;i++){f.step();verify(f);}assert.equal(f.clock.exit,37,JSON.stringify(f.notes));assert.equal(f.e.guest_read32(f.spec.done)>>>0,0x56400001);verify(f,true);}
async function cooperative(module,globals){
  const spec=fixture(),f=await base.runtime(module,spec),r=f.loaded[0],d=spec.dlls[0];verify(f);
  f.e.guest_write32(r.loadAddr+d.arrayRva,r.loadAddr+d.inspectRva);f.e.guest_write32(r.loadAddr+d.sourceRva+4,0xdeadbeef);
  const table=new DataView(f.memory.buffer),row=f.e.get_dll_static_tls_table()+r.index*16,recipe=table.getUint32(row+8,true);
  assert.equal(f.e.guest_read32(recipe),r.generation);assert.equal(f.e.guest_read32(recipe+4)+1,table.getUint32(row,true));
  assert.equal(f.e.guest_read32(recipe+16)>>>0,0x64534231);
  let t;for(let i=0;i<2000&&!t;i++){f.step();t=[...f.manager.threads.values()].find(t=>t._dllAttachOperation?.frame?.phase==='parked'&&t.sleepUntil>f.clock.now);}
  assert(t,'actual Sleep in TLS callback');const op=t._dllAttachOperation,codec=require('../lib/snapshot/codec');
  assert(op.row.dllTls);assert.equal(op.frame.lpReserved,0);
  for(const [name,mutate]of[
    ['target',s=>{s.row.dllMain=r.loadAddr+d.inspectRva;s.frame.dllMain=s.row.dllMain;}],
    ['entry-zero',s=>{s.row.dllMain=0;s.frame.dllMain=0;}],['generation',s=>s.row.generation++],['owner',s=>s.owner++],
    ['cursor-skipped',s=>s.cursor++],['cursor-duplicate',s=>s.cursor=-1],['kind',s=>{s.row.dllTls=false;s.frame.callbackKind='dll-main';s.frame.tlsIdentity=null;}],
    ['ordinal',s=>s.row.tlsOrdinal++],['context',s=>delete s.frame.savedEsp],['reserved',s=>s.frame.lpReserved=1],['reason',s=>s.frame.reason=3],
  ]){const encoded=codec.encode(op),s=codec.decode(encoded.json,encoded.blobs);mutate(s);assert.throws(()=>dll.restoreDllThreadNotification({exports:t.instance.exports,memoryBuffer:f.memory.buffer},s),/DLL.*snapshot/,name);}
  const snap=base.capture(f,globals),at=f.notes.length;finish(f);
  const suffix=f.notes.slice(at),memory=wasm.saveMemory(f.memory).data,final=wasm.saveGlobals(f.list(),globals);
  const fresh=await base.restore(module,spec,snap,globals),freshAt=fresh.notes.length;finish(fresh);
  assert.deepEqual(fresh.notes.slice(freshAt),suffix);assert.deepEqual(wasm.saveMemory(fresh.memory).data,memory);assert.deepEqual(wasm.saveGlobals(fresh.list(),globals),final);
  console.log('PASS entryless sleeping callback snapshot: exact suffix/memory/globals, TIDs1..16, no prefix replay, immutable recipe, balanced pins');
}
async function boundaries(module){
  let exhausted;
  await assert.rejects(base.runtime(module,fixture({count:0}),e=>{exhausted=e;for(let i=0;i<80;i++)e.test_reserve_tls_index();assert.equal(e.test_reserve_tls_index(),-1);}),/Unsupported startup DLL static TLS/);
  assert.equal(new DataView(exhausted.memory.buffer).getUint32(exhausted.get_dll_lifecycle_table()+32,true),0,'allocation failure releases mapping pin');
  for(const [name,change]of[
    ['outside-callback',s=>s.dlls[0].bytes.writeUInt32LE(0xffffffff,s.dlls[0].arrayRva-0x1000+0x200)],
    ['characteristics',s=>{const b=s.dlls[0].bytes,t=b.readUInt32LE(0x58+96+9*8);b.writeUInt32LE(1,t-0x1000+0x200+20);}],
  ]){
    const spec=fixture({count:0});change(spec);let e,memory;
    await assert.rejects(base.runtime(module,spec,(x,m)=>{e=x;memory=m;}),/Unsupported startup DLL static TLS/,name);
    const view=new DataView(memory.buffer),life=e.get_dll_lifecycle_table();
    assert.equal(view.getUint32(life+32,true),0,name+' rollback pins');
    assert.notEqual(view.getUint32(life,true),2,name+' never LIVE');
    assert.equal(view.getUint32(e.get_dll_static_tls_table()+12,true),0,name+' no sealed generation');
  }
  for(const noTls of[false,true]){
    const spec=fixture({count:0,callbacks:false,noTls}),f=await base.runtime(module,spec),r=f.loaded[0],view=new DataView(f.memory.buffer);
    assert.equal(r.dllMain,0);assert.equal(view.getUint32(f.e.get_dll_lifecycle_table()+r.index*64+32,true),0);
    const op=dll.beginDllThreadNotification({exports:f.e,memoryBuffer:f.memory.buffer},2,f.loaded);assert(op);assert.equal(op.advance(1000).status,'completed');
    if(!noTls){for(let i=0;i<8000&&f.clock.exit===undefined;i++)f.step();assert.equal(f.clock.exit,37);}
  }
  console.log('PASS entryless invalid recipe rollback/empty-array/data-only/no-TLS notification boundaries');
}
async function cloneControls(module){
  const f=await base.runtime(module,fixture({count:0})),e=f.e,r=f.loaded[0],view=new DataView(f.memory.buffer),row=e.get_dll_static_tls_table()+r.index*16,life=e.get_dll_lifecycle_table()+r.index*64,recipe=view.getUint32(row+8,true);
  const peer=async()=>{const imports=f.makeImports(),instance=await WebAssembly.instantiate(module,imports),ex=instance.exports;imports.__setInstance(instance);ex.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());const storage=e.thread_allocate_tls_storage();assert(storage);ex.thread_attach_tls_storage(Number(storage&0xffffffffn),Number(storage>>32n));assert(ex.ensure_tls_slots());assert.equal(ex.get_current_thread_id(),2);return ex;};
  for(const [name,address]of[['row-generation',row+12],['module-generation',life+4],['slot-owner',row]]){const old=view.getUint32(address,true);view.setUint32(address,old+1,true);const ex=await peer();assert.equal(ex.thread_clone_exe_tls(0),0,name);assert.equal(ex.get_dll_tls_owned_blocks(),0);view.setUint32(address,old,true);}
  const old=e.guest_read32(recipe);e.guest_write32(recipe,old+1);const ex=await peer();assert.equal(ex.thread_clone_exe_tls(0),0);assert.equal(ex.get_dll_tls_owned_blocks(),0);e.guest_write32(recipe,old);
  assert.equal(e.seal_startup_dll_tls(r.index,r.generation+1),0);
  console.log('PASS entryless clone generation/slot-owner fail closed, no partial owned blocks');
}
async function primary(module){
  const {GuestThreadHost}=require('../lib/guest-thread-host'),{createHostImports}=require('../lib/host-imports');
  const spec=fixture(),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer,resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}},onExit(){}};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const host=new GuestThreadHost({module,memory,hostImports:imports.host,sigs:require('../lib/host-import-sigs.generated.json').sigs,workerUrl:path.resolve(__dirname,'../lib/guest-worker.js'),clockIntervalMs:0,log(){}});
  try{
    await host.start();assert.equal(await host.callExport('pending_context_arm_profile',EPOCH,2,0x400000),1);
    assert(await host.loadPe(spec.bytes,'ENTRY5640.EXE',5640));assert.equal(await host.callExport('get_current_thread_id'),1);
    const [r]=await host.loadDlls(spec.dlls,spec.bytes),d=spec.dlls[0],call=(n,...a)=>host.callExport(n,...a);
    assert.equal(r.dllMain,0);assert.equal(await call('pending_context_status',EPOCH),1);assert.equal(await call('pending_context_callback_entries'),1);assert.equal(await call('pending_context_callback_returns'),1);
    assert.equal(await call('guest_read32',r.loadAddr+d.failureRva),0);
    const mode=process.env.TLS5640_CONTROL;
    if(mode){const args=[EPOCH,r.loadAddr,r.loadAddr+d.callbackRva,2,0,r.generation,0];
      if(mode==='native-target')args[2]=r.loadAddr+d.inspectRva;
      if(mode==='native-entry0')args[2]=0;
      if(mode==='native-generation')args[5]++;
      if(mode==='native-owner')await call('set_current_thread_id',2);
      if(mode==='native-epoch')args[0]++;
      if(mode==='native-kind')await call('pending_context_loader_begin',...args.slice(0,5));else await call('pending_context_loader_tls_begin',...args);
      assert.equal(await call('pending_context_status',EPOCH),0,'forged native admission fails closed');
    }
    console.log('PASS actual primary CPU Worker profile2 entryless sealed target',mode||'startup');
  }finally{const link=host.link;await host.stop();assert(link._retirementComplete);}
}
async function native(mode){
  const {spawn}=require('node:child_process');const directory=process.env.EVIDENCE_DIR;
  assert(directory,'native evidence destination required');fs.mkdirSync(directory,{recursive:true});
  const spec=fixture(),exe=path.join(directory,'ENTRY5640.EXE'),dllPath=path.join(directory,spec.dlls[0].name);
  fs.writeFileSync(exe,spec.bytes);fs.writeFileSync(dllPath,spec.dlls[0].bytes);
  const common=['--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--trace-api=OutputDebugStringA','--max-seconds=30','--max-batches=1000000','--stuck-after=0'];
  const observer=path.resolve(__dirname,'helpers/startup-dll-tls-worker-observer-5548.cjs');
  let args=['--require',observer,'test/run.js','--exe='+exe,'--dlls='+dllPath,'--threads',...(mode==='serial'?['--threads-serial']:[]),...common],env={...process.env};
  if(mode.startsWith('child-')){
    const tree=path.join(directory,'vfs');fs.mkdirSync(tree);fs.writeFileSync(path.join(tree,'CHILD.EXE'),spec.bytes);fs.writeFileSync(path.join(tree,spec.dlls[0].name),spec.dlls[0].bytes);
    fs.writeFileSync(exe,require('./helpers/native-suspended-primary-pe.cjs')({flags:mode==='child-suspended'?4:0,code:37}));
    const protocol=path.join(directory,'protocol');fs.mkdirSync(protocol);
    env={...env,TLS5640_PRELOAD:'1',WINE_COM_PROTOCOL_DIR:protocol,NODE_OPTIONS:'--require='+__filename+' --require='+observer};
    args=['--require',__filename,'--require',observer,'test/run.js','--exe='+exe,'--vfs-tree='+tree,'--spawn-processes',...common,'--pipe-child-args=--threads --threads-serial --dlls='+path.join(tree,spec.dlls[0].name)+' --trace-api=OutputDebugStringA --tls5640-receipts='+process.env.DLL_TLS_WORKER_RECEIPTS];
  }
  const p=spawn(process.execPath,args,{env,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
  const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
  fs.writeFileSync(path.join(directory,'terminal.json'),JSON.stringify({terminal,args,stdout,stderr},null,2));
  assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);assert.doesNotMatch(stdout+stderr,/5640:FAIL|5400:FAIL|CRASH|\[max-seconds\]/);assert.match(stdout,/5640:PASS/);
  if(mode.startsWith('child-')){assert.match(stdout,/5640:child:entryless-sealed-TLS-authenticated/);assert.match(stdout,/5400:parent:done/);const protocol=path.join(directory,'protocol');const waits=fs.readdirSync(protocol).filter(n=>/^native-child-.*-wait.json$/.test(n));assert(waits.length);for(const file of waits){const w=JSON.parse(fs.readFileSync(path.join(protocol,file)));assert(w.actualWait&&w.closed&&w.stdoutEOF&&w.stderrEOF);}}
  const events=fs.readdirSync(process.env.DLL_TLS_WORKER_RECEIPTS).flatMap(f=>fs.readFileSync(path.join(process.env.DLL_TLS_WORKER_RECEIPTS,f),'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s))),created=events.filter(e=>e.type==='created');assert.equal(created.length,15);
  for(const c of created)for(const type of['exit','joined'])assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type===type));
  console.log('PASS entryless native',mode,'TIDs1..16/15 actual Worker exits and terminate-Promise joins');
}
async function armedSnapshot(module,globals){
  const spec=fixture(),boot=()=>base.runtime(module,spec,e=>assert.equal(e.pending_context_arm_profile(EPOCH,2,0x400000),1));
  const f=await boot(),e=f.e,r=f.loaded[0],d=spec.dlls[0],view=new DataView(f.memory.buffer),block=view.getUint32(e.get_dll_static_tls_table()+r.index*16+4,true);
  const template=[0x31,0x42,0x53,0x64,0x75,0x86,0x97,0xa8,0,0,0,0];template.forEach((v,i)=>new Uint8Array(f.memory.buffer,e.guest_to_wasm(block+i),1)[0]=v);
  for(let i=0;i<32;i+=4)e.guest_write32(r.loadAddr+d.rowsRva+32+i,0);
  const opts={exports:e,memoryBuffer:f.memory.buffer},op=dll.beginDllThreadNotification(opts,2,f.loaded);
  for(let i=0;i<1000&&!(op.frame?.phase==='parked'&&e.get_sleep_yielded());i++)op.advance(1000);
  assert.equal(op.frame?.phase,'parked');assert(op.frame.coverageToken);const codec=require('../lib/snapshot/codec'),encoded=codec.encode(op),savedMemory=wasm.saveMemory(f.memory).data,savedGlobals=wasm.saveGlobals([e],globals);
  for(const[name,change]of[['epoch',s=>s.frame.nativeEpoch++],['token',s=>s.frame.coverageToken++],['parent',s=>s.frame.savedEip++],['dual-reason',s=>{s.reason=3;s.frame.reason=3;}]]){const s=codec.decode(encoded.json,encoded.blobs);change(s);assert.throws(()=>dll.restoreDllThreadNotification(opts,s),/DLL notification snapshot/,name);wasm.restoreMemory(f.memory,savedMemory);wasm.restoreGlobals([e],globals,savedGlobals);}
  const complete=(f,op)=>{for(let i=0;i<1000&&!op.terminal;i++){f.e.clear_yield();op.advance(1000);}assert.equal(op.terminal?.status,'completed');assert.equal(f.e.pending_context_status(EPOCH),1);assert.equal(f.e.pending_context_callback_entries(),2);assert.equal(f.e.pending_context_callback_returns(),2);};
  complete(f,op);const memory=wasm.saveMemory(f.memory).data,final=wasm.saveGlobals([e],globals);
  const fresh=await boot();wasm.restoreMemory(fresh.memory,savedMemory);wasm.restoreGlobals([fresh.e],globals,savedGlobals);const restored=dll.restoreDllThreadNotification({exports:fresh.e,memoryBuffer:fresh.memory.buffer},codec.decode(encoded.json,encoded.blobs));complete(fresh,restored);
  assert.deepEqual(wasm.saveMemory(fresh.memory).data,memory);assert.deepEqual(wasm.saveGlobals([fresh.e],globals),final);console.log('PASS armed entryless Sleep snapshot and native epoch/token/parent/reason controls (diagnostic-only primary reason2)');
}
async function control(module,mode){
  const f=await base.runtime(module,fixture({count:1})),e=f.e,r=f.loaded[0],d=f.spec.dlls[0],view=new DataView(f.memory.buffer),row=e.get_dll_static_tls_table()+r.index*16,slot=view.getUint32(row,true)-1;
  if(mode==='duplicate'){e.guest_write32(r.loadAddr+d.rowsRva+2*32,1);}
  else if(mode==='premature')f.manager._notifyThreadDetach=t=>{t._dllDetachNotified=true;return true;};
  else if(mode==='skipped'){const tail=e.get_startup_dll_tls_callbacks(r.index,r.generation);e.guest_write32(tail,0);}
  else {const spawn=f.manager.spawnPending.bind(f.manager);let changed=false;f.manager.spawnPending=(...a)=>{const result=spawn(...a);if(!changed){const t=[...f.manager.threads.values()].find(t=>t.instance);if(t){changed=true;const ex=t.instance.exports,cell=ex.get_tls_slots()+slot*4,block=ex.guest_read32(cell);if(mode==='wrong-slot')ex.guest_write32(cell,0);else new Uint8Array(f.memory.buffer,ex.guest_to_wasm(block+(mode==='wrong-zero'?8:0)),1)[0]=0x7f;}}return result;};}
  finish(f);throw Error('control survived '+mode);
}
async function main(){
  const bytes=fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm');
  if(process.env.TLS5640_BASELINE){const spec=fixture();assert.equal(spec.dlls[0].bytes.readUInt32LE(0x58+16),0);assert.equal(spec.bytes.readUInt32LE(0x58+96+9*8),0);await assert.rejects(base.runtime(await WebAssembly.compile(bytes),spec),/one DLL with an entry point/);console.log('BASELINE RED valid entryless authored DLL explicitly rejected after checked EXE load');return;}
  if(process.env.TLS5640_PRIMARY)return primary(await WebAssembly.compile(bytes));
  if(process.env.TLS5640_NATIVE)return native(process.env.TLS5640_NATIVE);
  const twin=wasm.prepareModuleBytes(bytes),globals=wasm.mutableGlobals(twin),module=await WebAssembly.compile(twin);
  if(process.env.TLS5640_CONTROL)return control(module,process.env.TLS5640_CONTROL);
  if(process.env.TLS5640_ARMED_SNAPSHOT)return armedSnapshot(module,globals);
  await boundaries(module);
  await cloneControls(module);
  await cooperative(module,globals);
}
if(require.main===module)require('./helpers/tls-fixture-cleanup-5864.cjs')(main).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={finish,verify};
