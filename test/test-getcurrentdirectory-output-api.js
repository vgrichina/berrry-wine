'use strict';
// Windows 98 emulator compatibility: authored in-memory guest VFS only.
// Public compiled x86 APIs, production browser systemOperation authority,
// active linear-access guards, and no process-private shared-heap mirror.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {VirtualFS} = require('../lib/filesystem');
const {createHostImports} = require('../lib/host-imports');
const {systemOperation} = require('../lib/shared-heap');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {BASE, SIZE} = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const stats = {queries:0,calls:0,checks:0,failures:0,failed:{},exceptions:[],tids:[]};
function eq(label,actual,expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++;stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=10)console.error(label,{actual,expected});
  }
}
const word = n => [n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const put = (t,p,b) => b.forEach((v,i)=>t.guest_write8(p+i,v));
const read = (t,p,n) => Buffer.from(Array.from({length:n},(_,i)=>t.guest_read8(p+i)));
const encode = (s,w) => Buffer.from(s+'\0',w?'utf16le':'latin1');
const pe = new MiniPe({imports:{'KERNEL32.dll':[
  'GetCurrentDirectoryA','GetCurrentDirectoryW','SetCurrentDirectoryA','SetCurrentDirectoryW',
  'CreateFileA','ReadFile','SetFilePointer','CloseHandle','SetLastError','GetLastError',
  'GetCurrentThreadId','GetCurrentProcessId','SetFileApisToANSI','SetFileApisToOEM','AreFileApisANSI',
  'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree',
]}});
pe.label('entry');pe.ret();const image=pe.build('entry');
stats.fixtureSHA256=sha(image);stats.testSHA256=sha(fs.readFileSync(__filename));

async function fixture(module,pid) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS(),ctx={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
  const host=createHostImports(ctx);host.host.memory=memory;
  const e=new WebAssembly.Instance(module,host).exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)),'canonical authored public PE32');
  e.set_api_log(0);e.set_process_id(pid);
  const allocated=[],peers=[ctx];
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocated.push(p);return p;};
  const pc=alloc(256),stackArea=alloc(512),stack=stackArea+256;
  function api(t,name,...args) {
    assert(pe.iat.has(name));
    const body=[];for(const arg of [...args].reverse())body.push(0x68,...word(arg));
    body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
    const code=Buffer.alloc(256,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,256);
    const expected=Buffer.alloc(512,0x6d);expected.writeUInt32LE(0,256);put(t,stackArea,expected);
    args.forEach((v,i)=>expected.writeUInt32LE(v>>>0,256-args.length*4+i*4));
    expected.writeUInt32LE(pc+body.length-1,256-args.length*4-4);
    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield();t.set_esp(stack);t.set_eip(pc);
    for(let i=0;i<32&&t.get_eip();i++)t.run(128);
    assert.equal(t.get_eip(),0,'bounded public x86 return');assert.equal(t.get_yield_reason(),0);
    eq('stdcall',t.get_esp()>>>0,stack+4);eq('whole stack',read(t,stackArea,512),expected);
    for(const [r,v]of Object.entries(saved))eq('nonvolatile '+r,t['get_'+r]()>>>0,v);
    eq('code unchanged',read(t,pc,256),code);eq('span cursor',t.guest_span_cursor_bytes(),0);
    eq('span overflow',t.guest_span_overflow_count(),0);stats.calls++;return t.get_eax()>>>0;
  }
  const dirs=[['c:\\',0x11],['d:\\',0x22],['c:\\orchard',0x31],
    ['c:\\orchard\\amber',0x42],['d:\\orchard',0x53],['c:\\orchard\\price€',0x64],
    ['c:\\orchard\\café',0x75],['c:\\orchard\\枝',0x86],['c:\\orchard\\芽🌱',0x97]];
  vfs.dirs.add('d:');vfs.dirs.add('d:\\');
  for(const [dir,byte]of dirs){vfs.dirs.add(dir);vfs.files.set(dir.replace(/\\$/,'')+'\\marker.dat',
    {data:Uint8Array.from([byte,pid&255,0,0xfe]),attrs:0x20});}
  const literal=(s,w=false)=>{const b=encode(s,w),p=alloc(b.length);put(e,p,b);return p;};
  const relative=literal('marker.dat'),cRelative=literal('C:marker.dat'),dRelative=literal('D:marker.dat');
  const count=alloc(4),data=alloc(24),input=alloc(128),linear=alloc(128),neighbor=alloc(128);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,128);assert(shared>=0x80000000&&shared<0x81000000);
  const ranges=[0x30000000,0x28000000,0x30010000,0x32000000,0x34000000];
  for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
  const mem=new Uint8Array(memory.buffer),pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const first=e.guest_to_wasm(ranges[0])>>>0,spacer=e.guest_to_wasm(ranges[1])>>>0;
  assert.equal(spacer,first+65536);assert.notEqual(e.guest_to_wasm(ranges[2]),spacer);
  const alias=ranges[3],replacement=ranges[4],original=Atomics.load(pages,alias>>>12);
  const observe=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>{
    const g=(p+i)>>>0;return g>=0x80000000&&g<0x81000000?
      systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
  }));
  function publish(src){Atomics.store(pages,alias>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(alias),e.guest_to_wasm(src));}
  function select(t,path){
    const b=Buffer.alloc(128,0x97);encode(path,true).copy(b,8);put(t,input,b);
    eq('public setter setup',api(t,'SetCurrentDirectoryW',input+8),1);
    eq('setter input immutable',observe(input,128),b);return b;
  }
  function marker(t,path,want) {
    const h=api(t,'CreateFileA',path,0x80000000,3,0,3,0x80,0);
    assert(h&&h!==0xffffffff,'public relative OPEN_EXISTING');
    try{
      put(t,data,Buffer.alloc(24,0x8c));put(t,count,Buffer.alloc(4,0xa5));
      eq('relative read',api(t,'ReadFile',h,data+8,4,count,0),1);
      eq('relative count',t.guest_read32(count)>>>0,4);
      const expected=Buffer.alloc(24,0x8c);Buffer.from([want,pid&255,0,0xfe]).copy(expected,8);
      eq('relative literal data and guards',read(t,data,24),expected);
    }finally{eq('close read-only handle',api(t,'CloseHandle',h),1);}
  }
  function query(t,wide,path,raw,p,capacity,label,source=null,exact=false) {
    const inputBefore=source||select(t,path),cwdBefore=vfs.cwd;
    // Windows reports the drive letter in upper case and, when the buffer has
    // no room for the NUL, returns the required size and writes nothing.
    raw=raw[0].toUpperCase()+raw.slice(1);const short=(capacity>>>0)<=path.length;
    const payload=encode(raw,wide),extent=exact?payload.length:128,offset=exact?0:16;
    const before=Buffer.alloc(extent,0xa7),expected=Buffer.from(before);if(!short)payload.copy(expected,offset);put(t,p,before);
    const other=p===shared?linear:shared,guard=Buffer.alloc(128,0xb3);put(t,other,guard);put(t,neighbor,guard);
    mem.fill(0xd3,spacer,spacer+256);const decoy=Buffer.from(mem.subarray(spacer,spacer+256));
    const sink=Buffer.alloc(32,0xc5);mem.set(sink,0xf0);
    const cursor=api(t,'SetFilePointer',held,0,0,1);eq('initial held cursor',cursor,1);
    const sentinel=0x67430000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    try{eq('length '+label,api(t,'GetCurrentDirectory'+(wide?'W':'A'),capacity,p+offset),path.length+(short?1:0));}
    catch(err){eq('mapped output completes '+label,err.message,'completed');if(stats.exceptions.length<10)stats.exceptions.push({label,wide,error:err.message});t.set_eip(0);t.clear_yield();}
    eq('LastError preserved',api(t,'GetLastError'),sentinel);
    eq('whole output '+label,observe(p,extent),expected);
    eq('setter input unchanged',observe(input,128),inputBefore);
    eq('other output unchanged',observe(other,128),guard);eq('neighbor unchanged',observe(neighbor,128),guard);
    eq('physical decoy unchanged',Buffer.from(mem.subarray(spacer,spacer+256)),decoy);
    eq('NULL sink unchanged by mapped output',Buffer.from(mem.subarray(0xf0,0xf0+32)),sink);
    eq('getter does not change cwd',vfs.cwd,cwdBefore);
    eq('getter does not move file cursor',api(t,'SetFilePointer',held,0,0,1),cursor);
    eq('VFS files unchanged',vfs.files.size,initialFiles);eq('VFS dirs unchanged',vfs.dirs.size,initialDirs);
    for(const [dir,b]of dirs)eq('all fixture contents unchanged',Buffer.from(vfs.files.get(dir.replace(/\\$/,'')+'\\marker.dat').data),Buffer.from([b,pid&255,0,0xfe]));
    stats.queries++;
  }
  // Keep a real public file handle open at a nonzero offset during every get.
  select(e,'c:\\orchard');
  const held=api(e,'CreateFileA',relative,0x80000000,3,0,3,0x80,0);assert(held&&held!==0xffffffff);
  assert.equal(api(e,'SetFilePointer',held,1,0,0),1);
  const initialFiles=vfs.files.size,initialDirs=vfs.dirs.size;
  function audit(t,phase,full) {
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    eq('public PID',api(t,'GetCurrentProcessId'),pid);
    const forms=full?['c:\\','c:\\orchard','c:\\orchard\\amber','d:\\orchard']:['c:\\orchard\\amber'];
    for(const path of forms){
      select(t,path);marker(t,relative,dirs.find(([dir])=>dir===path)[1]);
      for(const wide of [false,true]){
      const n=path.length;
      for(const [kind,p]of [['direct',linear],['shared',shared],['sparse',ranges[0]+1024]])
        for(const cap of full?[0,1,n-1,n,n+1,48]:[0,n,n+1])query(t,wide,path,path,p,cap,kind+' cap '+cap);
      const payload=encode(path,wide);
      if(full)for(let cut=0;cut<=payload.length;cut++)for(const cap of [0,n,n+1,48])
        query(t,wide,path,path,ranges[2]-cut-16,cap,'nonaffine byte '+cut+' cap '+cap);
      else query(t,wide,path,path,ranges[2]-payload.length+1-16,n+1,'nonaffine NUL half');
      publish(ranges[0]);query(t,wide,path,path,alias+256,n+1,'alias');
      const old=observe(ranges[0]+256,128);publish(replacement);
      query(t,wide,path,path,alias+256,n+1,'remapped alias');eq('old alias target unchanged',observe(ranges[0]+256,128),old);
      const p=api(t,'HeapAlloc',heap,8,payload.length);assert(p);
      try{query(t,wide,path,path,p,n+1,'exact authority allocation',null,true);}
      finally{eq('free exact allocation',api(t,'HeapFree',heap,0,p),1);}
      }
      marker(t,relative,dirs.find(([dir])=>dir===path)[1]);
    }
    if(full)for(const [mode,path,raw]of [['ANSI','c:\\orchard\\price€','c:\\orchard\\price\x80'],['OEM','c:\\orchard\\café','c:\\orchard\\caf\x82']]){
      api(t,'SetFileApisTo'+mode);eq('file mode',api(t,'AreFileApisANSI'),mode==='ANSI'?1:0);
      for(const wide of [false,true]){
        const out=wide?path:raw,payload=encode(out,wide);
        for(const p of [linear,shared])query(t,wide,path,out,p,path.length+1,mode+' codepage');
        for(let cut=0;cut<=payload.length;cut++)query(t,wide,path,out,ranges[2]-cut-16,path.length+1,mode+' cut '+cut);
      }
    }
    api(t,'SetFileApisToANSI');
    if(full){
      for(const [path,ansi]of [['c:\\orchard\\枝','c:\\orchard\\?'],['c:\\orchard\\芽🌱','c:\\orchard\\???']]){
        select(t,path);marker(t,relative,dirs.find(([dir])=>dir===path)[1]);
        for(const wide of [false,true]){
          const out=wide?path:ansi;
          query(t,wide,path,out,shared,path.length+1,'unicode shared code units');
          for(let cut=0;cut<=encode(out,wide).length;cut++)query(t,wide,path,out,ranges[2]-cut-16,path.length+1,'unicode byte '+cut);
        }
      }
      // NULL retains the existing host sentinel write and return policy.
      select(t,'c:\\orchard');
      for(const wide of [false,true])for(const cap of [0,1,11,48]){
        const sentinel=Buffer.alloc(48,0xb4),expected=Buffer.from(sentinel);
        // The existing unmapped writer revisits the same four-byte sink;
        // its code-write notification clears those four bytes on return.
        // Pin that observed baseline policy without normalizing NULL.
        if(cap>10)expected.fill(0,0,4);
        mem.set(sentinel,0xf0);api(t,'SetLastError',0x74563210);
        eq('NULL current length',api(t,'GetCurrentDirectory'+(wide?'W':'A'),cap,0),cap>10?10:11);
        eq('NULL current sentinel policy',Buffer.from(mem.subarray(0xf0,0xf0+48)),expected);
        eq('NULL LastError preserved',api(t,'GetLastError'),0x74563210);
      }
    }
    select(t,'d:\\orchard');marker(t,relative,0x53);marker(t,cRelative,0x11);marker(t,dRelative,0x53);
    // Current per-drive model switches C: to its root; getters must preserve it.
    const c=literal('C:');eq('current per-drive setter',api(t,'SetCurrentDirectoryA',c),1);
    const source=observe(input,128);
    for(const wide of [false,true])query(t,wide,'c:\\','c:\\',shared,4,'per-drive root',source);
    marker(t,relative,0x11);marker(t,cRelative,0x11);marker(t,dRelative,0x22);
    eq('shared heap size',api(t,'HeapSize',heap,0,shared),128);eq('shared heap valid',api(t,'HeapValidate',heap,0,shared),1);
    console.log(JSON.stringify({phase,pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,init,select,query,shared,input,observe,async thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
    const imports=createHostImports(peer);imports.host.memory=memory;
    const t=new WebAssembly.Instance(module,imports).exports;peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    Atomics.store(pages,alias>>>12,original);
    eq('close held read handle',api(e,'CloseHandle',held),1);
    eq('free shared',api(e,'HeapFree',heap,0,shared),1);eq('destroy shared heap',api(e,'HeapDestroy',heap),1);
    for(const p of [...ranges].reverse())eq('release own virtual allocations',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocated.reverse())e.guest_free(p);for(const peer of peers)peer.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=sha(wasm);
  const module=new WebAssembly.Module(wasm),a=await fixture(module,4100);let b;
  try{
    let last;for(let tid=1;tid<=16;tid++){
      last=await a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,'whole A/W',tid===1);
      eq('main TID 1',a.api(a.e,'GetCurrentThreadId'),1);
      // Read the process CWD from a different CPU without setting it again.
      const source=a.observe(a.input,128);
      for(const wide of [false,true])a.query(a.e,wide,'c:\\','c:\\',a.shared,4,'cross CPU process CWD',source);
    }
    a.init(last,16);a.audit(last,'rejoin',false);
    const source=a.select(last,'c:\\orchard\\amber');a.api(last,'SetLastError',0x76543210);
    b=await fixture(module,4101);b.audit(b.e,'second private VFS',true);
    eq('first process LastError isolated',a.api(last,'GetLastError'),0x76543210);
    for(const wide of [false,true])a.query(last,wide,'c:\\orchard\\amber','c:\\orchard\\amber',a.shared,48,'first process retained',source);
    // The same authority address is writable by another process, whose CWD
    // comes from its own VFS. No shared pointer maps to either private memory.
    const otherSource=b.select(b.e,'d:\\orchard');
    for(const wide of [false,true])b.query(b.e,wide,'d:\\orchard','d:\\orchard',a.shared,48,'cross process authority',otherSource);
    for(const wide of [false,true])a.query(last,wide,'c:\\orchard\\amber','c:\\orchard\\amber',a.shared,48,'first process still retained',source);
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetCurrentDirectory A/W output compatibility');
  console.log('PASS literal whole outputs/NUL/capacity policy/codepages/NULL/LastError/ABI/input/cursor/VFS guards/direct/shared/all byte cuts/alias/remap/TIDs1..16/rejoin/two VFS/production browser authority');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
