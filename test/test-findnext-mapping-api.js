'use strict';
// Win98 emulator compatibility. Literal VFS records and authored public x86
// calls; production browser system authority, no private shared-byte mirror.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {VirtualFS} = require('../lib/filesystem');
const {createHostImports} = require('../lib/host-imports');
const {systemOperation} = require('../lib/shared-heap');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {BASE,SIZE} = require('../lib/region-map.generated');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const stats={queries:0,checks:0,failures:0,failed:{},exceptions:[],tids:[]};
function eq(label,actual,expected){
  stats.checks++;
  if(Buffer.isBuffer(expected)?!expected.equals(actual):actual!==expected){
    stats.failures++;stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=6)console.error(label,{actual,expected});
  }
}
const word=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const encode=(s,w,oem=false)=>{
  if(w)return Buffer.from(s+'\0','utf16le');
  return Buffer.from([...s].map(c=>c==='€'?0x80:c==='é'?(oem?0x82:0xe9):c.charCodeAt(0)).concat(0));
};
function put(t,p,b){for(let i=0;i<b.length;i++)t.guest_write8((p+i)>>>0,b[i]);}
const pe=new MiniPe({imports:{'KERNEL32.dll':[
  'FindFirstFileA','FindFirstFileW','FindNextFileA','FindNextFileW','FindClose','SetLastError','GetLastError',
  'GetCurrentThreadId','GetCurrentProcessId','CreateFileA','CloseHandle','SetFilePointer',
  'SetFileApisToANSI','SetFileApisToOEM','AreFileApisANSI',
  'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree',
]}});pe.label('entry');pe.ret();const image=pe.build('entry');
stats.fixtureSHA256=hash(image);stats.testSHA256=hash(fs.readFileSync(__filename));
// Literal expected words: attrs, three FILETIMEs, size high/low, reserveds.
const times=[0x12345678,0x01a2b3c4,0x9abcdef0,0x02436587,0x13579bdf,0x03579113];
function expectedRecord(name,wide,attrs=0x22,size=13,clock=times,oem=false){
  const b=Buffer.alloc(wide?592:320);
  [attrs,...clock,0,size,0,0].forEach((v,i)=>b.writeUInt32LE(v>>>0,i*4));
  encode(name,wide,oem).copy(b,44,0,wide?520:260);return b;
}
function fixture(module,pid,second=false){
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS(),ctx={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
  const host=createHostImports(ctx);host.host.memory=memory;
  const e=new WebAssembly.Instance(module,host).exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)),'canonical public PE32');
  e.set_api_log(0);e.set_process_id(pid);
  const mem=new Uint8Array(memory.buffer),allocated=[],shared=[],peers=[ctx];
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocated.push(p);return p;};
  const pc=alloc(256),stackArea=alloc(512),stack=stackArea+256;
  function observe(p,n){return Buffer.from(Array.from({length:n},(_,i)=>{
    const g=(p+i)>>>0;return g>=0x80000000&&g<0x81000000?
      systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
  }));}
  function api(t,name,...args){
    const body=[];for(const a of [...args].reverse())body.push(0x68,...word(a));
    body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
    const code=Buffer.alloc(256,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,256);
    const want=Buffer.alloc(512,0x6d);want.writeUInt32LE(0,256);put(t,stackArea,want);
    args.forEach((v,i)=>want.writeUInt32LE(v>>>0,256-args.length*4+i*4));
    want.writeUInt32LE(pc+body.length-1,256-args.length*4-4);
    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield();t.set_esp(stack);t.set_eip(pc);
    for(let i=0;i<32&&t.get_eip();i++)t.run(128);
    assert.equal(t.get_eip(),0,'bounded x86 return');assert.equal(t.get_yield_reason(),0);
    eq('stdcall',t.get_esp()>>>0,stack+4);eq('whole stack',observe(stackArea,512),want);
    for(const [r,v]of Object.entries(saved))eq('nonvolatile '+r,t['get_'+r]()>>>0,v);
    eq('code unchanged',observe(pc,256),code);eq('span cursor',t.guest_span_cursor_bytes(),0);
    eq('span overflow',t.guest_span_overflow_count(),0);return t.get_eax()>>>0;
  }
  vfs.cwd='c:\\orchard';vfs.dirs.add(vfs.cwd);
  const zero=[0,0,0,0,0,0],lazy=[0xd53e8000,0x019db1de,0xd53e8000,0x019db1de,0xd53e8000,0x019db1de];
  // Authored literal records: expected bytes never come from the VFS producer.
  const rec=(name,attrs,size,clock=times)=>({name,attrs,size,clock});
  const seed=rec('scan1.dat',0x80,3,[1,2,3,4,5,6]);
  const middle=rec('scan2.dat',second?0x21:0x22,second?7:13);
  const last=rec('scan10.dat',0x25,257,[0x10203040,0x11223344,0x50607080,0x55667788,0x90a0b0c0,0x99aabbcc]);
  const sequence=[seed,middle,last];
  const variants=['+index.dat','[ab].dat','long filename.dat','café.dat','price€.dat','芽🌱.dat','q'.repeat(256)+'.dat'];
  function file(dir,r){
    vfs.dirs.add(dir);
    vfs.files.set(dir+'\\'+r.name.toLowerCase(),{name:r.name,attrs:r.attrs,data:new Uint8Array(r.size),
      creationTime:{lo:r.clock[0],hi:r.clock[1]},lastAccessTime:{lo:r.clock[2],hi:r.clock[3]},lastWriteTime:{lo:r.clock[4],hi:r.clock[5]}});
  }
  // Insert out of order: expected public order is independently literal.
  for(const r of [last,seed,middle])file(vfs.cwd,r);
  variants.forEach((name,i)=>{
    const dir=vfs.cwd+'\\variant'+i;file(dir,rec(name,0x23,19));
  });
  const allDir=vfs.cwd+'\\all';vfs.dirs.add(allDir);vfs.dirs.add(allDir+'\\nested');
  file(allDir,rec('README',0x20,0));file(allDir,rec('fresh',0x20,1,lazy));
  // Preserve the production lazy timestamp model and materialize it via FindFirst.
  const fresh=vfs.files.get(allDir+'\\fresh');delete fresh.creationTime;delete fresh.lastAccessTime;delete fresh.lastWriteTime;
  vfs.fileClock=()=>0;
  const literal=s=>{const b=encode(s,false),p=alloc(b.length);put(e,p,b);return p;};
  const input=alloc(1024),firstOut=alloc(640),neighbor=alloc(640);
  const held=api(e,'CreateFileA',literal('scan1.dat'),0x80000000,3,0,3,0x80,0);assert(held&&held!==0xffffffff);
  assert.equal(api(e,'SetFilePointer',held,1,0,0),1);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  function sharedAlloc(n){const p=api(e,'HeapAlloc',heap,8,n);assert(p>=0x80000000&&p<0x81000000);shared.push(p);return p;}
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const ranges=[0x30000000,0x30800000,0x30010000,0x30200000,0x30400000];
  for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
  const physical=e.guest_to_wasm(ranges[1])>>>0;
  assert.equal(physical,(e.guest_to_wasm(ranges[0])>>>0)+65536);
  assert.notEqual(e.guest_to_wasm(ranges[2]),physical);
  const original=Atomics.load(pages,ranges[3]>>>12);
  const direct=alloc(640),sharedOut=sharedAlloc(640);
  const sharedEdge=sharedAlloc(1024),sharedAfter=sharedAlloc(1024);assert.equal(sharedAfter,sharedEdge+1024);
  function output(kind,cut=0){return kind==='shared'?sharedOut:kind==='sparse'?ranges[0]+1024:
    kind==='cut'?ranges[2]-16-cut:kind==='shared-cut'?sharedEdge+1024-16-cut:kind==='alias-cut'?ranges[3]+4096-16-cut:kind==='alias'?ranges[3]+256:direct;}
  function publish(src){Atomics.store(pages,ranges[3]>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(ranges[3]),e.guest_to_wasm(src));}
  function bytes(r,w,oem=false){return expectedRecord(r.name,w,r.attrs,r.size,r.clock,oem);}
  function fields(got,want,w){
    for(const [label,start,end]of [['attributes',0,4],['creation',4,12],['access',12,20],['write',20,28],['size high',28,32],['size low',32,36],['reserved',36,44],['name NUL padding',44,w?564:304],['alternate name and padding',w?564:304,want.length]])
      eq(label,got.subarray(start,end),want.subarray(start,end));
  }
  function first(t,w,pattern,r,oem=false){
    put(t,input,encode(pattern,w,oem));put(t,firstOut,Buffer.alloc(640,0xa9));
    const sentinel=0x456789ab;api(t,'SetLastError',sentinel);
    const h=api(t,'FindFirstFile'+(w?'W':'A'),input,firstOut+16);
    assert(h&&h!==0xffffffff,'actual public FindFirst handle');
    eq('FindFirst LastError',api(t,'GetLastError'),sentinel);
    const want=Buffer.alloc(640,0xa9);bytes(r,w,oem).copy(want,16);
    eq('FindFirst complete record and canaries',observe(firstOut,640),want);
    eq('FindFirst cursor starts at one',vfs.findHandles.get(h)?.index,1);return h;
  }
  function next(t,h,w,r,opts={}){
    const {kind='direct',cut=0,oem=false,exact=false,foreign=null}=opts;
    const size=w?592:320,base=foreign??(exact?sharedAlloc(size):output(kind,cut)),extent=exact?size:640,offset=exact?0:16;
    const p=base+offset;put(t,base,Buffer.alloc(extent,0xa7));const want=observe(base,extent);
    if(r)bytes(r,w,oem).copy(want,offset);
    const decoy=Buffer.alloc(640,0xd3);mem.set(decoy,physical);
    const guard=Buffer.alloc(640,0xb3);put(t,neighbor,guard);
    const sink=Buffer.alloc(640,0xc5);sink.fill(0,0,4);mem.set(sink,0xf0);
    const before={cwd:vfs.cwd,files:JSON.stringify([...vfs.files]),dirs:JSON.stringify([...vfs.dirs]),
      next:vfs._nextFindHandle,handles:vfs.findHandles.size,index:vfs.findHandles.get(h)?.index};
    const sentinel=0x67430000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    let ret=0,threw=false;
    try{ret=api(t,'FindNextFile'+(w?'W':'A'),h,p);}
    catch(err){threw=true;eq('mapped call completes',err.message,'completed');if(stats.exceptions.length<8)stats.exceptions.push(err.message);t.set_eip(0);t.clear_yield();}
    eq('FindNext return',ret,r?1:0);eq('LastError',api(t,'GetLastError'),r?sentinel:18);
    if(r&&!threw)fields(observe(p,size),bytes(r,w,oem),w);
    eq('whole logical buffer',observe(base,extent),want);
    eq('cursor advances exactly once',vfs.findHandles.get(h)?.index,r?before.index+1:before.index);
    eq('handle count unchanged',vfs.findHandles.size,before.handles);eq('no handle allocation',vfs._nextFindHandle,before.next);
    eq('neighbor',observe(neighbor,640),guard);eq('physical spacer',Buffer.from(mem.subarray(physical,physical+640)),decoy);
    eq('NULL sink',Buffer.from(mem.subarray(0xf0,0xf0+640)),sink);
    eq('CWD',vfs.cwd,before.cwd);eq('VFS files',JSON.stringify([...vfs.files]),before.files);eq('VFS dirs',JSON.stringify([...vfs.dirs]),before.dirs);
    eq('held cursor',api(t,'SetFilePointer',held,0,0,1),1);stats.queries++;
  }
  function closeFind(t,h){const n=vfs.findHandles.size;eq('FindClose',api(t,'FindClose',h),1);eq('FindClose disposal',vfs.findHandles.has(h),false);eq('FindClose size',vfs.findHandles.size,n-1);}
  function query(t,w,opts={}){
    const h=first(t,w,'scan*.dat',seed);
    try{next(t,h,w,middle,opts);next(t,h,!w,last,{kind:'shared'});next(t,h,w,null,opts);next(t,h,!w,null,{kind:'shared'});}
    finally{closeFind(t,h);}
    next(t,h,w,null,opts);next(t,0x12345678,!w,null,{kind:'shared'});
  }
  function authority(t){
    assert.throws(()=>t.guest_to_wasm(sharedOut),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(sharedOut),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,sharedOut+624,4,0x59d32a71,0);eq('authority to guest',t.guest_read32(sharedOut+624)>>>0,0x59d32a71);
    t.guest_write32(sharedOut+628,0x8e46b025);eq('guest to authority',systemOperation(10,sharedOut+628,4,0,0).value>>>0,0x8e46b025);
  }
  function audit(t,full){
    authority(t);eq('process identity',api(t,'GetCurrentProcessId'),pid);
    for(const w of [false,true]){
      for(const kind of ['direct','sparse','shared','alias']){
        if(kind==='alias')publish(ranges[0]);query(t,w,{kind});
        if(kind==='alias'){publish(ranges[4]);query(t,w,{kind});}
      }
      if(full){
        // Every byte edge through all supported fields, including UTF16 halves,
        // NUL, padding and the entire alternate name, on nonaffine mappings.
        for(const kind of ['cut','shared-cut','alias-cut'])for(let cut=0;cut<=(w?592:320);cut++)query(t,w,{kind,cut});
        query(t,w,{exact:true});
        for(let i=0;i<variants.length;i++){
          if(!w&&variants[i].includes('芽'))continue;
          const h=first(t,w,'variant'+i+'\\*.*',rec('.',0x10,0,zero));
          next(t,h,w,rec('..',0x10,0,zero),{kind:'shared'});
          next(t,h,w,rec(variants[i],0x23,19),{kind:'shared'});next(t,h,w,null,{kind:'shared'});closeFind(t,h);
        }
        if(!w){
          api(t,'SetFileApisToOEM');eq('OEM enabled',api(t,'AreFileApisANSI'),0);
          const h=first(t,false,'variant3\\*.*',rec('.',0x10,0,zero),true);
          next(t,h,false,rec('..',0x10,0,zero),{kind:'shared'});
          next(t,h,false,rec('café.dat',0x23,19),{kind:'shared',oem:true});closeFind(t,h);
          api(t,'SetFileApisToANSI');eq('ANSI restored',api(t,'AreFileApisANSI'),1);
        }
      }
      // Independent enumerations, mixed A/W calls, literal natural ordering.
      const a=first(t,w,'scan*.dat',seed),b=first(t,!w,'scan*.dat',seed);
      next(t,a,!w,middle,{kind:'shared'});next(t,b,w,middle,{kind:'sparse'});
      next(t,b,!w,last,{kind:'shared'});next(t,a,w,last,{kind:'alias'});
      next(t,a,w,null,{kind:'shared'});closeFind(t,a);
      next(t,b,w,null,{kind:'shared'});closeFind(t,b);
      const h=first(t,w,'all\\*.*',rec('.',0x10,0,zero));
      for(const r of [rec('..',0x10,0,zero),rec('fresh',0x20,1,lazy),rec('nested',0x10,0,zero),rec('README',0x20,0)])next(t,h,w,r,{kind:'shared'});
      next(t,h,w,null,{kind:'shared'});closeFind(t,h);
      // Current VFS has no 8.3 alias synthesis; retain its literal policy.
      put(t,input,encode('variant2\\LONGFI~1.DAT',w));eq('no guessed 8.3 alias',api(t,'FindFirstFile'+(w?'W':'A'),input,firstOut),0xffffffff);
    }
    eq('heap size',api(t,'HeapSize',heap,0,sharedOut),640);eq('heap valid',api(t,'HeapValidate',heap,0,sharedOut),1);
    console.log(JSON.stringify({pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  // Materialize the lazy timestamp via public FindFirst before immutable audits.
  const initial=first(e,false,'all\\fresh',rec('fresh',0x20,1,lazy));closeFind(e,initial);
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,query,init,next,first,middle,seed,observe,sharedOut,thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};const h=createHostImports(peer);h.host.memory=memory;
    const t=new WebAssembly.Instance(module,h).exports;peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    Atomics.store(pages,ranges[3]>>>12,original);
    for(const h of [...vfs.findHandles.keys()])closeFind(e,h);
    eq('close held file',api(e,'CloseHandle',held),1);
    for(const p of shared.reverse())eq('free shared',api(e,'HeapFree',heap,0,p),1);
    eq('destroy heap',api(e,'HeapDestroy',heap),1);
    for(const p of [...ranges].reverse())eq('release mapping',api(e,'VirtualFree',p,0,0x8000),1);
    eq('no finds remain',vfs.findHandles.size,0);
    for(const p of allocated.reverse())e.guest_free(p);vfs.closeAllDiskHandles();for(const p of peers)p.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=hash(wasm);
  const module=new WebAssembly.Module(wasm),a=fixture(module,4156);let b;
  try{
    let last;for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);
      eq('main TID',a.api(a.e,'GetCurrentThreadId'),1);a.query(a.e,false,{kind:'shared'});
    }
    a.init(last,16);a.audit(last,false);a.api(last,'SetLastError',0x76543210);
    b=fixture(module,4157,true);b.audit(b.e,true);
    eq('first process LastError isolated',a.api(last,'GetLastError'),0x76543210);
    const h=b.first(b.e,false,'scan*.dat',b.seed);
    b.next(b.e,h,true,b.middle,{foreign:a.sharedOut});
    const want=Buffer.alloc(640,0xa7);expectedRecord('scan2.dat',true,0x21,7).copy(want,16);
    eq('foreign authority whole bytes',a.observe(a.sharedOut,640),want);
    eq('foreign FindClose',b.api(b.e,'FindClose',h),1);
    a.query(last,true,{kind:'shared'});
    // Dispose one VFS and its shared allocations, then exercise the other again.
    b.close();b=null;a.query(a.e,true,{kind:'shared'});
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole FindNextFile A/W mapping compatibility');
  console.log('PASS literal complete records/all output byte cuts/production authority/aliases/ABI/errors/cursor/interleaved order/TIDs1..16/rejoin/two VFS ownership/lifecycle');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
