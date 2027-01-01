'use strict';
// Windows 98 emulator compatibility: authored in-memory guest VFS only.
// Whole GetFullPathName A/W: public x86, production browser systemOperation,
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
  'GetFullPathNameA','GetFullPathNameW','GetCurrentDirectoryA','GetCurrentDirectoryW','SetCurrentDirectoryA','SetCurrentDirectoryW',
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
    ['c:\\orchard\\amber',0x42],['d:\\orchard',0x53],['c:\\orchard\\芽🌱',0x64]];
  vfs.dirs.add('d:');vfs.dirs.add('d:\\');
  for(const [dir,byte]of dirs){vfs.dirs.add(dir);vfs.files.set(dir.replace(/\\$/,'')+'\\marker.dat',
    {data:Uint8Array.from([byte,pid&255,0,0xfe]),attrs:0x20});}
  const initialFiles=vfs.files.size,initialDirs=vfs.dirs.size;
  const literal=(s,w=false)=>{const b=encode(s,w),p=alloc(b.length);put(e,p,b);return p;};
  const relative=literal('marker.dat'),cRelative=literal('C:marker.dat'),dRelative=literal('D:marker.dat');
  const count=alloc(4),data=alloc(24),cwdInput=alloc(128),cwdOutput=alloc(128),neighbor=alloc(640);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const sharedAllocations=[];
  function sharedAlloc(n){const p=api(e,'HeapAlloc',heap,8,n);assert(p>=0x80000000&&p<0x81000000);sharedAllocations.push(p);return p;}
  const mem=new Uint8Array(memory.buffer),pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const banks=[];
  for(let i=0;i<3;i++){
    const first=0x30000000+i*0x01000000;
    const ranges=[first,first+0x800000,first+65536,first+0x200000,first+0x400000];
    for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
    const physical=e.guest_to_wasm(ranges[1])>>>0;
    assert.equal(physical,(e.guest_to_wasm(first)>>>0)+65536);
    assert.notEqual(e.guest_to_wasm(ranges[2]),physical);
    banks.push({ranges,physical,direct:alloc(640),shared:sharedAlloc(640),original:Atomics.load(pages,ranges[3]>>>12)});
  }
  function observe(p,n){return Buffer.from(Array.from({length:n},(_,i)=>{
    const g=(p+i)>>>0;return g>=0x80000000&&g<0x81000000?
      systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
  }));}
  function publish(bank,src){const a=bank.ranges[3];Atomics.store(pages,a>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(a),e.guest_to_wasm(src));}
  function address(bank,kind,cut=0){
    if(kind==='cut')return bank.ranges[2]-cut-16;
    if(kind==='sparse')return bank.ranges[0]+1024;
    if(kind==='alias')return bank.ranges[3]+256;
    return bank[kind];
  }
  function select(t,path){
    const b=Buffer.alloc(128,0x97);encode(path,true).copy(b,8);put(t,cwdInput,b);
    eq('public setter setup',api(t,'SetCurrentDirectoryW',cwdInput+8),1);
    eq('setter input immutable',observe(cwdInput,128),b);
  }
  function cwd(t,want){
    const expected=Buffer.alloc(128,0x6b);encode(want[0].toUpperCase()+want.slice(1),true).copy(expected,16);put(t,cwdOutput,Buffer.alloc(128,0x6b));
    eq('public current directory length',api(t,'GetCurrentDirectoryW',48,cwdOutput+16),want.length);
    eq('public current directory literal and guards',observe(cwdOutput,128),expected);
  }
  function marker(t,path,want){
    const h=api(t,'CreateFileA',path,0x80000000,3,0,3,0x80,0);assert(h&&h!==0xffffffff);
    try{
      put(t,data,Buffer.alloc(24,0x8c));put(t,count,Buffer.alloc(4,0xa5));
      eq('relative read',api(t,'ReadFile',h,data+8,4,count,0),1);eq('relative count',t.guest_read32(count)>>>0,4);
      const expected=Buffer.alloc(24,0x8c);Buffer.from([want,pid&255,0,0xfe]).copy(expected,8);
      eq('relative literal data and guards',read(t,data,24),expected);
    }finally{eq('close read-only handle',api(t,'CloseHandle',h),1);}
  }
  select(e,'c:\\orchard');
  const held=api(e,'CreateFileA',relative,0x80000000,3,0,3,0x80,0);assert(held&&held!==0xffffffff);
  assert.equal(api(e,'SetFilePointer',held,1,0,0),1);
  function query(t,wide,s,want,options={}){
    const {kind='direct',role=-1,cut=0,cap=want.length+1,part=true,overlap=null,nullInput=false,nullOut=false,exact=false,simultaneous=false}=options;
    const label=(wide?'W':'A')+'/'+kind+'/'+role+'/'+cut+'/'+s+'/'+cap;
    const inputBytes=encode(s,wide),payload=encode(want,wide),unit=wide?2:1;
    // Independent literal path expectations supply the component, never a
    // direct API result or the VFS resolver. The address must be in lpBuffer.
    const component=want.endsWith('\\')?null:want.slice(want.lastIndexOf('\\')+1);
    const blocks=banks.map((bank,i)=>({base:address(bank,i===role?kind:'direct',cut),size:640,offset:16}));
    if(kind==='all shared')blocks.forEach((b,i)=>b.base=banks[i].shared);
    if(simultaneous)blocks.forEach((b,i)=>b.base=address(banks[i],'cut',i===0?inputBytes.length-1:i===1?payload.length-1:cut));
    if(exact){blocks[0]={base:sharedAlloc(inputBytes.length),size:inputBytes.length,offset:0};blocks[1]={base:sharedAlloc(payload.length),size:payload.length,offset:0};blocks[2]={base:sharedAlloc(4),size:4,offset:0};}
    if(overlap!==null)blocks[1]={...blocks[0],offset:blocks[0].offset+overlap};
    const unique=new Map();
    for(const [i,b]of blocks.entries())if(!unique.has(b.base)){
      const before=Buffer.alloc(b.size,0xa7+i*19);put(t,b.base,before);unique.set(b.base,{...b,expected:before});
    }
    const ip=blocks[0].base+blocks[0].offset,op=blocks[1].base+blocks[1].offset,cp=blocks[2].base+blocks[2].offset;
    put(t,ip,inputBytes);
    for(const b of unique.values())b.expected=observe(b.base,b.size);
    const decoys=banks.map(bank=>{mem.fill(0xd3,bank.physical,bank.physical+640);return Buffer.from(mem.subarray(bank.physical,bank.physical+640));});
    const guard=Buffer.alloc(640,0xb3);put(t,neighbor,guard);
    const sink=Buffer.alloc(640,0xc5);mem.set(sink,0xf0);
    // For NULL input pin the existing zero-sentinel policy without changing it.
    if(nullInput)mem.fill(0,0xf0,0xf4);
    const expectedSink=Buffer.from(mem.subarray(0xf0,0xf0+640));
    const cwdBefore=vfs.cwd,inputCwd=observe(cwdInput,128);
    const cursor=api(t,'SetFilePointer',held,0,0,1);eq('initial held cursor',cursor,1);
    const sentinel=0x67430000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    const writes=!nullInput&&s!==''&&(cap>>>0)>want.length;
    const result=nullInput||s===''?0:writes?want.length:want.length+1;
    function expectWrite(p,b){for(const block of unique.values())for(let j=0;j<b.length;j++){
      const off=p+j-block.base;if(off>=0&&off<block.size)block.expected[off]=b[j];
    }}
    const filePart=component===null?0:op+(want.length-component.length)*unit;
    if(writes){
      if(nullOut){
        // Existing NULL writer revisits a four-byte sentinel; invalidation
        // clears those four bytes. Do not invent a Windows NULL policy.
        expectedSink.fill(0,0,4);
      }else expectWrite(op,payload);
      if(part)expectWrite(cp,Buffer.from(word(nullOut?(component===null?0:(want.length-component.length)*unit):filePart)));
    }
    try{eq('return '+label,api(t,'GetFullPathName'+(wide?'W':'A'),nullInput?0:ip,cap,nullOut?0:op,part?cp:0),result);}
    catch(err){eq('mapped call completes '+label,err.message,'completed');if(stats.exceptions.length<10)stats.exceptions.push({label,error:err.message});t.set_eip(0);t.clear_yield();}
    eq('LastError preserved',api(t,'GetLastError'),sentinel);
    for(const b of unique.values())eq('whole logical buffer '+label,observe(b.base,b.size),b.expected);
    if(writes&&part&&!nullOut){
      const actual=observe(cp,4).readUInt32LE();eq('literal guest filepart address',actual,filePart);
      if(component!==null){
        eq('filepart inside caller logical output',actual>=op&&actual<op+want.length*unit,true);
        // Read the literal expected address even on a bad pointer, so a mutant
        // cannot turn the fixture itself into an unbounded invalid access.
        eq('filepart component and NUL',observe(filePart,encode(component,wide).length),encode(component,wide));
      }
    }
    eq('neighbor unchanged',observe(neighbor,640),guard);
    for(let i=0;i<3;i++)eq('physical spacer unchanged',Buffer.from(mem.subarray(banks[i].physical,banks[i].physical+640)),decoys[i]);
    eq('NULL sink policy',Buffer.from(mem.subarray(0xf0,0xf0+640)),expectedSink);
    eq('CWD input unchanged',observe(cwdInput,128),inputCwd);eq('query preserves cwd',vfs.cwd,cwdBefore);
    eq('query preserves held file cursor',api(t,'SetFilePointer',held,0,0,1),cursor);
    eq('VFS files unchanged',vfs.files.size,initialFiles);eq('VFS dirs unchanged',vfs.dirs.size,initialDirs);
    for(const [dir,b]of dirs)eq('all fixture contents unchanged',Buffer.from(vfs.files.get(dir.replace(/\\$/,'')+'\\marker.dat').data),Buffer.from([b,pid&255,0,0xfe]));
    stats.queries++;
  }
  function authority(t){
    for(const bank of banks){
      assert.throws(()=>t.guest_to_wasm(bank.shared),/ESHAREDHEAP_LINEAR_ACCESS/);
      assert.throws(()=>t.test_g2w_slow(bank.shared),/ESHAREDHEAP_LINEAR_ACCESS/);
      systemOperation(11,bank.shared+624,4,0x59d32a71,0);
      eq('authority to guest',t.guest_read32(bank.shared+624)>>>0,0x59d32a71);
      t.guest_write32(bank.shared+628,0x8e46b025);
      eq('guest to authority',systemOperation(10,bank.shared+628,4,0,0).value>>>0,0x8e46b025);
    }
  }
  function audit(t,phase,full){
    authority(t);eq('public PID',api(t,'GetCurrentProcessId'),pid);select(t,'c:\\orchard');marker(t,relative,0x31);
    const forms=full?[
      ['marker.dat','C:\\orchard\\marker.dat'],['.\\marker.dat','C:\\orchard\\marker.dat'],
      ['amber/../marker.dat','C:\\orchard\\marker.dat'],['..\\marker.dat','C:\\marker.dat'],
      ['\\marker.dat','C:\\marker.dat'],['C:marker.dat','C:\\orchard\\marker.dat'],
      ['D:marker.dat','D:\\marker.dat'],['C:','C:\\orchard'],['D:','D:\\'],
      ['c:/ORCHARD/Chapter_Map.dat','C:\\ORCHARD\\Chapter_Map.dat'],
      ['amber/','C:\\orchard\\amber\\'],['..\\..\\','C:\\'],['C:\\','C:\\'],
      ['missing. ','C:\\orchard\\missing'],['missing. \\','C:\\orchard\\missing. \\'],
      ['\\\\server\\share\\Map.dat','\\server\\share\\Map.dat'],['',''],
    ]:[['marker.dat','C:\\orchard\\marker.dat'],['amber/','C:\\orchard\\amber\\']];
    for(const wide of [false,true]){
      for(const [s,want]of forms){
        for(const [kind,role]of [['direct',-1],['shared',0],['shared',1],['shared',2],['all shared',-1],['sparse',0],['sparse',1],['sparse',2]])
          query(t,wide,s,want,{kind,role});
        if(full)for(const cap of [0,1,want.length,want.length+1,280,0xffffffff])query(t,wide,s,want,{kind:'all shared',cap,part:cap!==280});
      }
      const s='Chapter_Map.dat',want='C:\\orchard\\Chapter_Map.dat';
      for(let role=0;role<3;role++){
        const n=role===0?encode(s,wide).length:role===1?encode(want,wide).length:4;
        const cuts=full?Array.from({length:n+1},(_,i)=>i):[n-1];
        for(const cut of cuts)for(const cap of full?[want.length,want.length+1]:[want.length+1])query(t,wide,s,want,{kind:'cut',role,cut,cap});
        const bank=banks[role];publish(bank,bank.ranges[0]);query(t,wide,s,want,{kind:'alias',role});
        const old=observe(bank.ranges[0]+256,640);publish(bank,bank.ranges[4]);
        // Different remapped input catches a stale first-page translation.
        query(t,wide,role===0?'Other_Map.dat':s,role===0?'C:\\orchard\\Other_Map.dat':want,{kind:'alias',role});
        eq('old alias target unchanged',observe(bank.ranges[0]+256,640),old);
      }
      for(const overlap of [0,4])query(t,wide,s,want,{overlap});
      query(t,wide,s,want,{overlap:0,kind:'shared',role:0});
      if(full){
        query(t,wide,s,want,{overlap:0,kind:'cut',role:0,cut:encode(s,wide).length-1});
        for(let cut=0;cut<=4;cut++)query(t,wide,s,want,{simultaneous:true,cut});
        query(t,wide,s,want,{exact:true});query(t,wide,s,want,{nullInput:true});
        for(const cap of [0,want.length,want.length+1])query(t,wide,s,want,{nullOut:true,cap});
        query(t,wide,s+'\0ignored',want,{kind:'all shared'});
        for(const n of [259,260,261]){
          // Lexical bounded input only: no synthetic long directory state.
          const name='C:\\'+'q'.repeat(n-3),expected='C:\\'+'q'.repeat(Math.min(n,260)-3);
          query(t,wide,name,expected,{kind:'all shared'});
        }
      }
    }
    if(full){
      for(const [mode,raw,want]of [['ANSI','price\x80.dat','C:\\orchard\\price\x80.dat'],['OEM','caf\x82.dat','C:\\orchard\\caf\x82.dat']]){
        api(t,'SetFileApisTo'+mode);eq('file mode',api(t,'AreFileApisANSI'),mode==='ANSI'?1:0);
        query(t,false,raw,want,{kind:'all shared'});
        for(let cut=0;cut<=encode(raw,false).length;cut++)query(t,false,raw,want,{kind:'cut',role:0,cut});
        query(t,true,'枝🌱.dat','C:\\orchard\\枝🌱.dat',{kind:'all shared'});
      }
      api(t,'SetFileApisToANSI');
      select(t,'c:\\orchard\\芽🌱');marker(t,relative,0x64);
      query(t,false,'Map.dat','C:\\orchard\\???\\Map.dat',{kind:'all shared'});
      query(t,true,'Map.dat','C:\\orchard\\芽🌱\\Map.dat',{kind:'all shared'});
      select(t,'c:\\orchard');
      for(let role=0;role<2;role++){
        const s='芽🌱.dat',want='C:\\orchard\\芽🌱.dat',n=encode(role===0?s:want,true).length;
        for(let cut=0;cut<=n;cut++)query(t,true,s,want,{kind:'cut',role,cut});
      }
      select(t,'d:\\orchard');cwd(t,'d:\\orchard');marker(t,relative,0x53);marker(t,cRelative,0x11);marker(t,dRelative,0x53);
      for(const wide of [false,true]){
        query(t,wide,'marker.dat','D:\\orchard\\marker.dat',{kind:'all shared'});
        query(t,wide,'C:marker.dat','C:\\marker.dat',{kind:'all shared'});
      }
      select(t,'C:');cwd(t,'c:\\');marker(t,relative,0x11);marker(t,dRelative,0x22);
    }
    select(t,'c:\\orchard\\amber');cwd(t,'c:\\orchard\\amber');marker(t,relative,0x42);
    for(const wide of [false,true])query(t,wide,'marker.dat','C:\\orchard\\amber\\marker.dat',{kind:'all shared'});
    for(const bank of banks){eq('shared heap size',api(t,'HeapSize',heap,0,bank.shared),640);eq('shared heap valid',api(t,'HeapValidate',heap,0,bank.shared),1);}
    console.log(JSON.stringify({phase,pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,init,select,query,cwd,marker,relative,banks,async thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
    const imports=createHostImports(peer);imports.host.memory=memory;
    const t=new WebAssembly.Instance(module,imports).exports;peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    for(const bank of banks)Atomics.store(pages,bank.ranges[3]>>>12,bank.original);
    eq('close held read handle',api(e,'CloseHandle',held),1);
    for(const p of sharedAllocations.reverse())eq('free shared',api(e,'HeapFree',heap,0,p),1);
    eq('destroy shared heap',api(e,'HeapDestroy',heap),1);
    for(const bank of banks)for(const p of [...bank.ranges].reverse())eq('release own virtual allocations',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocated.reverse())e.guest_free(p);for(const peer of peers)peer.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=sha(wasm);
  const module=new WebAssembly.Module(wasm),a=await fixture(module,4112);let b;
  try{
    let last;for(let tid=1;tid<=16;tid++){
      last=await a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,'whole A/W',tid===1);
      eq('main TID 1',a.api(a.e,'GetCurrentThreadId'),1);
      a.cwd(a.e,'c:\\orchard\\amber');a.marker(a.e,a.relative,0x42);
      for(const wide of [false,true])a.query(a.e,wide,'marker.dat','C:\\orchard\\amber\\marker.dat',{kind:'all shared'});
    }
    a.init(last,16);a.audit(last,'rejoin',false);a.api(last,'SetLastError',0x76543210);
    b=await fixture(module,4113);b.audit(b.e,'second private VFS',true);
    eq('first process LastError isolated',a.api(last,'GetLastError'),0x76543210);
    b.select(b.e,'d:\\orchard');b.cwd(b.e,'d:\\orchard');b.marker(b.e,b.relative,0x53);
    a.cwd(last,'c:\\orchard\\amber');a.marker(last,a.relative,0x42);
    // Use the identical authority address in the second process, whose
    // relative path resolves against its own VFS, with no private mirror.
    const p=a.banks[1].shared;put(a.e,p,Buffer.alloc(640,0x71));
    const name=b.e.guest_alloc(24)>>>0;assert(name);put(b.e,name,encode('marker.dat',false));
    try{
      const expected=Buffer.alloc(640,0x71);encode('D:\\orchard\\marker.dat',false).copy(expected,16);
      eq('second VFS into foreign shared output',b.api(b.e,'GetFullPathNameA',name,48,p+16,0),21);
      eq('foreign authority contains second VFS path',Buffer.from(Array.from({length:640},(_,i)=>systemOperation(10,p+i,1,0,0).value)),expected);
    }finally{b.e.guest_free(name);}
    for(const wide of [false,true])a.query(last,wide,'marker.dat','C:\\orchard\\amber\\marker.dat',{kind:'all shared'});
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetFullPathName A/W mapping compatibility');
  console.log('PASS literal paths/output authority/filepart guest addresses/input bounds/all byte cuts/alias remaps/guards/ABI/LastError/cwd/cursor/TIDs1..16/rejoin/two VFS');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
