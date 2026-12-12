'use strict';
// Authored Win98 guest VFS compatibility: public compiled x86 IAT calls,
// production browser system authority in Node, no host files or mirrors.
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
const stats = {queries:0, calls:0, checks:0, failures:0, failed:{}, tids:[]};
function eq(label, actual, expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++; stats.failed[label]=(stats.failed[label]||0)+1;
    if(stats.failures<=8)console.error(label,{actual,expected});
  }
}
const word = n => [n&255,n>>>8&255,n>>>16&255,n>>>24&255];
const read = (e,p,n) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
const put = (e,p,b) => b.forEach((v,i)=>e.guest_write8(p+i,v));
const pe = new MiniPe({imports:{'KERNEL32.dll':[
  'CreateFileA','WriteFile','SetFileTime','SetFileAttributesA','SetFilePointer','GetFileInformationByHandle',
  'DuplicateHandle','CloseHandle','SetLastError','GetLastError','GetCurrentThreadId','GetCurrentProcessId',
  'HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree',
]}});
pe.label('entry');pe.ret();const image=pe.build('entry');
stats.fixtureSHA256=sha(image);stats.testSHA256=sha(fs.readFileSync(__filename));
// Literal words authored independently of the producer. Small files keep size
// and index high words zero; no synthetic multi-GB data/identity is necessary.
const times=Buffer.from('1234567844332201a1b2c3d4887766010f1e2d3cbbaa9901','hex');
const payload=Buffer.from([0x81,0,0x37,0xfe,0x52,0xa9,0x16,0x93,0,0xe7,0x4a,0x21,0xbc]);
const expectedA=Buffer.from('240000001234567844332201a1b2c3d4887766010f1e2d3cbbaa9901efcdab89000000000d000000010000000000000001000000','hex');
const expectedB=Buffer.from('020000001032547698badc01efcdab896745230155aa33cc77665501403020100000000003000000010000000000000002000000','hex');
const expectedSecond=Buffer.from('260000001234567844332201a1b2c3d4887766010f1e2d3cbbaa990110325476000000000d000000010000000000000001000000','hex');
assert.equal(times.length,24);assert.equal(expectedA.length,52);assert.equal(expectedB.length,52);
async function fixture(module,pid) {
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const vfs=new VirtualFS(),ctx={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
  const host=createHostImports(ctx);host.host.memory=memory;
  const e=new WebAssembly.Instance(module,host).exports;ctx.exports=e;
  new Uint8Array(memory.buffer,e.get_staging(),image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)),'canonical public fixture PE');
  e.set_api_log(0);e.set_process_id(pid);
  const peers=[ctx],allocated=[],handles=[];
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
  const input=alloc(128),count=alloc(4),duplicateOut=alloc(4),timeInput=alloc(40);
  const filename=Buffer.from('c:\\opal.sav\0');put(e,input,filename);put(e,input+64,payload);
  const h=api(e,'CreateFileA',input,0xc0000100,0,0,1,0x24,0);assert(h&&h!==0xffffffff);handles.push(h);
  assert.equal(api(e,'WriteFile',h,input+64,payload.length,count,0),1);assert.equal(e.guest_read32(count),13);
  const timeGuard=Buffer.concat([Buffer.alloc(8,0x72),times,Buffer.alloc(8,0x83)]);put(e,timeInput,timeGuard);
  assert.equal(api(e,'SetFileTime',h,timeInput+8,timeInput+16,timeInput+24),1);
  assert.equal(api(e,'SetFileAttributesA',input,pid===4077?0x26:0x24),1);
  assert.equal(api(e,'SetFilePointer',h,5,0,0),5);
  vfs.volumeSerials=new Map([['c',pid===4077?0x76543210:0x89abcdef],['d',0x10203040]]);
  const expectedRecord=pid===4077?expectedSecond:expectedA;
  const entryB={data:Uint8Array.from([0x19,0xe2,0x57]),attrs:2,
    creationTime:{lo:0x76543210,hi:0x01dcba98},lastAccessTime:{lo:0x89abcdef,hi:0x01234567},
    lastWriteTime:{lo:0xcc33aa55,hi:0x01556677}};
  vfs.dirs.add('d:\\');vfs.files.set('d:\\jade.sav',entryB);
  const nameB=alloc(32);put(e,nameB,Buffer.from('d:\\jade.sav\0'));
  const hB=api(e,'CreateFileA',nameB,0x80000000,0,0,3,0x80,0);assert(hB&&hB!==0xffffffff);handles.push(hB);
  assert.equal(api(e,'DuplicateHandle',0xffffffff,h,0xffffffff,duplicateOut,0,0,2),1);
  const duplicate=e.guest_read32(duplicateOut)>>>0;assert(duplicate&&duplicate!==h);handles.push(duplicate);
  const closed=api(e,'CreateFileA',nameB,0x80000000,0,0,3,0x80,0);assert(closed&&closed!==0xffffffff);
  assert.equal(api(e,'CloseHandle',closed),1);
  const heap=api(e,'HeapCreate',0x04000000,4096,0);assert(heap);
  const shared=api(e,'HeapAlloc',heap,8,128);assert(shared>=0x80000000&&shared<0x81000000);
  const linear=alloc(128),neighbor=alloc(128);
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
  // Authority independently supplies the bytes; neither guest_to_wasm nor a
  // private backing mirror is permitted for a shared allocation.
  function authority(t) {
    assert.throws(()=>t.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(()=>t.test_g2w_slow(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,shared+120,4,0x59d32a71,0);
    eq('authority to guest',t.guest_read32(shared+120)>>>0,0x59d32a71);
    t.guest_write32(shared+124,0x8e46b025);
    eq('guest to authority',systemOperation(10,shared+124,4,0,0).value>>>0,0x8e46b025);
  }
  function query(t,kind,base,handle=h,want=expectedRecord,error=null,nullOutput=false) {
    const before=Buffer.from(Array.from({length:128},(_,i)=>(0xa7+i*19)&255));put(t,base,before);
    const other=base===shared?linear:shared,guard=Buffer.alloc(128,0x6b);put(t,other,guard);put(t,neighbor,guard);
    mem.fill(0xd3,spacer,spacer+128);const physical=Buffer.from(mem.subarray(spacer,spacer+128));
    assert.deepEqual(observe(base,128),before,'independent caller mapping before query');
    const inputs=observe(input,128),metadataInput=observe(timeInput,40);
    const pos=api(t,'SetFilePointer',h,0,0,1),posB=api(t,'SetFilePointer',hB,0,0,1);
    const sentinel=0x76540000+(stats.queries&65535);api(t,'SetLastError',sentinel);
    eq('BOOL '+kind,api(t,'GetFileInformationByHandle',handle,nullOutput?0:base+16),error===null?1:0);
    eq('LastError '+kind,api(t,'GetLastError'),error===null?sentinel:error);
    const expected=Buffer.from(before);if(error===null)want.copy(expected,16);
    eq('all caller bytes '+kind,observe(base,128),expected);
    if(error===null)for(let field=0;field<13;field++)eq('DWORD '+field+' '+kind,observe(base+16+field*4,4),want.subarray(field*4,field*4+4));
    eq('other output allocation',observe(other,128),guard);eq('neighbor output allocation',observe(neighbor,128),guard);
    eq('physical spacer unchanged',Buffer.from(mem.subarray(spacer,spacer+128)),physical);
    eq('filename/payload input unchanged',observe(input,128),inputs);eq('SetFileTime input guards unchanged',observe(timeInput,40),metadataInput);
    eq('literal filename/payload',observe(input,filename.length),filename);eq('literal payload',observe(input+64,payload.length),payload);
    eq('literal time input',observe(timeInput,40),timeGuard);
    eq('file cursor unchanged',api(t,'SetFilePointer',h,0,0,1),pos);eq('neighbor cursor unchanged',api(t,'SetFilePointer',hB,0,0,1),posB);
    eq('file content unchanged',Buffer.from(vfs.files.get('c:\\opal.sav').data),payload);
    eq('neighbor file content unchanged',Buffer.from(entryB.data),Buffer.from([0x19,0xe2,0x57]));
    eq('only authored entries',vfs.files.size,2);stats.queries++;
  }
  function audit(t,phase) {
    authority(t);eq('public process ID',api(t,'GetCurrentProcessId'),pid);
    // Prime the two public identities in a deterministic order, using literal
    // expected records rather than treating a direct query as the oracle.
    for(const [kind,p]of [['direct',linear],['shared',shared],['sparse',ranges[0]+1024]]) {
      query(t,kind,p);query(t,kind+' duplicate',p,duplicate);query(t,kind+' other file',p,hB,expectedB);
      for(const invalid of [closed,0,0xffffffff,0x6bad])query(t,kind+' invalid '+invalid,p,invalid,null,6);
      query(t,kind+' NULL output',p,h,null,87,true);
      query(t,kind+' invalid plus NULL',p,closed,null,87,true);
    }
    // Every structure boundary and every byte position within every DWORD.
    for(let cut=0;cut<=52;cut++)query(t,'nonaffine cut '+cut,ranges[2]-cut-16);
    publish(ranges[0]);query(t,'alias',alias+256);
    const old=observe(ranges[0]+256,128);publish(replacement);query(t,'alias remapped',alias+256);
    eq('remapping preserves former physical output',observe(ranges[0]+256,128),old);
    eq('shared allocation size',api(t,'HeapSize',heap,0,shared),128);eq('shared allocation valid',api(t,'HeapValidate',heap,0,shared),1);
    console.log(JSON.stringify({phase,pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,audit,init,shared,query,observe,async thread(tid){
    if(tid===1)return e;
    const peer={vfs,getMemory:()=>memory.buffer,sharedHeapOperation:systemOperation};
    const imports=createHostImports(peer);imports.host.memory=memory;
    const t=new WebAssembly.Instance(module,imports).exports;peer.exports=t;peers.push(peer);init(t,tid);return t;
  },close(){
    Atomics.store(pages,alias>>>12,original);
    for(const handle of handles.reverse())eq('close file',api(e,'CloseHandle',handle),1);
    eq('free shared',api(e,'HeapFree',heap,0,shared),1);eq('destroy shared heap',api(e,'HeapDestroy',heap),1);
    for(const p of [...ranges].reverse())eq('release own virtual allocation',api(e,'VirtualFree',p,0,0x8000),1);
    for(const p of allocated.reverse())e.guest_free(p);vfs.closeAllDiskHandles();for(const peer of peers)peer.stopAudio?.();
  }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]||'build/wine-assembly.wasm');stats.moduleSHA256=sha(wasm);
  const module=new WebAssembly.Module(wasm),a=await fixture(module,4076);let b;
  try {
    let last;for(let tid=1;tid<=16;tid++){last=await a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,'whole API');}
    a.init(last,16);a.audit(last,'rejoin');
    b=await fixture(module,4077);a.api(last,'SetLastError',0x87654321);b.audit(b.e,'second private VFS');
    eq('private process LastError',a.api(last,'GetLastError'),0x87654321);
    const saved=a.observe(a.shared,128);b.query(b.e,'foreign authority output',a.shared);
    eq('cross-process shared bytes visible to owner',a.observe(a.shared,128),b.observe(a.shared,128));
    eq('cross-process query actually changed authority',a.observe(a.shared,128).equals(saved),false);
    a.audit(last,'first private VFS survives second');
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetFileInformationByHandle output compatibility');
  console.log('PASS all 13 literal DWORDs/BOOL/LastError/public x86 ABI/caller bounds/inputs/cursors/active guards/authority/nonaffine cuts/aliases/remap/TIDs1..16/rejoin/two VFS');
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
