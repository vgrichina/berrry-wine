'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('./helpers/startup-dll-tls-callbacks-5576.cjs');
const {createHostImports}=require('../lib/host-imports');
const {checkLoadPeEntry}=require('../lib/process-boot');
const dll=require('../lib/dll-loader');
const wasm=require('../lib/snapshot/wasm-state');
const base=require('./test-startup-dll-tls-5548.cjs');
async function baseline(module){
  const spec=fixture(),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer,resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const instance=await WebAssembly.instantiate(module,imports),e=instance.exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),spec.bytes.length).set(spec.bytes);
  const actual=e.load_pe(spec.bytes.length);checkLoadPeEntry(actual);
  assert.equal(e.get_current_thread_id(),1);
  assert.throws(()=>dll.loadDlls(e,memory.buffer,spec.bytes,spec.dlls,()=>{}),/Unsupported startup DLL static TLS: TLS5576.dll/);
  console.log('BASELINE RED checked load_pe=',actual,'TID=',e.get_current_thread_id(),'startup seal rejects nonempty authored DLL TLS callback array');
}
function verify(f,complete=false){
  const d=f.spec.dlls[0],r=f.loaded[0],e=f.e,read=offset=>e.guest_read32(r.loadAddr+offset)>>>0;
  assert.equal(read(d.failureRva),0,d.failures[read(d.failureRva)-1]);
  assert.equal(read(d.indexRva-4),0x12345678);assert.equal(read(d.indexRva+4),0x87654321);
  assert.equal(read(d.sourceRva),0x64636261);assert.equal(read(d.sourceRva+17),0x74737271);
  const table=new DataView(f.memory.buffer),row=e.get_dll_static_tls_table()+r.index*16;
  const slot=table.getUint32(row,true)-1,recipe=table.getUint32(row+8,true);
  assert.equal(table.getUint32(row+12,true),r.generation);assert.equal(e.guest_read32(recipe),r.generation);
  assert.equal(e.guest_read32(recipe+4),slot);assert.equal(read(d.indexRva),slot);
  for(let i=0;i<13;i++)assert.equal(new Uint8Array(f.memory.buffer,e.guest_to_wasm(recipe+16+i),1)[0],0x20+i,'immutable template');
  const tail=e.get_startup_dll_tls_callbacks(r.index,r.generation);assert(tail);assert.equal(e.guest_read32(tail),1);assert.equal(e.guest_read32(tail+4)>>>0,r.loadAddr+d.callbackRva);
  if(complete){
    const blocks=new Set([read(d.rowsRva+32+20)]);
    for(let tid=1;tid<=f.spec.count+1;tid++){
      const values=Array.from({length:5},(_,i)=>read(d.rowsRva+tid*32+i*4));
      assert.deepEqual(values,tid===1?[1,1,1,0,0]:[1,1,1,1,1],'exact once callback/entry counters TID '+tid);
      assert.equal(read(d.rowsRva+tid*32+24),tid===1?1:2,'reason');
      assert.equal(read(d.rowsRva+tid*32+28),tid===1?1:2,'DllMain after TLS suffix');
      if(tid>1){const block=read(d.rowsRva+tid*32+20);assert(block);assert(!blocks.has(block),'private writable bytes');blocks.add(block);}
    }
    for(const t of f.manager.threads.values()){assert.equal(t.state,'exited');assert.equal(t.exitCode>>>0,0xfedcba98);assert.equal(t.instance.exports.get_dll_tls_owned_blocks(),0);}
  }
}
function step(f){
  const frames=[...f.manager.threads.values()].filter(t=>t._dllAttachOperation?.frame).map(t=>[t,t._dllAttachOperation,t._dllAttachOperation.frame]);
  f.step();verify(f);
  for(const[t,op,frame]of frames)if(!op.frame&&t.state!=='exited'){
    const e=t.instance.exports;assert.equal(e.get_eip(),frame.savedEip);assert.equal(e.get_esp(),frame.savedEsp);
    for(const[n,v]of[...frame.savedRegs,...frame.savedControl])assert.equal(e['get_'+n](),v,n);
    assert.equal(e.get_yield_reason(),frame.savedYield);assert.equal(e.get_yield_flag(),frame.savedYieldFlag);
  }
}
function finish(f){for(let i=0;i<8000&&f.clock.exit===undefined;i++)step(f);assert.equal(f.clock.exit,37,JSON.stringify(f.notes));assert.equal(f.e.guest_read32(f.spec.done)>>>0,0x55760001);verify(f,true);}
async function exercise(module,globals){
  const spec=fixture(),f=await base.runtime(module,spec);
  // Destroy both mutable originals after capture. Later threads must still
  // receive the initial bytes and original callback target.
  const r=f.loaded[0],d=spec.dlls[0];
  f.e.guest_write32(r.loadAddr+d.arrayRva,0);
  f.e.guest_write32(r.loadAddr+d.sourceRva+4,0xffffffff);
  let sleeping;
  for(let i=0;i<2000&&!sleeping;i++){step(f);sleeping=[...f.manager.threads.values()].find(t=>t._dllAttachOperation?.frame?.phase==='parked'&&t.sleepUntil>f.clock.now);}
  assert(sleeping,'actual sleeping DLL TLS callback');assert.equal(sleeping._dllAttachOperation.row.dllTls,true);
  const frame=structuredClone(sleeping._dllAttachOperation.frame);assert.equal(frame.lpReserved,0);assert.equal(frame.reason,2);assert.equal(frame.loadAddr,r.loadAddr);assert.equal(frame.dllMain>>>0,r.loadAddr+d.callbackRva);
  const codec=require('../lib/snapshot/codec'),op=sleeping._dllAttachOperation;
  for(const[name,change]of[
    ['target',s=>{s.row.dllMain=r.dllMain;s.frame.dllMain=r.dllMain;}],
    ['generation',s=>{s.row.generation++;}],['owner',s=>{s.owner++;}],
    ['cursor',s=>{s.cursor++;}],['context',s=>{delete s.frame.savedEsp;}],
  ]){const encoded=codec.encode(op),s=codec.decode(encoded.json,encoded.blobs);change(s);assert.throws(()=>dll.restoreDllThreadNotification({exports:sleeping.instance.exports,memoryBuffer:f.memory.buffer},s),/DLL.*snapshot/,name);}
  const snap=base.capture(f,globals),at=f.notes.length;
  finish(f);const suffix=f.notes.slice(at),memory=wasm.saveMemory(f.memory).data,finalGlobals=wasm.saveGlobals(f.list(),globals);
  const fresh=await base.restore(module,spec,snap,globals),freshAt=fresh.notes.length;finish(fresh);
  assert.deepEqual(fresh.notes.slice(freshAt),suffix,'exact public suffix');assert.deepEqual(wasm.saveMemory(fresh.memory).data,memory,'exact final memory');assert.deepEqual(wasm.saveGlobals(fresh.list(),globals),finalGlobals,'exact continuation');
  console.log('PASS one sleeping callback original/fresh snapshot, exact memory/globals/public suffix, TIDs1..16, original template/callbacks, normal DWORD joins');
}
async function control(module,mode){
  const f=await base.runtime(module,fixture({count:1})),e=f.e,r=f.loaded[0],slot=new DataView(f.memory.buffer).getUint32(e.get_dll_static_tls_table()+r.index*16,true)-1;
  if(mode==='premature-completion')f.manager._notifyThreadDetach=t=>{t._dllDetachNotified=true;return true;};
  else{
    const spawn=f.manager.spawnPending.bind(f.manager);let changed=false;
    f.manager.spawnPending=(...args)=>{const result=spawn(...args);if(!changed){const t=[...f.manager.threads.values()].find(t=>t.instance);if(t){changed=true;const ex=t.instance.exports,cell=ex.get_tls_slots()+slot*4,block=ex.guest_read32(cell);if(mode==='wrong-slot')ex.guest_write32(cell,0);else new Uint8Array(f.memory.buffer,ex.guest_to_wasm(block+(mode==='wrong-zero'?13:0)),1)[0]=0x7f;}}return result;};
  }
  finish(f);throw Error('control survived '+mode);
}
async function boundaries(module){
  for(const mode of['main-exe-tls','outside-target']){
    const spec=fixture({count:1}),d=spec.dlls[0];
    if(mode==='main-exe-tls'){
      const source=require('./helpers/pe-tls-threads-5516.cjs')();
      spec.bytes=source.bytes;
    }
    else d.bytes.writeUInt32LE(0xffffffff,d.arrayRva-0x1000+0x200);
    await assert.rejects(base.runtime(module,spec),mode==='main-exe-tls'?/one DLL and no main EXE TLS/:/Unsupported startup DLL static TLS/,mode);
  }
  console.log('PASS explicit main-EXE-TLS/outside-target startup callback boundaries');
}
async function native(){
  const path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
  const dir=process.env.EVIDENCE_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'tls5576-'));
  try{for(const serial of[true,false]){
    const folder=path.join(dir,serial?'serial':'parallel');fs.mkdirSync(folder,{recursive:true});
    const spec=fixture(),exe=path.join(folder,'TLS5576.EXE'),d=path.join(folder,spec.dlls[0].name);fs.writeFileSync(exe,spec.bytes);fs.writeFileSync(d,spec.dlls[0].bytes);
    const workers=path.join(folder,'workers');fs.mkdirSync(workers);
    const now=Date.now()/1000,args=['tools/native-supervise.cjs',path.join(folder,'native'),String(now+40),String(now+50),'--grace=2','--',process.execPath,'--require',path.resolve('test/helpers/startup-dll-tls-worker-observer-5548.cjs'),'test/run.js','--exe='+exe,'--dlls='+d,'--no-build','--wasm='+path.resolve(process.env.QUERY_WASM||'build/wine-assembly.wasm'),'--threads',...(serial?['--threads-serial']:[]),'--quiet-api','--quiet-blocks','--no-renderer','--no-audio','--trace-api=OutputDebugStringA','--max-seconds=30','--max-batches=1000000','--stuck-after=0'];
    const p=spawn(process.execPath,args,{env:{...process.env,DLL_TLS_WORKER_RECEIPTS:workers},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);
    const terminal=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',(code,signal)=>resolve({code,signal,stdoutEOF:p.stdout.readableEnded,stderrEOF:p.stderr.readableEnded}));});
    fs.writeFileSync(path.join(folder,'stdout.log'),stdout);fs.writeFileSync(path.join(folder,'stderr.log'),stderr);fs.writeFileSync(path.join(folder,'terminal.json'),JSON.stringify({terminal,args},null,2));
    const receipt=JSON.parse(fs.readFileSync(path.join(folder,'native/receipt.json')));assert.equal(receipt.leaked,false);assert.equal(terminal.code,0,stdout+stderr);assert(terminal.stdoutEOF&&terminal.stderrEOF);
    for(const pid of receipt.tracked)assert.throws(()=>process.kill(pid,0),/ESRCH/);
    assert.doesNotMatch(stdout+stderr,/5576:FAIL:|CRASH|\[max-seconds\]/);assert.match(stdout,/5576:PASS/);assert.match(stdout,/\[Exit\] code=37/);
    const events=fs.readdirSync(workers).flatMap(f=>fs.readFileSync(path.join(workers,f),'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s))),created=events.filter(e=>e.type==='created');assert.equal(created.length,15,'fifteen created guest threads; CLI primary remains cooperative');
    for(const c of created){for(const type of['exit','joined'])assert(events.some(e=>e.pid===c.pid&&e.id===c.id&&e.type===type),'actual guest Worker '+type);}
    console.log('PASS',serial?'serial':'parallel','TIDs1..16/public normal completion/actual labelled Worker joins',created.length);
  }}finally{if(!process.env.EVIDENCE_DIR)fs.rmSync(dir,{recursive:true,force:true});}
}
async function main(){const bytes=fs.readFileSync(process.env.QUERY_WASM||'build/wine-assembly.wasm');
  if(process.env.TLS5576_BASELINE){await baseline(await WebAssembly.compile(bytes));return;}
  if(process.env.TLS5576_NATIVE){await native();return;}
  const twin=wasm.prepareModuleBytes(bytes),globals=wasm.mutableGlobals(twin),module=await WebAssembly.compile(twin);
  if(process.env.TLS5576_CONTROL){await control(module,process.env.TLS5576_CONTROL);return;}
  await boundaries(module);
  await exercise(module,globals);
}
if(require.main===module)require('./helpers/tls-fixture-cleanup-5864.cjs')(main).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={baseline,finish,verify};
