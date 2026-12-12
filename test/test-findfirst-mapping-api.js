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
  'FindFirstFileA','FindFirstFileW','FindClose','SetLastError','GetLastError',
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
  encode(name,wide,oem).copy(b,44);return b;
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
  vfs.cwd='c:\\orchard';vfs.dirs.add(vfs.cwd);vfs.dirs.add('c:\\orchard\\nested');
  function file(name,attrs=0x22,size=13){
    const data=Uint8Array.from({length:size},(_,i)=>(i*31+pid)&255);
    vfs.files.set('c:\\orchard\\'+name.toLowerCase(),{name,data,attrs,
      creationTime:{lo:times[0],hi:times[1]},lastAccessTime:{lo:times[2],hi:times[3]},lastWriteTime:{lo:times[4],hi:times[5]}});
  }
  file('authored.sav',second?0x21:0x22,second?7:13);
  for(const name of ['scan10.dat','scan2.dat','+index.txt','[ab].txt','README','café.dat','price€.dat','芽🌱.dat','long filename.dat'])file(name);
  const long='q'.repeat(260);file(long);
  // Stable clock is the existing VFS input, not a new Windows time policy.
  vfs.fileClock=()=>0;vfs.files.set('c:\\orchard\\fresh.dat',{name:'fresh.dat',data:Uint8Array.of(9),attrs:0x20});
  const clock=[0xd53e8000,0x019db1de,0xd53e8000,0x019db1de,0xd53e8000,0x019db1de];
  // Materialize the existing lazy timestamps through an ordinary exact call below.
  const literal=s=>{const b=encode(s,false),p=alloc(b.length);put(e,p,b);return p;};
  const marker=literal('authored.sav'),neighbor=alloc(640);
  const held=api(e,'CreateFileA',marker,0x80000000,3,0,3,0x80,0);assert(held&&held!==0xffffffff);
  assert.equal(api(e,'SetFilePointer',held,1,0,0),1);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  function sharedAlloc(n){const p=api(e,'HeapAlloc',heap,8,n);assert(p>=0x80000000&&p<0x81000000);shared.push(p);return p;}
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4),banks=[];
  for(let i=0;i<2;i++){
    const first=0x30000000+i*0x01000000,ranges=[first,first+0x800000,first+65536,first+0x200000,first+0x400000];
    for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
    const physical=e.guest_to_wasm(ranges[1])>>>0;
    assert.equal(physical,(e.guest_to_wasm(first)>>>0)+65536);
    assert.notEqual(e.guest_to_wasm(ranges[2]),physical);
    banks.push({ranges,physical,direct:alloc(640),shared:sharedAlloc(640),original:Atomics.load(pages,ranges[3]>>>12)});
  }
  const address=(b,kind,cut)=>kind==='cut'?b.ranges[2]-16-cut:kind==='sparse'?b.ranges[0]+1024:kind==='alias'?b.ranges[3]+256:b[kind];
  function publish(b,src){Atomics.store(pages,b.ranges[3]>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(b.ranges[3]),e.guest_to_wasm(src));}
  function query(t,wide,pattern,name,opts={}){
    const {kind='direct',role=-1,cut=0,attrs=second?0x21:0x22,size=second?7:13,clockWords=times,oem=false,overlap=null,exact=false,omitNul=false}=opts;
    const encoded=encode(pattern,wide,oem),input=omitNul?encoded.subarray(0,encoded.length-(wide?2:1)):encoded;
    const record=name===null?null:expectedRecord(name,wide,attrs,size,clockWords,oem);
    const blocks=banks.map((b,i)=>({base:address(b,i===role?kind:'direct',cut),size:640,offset:16}));
    if(kind==='shared-all')blocks.forEach((b,i)=>b.base=banks[i].shared);
    if(kind==='cut-all')blocks.forEach((b,i)=>b.base=address(banks[i],'cut',i===0?input.length-1:cut));
    if(exact)blocks.forEach((b,i)=>{b.size=i===0?input.length:(wide?592:320);b.base=sharedAlloc(b.size);b.offset=0;});
    if(overlap!==null)blocks[1]={...blocks[0],offset:blocks[0].offset+overlap};
    const unique=new Map();for(const [i,b]of blocks.entries())if(!unique.has(b.base)){
      put(t,b.base,Buffer.alloc(b.size,0xa7+i*13));unique.set(b.base,{...b});
    }
    const ptr=blocks.map(b=>b.base+b.offset);put(t,ptr[0],input);
    for(const b of unique.values())b.want=observe(b.base,b.size);
    const decoys=banks.map(b=>{mem.fill(0xd3,b.physical,b.physical+640);return Buffer.from(mem.subarray(b.physical,b.physical+640));});
    const guard=Buffer.alloc(640,0xb3);put(t,neighbor,guard);
    const sink=Buffer.alloc(640,0xc5);sink.fill(0,0,4);mem.set(sink,0xf0);
    const before={cwd:vfs.cwd,files:JSON.stringify([...vfs.files]),dirs:JSON.stringify([...vfs.dirs]),next:vfs._nextFindHandle,handles:vfs.findHandles.size};
    const sentinel=0x67430000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    let h=0,threw=false;
    try{h=api(t,'FindFirstFile'+(wide?'W':'A'),ptr[0],ptr[1]);}
    catch(err){threw=true;eq('mapped call completes',err.message,'completed');if(stats.exceptions.length<8)stats.exceptions.push(err.message);t.set_eip(0);t.clear_yield();}
    eq('LastError',api(t,'GetLastError'),name===null?2:sentinel);
    if(record){
      eq('allocated exact next handle',h,before.next>>>0);
      eq('handle count',vfs.findHandles.size,before.handles+1);
      const state=vfs.findHandles.get(h);
      eq('enumeration starts at next entry',state?.index,1);
      if(pattern==='scan*.dat')eq('natural complete enumeration',JSON.stringify(state?.results.map(x=>x.name)),JSON.stringify(['scan2.dat','scan10.dat']));
      for(const b of unique.values())for(let j=0;j<record.length;j++){
        const off=ptr[1]+j-b.base;if(off>=0&&off<b.size)b.want[off]=record[j];
      }
      if(!threw){const got=observe(ptr[1],record.length);
        for(const [label,start,end]of [['attributes',0,4],['creation',4,12],['access',12,20],['write',20,28],['sizes',28,36],['reserved',36,44],['name NUL padding',44,wide?564:304],['alternate name and padding',wide?564:304,record.length]])
          eq(label,got.subarray(start,end),record.subarray(start,end));
      }
    }else{eq('failed handle',h,0xffffffff);eq('no failed handle allocation',vfs._nextFindHandle,before.next);}
    for(const b of unique.values())eq('whole logical buffer',observe(b.base,b.size),b.want);
    eq('neighbor',observe(neighbor,640),guard);banks.forEach((b,i)=>eq('physical spacer',Buffer.from(mem.subarray(b.physical,b.physical+640)),decoys[i]));
    eq('NULL sink',Buffer.from(mem.subarray(0xf0,0xf0+640)),sink);
    eq('CWD',vfs.cwd,before.cwd);eq('VFS files',JSON.stringify([...vfs.files]),before.files);eq('VFS dirs',JSON.stringify([...vfs.dirs]),before.dirs);
    eq('held cursor',api(t,'SetFilePointer',held,0,0,1),1);
    // Close only handles owned by this private VFS, including a host throw.
    for(const key of [...vfs.findHandles.keys()])eq('FindClose',api(t,'FindClose',key),1);
    eq('all finds closed',vfs.findHandles.size,0);stats.queries++;
  }
  function authority(t){for(const b of banks){
    assert.throws(()=>t.guest_to_wasm(b.shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(b.shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,b.shared+624,4,0x59d32a71,0);eq('authority to guest',t.guest_read32(b.shared+624)>>>0,0x59d32a71);
    t.guest_write32(b.shared+628,0x8e46b025);eq('guest to authority',systemOperation(10,b.shared+628,4,0,0).value>>>0,0x8e46b025);
  }}
  // Exercise the existing lazy clock policy through the public guest API,
  // then require every later query to leave all VFS bytes unchanged.
  const fresh=api(e,'FindFirstFileA',literal('fresh.dat'),banks[1].direct+16);
  assert(fresh&&fresh!==0xffffffff);
  eq('public lazy clock record',observe(banks[1].direct+16,320),expectedRecord('fresh.dat',false,0x20,1,clock));
  eq('public lazy clock close',api(e,'FindClose',fresh),1);
  assert.deepEqual(Object.values(vfs.files.get('c:\\orchard\\fresh.dat').creationTime),clock.slice(0,2));
  function audit(t,full){
    authority(t);eq('process identity',api(t,'GetCurrentProcessId'),pid);
    for(const wide of [false,true]){
      for(const kind of ['direct','sparse','shared','alias'])for(const role of [0,1]){
        if(kind==='alias')publish(banks[role],banks[role].ranges[0]);
        query(t,wide,'authored.sav','authored.sav',{kind,role});
        if(kind==='alias'){publish(banks[role],banks[role].ranges[4]);query(t,wide,'authored.sav','authored.sav',{kind,role});}
      }
      query(t,wide,'authored.sav','authored.sav',{kind:'shared-all'});
      query(t,wide,'missing.sav',null,{kind:'shared-all'});
      query(t,wide,'scan*.dat','scan2.dat',{kind:'shared-all',attrs:0x22,size:13});
      query(t,wide,'*.*','.',{kind:'shared-all',attrs:0x10,size:0,clockWords:[0,0,0,0,0,0]});
      for(const name of ['+index.txt','[ab].txt','README','long filename.dat'])query(t,wide,name,name,{kind:'shared-all',attrs:0x22,size:13});
      query(t,wide,'LONGFI~1.DAT',null,{kind:'shared-all'});
      query(t,wide,'fresh.dat','fresh.dat',{kind:'shared-all',attrs:0x20,size:1,clockWords:clock});
      query(t,wide,'nested','nested',{kind:'shared-all',attrs:0x10,size:0,clockWords:[0,0,0,0,0,0]});
      query(t,wide,'C:\\','c:\\',{kind:'shared-all',attrs:0x10,size:0,clockWords:[0,0,0,0,0,0]});
      query(t,wide,'café.dat','café.dat',{kind:'shared-all',attrs:0x22,size:13});
      query(t,wide,'authored.sav\0ignored','authored.sav',{kind:'shared-all'});
      if(full){
        const n=encode('authored.sav',wide).length;
        for(let cut=0;cut<=n;cut++)query(t,wide,'authored.sav','authored.sav',{kind:'cut',role:0,cut});
        for(let cut=0;cut<=(wide?592:320);cut++)query(t,wide,'authored.sav','authored.sav',{kind:'cut-all',cut});
        for(const kind of ['direct','shared-all'])for(const overlap of [0,1,9])query(t,wide,'authored.sav','authored.sav',{kind,overlap});
        query(t,wide,'authored.sav','authored.sav',{exact:true});
        query(t,wide,long,long,{kind:'shared-all',attrs:0x22,size:13});
        query(t,wide,long,long,{exact:true,omitNul:true,attrs:0x22,size:13});
        query(t,wide,long+'suffix',long,{kind:'shared-all',attrs:0x22,size:13});
        if(wide)query(t,wide,'芽🌱.dat','芽🌱.dat',{kind:'cut',role:0,cut:5,attrs:0x22,size:13});
        else{
          query(t,false,'price€.dat','price€.dat',{kind:'shared-all',attrs:0x22,size:13});
          api(t,'SetFileApisToOEM');eq('OEM enabled',api(t,'AreFileApisANSI'),0);
          query(t,false,'café.dat','café.dat',{kind:'shared-all',attrs:0x22,size:13,oem:true});
          api(t,'SetFileApisToANSI');eq('ANSI restored',api(t,'AreFileApisANSI'),1);
        }
      }
    }
    for(const b of banks){eq('heap size',api(t,'HeapSize',heap,0,b.shared),640);eq('heap valid',api(t,'HeapValidate',heap,0,b.shared),1);}
    console.log(JSON.stringify({pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,query,init,banks,observe,thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};const h=createHostImports(peer);h.host.memory=memory;
    const t=new WebAssembly.Instance(module,h).exports;peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    for(const b of banks)Atomics.store(pages,b.ranges[3]>>>12,b.original);
    for(const h of [...vfs.findHandles.keys()])eq('final FindClose',api(e,'FindClose',h),1);
    eq('close held file',api(e,'CloseHandle',held),1);
    for(const p of shared.reverse())eq('free shared',api(e,'HeapFree',heap,0,p),1);
    eq('destroy heap',api(e,'HeapDestroy',heap),1);
    for(const b of banks)for(const p of [...b.ranges].reverse())eq('release mapping',api(e,'VirtualFree',p,0,0x8000),1);
    eq('no finds remain',vfs.findHandles.size,0);
    for(const p of allocated.reverse())e.guest_free(p);vfs.closeAllDiskHandles();for(const p of peers)p.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=hash(wasm);
  const module=new WebAssembly.Module(wasm),a=fixture(module,4140);let b;
  try{
    let last;for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);
      eq('main TID',a.api(a.e,'GetCurrentThreadId'),1);
      a.query(a.e,false,'authored.sav','authored.sav',{kind:'shared-all'});
    }
    a.init(last,16);a.audit(last,false);a.api(last,'SetLastError',0x76543210);
    b=fixture(module,4141,true);b.audit(b.e,true);
    eq('first process LastError isolated',a.api(last,'GetLastError'),0x76543210);
    // Second VFS may write into the first process's actual shared allocation.
    const input=b.banks[0].direct;put(b.e,input,encode('authored.sav',false));
    const out=a.banks[1].shared,want=Buffer.alloc(640,0x71);put(a.e,out,want);
    expectedRecord('authored.sav',false,0x21,7).copy(want,16);
    const h=b.api(b.e,'FindFirstFileA',input,out+16);assert(h&&h!==0xffffffff);
    eq('foreign authority whole bytes',a.observe(out,640),want);eq('foreign FindClose',b.api(b.e,'FindClose',h),1);
    a.query(last,true,'authored.sav','authored.sav',{kind:'shared-all'});
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole FindFirstFile A/W mapping compatibility');
  console.log('PASS literal whole records/all byte cuts/authority/aliases/overlap/ABI/errors/order/cwd/cursor/TIDs1..16/rejoin/two VFS/lifecycle');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
