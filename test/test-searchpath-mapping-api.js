'use strict';
// Windows 98 emulator compatibility, authored guest VFS only. Public x86 calls
// use the production browser shared-heap authority, with linear guards active.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {VirtualFS} = require('../lib/filesystem');
const {createHostImports} = require('../lib/host-imports');
const {systemOperation} = require('../lib/shared-heap');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {BASE, SIZE} = require('../lib/region-map.generated');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const stats = {queries:0,checks:0,failures:0,failed:{},exceptions:[],tids:[]};
function eq(label,actual,expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++;stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=8)console.error(label,{actual,expected});
  }
}
const word = n => [n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const encode = (s,w) => Buffer.from(s+'\0',w?'utf16le':'latin1');
const put = (t,p,b) => b.forEach((v,i)=>t.guest_write8(p+i,v));
const pe = new MiniPe({imports:{'KERNEL32.dll':[
  'SearchPathA','SearchPathW','SetLastError','GetLastError','GetCurrentThreadId','GetCurrentProcessId',
  'SetCurrentDirectoryW','GetCurrentDirectoryW','CreateFileA','SetFilePointer','CloseHandle',
  'SetFileApisToANSI','SetFileApisToOEM','AreFileApisANSI',
  'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree',
]}});
pe.label('entry');pe.ret();const image=pe.build('entry');
stats.fixtureSHA256=hash(image);stats.testSHA256=hash(fs.readFileSync(__filename));

function fixture(module,pid,second=false) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS(),ctx={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
  const imports=createHostImports(ctx);imports.host.memory=memory;
  const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)),'canonical authored public PE32');
  e.set_api_log(0);e.set_process_id(pid);
  const mem=new Uint8Array(memory.buffer),allocated=[],shared=[],peers=[ctx];
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocated.push(p);return p;};
  const pc=alloc(256),stackArea=alloc(512),stack=stackArea+256;
  let sixthCut=null;
  // Observe system-owned bytes without making a private shared-memory mirror.
  function observe(p,n){return Buffer.from(Array.from({length:n},(_,i)=>{
    const g=(p+i)>>>0;
    return g>=0x80000000&&g<0x81000000?systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
  }));}
  function api(t,name,...args){
    const sp=name.startsWith('SearchPath')&&sixthCut!==null?0x38010000+4-sixthCut:stack;
    const area=sp-256;
    const body=[];for(const arg of [...args].reverse())body.push(0x68,...word(arg));
    body.push(0xff,0x15,...word(pe.iat.get(name)),0xc3);
    const code=Buffer.alloc(256,0xcc);Buffer.from(body).copy(code);put(t,pc,code);t.invalidate_code_range(pc,256);
    const expected=Buffer.alloc(512,0x6d);expected.writeUInt32LE(0,256);put(t,area,expected);
    args.forEach((v,i)=>expected.writeUInt32LE(v>>>0,256-args.length*4+i*4));
    expected.writeUInt32LE(pc+body.length-1,256-args.length*4-4);
    const saved={ebx:0x12345678,ebp:0x3456789a,esi:0x456789ab,edi:0x56789abc};
    for(const [r,v]of Object.entries(saved))t['set_'+r](v);
    t.clear_yield();t.set_esp(sp);t.set_eip(pc);
    for(let i=0;i<32&&t.get_eip();i++)t.run(128);
    assert.equal(t.get_eip(),0,'bounded public x86 return');assert.equal(t.get_yield_reason(),0);
    eq('stdcall six-argument ABI',t.get_esp()>>>0,sp+4);eq('whole stack',observe(area,512),expected);
    for(const [r,v]of Object.entries(saved))eq('nonvolatile '+r,t['get_'+r]()>>>0,v);
    eq('code unchanged',observe(pc,256),code);eq('span cursor',t.guest_span_cursor_bytes(),0);
    eq('span overflow',t.guest_span_overflow_count(),0);return t.get_eax()>>>0;
  }
  const literal=s=>{const b=encode(s,false),p=alloc(b.length);put(e,p,b);return p;};
  const cwdInput=alloc(128),cwdOutput=alloc(128),neighbor=alloc(640),marker=literal('hold.dat');
  // Same names in competing directories make the winner independently visible.
  const names=[
    'c:\\orchard\\hold.dat','c:\\orchard\\amber\\hold.dat',
    'c:\\orchard\\seed.dat','c:\\first\\seed.dat','c:\\last\\seed.dat',
    'c:\\windows\\system\\seed.dat','c:\\windows\\seed.dat',
    'c:\\orchard\\plain','c:\\first\\plain.dat','c:\\last\\plain',
    'c:\\first\\leaf.dat','c:\\last\\leaf.dat','c:\\orchard\\leaf.dat',
    'c:\\first\\petal.gif','c:\\first\\grapple.x',
    'c:\\windows\\system\\sys.dll','c:\\windows\\sys.dll',
    'c:\\windows\\win.dll','c:\\orchard\\amber\\seed.dat',
    'c:\\first\\price€.dat','c:\\first\\café.dat','c:\\first\\芽🌱.dat',
    'c:\\芽🌱\\seed.dat','c:\\first\\leaf.芽🌱',
    'c:\\orchard\\branch\\seed.dat','c:\\exe\\exe.dat','c:\\env\\env.dat',
    'c:\\first\\'+'q'.repeat(260),
    'c:\\first\\leaf.'+'z'.repeat(260),
  ];
  for(const name of names){
    const dir=name.slice(0,name.lastIndexOf('\\'));vfs.dirs.add(dir);
    vfs.files.set(name,{data:Uint8Array.from([names.indexOf(name),pid&255,0,0xfe]),attrs:0x20});
  }
  vfs.dirs.add('c:\\first\\onlydir.dat');vfs.dirs.add('c:\\orchard');
  vfs.cwd='c:\\orchard';
  if(second)vfs.files.delete('c:\\first\\seed.dat');
  const fingerprint=()=>JSON.stringify({files:[...vfs.files].map(([n,f])=>[n,f.attrs,[...f.data]]),dirs:[...vfs.dirs]});
  const originalVfs=fingerprint();
  function select(t,s){
    const expected=Buffer.alloc(128,0x97);encode(s,true).copy(expected,8);put(t,cwdInput,expected);
    eq('public CWD setup',api(t,'SetCurrentDirectoryW',cwdInput+8),1);
    eq('CWD input unchanged',observe(cwdInput,128),expected);
  }
  function cwd(t,want){
    const expected=Buffer.alloc(128,0x6b);encode(want[0].toUpperCase()+want.slice(1),true).copy(expected,16);put(t,cwdOutput,Buffer.alloc(128,0x6b));
    eq('public CWD count',api(t,'GetCurrentDirectoryW',48,cwdOutput+16),want.length);
    eq('public CWD bytes and guards',observe(cwdOutput,128),expected);
  }
  const held=api(e,'CreateFileA',marker,0x80000000,3,0,3,0x80,0);assert(held&&held!==0xffffffff);
  assert.equal(api(e,'SetFilePointer',held,1,0,0),1);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  function sharedAlloc(n){const p=api(e,'HeapAlloc',heap,8,n);assert(p>=0x80000000&&p<0x81000000);shared.push(p);return p;}
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4),banks=[];
  for(let i=0;i<5;i++){
    const first=0x30000000+i*0x01000000,ranges=[first,first+0x800000,first+65536,first+0x200000,first+0x400000];
    for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
    const physical=e.guest_to_wasm(ranges[1])>>>0;
    assert.equal(physical,(e.guest_to_wasm(first)>>>0)+65536);
    assert.notEqual(e.guest_to_wasm(ranges[2]),physical);
    banks.push({ranges,physical,direct:alloc(640),shared:sharedAlloc(640),original:Atomics.load(pages,ranges[3]>>>12)});
  }
  const stackRanges=[0x38000000,0x38800000,0x38010000];
  for(const p of stackRanges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
  assert.notEqual(e.guest_to_wasm(0x38010000),(e.guest_to_wasm(0x38000000)>>>0)+65536);
  const address=(bank,kind,cut)=>kind==='cut'?bank.ranges[2]-16-cut:
    kind==='sparse'?bank.ranges[0]+1024:kind==='alias'?bank.ranges[3]+256:bank[kind];
  function publish(bank,src){Atomics.store(pages,bank.ranges[3]>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(bank.ranges[3]),e.guest_to_wasm(src));}
  // Each row supplies a literal expected path and basename; no resolver or
  // direct-call oracle generates expectations for the mapping cases.
  const winner=second?['C:\\last\\seed.dat','seed.dat']:['C:\\first\\seed.dat','seed.dat'];
  const primary=['C:\\first;C:\\last','seed','dat',...winner];
  function query(t,wide,row,opts={}){
    const [path,name,ext,want,component]=row;
    const {kind='direct',role=-1,cut=0,cap=want===null?64:want.length+1,part=true,nullOut=false,overlap=null,overlapRole=1,allCuts=false,exact=false,stackCut=null}=opts;
    const label=(wide?'W':'A')+'/'+kind+'/'+role+'/'+cut+'/'+String(name)+'/'+cap;
    const inputs=[path,name,ext],encoded=inputs.map(s=>s===null?Buffer.alloc(0):encode(s,wide));
    const payload=want===null?Buffer.alloc(0):encode(want,wide),unit=wide?2:1;
    const blocks=banks.map((b,i)=>({base:address(b,i===role?kind:'direct',cut),size:640,offset:16}));
    if(kind==='shared-all')blocks.forEach((b,i)=>b.base=banks[i].shared);
    if(allCuts)blocks.forEach((b,i)=>b.base=address(banks[i],'cut',i<3?Math.max(0,encoded[i].length-1):i===3?payload.length-1:cut));
    if(exact)blocks.forEach((b,i)=>{const n=i<3?Math.max(1,encoded[i].length):i===3?Math.max(1,payload.length):4;b.base=sharedAlloc(n);b.size=n;b.offset=0;});
    if(overlap!==null)blocks[3]={...blocks[overlapRole],offset:blocks[overlapRole].offset+overlap};
    const unique=new Map();
    for(const [i,b]of blocks.entries())if(!unique.has(b.base)){
      const expected=Buffer.alloc(b.size,0xa7+i*13);put(t,b.base,expected);unique.set(b.base,{...b,expected});
    }
    const ptr=blocks.map(b=>b.base+b.offset);
    for(let i=0;i<3;i++)if(inputs[i]!==null)put(t,ptr[i],encoded[i]);
    for(const b of unique.values())b.expected=observe(b.base,b.size);
    const decoys=banks.map(b=>{mem.fill(0xd3,b.physical,b.physical+640);return Buffer.from(mem.subarray(b.physical,b.physical+640));});
    const guard=Buffer.alloc(640,0xb3);put(t,neighbor,guard);
    // The invalid-address sentinel's first DWORD is reset by translation.
    const sink=Buffer.alloc(640,0xc5);sink.fill(0,0,4);mem.set(sink,0xf0);
    const cwdBefore=vfs.cwd,cwdBytes=observe(cwdInput,128);
    const cursor=api(t,'SetFilePointer',held,0,0,1);eq('held initial cursor',cursor,1);
    const sentinel=0x67430000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    const writes=want!==null&&(nullOut||(cap>>>0)>want.length);
    const result=want===null?0:writes?want.length:want.length+1;
    function expectWrite(p,b){for(const block of unique.values())for(let j=0;j<b.length;j++){
      const off=p+j-block.base;if(off>=0&&off<block.size)block.expected[off]=b[j];
    }}
    const filepart=(nullOut?0:ptr[3])+(want===null?0:(want.length-component.length)*unit);
    if(writes){if(!nullOut)expectWrite(ptr[3],payload);if(part)expectWrite(ptr[4],Buffer.from(word(filepart)));}
    sixthCut=stackCut;
    try{eq('return '+label,api(t,'SearchPath'+(wide?'W':'A'),...inputs.map((s,i)=>s===null?0:ptr[i]),cap,nullOut?0:ptr[3],part?ptr[4]:0),result);}
    catch(err){eq('mapped call completes '+label,err.message,'completed');if(stats.exceptions.length<10)stats.exceptions.push({label,error:err.message});t.set_eip(0);t.clear_yield();}
    finally{sixthCut=null;}
    eq('LastError preserved',api(t,'GetLastError'),sentinel);
    for(const b of unique.values())eq('whole logical buffer '+label,observe(b.base,b.size),b.expected);
    if(writes&&part&&!nullOut){
      const actual=observe(ptr[4],4).readUInt32LE();
      eq('literal guest filepart address',actual,filepart);
      eq('filepart inside caller logical output',actual>=ptr[3]&&actual<ptr[3]+want.length*unit,true);
      eq('literal filepart component and NUL',observe(filepart,encode(component,wide).length),encode(component,wide));
    }
    eq('neighbor unchanged',observe(neighbor,640),guard);
    banks.forEach((b,i)=>eq('physical spacer unchanged',Buffer.from(mem.subarray(b.physical,b.physical+640)),decoys[i]));
    eq('NULL sink unchanged',Buffer.from(mem.subarray(0xf0,0xf0+640)),sink);
    eq('CWD input unchanged by query',observe(cwdInput,128),cwdBytes);eq('CWD unchanged by query',vfs.cwd,cwdBefore);
    eq('held file cursor unchanged',api(t,'SetFilePointer',held,0,0,1),cursor);
    eq('whole VFS names attrs contents dirs unchanged',fingerprint(),originalVfs);stats.queries++;
  }
  function authority(t){for(const b of banks){
    assert.throws(()=>t.guest_to_wasm(b.shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(b.shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,b.shared+624,4,0x59d32a71,0);
    eq('authority to guest',t.guest_read32(b.shared+624)>>>0,0x59d32a71);
    t.guest_write32(b.shared+628,0x8e46b025);
    eq('guest to authority',systemOperation(10,b.shared+628,4,0,0).value>>>0,0x8e46b025);
  }}
  function audit(t,phase,full){
    authority(t);eq('public process ID',api(t,'GetCurrentProcessId'),pid);select(t,'c:\\orchard');
    const forms=[primary,
      ['C:\\last;C:\\first','seed.dat',null,'C:\\last\\seed.dat','seed.dat'],
      [null,'seed.dat',null,'C:\\orchard\\seed.dat','seed.dat'],
      ['', 'seed.dat','', 'C:\\orchard\\seed.dat','seed.dat'],
      ['C:\\first;C:\\last','plain','dat','C:\\last\\plain','plain'],
      ['C:\\first','leaf','dat','C:\\first\\leaf.dat','leaf.dat'],
      ['C:\\first','petal.gif.gif',null,'C:\\first\\petal.gif','petal.gif'],
      ['C:\\first','Grapple-198.x',null,'C:\\first\\Grapple.x','Grapple.x'],
      [null,'sys.dll',null,'C:\\windows\\system\\sys.dll','sys.dll'],
      [null,'win.dll',null,'C:\\windows\\win.dll','win.dll'],
      [null,'branch/seed.dat',null,'C:\\orchard\\branch\\seed.dat','seed.dat'],
      [null,'C:\\last\\seed.dat',null,'C:\\last\\seed.dat','seed.dat'],
      ['C:\\first','onlydir.dat',null,null,null],['C:\\first','absent.zzz',null,null,null],
      [null,null,null,null,null],[null,'',null,null,null],
      ['C:\\first;C:\\last','seed\0ignored','dat',...winner],
      [null,'exe.dat',null,null,null],[null,'env.dat',null,null,null],
      [' C:\\last\\ ; C:\\first\\ ','seed','.dat','C:\\last\\seed.dat','seed.dat'],
    ];
    for(const wide of [false,true]){
      for(const row of full?forms:[primary,forms[1],forms[12]]){
        for(const [kind,role]of [['direct',-1],['shared-all',-1],...Array.from({length:5},(_,i)=>['shared',i]),...Array.from({length:5},(_,i)=>['sparse',i])])query(t,wide,row,{kind,role});
        if(full)for(const cap of [0,1,row[3]===null?2:row[3].length,280,0xffffffff])query(t,wide,row,{kind:'shared-all',cap,part:cap!==280});
      }
      for(let role=0;role<5;role++){
        const n=role<3?encode(primary[role],wide).length:role===3?encode(primary[3],wide).length:4;
        for(const cut of full?Array.from({length:n+1},(_,i)=>i):[n-1])
          for(const cap of full&&role>=3?[primary[3].length,primary[3].length+1]:[primary[3].length+1])
            query(t,wide,primary,{kind:'cut',role,cut,cap});
        const b=banks[role];publish(b,b.ranges[0]);query(t,wide,primary,{kind:'alias',role});
        const old=observe(b.ranges[0]+256,640);publish(b,b.ranges[4]);
        const remapped=role===0?forms[1]:role===1?forms[4]:role===2?['C:\\first;C:\\last','seed','zzz',null,null]:primary;
        query(t,wide,remapped,{kind:'alias',role});
        eq('old alias target unchanged',observe(b.ranges[0]+256,640),old);
      }
      for(const overlap of [0,4])query(t,wide,primary,{overlap});
      query(t,wide,primary,{kind:'shared',role:1,overlap:0});
      if(full){
        for(const overlapRole of [0,2])query(t,wide,primary,{kind:'shared',role:overlapRole,overlap:0,overlapRole});
        query(t,wide,primary,{kind:'cut',role:1,cut:encode(primary[1],wide).length-1,overlap:0});
        for(let cut=0;cut<=4;cut++)query(t,wide,primary,{allCuts:true,cut});
        for(let stackCut=0;stackCut<=4;stackCut++)query(t,wide,primary,{kind:'shared-all',stackCut});
        query(t,wide,primary,{exact:true});query(t,wide,primary,{part:false});
        for(const cap of [0,1,primary[3].length,primary[3].length+1])query(t,wide,primary,{nullOut:true,cap,kind:'shared-all'});
        for(const n of [259,260,261])query(t,wide,['C:\\first','q'.repeat(n),null,n<260?null:'C:\\first\\'+'q'.repeat(260),n<260?null:'q'.repeat(260)],{kind:'shared-all'});
        query(t,wide,[' '.repeat(260)+';C:\\last','seed.dat',null,'C:\\orchard\\seed.dat','seed.dat'],{kind:'shared-all'});
        for(const n of [259,260,261])query(t,wide,['C:\\first','leaf','z'.repeat(n),n<260?null:'C:\\first\\leaf.'+'z'.repeat(260),n<260?null:'leaf.'+'z'.repeat(260)],{kind:'shared-all'});
      }
    }
    if(full){
      for(const [mode,raw,want]of [['ANSI','price\x80.dat','C:\\first\\price\x80.dat'],['OEM','caf\x82.dat','C:\\first\\caf\x82.dat']]){
        api(t,'SetFileApisTo'+mode);eq('file API mode',api(t,'AreFileApisANSI'),mode==='ANSI'?1:0);
        const row=['C:\\first',raw,null,want,raw];query(t,false,row,{kind:'shared-all'});
        for(let cut=0;cut<=encode(raw,false).length;cut++)query(t,false,row,{kind:'cut',role:1,cut});
      }
      api(t,'SetFileApisToANSI');
      const row=['C:\\first','芽🌱.dat',null,'C:\\first\\芽🌱.dat','芽🌱.dat'];
      query(t,true,row,{kind:'shared-all'});
      for(const role of [1,3])for(let cut=0;cut<=encode(role===1?row[1]:row[3],true).length;cut++)query(t,true,row,{kind:'cut',role,cut});
      for(const [row,role]of [
        [['C:\\芽🌱','seed.dat',null,'C:\\芽🌱\\seed.dat','seed.dat'],0],
        [['C:\\first','leaf','芽🌱','C:\\first\\leaf.芽🌱','leaf.芽🌱'],2],
      ]){
        query(t,true,row,{kind:'shared-all'});
        for(let cut=0;cut<=encode(row[role],true).length;cut++)query(t,true,row,{kind:'cut',role,cut});
      }
    }
    select(t,'c:\\orchard\\amber');cwd(t,'c:\\orchard\\amber');
    for(const wide of [false,true])query(t,wide,[null,'seed.dat',null,'C:\\orchard\\amber\\seed.dat','seed.dat'],{kind:'shared-all'});
    for(const b of banks){eq('shared heap size',api(t,'HeapSize',heap,0,b.shared),640);eq('shared heap valid',api(t,'HeapValidate',heap,0,b.shared),1);}
    console.log(JSON.stringify({phase,pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,query,cwd,init,primary,banks,thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
    const h=createHostImports(peer);h.host.memory=memory;const t=new WebAssembly.Instance(module,h).exports;
    peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    for(const b of banks)Atomics.store(pages,b.ranges[3]>>>12,b.original);
    eq('close held read-only file',api(e,'CloseHandle',held),1);
    for(const p of shared.reverse())eq('free shared',api(e,'HeapFree',heap,0,p),1);
    eq('destroy heap',api(e,'HeapDestroy',heap),1);
    for(const b of banks)for(const p of [...b.ranges].reverse())eq('release virtual allocation',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of [...stackRanges].reverse())eq('release stack mapping',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocated.reverse())e.guest_free(p);for(const p of peers)p.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=hash(wasm);
  const module=new WebAssembly.Module(wasm),a=fixture(module,4124);let b;
  try{
    let last;for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,'whole A/W',tid===1);
      eq('main TID 1',a.api(a.e,'GetCurrentThreadId'),1);a.cwd(a.e,'c:\\orchard\\amber');
      for(const wide of [false,true])a.query(a.e,wide,a.primary,{kind:'shared-all'});
    }
    a.init(last,16);a.audit(last,'rejoin',false);a.api(last,'SetLastError',0x76543210);
    b=fixture(module,4125,true);b.audit(b.e,'second VFS with different winner',true);
    eq('first process LastError isolated',a.api(last,'GetLastError'),0x76543210);
    a.cwd(last,'c:\\orchard\\amber');
    const path=b.banks[0].direct+16,name=b.banks[1].direct+16;
    put(b.e,path,encode('C:\\first;C:\\last',false));put(b.e,name,encode('seed.dat',false));
    const out=a.banks[3].shared,part=a.banks[4].shared;
    put(a.e,out,Buffer.alloc(640,0x71));put(a.e,part,Buffer.alloc(640,0x82));
    const expected=Buffer.alloc(640,0x71),cell=Buffer.alloc(640,0x82);
    encode('C:\\last\\seed.dat',false).copy(expected,16);cell.writeUInt32LE(out+24,16);
    eq('second VFS writes foreign shared authority',b.api(b.e,'SearchPathA',path,name,0,64,out+16,part+16),16);
    for(const [p,want]of [[out,expected],[part,cell]])eq('foreign shared bytes and guards',
      Buffer.from(Array.from({length:640},(_,i)=>systemOperation(10,p+i,1,0,0).value)),want);
    for(const wide of [false,true])a.query(last,wide,a.primary,{kind:'shared-all'});
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole SearchPath A/W mapping compatibility');
  console.log('PASS literal search winners/three inputs/output authority/logical filepart/all byte cuts/alias remaps/guards/ABI/LastError/cwd/cursor/TIDs1..16/rejoin/two VFS');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
