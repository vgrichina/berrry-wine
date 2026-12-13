'use strict';
// Authored PE public-API completion and bounded output; emulator COMPARISON ONLY.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {makeCase,makeRunner,CASES}=require('../tools/gen-thread-return-reference');
const {checkLoadPeEntry}=require('../lib/process-boot');
const {createHostImports}=require('../lib/host-imports');
const {VirtualFS}=require('../lib/filesystem');
const {ThreadManager}=require('../lib/thread-manager');

// Parse the image independently, rather than trusting generator metadata.
function inspect(b,expected) {
  assert.equal(b.toString('ascii',0,2),'MZ');const nt=b.readUInt32LE(60);
  assert.equal(b.readUInt32LE(nt),0x4550);assert.equal(b.readUInt16LE(nt+4),0x14c);
  assert.equal(b.readUInt16LE(nt+6),1);const o=nt+24,s=o+b.readUInt16LE(nt+20);
  assert.equal(b.readUInt16LE(o),0x10b);assert.equal(b.readUInt16LE(o+68),2);
  assert.equal(b.readUInt16LE(o+48),4);assert.equal(b.readUInt16LE(o+50),0);
  assert.equal(b.readUInt32LE(nt+8),0,'deterministic timestamp');
  const va=b.readUInt32LE(s+12),raw=b.readUInt32LE(s+20),size=b.readUInt32LE(s+16);
  const offset=rva=>{assert(rva>=va&&rva<va+size);return rva-va+raw;};
  const string=at=>b.toString('ascii',at,b.indexOf(0,at));
  const d=offset(b.readUInt32LE(o+104));assert.equal(string(offset(b.readUInt32LE(d+12))),'KERNEL32.dll');
  assert.deepEqual(b.subarray(d+20,d+40),Buffer.alloc(20),'one import DLL');
  const names=[];let t=offset(b.readUInt32LE(d));
  for(let i=0;i<32;i++,t+=4){const r=b.readUInt32LE(t);if(!r)break;assert.equal(r>>>31,0);names.push(string(offset(r)+2));}
  assert.deepEqual([...names].sort(),[...expected].sort());
  for(const i of [0,2,9,13,14])assert.equal(b.readUInt32LE(o+96+i*8),0,'no exports/resources/TLS/delay/CLR');
  assert.equal(b.readUInt32LE(o+28),0x400000);assert.equal(b.readUInt32LE(o+96+5*8),0,'fixed base, no relocations');
  assert(size<=16384&&b.length<=16896,'small standalone image');
  return {offset,entry:0x400000+b.readUInt32LE(o+16)};
}
const childImports=['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess',
  'CreateThread','ResumeThread','WaitForSingleObject','GetExitCodeThread','ExitThread'];
const runnerImports=['CreateFileA','WriteFile','CloseHandle','SetLastError','GetLastError','ExitProcess',
  'CreateProcessA','WaitForSingleObject','GetExitCodeProcess','TerminateProcess'];
function fields(text) {
  assert(text.length<2048);const rows=text.split('\r\n').filter(Boolean),out={};
  for(const row of rows){const m=/^([A-Za-z.]+)=([0-9A-F]{8})$/.exec(row);assert(m,row);assert(!(m[1] in out),'no duplicate key');out[m[1]]=parseInt(m[2],16);}
  return out;
}
async function comparison(module,name) {
  const fixture=makeCase(name),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS();vfs.cwd='c:\\probe';vfs.dirs.add('c:\\probe');
  let processCode=null,tm;
  const ctx={vfs,getMemory:()=>memory.buffer,onExit:c=>{processCode=c>>>0;}};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  Object.assign(imports.host,{
    create_thread:(...a)=>tm.createThread(...a),resume_thread:h=>tm.resumeThread(h),
    wait_single:(h,ms)=>tm.waitSingle(h,ms),get_exit_code_thread:h=>tm.getExitCodeThread(h),
    process_ctl:(op,h,tid)=>{const q=tm.queryExitCodeThread(h,tid);return op===13?q.status:op===14?q.code:-6;},
    exit_thread:c=>tm.exitThread(c),
  });
  const instance=new WebAssembly.Instance(module,imports),e=instance.exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),fixture.image.length).set(fixture.image);
  assert(checkLoadPeEntry(e.load_pe(fixture.image.length)),'load_pe initializes actual PE entry');e.set_api_log(0);
  assert.equal(e.get_current_thread_id(),1,'real main TID');
  tm=new ThreadManager(module,memory,instance,()=>imports);tm._log=()=>{};
  try {
    for(let i=0;i<256&&processCode===null;i++) {
      if(e.get_yield_reason()===1)tm.checkMainYield();
      else if(e.get_yield_reason()===10)e.clear_yield();
      if(!e.get_yield_reason())e.run(4096);
      await tm.spawnPending();tm.runSlice(4096);
    }
    assert.notEqual(processCode,null,'bounded process completion');
    const thread=[...tm.threads.values()][0];assert(thread);assert.equal(thread.tid+1,2,'real secondary TID');
    const files=[...vfs.files.entries()];assert.equal(files.length,1,'only the chosen local output');
    assert.equal(files[0][0],'c:\\probe\\'+name+'.txt');
    const text=Buffer.from(files[0][1].data).toString('ascii'),r=fields(text);
    assert(text.length<=fixture.maximumTextBytes,'bounded WriteFile output');
    assert(r['create.handle']);assert.equal(r['create.lastError'],0);assert.equal(r['create.tid'],2);
    assert.equal(r['entry.parameter'],0x00b2dd44);assert(r['entry.esp']);
    assert.equal(r['entry.stackSanity'],1);assert.equal(r['caller.afterCreate'],1);assert.equal(r['caller.afterCompletion'],1);
    assert.equal(r['resume.previous'],1);assert.equal(r['wait.result'],0);assert.equal(r['getExit.ok'],1);
    // Frozen emulator observations, NEVER a Windows oracle or ABI decision.
    assert.equal(r['thread.exitCode'],name==='ret'?1:0xffffffff);
    assert.equal(processCode,name==='ret'?21:0);assert.equal(r['process.result'],processCode);
    return {reference:false,platform:'wine-assembly cooperative comparison only',name,processCode,fields:r,text};
  } finally {ctx.stopAudio?.();tm.closeNamedEventAuthority();}
}
async function helperOwners(module) {
  // The actual authored ThreadProc body, on every initialized cache/register
  // arena. No synthetic large TID or thread-manager return classification.
  const fixture=makeCase('r4'),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS(),ctx={vfs,getMemory:()=>memory.buffer};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),fixture.image.length).set(fixture.image);
  assert(checkLoadPeEntry(e.load_pe(fixture.image.length)));
  const meta=[e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks()];
  const stack=e.guest_alloc(4096)+2048;
  const raw=fixture.image,nt=raw.readUInt32LE(60),o=nt+24,entry=raw.readUInt32LE(o+16);
  const codeAt=entry-0x1000-fixture.pe.labels.get('entry');
  const body=0x401000+codeAt+fixture.pe.labels.get('threadEntry');
  // Provide a regular VFS output handle (same host API backing) for
  // scalar-body coverage; public CreateFile is exercised by comparison above.
  const file=vfs.createFileResult('c:\\owners.txt',0x40000000,2);assert(file.handle);
  e.guest_write32(fixture.pe.addr('file'),file.handle);
  try {
    for(let n=0;n<16;n++) {
      e.init_thread(n,...meta);assert.equal(e.get_current_thread_id(),n+1);
      e.guest_write32(stack,0);e.guest_write32(stack+4,0x00b2dd44);
      e.set_esp(stack);e.set_eip(body);e.clear_yield();
      for(let i=0;i<32&&e.get_eip()&&!e.get_yield_reason();i++)e.run(512);
      assert.equal(e.get_eip(),0,'authored RET4 reaches seeded caller');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_eax()>>>0,0xffffffff);assert.equal(e.get_esp(),stack+8);
      assert.equal(e.guest_read32(fixture.pe.addr('parameter'))>>>0,0x00b2dd44);
    }
  } finally {ctx.stopAudio?.();}
}
function loadRunner(module) {
  // A different process image needs a fresh process instance, not a second
  // load_pe on the scalar owner's already initialized TID16 instance.
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer};const imports=createHostImports(ctx);imports.host.memory=memory;
  const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  try {
    const runner=makeRunner().image;
    new Uint8Array(memory.buffer,e.get_staging(),runner.length).set(runner);
    assert(checkLoadPeEntry(e.load_pe(runner.length)),'native runner also passes fresh-process LoadPE contract');
  } finally {ctx.stopAudio?.();}
}
(async()=>{
  for(const name of CASES) {
    const f=makeCase(name),p=inspect(f.image,childImports);
    assert.deepEqual(f.image,makeCase(name).image,'deterministic recovery');
    const terminal=p.offset(p.entry-0x400000+f.pe.labels.get('threadTerminal')-f.pe.labels.get('entry'));
    const signature=f.image.subarray(terminal,terminal+(name==='r4'?8:name==='ret'?6:12));
    assert.deepEqual(signature.subarray(0,5),Buffer.from('b8ffffffff','hex'));
    if(name==='r4')assert.deepEqual(signature.subarray(5),Buffer.from('c20400','hex'));
    if(name==='ret')assert.deepEqual(signature.subarray(5),Buffer.from('c3','hex'));
    if(name==='exit')assert.deepEqual(signature.subarray(5,8),Buffer.from('50ff15','hex'));
    for(const other of CASES.filter(x=>x!==name))assert(!f.image.includes(Buffer.from(other+'.exe\0')),'one case per process');
    assert(f.maximumTextBytes<2048);
  }
  const runner=makeRunner();inspect(runner.image,runnerImports);assert(runner.maximumTextBytes<2048);
  console.log('PASS deterministic PE32, Win4 subsystem, exact ordinary imports, isolated entry endings, bounded outputs');
  const module=await WebAssembly.compile(fs.readFileSync(process.env.THREAD_REFERENCE_MODULE||'build/wine-assembly.wasm'));
  const rows=[];for(const name of CASES)rows.push(await comparison(module,name));
  await helperOwners(module);
  loadRunner(module);
  if(process.env.THREAD_REFERENCE_OBSERVATIONS)fs.writeFileSync(process.env.THREAD_REFERENCE_OBSERVATIONS,JSON.stringify(rows,null,2)+'\n');
  console.log(JSON.stringify(rows.map(({text,...r})=>r)));
  console.log('PASS public CreateThread/Wait/GetExitCode/WriteFile completion, caller sentinel, actual initialized TIDs1..16; COMPARISON ONLY, Windows98 PENDING');
})().catch(e=>{console.error(e);process.exitCode=1;});
