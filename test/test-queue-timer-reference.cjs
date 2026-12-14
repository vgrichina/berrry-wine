'use strict';
// Static PE/ABI/bounds + synthetic file protocol only. No native-answer oracle.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto'),cp=require('node:child_process');
const {makeProbe,generate,decode,SCHEMA,QUEUE_CASES,TIMER_CASES,CONFLICT_MAP,TIMER_CONFLICT_MAP}=require('../tools/gen-queue-timer-reference.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function inspect(image){
  assert.equal(image.toString('ascii',0,2),'MZ');const nt=image.readUInt32LE(60),o=nt+24,s=o+224;
  assert.equal(image.readUInt32LE(nt),0x4550);assert.equal(image.readUInt16LE(nt+4),0x14c);assert.equal(image.readUInt16LE(nt+6),1);assert.equal(image.readUInt32LE(nt+8),0);
  assert.equal(image.readUInt16LE(nt+20),224);assert.equal(image.readUInt16LE(o),0x10b);assert.equal(image.readUInt16LE(o+68),2);assert.equal(image.readUInt16LE(o+48),4);assert.equal(image.readUInt32LE(o+28),0x400000);assert.equal(image.readUInt16LE(nt+22)&1,1);
  assert(image.length<1024*1024);const raw=image.readUInt32LE(s+20),rva=image.readUInt32LE(s+12),size=image.readUInt32LE(s+16);assert.equal(raw,512);assert.equal(rva,4096);assert(raw+size<=image.length);
  const offset=x=>{assert(x>=rva&&x<rva+size);return x-rva+raw;},cstr=x=>{const end=image.indexOf(0,x);assert(end>=x&&end-x<128);return image.toString('ascii',x,end);};
  const actual={},iat=new Map();let d=offset(image.readUInt32LE(o+104));
  for(let i=0;i<3;i++,d+=20){if(!image.readUInt32LE(d)){assert.equal(i,2);break;}const dll=cstr(offset(image.readUInt32LE(d+12))),names=[];let t=offset(image.readUInt32LE(d)),a=image.readUInt32LE(d+16)+0x400000;for(let j=0;j<64;j++,t+=4,a+=4){const x=image.readUInt32LE(t);if(!x)break;assert.equal(x>>>31,0);const n=cstr(offset(x)+2);names.push(n);iat.set(n,a);}assert(!actual[dll]);actual[dll]=names;}
  assert.deepEqual(actual,{
    'KERNEL32.dll':['GetModuleHandleA','GetModuleFileNameA','GetProcAddress','LoadLibraryA','FreeLibrary','GetVersionExA','GetTickCount','GetCurrentThreadId','GetLastError','SetLastError','GetCommandLineA','lstrlenA','lstrcmpA','CreateDirectoryA','CreateFileA','WriteFile','FlushFileBuffers','CloseHandle','Sleep','CreateThread','CreateEventA','SetEvent','WaitForSingleObject','GetExitCodeThread','ExitThread','ExitProcess'],
    'USER32.dll':['RegisterClassA','CreateWindowExA','DefWindowProcA','DestroyWindow','PeekMessageA','GetMessageA','PostMessageA','PostQuitMessage','SetTimer','KillTimer'],
  });
  for(const n of [0,2,5,9,13,14])assert.equal(image.readUInt32LE(o+96+8*n),0,'no resources/relocations/TLS/delay/CLR');
  assert(require('../lib/pe').readPE(image));const entry=0x400000+image.readUInt32LE(o+16);assert(entry>=0x401000&&entry<0x400000+rva+size);return {entry,iat};
}
function structural(){
  const f=makeProbe();assert.deepEqual(f.image,makeProbe().image);inspect(f.image);const b=Buffer.from(f.pe.code),at=n=>f.pe.labels.get(n);
  const word=v=>{const x=Buffer.alloc(4);x.writeUInt32LE(v>>>0);return x;},push=v=>Buffer.concat([Buffer.from([0x68]),word(v)]),mem=n=>Buffer.concat([Buffer.from([0xff,0x35]),word(f.pe.addr(n))]),api=n=>Buffer.concat([Buffer.from([0xff,0x15]),word(f.pe.iat.get(n))]);
  assert.deepEqual(b.subarray(at('queueWorker'),at('queueWorker')+8),Buffer.from('5589e5535657fce8','hex'),'worker saves nonvolatile registers and clears DF');
  assert.deepEqual(b.subarray(at('createWindows')-7,at('createWindows')),Buffer.from('5f5e5b5dc20400','hex'),'worker natural stdcall4 return');
  assert.deepEqual(b.subarray(at('wndproc'),at('initMsg')),Buffer.concat([Buffer.from([0xff,0x25]),word(f.pe.iat.get('DefWindowProcA'))]),'exact stdcall16 tail-forward');
  assert(b.includes(Buffer.concat([push(0),mem('interval'),mem('timerID'),mem('B'),api('SetTimer')])),'SetTimer(HWND,ID,UINT,NULL) ABI');
  assert(b.includes(Buffer.concat([mem('timerID'),mem('B'),api('KillTimer')])),'KillTimer original HWND/ID ABI');
  assert(b.includes(Buffer.concat([push(0x5524),push(0xfab05524),push(0x400),mem('filter'),api('PostMessageA')])),'own matching fallback ABI');
  assert(b.includes(Buffer.concat([mem('max'),mem('min'),mem('filter'),push(f.pe.addr('msg')),api('GetMessageA')])),'GetMessage argument order');
  assert(!b.subarray(0,at('queueWorker')).includes(api('GetMessageA')),'main cannot enter blocking GetMessage');
  assert(!b.subarray(at('writeRecord')).includes(api('WriteFile')),'worker append publishes memory only');
  assert(b.subarray(at('finish'),at('finishOwner')).includes(Buffer.concat([Buffer.from([0x87,0x05]),word(f.pe.addr('finalizing'))])),'one atomic finisher on authored storage');
  assert(at('resolvedFilter')<at('prefixLoop'),'resolve owned HWNDs before publication and production');
  assert(b.includes(Buffer.concat([push(0x5524),push(0xfab05524),push(0x400),mem('tid'),Buffer.from([0xff,0x15]),word(f.pe.addr('postThread'))])),'owned-thread fallback ABI');
  for(const [name,value]of [['drainMin',0x10],['drainMax',0x12]])assert(b.subarray(at('queueWorker'),at('workerFailure')).includes(Buffer.concat([Buffer.from([0xb8]),word(value),Buffer.from([0xa3]),word(f.pe.addr(name))])),'later-content scan includes containing fallback and quit');
  assert.equal(SCHEMA.runtimeMs,55000);assert.equal(SCHEMA.ownerOuterSeconds,75);assert.equal(SCHEMA.maxRecords*SCHEMA.recordBytes,524288);
  assert.equal(QUEUE_CASES.length,45);assert.deepEqual(QUEUE_CASES.map(c=>c.id),Array.from({length:45},(_,i)=>i+1));
  for(const mode of ['get','peek-keep','peek-remove'])for(const prefix of [3,66])assert(QUEUE_CASES.some(c=>c.producer==='post-null'&&c.filter==='B'&&c.prefix===prefix&&c.mode===mode),'retained nine conflicts mapped');
  assert.deepEqual(TIMER_CASES.map(c=>c.interval),[0,1,9,10,55,65535,0x7ffffffe,0x7fffffff,0x80000000,0xffffffff]);
  assert.equal(CONFLICT_MAP.length,9);assert.equal(new Set(CONFLICT_MAP.map(c=>c.nativeCaseID)).size,6);
  assert.equal(TIMER_CONFLICT_MAP.length,18);assert.equal(new Set(TIMER_CONFLICT_MAP.map(c=>c.nativeCaseID)).size,5);
  assert([...QUEUE_CASES,...TIMER_CASES].every(c=>!('expected' in c)));
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'queue-timer-5524-'));
  try{
    const first=generate(path.join(tmp,'a')),second=generate(path.join(tmp,'b'));assert.deepEqual(first,second);assert.throws(()=>generate(path.join(tmp,'a')),/EEXIST/);
    fs.mkdirSync(path.join(tmp,'empty'));assert.throws(()=>generate(path.join(tmp,'empty')),/EEXIST/,'even existing empty directory refused');
    for(const row of first){assert.equal(hash(fs.readFileSync(path.join(tmp,'a',row.file))),row.sha256);assert.deepEqual(fs.readFileSync(path.join(tmp,'a',row.file)),fs.readFileSync(path.join(tmp,'b',row.file)));}
    cp.execFileSync(process.execPath,[path.join(tmp,'a/tools/gen-queue-timer-reference.cjs'),path.join(tmp,'recovered')],{timeout:10000,stdio:'pipe'});
    assert.deepEqual(fs.readFileSync(path.join(tmp,'recovered/SHA256SUMS')),fs.readFileSync(path.join(tmp,'a/SHA256SUMS')),'source copies recover identical packet');
    for(const line of fs.readFileSync(path.join(tmp,'a/SHA256SUMS'),'ascii').trim().split('\n')){const [h,n]=line.split('  ');assert.equal(hash(fs.readFileSync(path.join(tmp,'a',n))),h);}
    assert.equal(fs.readFileSync(path.join(tmp,'a/SHA256SUMS.sha256'),'ascii').split('  ')[0],hash(fs.readFileSync(path.join(tmp,'a/SHA256SUMS'))));
    const header=Buffer.alloc(128),end=Buffer.alloc(128);header.writeUInt32LE(1);for(const [i,v]of [[5,1],[6,128],[7,4096],[8,55000]])header.writeUInt32LE(v,i*4);end.writeUInt32LE(9);end.writeUInt32LE(1,4);
    assert.equal(decode(Buffer.concat([header,end])).length,2);assert.throws(()=>decode(Buffer.concat([header,end,Buffer.from([1])])),/partial/);assert.throws(()=>decode(header),/completion/);end.writeUInt32LE(4,4);assert.throws(()=>decode(Buffer.concat([header,end])),/sequence/);
  }finally{fs.rmSync(tmp,{recursive:true});}
  console.log(JSON.stringify({static:'PASS',exeSha256:hash(f.image),exeBytes:f.image.length,queueCases:45,timerCases:10,nativeAnswers:'UNANSWERED'}));
}
async function selftest(){
  const {createHostImports}=require('../lib/host-imports'),{checkLoadPeEntry}=require('../lib/process-boot');
  const bytes=fs.readFileSync(process.env.QUEUE5524_MODULE||'build/wine-assembly.wasm'),module=await WebAssembly.compile(bytes),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const exits=[],io=[],ctx={getMemory:()=>memory.buffer,onExit:code=>{exits.push(code>>>0);io.push({api:'ExitProcess',code:code>>>0});}},imports=createHostImports(ctx);imports.host.memory=memory;
  for(const name of ['fs_write_file','fs_flush_file_buffers','fs_close_handle'])if(imports.host[name]){const original=imports.host[name];imports.host[name]=(...args)=>{const result=original(...args);io.push({api:name,result});return result;};}
  const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;const f=makeProbe(),layout=inspect(f.image),wr=(a,v)=>e.guest_write32(a,v>>>0),rd=a=>e.guest_read32(a)>>>0;
  const put=(a,b)=>{for(let i=0;i<b.length;i++)e.guest_write8(a+i,b[i]);},get=(a,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(a+i)));
  const allowed=new Set(['GetCommandLineA','lstrlenA','lstrcmpA','GetModuleFileNameA','CreateDirectoryA','CreateFileA','GetTickCount','GetCurrentThreadId','WriteFile','FlushFileBuffers','CloseHandle','ExitProcess']);
  function load(){for(const [fn,value]of [['set_exe_name','Q5524.EXE'],['set_extra_cmdline','/selftest']]){const b=Buffer.from(value);new Uint8Array(memory.buffer,e.get_staging(),b.length).set(b);e[fn](e.get_staging(),b.length);}
    new Uint8Array(memory.buffer,e.get_staging(),f.image.length).set(f.image);const entry=checkLoadPeEntry(e.load_pe(f.image.length));assert.equal(entry,layout.entry);e.set_api_log(0);for(const [n,at]of layout.iat)if(!allowed.has(n))wr(at,0);return entry;}
  function run(entry){const stack=e.guest_alloc(16384)>>>0;assert(stack);put(stack,Buffer.alloc(16384,0xa7));wr(stack+8192,0);e.set_esp(stack+8192);e.set_eip(entry);e.clear_yield();for(let i=0;i<1000&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);assert.equal(e.get_eip(),0,'natural ExitProcess '+JSON.stringify({eip:e.get_eip(),yield:e.get_yield_reason(),exits,seq:rd(f.pe.addr('seq'))}));assert.deepEqual(get(stack,128),Buffer.alloc(128,0xa7));assert.deepEqual(get(stack+16000,128),Buffer.alloc(128,0xa7));}
  try{
    run(load());assert.deepEqual(exits,[0]);const file=ctx.vfs.files.get('c:\\q5524out\\q5524.log');assert(file,'own exclusive output');const data=Buffer.from(file.data),rows=decode(data);assert.equal(data.length,384);assert.deepEqual(rows.map(r=>r[0]),[1,5,9]);assert.equal(rows[0][9],1);assert.equal(rows[1][5],7);assert.equal(rows[1][7],0x55241234);assert.equal(rows[2][5],0);assert.equal(rows[2][6],2);assert.equal(rows[2][9],0);assert.equal(rows[2][10],1);
    assert([...ctx.vfs.handles.values()].every(h=>h.closed));assert.equal(io.at(-3).api,'fs_flush_file_buffers');assert.equal(io.at(-2).api,'fs_close_handle');assert.deepEqual(io.at(-1),{api:'ExitProcess',code:0});
    const original=Buffer.from(file.data);run(load());assert.deepEqual(exits,[0,90]);assert.deepEqual(Buffer.from(file.data),original,'exclusive directory/file prevents overwrite');
    load();const codeAt=layout.entry-0x401000-f.pe.labels.get('entry'),body=n=>0x401000+codeAt+f.pe.labels.get(n),addr=n=>f.pe.addr(n);
    function routine(n){const stack=e.guest_alloc(8192)>>>0;assert(stack);put(stack,Buffer.alloc(8192,0xa7));wr(stack+4096,0);const saved={ebx:0x13572468,ebp:0x24681357,esi:0x789abcde,edi:0x543210fe};for(const [r,v]of Object.entries(saved))e['set_'+r](v);e.set_esp(stack+4096);e.set_eip(body(n));e.clear_yield();for(let i=0;i<256&&e.get_eip()&&!e.get_yield_reason();i++)e.run(4096);assert.equal(e.get_eip(),0);assert.equal(e.get_esp(),stack+4100);for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,'saved '+r);assert.deepEqual(get(stack,128),Buffer.alloc(128,0xa7));assert.deepEqual(get(stack+8000,128),Buffer.alloc(128,0xa7));}
    wr(addr('seq'),4093);wr(addr('record'),5);wr(addr('record')+20,7);routine('writeRecord');assert.equal(rd(addr('seq')),4094);assert.equal(rd(addr('ioFailed')),0);const last=get(addr('logBuffer')+4093*128,128);assert.equal(last.readUInt32LE(4),4093);routine('writeRecord');assert.equal(rd(addr('seq')),4094);assert.equal(rd(addr('ioFailed')),1);assert.deepEqual(get(addr('logBuffer')+4093*128,128),last,'cap never overwrites last record');
    // Abnormal-join finalizer uses separate buffers. Authored stdcall stubs
    // check only writer protocol; there is no native worker or queue response.
    load();const sink=e.guest_alloc(32)>>>0;assert(sink);put(sink,Buffer.from('8b4424108b54240c8910b801000000c21400','hex'));put(sink+24,Buffer.from('b801000000c20400','hex'));e.invalidate_code_range(sink,32);wr(layout.iat.get('WriteFile'),sink);wr(layout.iat.get('FlushFileBuffers'),sink+24);wr(layout.iat.get('CloseHandle'),sink+24);
    put(addr('logBuffer'),data.subarray(0,128));wr(addr('seq'),1);wr(addr('status'),35);wr(addr('reason'),3);wr(addr('active'),1);wr(addr('fallback'),1);wr(addr('tid'),0x5524);wr(addr('fallbackRet'),0);wr(addr('fallbackErr'),0x55245524);run(body('finish'));assert.equal(exits.at(-1),35);const emergency=get(addr('finalFallback'),128),completion=get(addr('finalRecord'),128);assert.equal(emergency.readUInt32LE(0),7);assert.equal(emergency.readUInt32LE(4),1);assert.equal(emergency.readUInt32LE(24),0x5524);assert.equal(emergency.readUInt32LE(36),1);assert.equal(emergency.readUInt32LE(48),0);assert.equal(completion.readUInt32LE(4),2);assert.equal(completion.readUInt32LE(20),35);assert.equal(completion.readUInt32LE(36),1);assert.equal(decode(Buffer.concat([data.subarray(0,128),emergency,completion])).length,3);
    // Final writer short-write: local authored stdcall WriteFile stub succeeds
    // without setting bytes-written. No queue/timer import can execute.
    load();const stub=e.guest_alloc(16)>>>0;assert(stub);put(stub,Buffer.from('b801000000c21400','hex'));e.invalidate_code_range(stub,8);wr(layout.iat.get('WriteFile'),stub);wr(addr('written'),127);wr(addr('seq'),0);run(body('finish'));assert.equal(exits.at(-1),90,'short write is IO failure');
    new Uint8Array(memory.buffer,e.get_staging(),16).fill(0);assert.throws(()=>checkLoadPeEntry(e.load_pe(16)),/PE loader rejected/);
    console.log(JSON.stringify({selftest:'PASS',moduleSha256:hash(bytes),records:3,bytes:384,exitCodes:exits,writerDataCap:4094,terminalReserved:2,shortWrite:'rejected',nativeExperimentsExecuted:false,nativeAnswers:'UNANSWERED'}));
  }finally{ctx.stopAudio?.();ctx.vfs?.closeAllDiskHandles?.();}
}
structural();if(process.argv.includes('--selftest'))selftest().catch(e=>{console.error(e.stack);process.exitCode=1;});
