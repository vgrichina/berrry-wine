'use strict';
// Win98 guest VFS compatibility only. Authored in-memory entries; no host
// mounts, DeleteFile, cleanup APIs, games or implementation-derived oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {systemOperation} = require('../lib/shared-heap');
const {createHostImports} = require('../lib/host-imports');
const {BASE, SIZE} = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const stats = {queries:0,calls:0,checks:0,failures:0,failed:{},exceptions:[],tids:[]};
stats.testSHA256=sha(fs.readFileSync(__filename));
function eq(label,a,b) {
  stats.checks++;
  if (Buffer.isBuffer(a) ? !a.equals(b) : a !== b) {
    stats.failures++; stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=10)console.error(label,{actual:a,expected:b});
  }
}
const word = n => [n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const read = (e,p,n) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
const put = (e,p,b) => b.forEach((v,i)=>e.guest_write8(p+i,v));
const imports = ['GetFileAttributesA','GetFileAttributesW',
  'SetLastError','GetLastError','GetCurrentThreadId','GetCurrentProcessId',
  'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy',
  'VirtualAlloc','VirtualFree','SetCurrentDirectoryA','SetFileApisToANSI','SetFileApisToOEM','AreFileApisANSI'];
const pe = new MiniPe({imports:{'KERNEL32.dll':imports}});
pe.label('entry');pe.ret();const image=pe.build('entry');
stats.fixtureSHA256=sha(image);
async function fixture(module,pid) {
  const options={prebuiltModule:module,fonts:'none',width:8,height:8,
    beforeInstantiate(ctx){ctx.sharedHeapOperation=systemOperation;}};
  const h=await bootRenderHarness(options),e=h.exports,peers=[h],allocated=[];
  new Uint8Array(h.memory.buffer,e.get_staging(),image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)),'authored fixture PE');
  e.set_api_log(0);e.set_process_id(pid);
  const vfs=h.hostCtx.vfs;
  // Independent filenames and full expected masks. All entry contents are tiny
  // fixed literals, and the directory/read-only-drive behavior already exists.
  const entries=[['c:\\meadow\\cobalt.sav',0x20],['c:\\meadow\\cobalt.sav.tail',0x04],
    ['c:\\meadow\\other.sav',0x02],['c:\\meadow\\café.sav',0x20],
    ['c:\\meadow\\price€.sav',0x20],['c:\\meadow\\枝.sav',0x20],
    ['r:\\sealed.sav',0x20],['c:\\'+ 'q'.repeat(257),0x20]];
  vfs.dirs.add('c:\\meadow');vfs.dirs.add('r:\\');vfs.setDriveReadOnly('r',true);
  entries.forEach(([name,attrs],i)=>vfs.files.set(name,{data:Uint8Array.from([0x51,i,0xa7]),attrs}));
  const identities=new Map(vfs.files),directories=[...vfs.dirs].sort();
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocated.push(p);return p;};
  const pc=alloc(256),stackArea=alloc(512),stack=stackArea+256;
  function api(t,name,...args) {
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
    assert.equal(t.get_eip(),0,'finite public x86 return');assert.equal(t.get_yield_reason(),0);
    eq('stdcall',t.get_esp()>>>0,stack+4);eq('whole stack',read(t,stackArea,512),expected);
    for(const [r,v]of Object.entries(saved))eq('nonvolatile '+r,t['get_'+r]()>>>0,v);
    eq('code unchanged',read(t,pc,256),code);eq('spans released',t.guest_span_cursor_bytes(),0);
    eq('span overflow',t.guest_span_overflow_count(),0);stats.calls++;return t.get_eax()>>>0;
  }
  const str=s=>{const b=Buffer.from(s+'\0','utf16le'),p=alloc(b.length);put(e,p,b);return p;};
  const publicNames=new Map([...entries.map(x=>x[0]),'c:\\meadow'].map(s=>[s,str(s)]));
  const cwd=alloc(32);put(e,cwd,Buffer.from('c:\\meadow\0'));assert.equal(api(e,'SetCurrentDirectoryA',cwd),1);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,576);assert(shared>=0x80000000&&shared<0x81000000);
  const linear=alloc(576),neighbor=alloc(576);
  const ranges=[0x30000000,0x28000000,0x30010000,0x32000000,0x34000000];
  for(const p of ranges)assert.equal(api(e,'VirtualAlloc',p,65536,0x3000,4),p);
  const mem=new Uint8Array(h.memory.buffer),pages=new Uint32Array(h.memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const first=e.guest_to_wasm(ranges[0])>>>0,spacer=e.guest_to_wasm(ranges[1])>>>0,second=e.guest_to_wasm(ranges[2])>>>0;
  assert.equal(spacer,first+65536);assert.notEqual(second,spacer);
  // Setup only: publish an existing production PTE as an alias, then replace
  // it between calls. No test-only API handler or alternate memory reader.
  const alias=ranges[3],replacement=ranges[4],original=Atomics.load(pages,alias>>>12);
  function publish(src){Atomics.store(pages,alias>>>12,Atomics.load(pages,src>>>12));assert.equal(e.guest_to_wasm(alias),e.guest_to_wasm(src));}
  function observe(p,n) {
    const b=Buffer.alloc(n);for(let i=0;i<n;i++) {
      const g=(p+i)>>>0;
      b[i]=g>=0x80000000&&g<0x81000000?systemOperation(10,g,1,0,0).value:mem[e.guest_to_wasm(g)>>>0];
    }return b;
  }
  function reset() {entries.forEach(([name,attrs])=>{vfs.files.get(name).attrs=attrs;});}
  function query(t,wide,pathBytes,kind,p,attrs,target,expectedAttrs,error=null,nullInput=false) {
    reset();if(target)vfs.files.get(target).attrs=attrs;const input=Buffer.alloc(576,0x97);pathBytes.copy(input,16);put(t,p,input);
    const other=p===shared?linear:shared,guard=Buffer.alloc(576,0xb3);put(t,other,guard);put(t,neighbor,guard);
    const decoy=Buffer.alloc(1024,0xd3);mem.set(decoy,spacer);
    // Poison the bytes after the physical page edge with an EXISTING wrong
    // filename continuation. A caller using g2w(start)+offset reads a neighbor.
    if(p+16<ranges[2]&&p+16+pathBytes.length>=ranges[2]) {
      const cut=ranges[2]-(p+16),end=pathBytes.length-(wide?2:1);
      const wrong=Buffer.concat([pathBytes.subarray(cut,end),Buffer.from('.tail\0',wide?'utf16le':'latin1')]);
      mem.set(wrong,spacer);
    }
    const physical=Buffer.from(mem.subarray(spacer,spacer+1024));
    assert.deepEqual(observe(p,576),input,'input is mapped before invocation');
    const sentinel=0x76540000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    let returned;
    try {returned=api(t,wide?'GetFileAttributesW':'GetFileAttributesA',nullInput?0:p+16);eq('attributes '+kind,returned,expectedAttrs);}
    catch(err){eq('valid mapping completes '+kind,err.code||err.message,'completed');if(stats.exceptions.length<12)stats.exceptions.push({kind,wide,error:err.message});t.set_eip(0);t.clear_yield();}
    eq('LastError '+kind,api(t,'GetLastError'),error===null?sentinel:error);
    eq('path and all guards '+kind,observe(p,576),input);eq('other input allocation',observe(other,576),guard);
    eq('neighbor allocation',observe(neighbor,576),guard);eq('physical spacer unchanged',Buffer.from(mem.subarray(spacer,spacer+1024)),physical);
    for(const [name,initial]of entries) {
      const want=name===target?(attrs||0x80):initial;
      eq('public intended/neighbor attributes '+kind,api(t,'GetFileAttributesW',publicNames.get(name)),name==='r:\\sealed.sav'?want|1:want);
      eq('entry identity unchanged',vfs.files.get(name),identities.get(name));
      eq('stored attributes unchanged',vfs.files.get(name).attrs,name===target?attrs:initial);
      eq('entry content unchanged',Buffer.from(vfs.files.get(name).data),Buffer.from([0x51,entries.findIndex(x=>x[0]===name),0xa7]));
    }
    eq('directory unchanged',api(t,'GetFileAttributesW',publicNames.get('c:\\meadow')),0x10);
    eq('no wrong/new VFS entry',vfs.files.size,entries.length);stats.queries++;
    eq('directory set unchanged',JSON.stringify([...vfs.dirs].sort()),JSON.stringify(directories));
  }
  const encode=(s,w)=>Buffer.from(s+'\0',w?'utf16le':'latin1');
  function audit(t,phase,full=false) {
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    eq('public process ID',api(t,'GetCurrentProcessId'),pid);
    // Literal expected masks, including every current 32-bit position. The
    // all-ones value is also INVALID_FILE_ATTRIBUTES, so its LastError is 2.
    const masks=full?[0,1,2,4,8,0x10,0x20,0x40,0x80,0x100,0x200,0x400,0x800,
      0x1000,0x2000,0x4000,0x8000,0x10000,0x20000,0x40000,0x80000,0x100000,
      0x200000,0x400000,0x800000,0x1000000,0x2000000,0x4000000,134217728,
      0x10000000,536870912,0x40000000,0x80000000,0x27,0xa1,0x7fff,0xffffffff]:[0x23,0,0xffffffff];
    for(const wide of [false,true])for(const [kind,p]of [['direct',linear],['shared',shared],['sparse',ranges[0]+1024]]) {
      for(const attrs of masks)query(t,wide,encode('c:\\meadow\\cobalt.sav',wide),kind,p,attrs,'c:\\meadow\\cobalt.sav',attrs||0x80,attrs===0xffffffff?2:null);
      for(const [name,want,error,target]of [
        ['missing.sav',0xffffffff,2,null],['absent\\missing.sav',0xffffffff,2,null],
        ['',0xffffffff,2,null],['r:\\sealed.sav',0x21,null,null],
        ['c:\\meadow',0x10,null,null],['c:\\',0x10,null,null],
        ['.\\COBALT.SAV',0x21,null,'c:\\meadow\\cobalt.sav'],
        ['c:/meadow/cobalt.sav',0x21,null,'c:\\meadow\\cobalt.sav'],
        ['c:cobalt.sav',0x21,null,'c:\\meadow\\cobalt.sav'],
        ['\\meadow\\cobalt.sav',0x21,null,'c:\\meadow\\cobalt.sav'],
        ['c:\\meadow\\cobalt.sav. ',0x21,null,'c:\\meadow\\cobalt.sav'],
        ['z:\\missing.sav',0xffffffff,2,null],
        ['..\\meadow\\cobalt.sav',0x21,null,'c:\\meadow\\cobalt.sav']])
        query(t,wide,encode(name,wide),kind,p,0x21,target,want,error);
    }
    for(const wide of [false,true]) {
      const b=encode('c:\\meadow\\cobalt.sav',wide);
      for(let cut=0;cut<=b.length;cut++)query(t,wide,b,'nonaffine cut '+cut,ranges[2]-cut-16,0x26,'c:\\meadow\\cobalt.sav',0x26);
      publish(ranges[0]);query(t,wide,b,'physical alias',alias+256,0x23,'c:\\meadow\\cobalt.sav',0x23);
      publish(replacement);query(t,wide,b,'remapped alias',alias+256,0x24,'c:\\meadow\\cobalt.sav',0x24);
      const long=encode('c:\\'+'q'.repeat(257)+'ignored-after-bound',wide);
      query(t,wide,long,'MAX_PATH current bound',shared,0x22,entries[7][0],0x22);
      query(t,wide,Buffer.concat([b,encode('other.sav',wide)]),'embedded NUL',shared,0x25,entries[0][0],0x25);
      // This getter rejects empty/NULL paths, unlike the setter. Preserve its
      // current INVALID_FILE_ATTRIBUTES/ERROR_FILE_NOT_FOUND behavior.
      query(t,wide,encode('',wide),'NULL input',linear,0,null,0xffffffff,2,true);
    }
    const unicode=encode('c:\\meadow\\枝.sav',true);
    for(let cut=0;cut<=unicode.length;cut++)query(t,true,unicode,'Unicode nonaffine '+cut,ranges[2]-cut-16,0x24,'c:\\meadow\\枝.sav',0x24);
    for(const [mode,raw,target]of [['ANSI','price\x80.sav','c:\\meadow\\price€.sav'],['OEM','caf\x82.sav','c:\\meadow\\café.sav']]) {
      api(t,'SetFileApisTo'+mode);eq('file API codepage',api(t,'AreFileApisANSI'),mode==='ANSI'?1:0);
      query(t,false,encode(raw,false),mode,shared,0x23,target,0x23);
      query(t,true,encode('枝.sav',true),mode+' W unaffected',shared,0x24,'c:\\meadow\\枝.sav',0x24);
    }
    api(t,'SetFileApisToANSI');eq('shared size',api(t,'HeapSize',heap,0,shared),576);eq('shared valid',api(t,'HeapValidate',heap,0,shared),1);
    console.log(JSON.stringify({phase,pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,init,shared,setOwnedAttribute(value){vfs.files.get(entries[0][0]).attrs=value;},name:s=>publicNames.get(s),async thread(tid){
    if(tid===1)return e;
    const ctx={vfs,getMemory:()=>h.memory.buffer,sharedHeapOperation:systemOperation};
    const host=createHostImports(ctx);host.host.memory=h.memory;
    const peer={exports:new WebAssembly.Instance(module,host).exports,hostCtx:ctx};ctx.exports=peer.exports;
    peers.push(peer);init(peer.exports,tid);return peer.exports;
  },close(){
    Atomics.store(pages,alias>>>12,original);
    eq('free shared',api(e,'HeapFree',heap,0,shared),1);eq('destroy heap',api(e,'HeapDestroy',heap),1);
    for(const p of [...ranges].reverse())eq('release own virtual memory',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocated.reverse())e.guest_free(p);for(const peer of peers)peer.hostCtx.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=sha(wasm);
  const module=new WebAssembly.Module(wasm),a=await fixture(module,4064);let b;
  try {
    let last;for(let tid=1;tid<=16;tid++){last=await a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,'whole API',tid===1);}
    a.init(last,16);a.audit(last,'rejoin');
    a.setOwnedAttribute(0x41);
    if(!process.argv.includes('--preflight')) {
    b=await fixture(module,4065);a.api(last,'SetLastError',0x87654321);b.audit(b.e,'second VFS',true);
    eq('process LastError isolated',a.api(last,'GetLastError'),0x87654321);
    eq('private VFS attributes isolated',a.api(last,'GetFileAttributesW',a.name('c:\\meadow\\cobalt.sav')),0x41);
    eq('second VFS independent attributes',b.api(b.e,'GetFileAttributesW',b.name('c:\\meadow\\cobalt.sav')),0x20);
    put(a.e,a.shared,Buffer.from('c:\\meadow\\cobalt.sav\0','utf16le'));
    try {eq('foreign shared pathname authority',b.api(b.e,'GetFileAttributesW',a.shared),0x20);}
    catch(err){eq('foreign shared pathname completes',err.message,'completed');b.e.set_eip(0);b.e.clear_yield();}
    eq('foreign shared input leaves second VFS',b.api(b.e,'GetFileAttributesW',b.name('c:\\meadow\\cobalt.sav')),0x20);
    eq('foreign shared input leaves first VFS',a.api(last,'GetFileAttributesW',a.name('c:\\meadow\\cobalt.sav')),0x41);
    }
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetFileAttributesA/W input compatibility');
  console.log('PASS literal filenames/attributes/errors/unchanged inputs+neighbors/public x86 ABI/TIDs1..16/rejoin/two VFS/browser shared authority/alias/remap/all path byte cuts');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
