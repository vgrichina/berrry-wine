'use strict';
// Windows 98 emulator compatibility, entirely authored guest VFS data.
// Public x86 calls and production browser shared-heap authority, run in Node.
// No host mounts/chdir, games, reference Wine, API substitutes or path oracle.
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
  'SetCurrentDirectoryA','SetCurrentDirectoryW','GetCurrentDirectoryA','GetCurrentDirectoryW',
  'CreateFileA','ReadFile','CloseHandle','SetLastError','GetLastError',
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
  // Every directory contains the same relative filename, with a different
  // literal payload. C: and D: relative lookup is checked through public reads.
  const directories=[
    ['c:\\',0x11],['d:\\',0x22],['c:\\orchard',0x31],['c:\\orchard\\amber',0x42],
    ['c:\\orchard\\amber.tail',0xe3],['c:\\amber',0x54],['d:\\amber',0x65],
    ['d:\\orchard',0x76],['c:\\orchard\\café',0x87],['c:\\orchard\\price€',0x98],
    ['c:\\orchard\\枝',0xa9],['c:\\'+'q'.repeat(257),0xba],
  ];
  vfs.dirs.add('d:');vfs.dirs.add('d:\\');
  for(const [dir,byte]of directories){
    vfs.dirs.add(dir);vfs.files.set(dir.replace(/\\$/,'')+'\\marker.dat',
      {data:Uint8Array.from([byte,pid&255,0,0xfe]),attrs:0x20});
  }
  const initialFiles=vfs.files.size,initialDirs=vfs.dirs.size;
  const literal=s=>{const b=encode(s,false),p=alloc(b.length);put(e,p,b);return p;};
  const base=literal('c:\\orchard'),relative=literal('marker.dat'),cRelative=literal('C:marker.dat'),dRelative=literal('D:marker.dat');
  const out=alloc(576),count=alloc(4),data=alloc(24);
  function cwd(t,want) {
    for(const wide of [false,true]) {
      const expected=Buffer.alloc(576,0x6b);encode(want[0].toUpperCase()+want.slice(1),wide).copy(expected,16);put(t,out,Buffer.alloc(576,0x6b));
      // These paths are used only with characters common to both file codepages.
      // Non-ASCII names are verified with W and by reading the relative marker.
      if(!wide&&/[^\x00-\x7f]/.test(want))continue;
      eq('public cwd length',api(t,'GetCurrentDirectory'+(wide?'W':'A'),280,out+16),want.length);
      eq('public literal cwd and output guards',read(t,out,576),expected);
    }
  }
  function marker(t,path,want) {
    const h=api(t,'CreateFileA',path,0x80000000,3,0,3,0x80,0);
    eq('relative OPEN_EXISTING succeeds',h!==0&&h!==0xffffffff,true);
    if(!h||h===0xffffffff)return;
    try{
      put(t,data,Buffer.alloc(24,0x8c));put(t,count,Buffer.alloc(4,0xa5));
      eq('public relative read',api(t,'ReadFile',h,data+8,4,count,0),1);
      eq('relative bytes read',t.guest_read32(count)>>>0,4);
      const expected=Buffer.alloc(24,0x8c);Buffer.from([want,pid&255,0,0xfe]).copy(expected,8);
      eq('relative intended folder payload and guards',read(t,data,24),expected);
    }finally{eq('close read-only guest handle',api(t,'CloseHandle',h),1);}
  }
  function state(t,want,byte,cByte,dByte) {
    cwd(t,want);marker(t,relative,byte);marker(t,cRelative,cByte);marker(t,dRelative,dByte);
  }
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,576);assert(shared>=0x80000000&&shared<0x81000000);
  const linear=alloc(576),neighbor=alloc(576);
  const ranges=[0x30000000,0x28000000,0x30010000,0x32000000,0x34000000];
  for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
  const mem=new Uint8Array(memory.buffer),pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const first=e.guest_to_wasm(ranges[0])>>>0,spacer=e.guest_to_wasm(ranges[1])>>>0;
  assert.equal(spacer,first+65536);assert.notEqual(e.guest_to_wasm(ranges[2]),spacer);
  const alias=ranges[3],replacement=ranges[4],original=Atomics.load(pages,alias>>>12);
  function publish(src){Atomics.store(pages,alias>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(alias),e.guest_to_wasm(src));}
  function observe(p,n) {
    return Buffer.from(Array.from({length:n},(_,i)=>{
      const g=(p+i)>>>0;return g>=0x80000000&&g<0x81000000?
        systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
    }));
  }
  function invoke(t,wide,p,label,ok,want,byte,cByte=byte,dByte=0x22) {
    const sentinel=0x67430000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    try{eq('BOOL '+label,api(t,'SetCurrentDirectory'+(wide?'W':'A'),p),ok);}
    catch(err){eq('mapped input completes '+label,err.message,'completed');if(stats.exceptions.length<10)stats.exceptions.push({label,wide,error:err.message});t.set_eip(0);t.clear_yield();}
    // Both success and failure currently preserve LastError. Keep that model.
    eq('LastError preserved '+label,api(t,'GetLastError'),sentinel);
    state(t,want,byte,cByte,dByte);stats.queries++;
  }
  function query(t,wide,bytes,label,p,ok=1,want='c:\\orchard\\amber',byte=0x42,cByte=byte,dByte=0x22,override=null) {
    assert.equal(api(t,'SetCurrentDirectoryA',base),1);
    cwd(t,'c:\\orchard');marker(t,relative,0x31);
    const input=Buffer.alloc(576,0x97);bytes.copy(input,16);put(t,p,input);
    const other=p===shared?linear:shared,guard=Buffer.alloc(576,0xb3);put(t,other,guard);put(t,neighbor,guard);
    mem.fill(0xd3,spacer,spacer+1024);
    if(p+16<ranges[2]&&p+16+bytes.length>=ranges[2]){
      const cut=ranges[2]-(p+16),end=bytes.length-(wide?2:1);
      // A physically contiguous reader sees a real, wrong directory or a
      // failed path. It must not be mistaken for successful intended lookup.
      mem.set(Buffer.concat([bytes.subarray(cut,end),encode('.tail',wide)]),spacer);
    }
    const physical=Buffer.from(mem.subarray(spacer,spacer+1024));
    assert.deepEqual(observe(p,576),input,'input actually mapped before call');
    invoke(t,wide,override===null?p+16:override,label,ok,want,byte,cByte,dByte);
    eq('whole caller input and guards '+label,observe(p,576),input);
    eq('other allocation unchanged',observe(other,576),guard);eq('neighbor unchanged',observe(neighbor,576),guard);
    eq('physical decoy unchanged',Buffer.from(mem.subarray(spacer,spacer+1024)),physical);
    eq('VFS files unchanged',vfs.files.size,initialFiles);eq('VFS dirs unchanged',vfs.dirs.size,initialDirs);
    for(const [dir,b]of directories)eq('all fixture contents unchanged',Buffer.from(vfs.files.get(dir.replace(/\\$/,'')+'\\marker.dat').data),Buffer.from([b,pid&255,0,0xfe]));
  }
  function audit(t,phase,full) {
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    eq('public PID',api(t,'GetCurrentProcessId'),pid);
    const forms=full?[
      ['amber',1,'c:\\orchard\\amber',0x42],['.\\amber',1,'c:\\orchard\\amber',0x42],
      ['C:amber',1,'c:\\orchard\\amber',0x42],['C:',1,'c:\\orchard',0x31],
      ['C:\\ORCHARD\\AMBER',1,'c:\\orchard\\amber',0x42],
      ['.',1,'c:\\orchard',0x31],['..',1,'c:\\',0x11],['..\\..\\amber',1,'c:\\amber',0x54],
      ['\\amber',1,'c:\\amber',0x54],['c:/orchard//amber/',1,'c:\\orchard\\amber',0x42],
      ['amber\\..',1,'c:\\orchard',0x31],['amber. ',1,'c:\\orchard\\amber',0x42],
      ['amber. \\',0,'c:\\orchard',0x31],['',1,'c:\\orchard',0x31],
      ['missing',0,'c:\\orchard',0x31],['absent\\child',0,'c:\\orchard',0x31],
      ['z:\\unknown',0,'c:\\orchard',0x31],['\\\\unknown\\share',0,'c:\\orchard',0x31],
      ['marker.dat',0,'c:\\orchard',0x31],['C:\\',1,'c:\\',0x11],
      ['D:amber',1,'d:\\amber',0x65,0x11,0x65],['D:',1,'d:\\',0x22,0x11,0x22],
    ]:[['amber',1,'c:\\orchard\\amber',0x42],['missing',0,'c:\\orchard',0x31]];
    for(const wide of [false,true]){
      for(const [kind,p]of [['direct',linear],['shared',shared],['sparse',ranges[0]+1024]])
        for(const [s,ok,want,b,c=b,d=0x22]of forms)query(t,wide,encode(s,wide),kind+' '+s,p,ok,want,b,c,d);
      const b=encode('c:\\orchard\\amber',wide);
      // Every byte edge includes both UTF-16 halves and both NUL bytes.
      if(full)for(let cut=0;cut<=b.length;cut++)query(t,wide,b,'nonaffine byte '+cut,ranges[2]-cut-16);
      else query(t,wide,b,'nonaffine NUL half',ranges[2]-b.length+1-16);
      publish(ranges[0]);query(t,wide,b,'alias',alias+256);
      publish(replacement);query(t,wide,encode('c:\\amber',wide),'remapped alias',alias+256,1,'c:\\amber',0x54);
      query(t,wide,Buffer.concat([b,encode('ignored',wide)]),'NUL bound',shared);
      if(full){
        query(t,wide,encode('ignored',wide),'NULL current model',linear,1,'c:\\orchard',0x31,0x31,0x22,0);
        query(t,wide,encode('ignored',wide),'unsupported pointer current model',linear,1,'c:\\orchard',0x31,0x31,0x22,0x61000000);
        for(const n of [259,260,261]){
          const s='c:\\'+'q'.repeat(n-3),ok=n>=260;
          query(t,wide,encode(s,wide),'MAX_PATH '+n,shared,ok?1:0,ok?directories[11][0]:'c:\\orchard',ok?0xba:0x31);
        }
        // Exact authority allocations make reading after a NUL or MAX_PATH
        // boundary fail, independently of any guard bytes in the larger cases.
        for(const payload of [b,Buffer.from('c:\\'+'q'.repeat(257),wide?'utf16le':'latin1')]){
          assert.equal(api(t,'SetCurrentDirectoryA',base),1);
          const p=api(t,'HeapAlloc',heap,8,payload.length);assert(p);put(t,p,payload);
          try{invoke(t,wide,p,'exact input allocation',1,payload===b?'c:\\orchard\\amber':directories[11][0],payload===b?0x42:0xba);eq('exact input unchanged',observe(p,payload.length),payload);}
          finally{eq('free bounded input',api(t,'HeapFree',heap,0,p),1);}
        }
      }
    }
    if(full){
      const b=encode('c:\\orchard\\枝',true);
      for(let cut=0;cut<=b.length;cut++)query(t,true,b,'UTF16 unicode byte '+cut,ranges[2]-cut-16,1,'c:\\orchard\\枝',0xa9);
    }
    for(const [mode,raw,want,byte]of [['ANSI','price\x80','c:\\orchard\\price€',0x98],['OEM','caf\x82','c:\\orchard\\café',0x87]]){
      api(t,'SetFileApisTo'+mode);eq('file mode',api(t,'AreFileApisANSI'),mode==='ANSI'?1:0);
      query(t,false,encode(raw,false),mode,shared,1,want,byte);
      if(full){
        const b=encode('c:\\orchard\\'+raw,false);
        query(t,false,b,mode+' direct',linear,1,want,byte);
        for(let cut=0;cut<=b.length;cut++)query(t,false,b,mode+' nonaffine '+cut,ranges[2]-cut-16,1,want,byte);
      }
      query(t,true,encode('枝',true),mode+' W',shared,1,'c:\\orchard\\枝',0xa9);
    }
    api(t,'SetFileApisToANSI');
    // Current model has no remembered per-drive CWD: after D: selection,
    // switching C: without a suffix resolves to C:\, rather than orchard.
    assert.equal(api(t,'SetCurrentDirectoryA',base),1);
    const d=literal('d:\\orchard'),c=literal('C:');
    eq('switch to other drive directory',api(t,'SetCurrentDirectoryA',d),1);state(t,'d:\\orchard',0x76,0x11,0x76);
    eq('switch back current root policy',api(t,'SetCurrentDirectoryA',c),1);state(t,'c:\\',0x11,0x11,0x22);
    eq('shared heap size',api(t,'HeapSize',heap,0,shared),576);eq('shared heap valid',api(t,'HeapValidate',heap,0,shared),1);
    console.log(JSON.stringify({phase,pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,init,shared,state,base,async thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
    const imports=createHostImports(peer);imports.host.memory=memory;
    const t=new WebAssembly.Instance(module,imports).exports;peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    Atomics.store(pages,alias>>>12,original);
    eq('free shared',api(e,'HeapFree',heap,0,shared),1);eq('destroy shared heap',api(e,'HeapDestroy',heap),1);
    for(const p of [...ranges].reverse())eq('release own virtual allocations',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocated.reverse())e.guest_free(p);for(const peer of peers)peer.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=sha(wasm);
  const module=new WebAssembly.Module(wasm),a=await fixture(module,4088);let b;
  try{
    let last;for(let tid=1;tid<=16;tid++){
      last=await a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,'whole A/W',tid===1);
      eq('main instance keeps real TID 1',a.api(a.e,'GetCurrentThreadId'),1);
      // Observe the last setter from a different CPU instance without setting
      // CWD again: it belongs to the VFS process, rather than a thread.
      a.state(a.e,'c:\\',0x11,0x11,0x22);
    }
    a.init(last,16);a.audit(last,'rejoin',false);
    eq('first VFS retained state setup',a.api(last,'SetCurrentDirectoryA',a.base),1);
    a.api(last,'SetLastError',0x76543210);
    b=await fixture(module,4089);b.audit(b.e,'second private VFS',true);
    eq('first process LastError isolated',a.api(last,'GetLastError'),0x76543210);
    a.state(last,'c:\\orchard',0x31,0x31,0x22);
    put(a.e,a.shared,encode('c:\\amber',true));
    try{eq('foreign shared input uses second process VFS',b.api(b.e,'SetCurrentDirectoryW',a.shared),1);}
    catch(err){eq('foreign shared input completes',err.message,'completed');b.e.set_eip(0);b.e.clear_yield();}
    b.state(b.e,'c:\\amber',0x54,0x54,0x22);a.state(last,'c:\\orchard',0x31,0x31,0x22);
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole SetCurrentDirectory A/W input compatibility');
  console.log('PASS literal CWD/relative reads/per-drive policy/BOOL/errors/ABI/input bounds/guards/direct/shared/nonaffine/all byte edges/alias/remap/TIDs1..16/rejoin/two VFS/production browser authority');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
