'use strict';
// Win98 emulator guest GetFileAttributesExA/W whole API compatibility only: public x86, authored in-memory VFS.
// No host file timestamps, game assets, native drive queries or Windows oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const stats = { queries: 0, checks: 0, failures: 0, failed: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!require('node:util').isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const keys = ['creationTime', 'lastAccessTime', 'lastWriteTime'];
// Literal bytes and independently specified expected provider DWORDs. No
// production conversion helper and no identical-linear output as the oracle.
const values = [
  ['44332211e053bf01', { lo: 0x11223344, hi: 0x01bf53e0 }],
  ['88776655e153bf01', { lo: 0x55667788, hi: 0x01bf53e1 }],
  ['ccbbaa99e253bf01', { lo: 0x99aabbcc, hi: 0x01bf53e2 }],
];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['GetFileAttributesExA', 'GetFileAttributesExW',
  'SetFileApisToANSI', 'SetFileApisToOEM', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize',
  'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), lookups = [];
  const lookup = vfs.getFileAttributesEx.bind(vfs);
  vfs.getFileAttributesEx = path => { lookups.push(path); return lookup(path); };
  vfs.fileClock = () => 928240496789; // 1999-06-01T12:34:56.789Z
  const contexts = [], authorityWrites = [], bridgeCalls = []; let expectedException = false, lastException = null;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, wallNowMs: () => 928240496789,
      sharedHeapOperation(...args) {
        if (args[0] === 11) authorityWrites.push([args[1] >>> 0, args[2]]);
        return systemOperation(...args);
      } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const bridge = imports.host.fs_file_attributes_ex;
    imports.host.fs_file_attributes_ex = (...args) => { bridgeCalls.push(args.map(x => x >>> 0)); return bridge(...args); };
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(), allocations = [], shared = [], ranges = [], handles = [];
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored public PE32');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  // Observe authority bytes independently of each instance's local accessors.
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >>> 24 === 0x80 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(128), stackBase = alloc(512), neighbor = alloc(64);
  function api(t, name, args = []) {
    const body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 128);
    const expected = Buffer.alloc(512, 0x6d); expected.writeUInt32LE(0, 256); put(t, stackBase, expected);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE(pc + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stackBase + 256); t.set_eip(pc);
    lastException = null;
    try { for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); }
    catch (error) {
      lastException = error.code || error.message;
      if (expectedException) {
        eq('trapped DWORD keeps EAX',t.get_eax()>>>0,0x81234567);
        eq('trapped DWORD keeps API stack',t.get_esp()>>>0,stackBase+256-args.length*4-4);
        eq('trapped DWORD stack guards',observe(stackBase,512),expected);
        eq('trapped DWORD code guards',observe(pc,128),code);
        eq('trapped DWORD span cleanup',t.guest_span_cursor_bytes(),0);
        for(const [r,v]of Object.entries(saved))eq('trapped DWORD nonvolatile '+r,t['get_'+r]()>>>0,v);
      }
      if (!expectedException) { if (!process.argv.includes('--collect-red')) throw error; eq('public call exception', lastException, null); }
      return 0xdeadbeef;
    }
    assert.equal(t.get_eip(), 0, 'bounded x86 return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stackBase + 260); eq('whole call stack', observe(stackBase, 512), expected);
    eq('code guards', observe(pc, 128), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const str = text => { const b = Buffer.from(text + '\0'); const p = alloc(b.length); put(e, p, b); return p; };
  const filename = 'c:\\attrs-' + pid + '-é€ā.sav';
  const ascii = 'c:\\attrs-' + pid + '.sav', payload = Buffer.from('81a300ff197d', 'hex');
  const entry = {data:Uint8Array.from(payload), attrs:0x23};
  for(const name of [filename,ascii])vfs.files.set(name,entry);
  keys.forEach((k,i)=>entry[k]={...values[i][1]});
  const literal=Buffer.from('2300000044332211e053bf0188776655e153bf01ccbbaa99e253bf010000000006000000','hex');
  const current=Buffer.from('23000000503c04282bacbe01503c04282bacbe01503c04282bacbe010000000006000000','hex');
  const heap=api(e,'HeapCreate',[0x04000000,4096,0]);assert(heap);
  const sharedAlloc=n=>{const p=api(e,'HeapAlloc',[heap,8,n]);assert(p>>>24===0x80);shared.push(p);return p;};
  const pages=new Uint32Array(memory.buffer,BASE.GUEST_PAGE_TABLE,SIZE.GUEST_PAGE_TABLE/4);
  const base=0x30000000;
  for(const p of [base,base+0x800000,base+65536,base+0x200000,base+0x400000]){
    assert.equal(api(e,'VirtualAlloc',[p,65536,0x3000,4]),p);ranges.push(p);
  }
  assert.notEqual(e.guest_to_wasm(base+65536),e.guest_to_wasm(base)+65536);
  const alias=base+0x200000,original=Atomics.load(pages,alias>>>12);
  Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
  const a=sharedAlloc(8192),b=sharedAlloc(8192);assert.equal(b,a+8192);
  const direct=alloc(2048),spacer=e.guest_to_wasm(base+0x800000)>>>0;
  const at=(kind,cut=3)=>kind==='shared'?a+512:kind==='shared-cut'?a+8192-cut:
    kind==='sparse'?base+512:kind==='cut'?base+65536-cut:kind==='alias'?alias+512:direct+512;
  function query(t,o={}){
    const {wide=false,input='direct',output='direct',cut=3,outCut=cut,path=ascii,
      want=literal,error=0,level=0,nullPath=false,nullOut=false,overlap=0,raw=null,expectedPath=path,physicalAlias=false}=o;
    stats.current={pid,tid:api(t,'GetCurrentThreadId'),wide,input,output,cut,outCut,path,level,overlap};
    const pathBytes=raw||Buffer.from(path+'\0',wide?'utf16le':'latin1');
    // Separate input/output lanes except explicit overlap. Guards extend across
    // both adjacent mappings; the expected pathname is independently literal.
    let p=at(input,cut),out=at(output,outCut);
    if(input===output) { if(input.endsWith('cut'))p-=1024;else p+=1024; }
    if(overlap)p=out+overlap;
    const region=out-16,initial=Buffer.alloc(96,0x93);put(t,region,initial);
    put(t,p,pathBytes);
    const before=observe(region,96),pathBefore=observe(p,pathBytes.length);
    const expected=Buffer.from(before);if(!error)want.copy(expected,16);
    put(t,neighbor,Buffer.alloc(64,0xb5));mem.fill(0xd3,spacer,spacer+128);
    const sink=Buffer.from(mem.subarray(0xf0,0x110)),count=bridgeCalls.length;
    api(t,'SetLastError',[0x87654321]);
    const lookupCount=lookups.length;
    const result=api(t,'GetFileAttributesEx'+(wide?'W':'A'),[nullPath?0:p,level,nullOut?0:out]);
    eq('BOOL',result,error?0:1);eq('LastError',api(t,'GetLastError'),error||0x87654321);
    if(level||nullPath||nullOut)eq('invalid parameters skip provider',bridgeCalls.length,count);
    eq('independent filename',lookups.slice(lookupCount),level||nullPath||nullOut?[]:[expectedPath]);
    eq('whole output and guards',observe(region,96),expected);
    if(!overlap&&!physicalAlias)eq('input unchanged',observe(p,pathBytes.length),pathBefore);
    eq('neighbor guard',observe(neighbor,64),Buffer.alloc(64,0xb5));
    eq('nonaffine physical spacer',Buffer.from(mem.subarray(spacer,spacer+128)),Buffer.alloc(128,0xd3));
    eq('NULL sink',Buffer.from(mem.subarray(0xf0,0x110)),sink);
    eq('payload',Buffer.from(entry.data),payload);eq('attributes',entry.attrs,0x23);
    stats.queries++;
  }
  function audit(t,full){
    eq('process identity',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(a),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,a+400,4,0x59d32a71,0);
    eq('authority to guest',t.guest_read32(a+400)>>>0,0x59d32a71);
    t.guest_write32(a+404,0x8e46b025);eq('guest to authority',systemOperation(10,a+404,4,0,0).value>>>0,0x8e46b025);
    const kinds=process.argv.includes('--literal')?['direct']:['direct','shared','sparse','cut','shared-cut','alias'];
    for(const wide of [false,true]){
      for(const kind of kinds){query(t,{wide,input:kind});query(t,{wide,output:kind});}
      if(!full)continue;
      if(!process.argv.includes('--literal')){
        // Every output DWORD, each interior byte offset, against both kinds of
        // nonaffine split. Move the single boundary through the whole record.
        for(const output of ['cut','shared-cut'])for(let n=1;n<36;n++)query(t,{wide,output,outCut:n});
        for(const input of ['cut','shared-cut'])for(let n=1;n<=(ascii.length+1)*(wide?2:1);n++)query(t,{wide,input,cut:n});
        for(const kind of ['shared','sparse','cut','shared-cut','alias'])query(t,{wide,input:kind,output:kind});
        query(t,{wide,input:'sparse',output:'alias',physicalAlias:true});
        for(const kind of ['shared','cut','shared-cut','alias'])for(const overlap of [1,5,17])query(t,{wide,input:kind,output:kind,overlap});
      }
      for(const overlap of [1,5,17])query(t,{wide,overlap});
      for(const level of [1,-1])query(t,{wide,level,error:87});
      query(t,{wide,nullPath:true,error:87});query(t,{wide,nullOut:true,error:87});
      // Invalid-level/NULL checks must win even over an unreadable authority path.
      const invalid=0x80f00000;
      for(const args of [[invalid,1,direct],[invalid,0,0],[0,0,direct],[0,1,0]]){
        const count=bridgeCalls.length;api(t,'SetLastError',[123]);
        eq('parameter precedence BOOL',api(t,'GetFileAttributesEx'+(wide?'W':'A'),args),0);
        eq('parameter precedence error',api(t,'GetLastError'),87);eq('no invalid-path bridge',bridgeCalls.length,count);
      }
      for(const path of ['c:\\missing.sav','c:\\absent-parent\\x'])
        query(t,{wide,path,error:path.includes('absent-parent')?3:2,output:kinds.at(-1)});
      query(t,{wide,path:'',error:2});
      // First NUL: a distinct existing filename follows it, never a new lookup.
      query(t,{wide,raw:Buffer.from(ascii+'\0c:\\missing.sav\0',wide?'utf16le':'latin1')});
      if(wide)query(t,{wide,path:filename,input:kinds.at(-1)});
      else{
        const ansi='c:\\attrs-'+pid+'-é€.sav';vfs.files.set(ansi,entry);
        query(t,{raw:Buffer.concat([Buffer.from('c:\\attrs-'+pid+'-'),Buffer.from([0xe9,0x80]),Buffer.from('.sav\0')]),input:kinds.at(-1),expectedPath:ansi});
        const oem='c:\\attrs-'+pid+'-éÇ.sav';vfs.files.set(oem.toLowerCase(),entry);api(t,'SetFileApisToOEM');
        query(t,{raw:Buffer.concat([Buffer.from('c:\\attrs-'+pid+'-'),Buffer.from([0x82,0x80]),Buffer.from('.sav\0')]),input:kinds.at(-1),expectedPath:oem});
        api(t,'SetFileApisToANSI');
      }
      // The exact current provider limit is 260 code units, even with no NUL.
      for(const n of [259,260]){
        const path='c:\\'+('q'.repeat(n-3));vfs.files.set(path,entry);
        query(t,{wide,path,raw:Buffer.from(path+(n===259?'\0':'Z\0'),wide?'utf16le':'latin1'),input:kinds.at(-1)});
        vfs.files.delete(path);
      }
      vfs.dirs.add('c:\\attrs-dir');const dir=Buffer.alloc(36);dir.writeUInt32LE(0x10);
      query(t,{wide,path:'c:\\attrs-dir',want:dir});
      vfs.setDriveReadOnly('C');const ro=Buffer.from(literal);ro.writeUInt32LE(0x23);query(t,{wide,want:ro});vfs.readOnlyDrives.delete('c');
      // Lazy provider exposes a metadata-only high size without allocating bytes.
      const provider={size:0x123456789,tryRead(){throw Error('metadata read bytes');},fill(){throw Error('metadata fill');}};
      const providerPath='c:\\lazy.sav',providerEntry=vfs.setProviderFile(providerPath,{provider});
      providerEntry.attrs=0x23;keys.forEach((k,i)=>providerEntry[k]={...values[i][1]});
      const large=Buffer.from(literal);large.writeUInt32LE(1,28);large.writeUInt32LE(0x23456789,32);
      query(t,{wide,path:providerPath,want:large,input:kinds.at(-1),output:kinds.at(-1)});
      eq('lazy provider identity',providerEntry._provider,provider);
      providerEntry._size=-1;query(t,{wide,path:providerPath,error:87});providerEntry._size=provider.size;
      keys.forEach(k=>delete entry[k]);query(t,{wide,want:current});
      eq('provider timestamp policy',keys.map(k=>entry[k]),Array.from({length:3},()=>({lo:0x28043c50,hi:0x01beac2b})));
      keys.forEach((k,i)=>entry[k]={...values[i][1]});
    }
    if(full&&!process.argv.includes('--literal')){
      const old=observe(base+496,96);Atomics.store(pages,alias>>>12,Atomics.load(pages,(base+0x400000)>>>12));
      query(t,{input:'alias',output:'alias'});eq('former alias untouched',observe(base+496,96),old);
      Atomics.store(pages,alias>>>12,Atomics.load(pages,base>>>12));
      const protectedOut=alloc(4);
      for(const protect of [1,0x104]){
        eq('protect output',api(t,'VirtualProtect',[base,4096,protect,protectedOut]),1);
        query(t,{input:'sparse',output:'sparse'});eq('restore output',api(t,'VirtualProtect',[base,4096,4,protectedOut]),1);
      }
      // Small requested extents are rounded to eight authority bytes.
      const tiny=Array.from({length:6},()=>sharedAlloc(1));for(let i=1;i<6;i++)assert.equal(tiny[i],tiny[0]+i*8);
      eq('requested size',api(t,'HeapSize',[heap,0,tiny[0]]),1);
      put(t,tiny[0],Buffer.alloc(48,0x67));
      const name=str(ascii);eq('rounded output BOOL',api(t,'GetFileAttributesExA',[name,0,tiny[0]+7]),1);
      eq('rounded all nine DWORDs',observe(tiny[0],48),Buffer.concat([Buffer.alloc(7,0x67),literal,Buffer.alloc(5,0x67)]));
      // NUL at the final valid byte must not inspect the following allocation.
      for(const wide of [false,true]){
        const n=(ascii.length+1)*(wide?2:1),size=Math.ceil(n/8)*8,p=sharedAlloc(size),start=p+size-n;
        put(t,start,Buffer.from(ascii+'\0',wide?'utf16le':'latin1'));
        eq('last-byte first NUL',api(t,'GetFileAttributesEx'+(wide?'W':'A'),[start,0,direct]),1);
        eq('last-byte literal record',observe(direct,36),literal);
      }
      // Complete DWORDs commit in order. A failing DWORD is byte-atomic;
      // later words, EAX, LastError and the API frame have not been committed.
      for(let index=0;index<9;index++)for(const cut of [1,2,3]){
        const size=Math.ceil((index*4+cut)/8)*8,p=sharedAlloc(size),out=p+size-index*4-cut;
        put(t,p,Buffer.alloc(size,0x74));api(t,'SetLastError',[0x87654321]);expectedException=true;
        const r=api(t,'GetFileAttributesExA',[name,0,out]);expectedException=false;
        eq('invalid DWORD throws',!!lastException,true);eq('no BOOL on trap',r,0xdeadbeef);
        eq('LastError on trap',api(t,'GetLastError'),0x87654321);
        const want=Buffer.alloc(size,0x74);literal.copy(want,out-p,0,index*4);
        eq('DWORD atomic partial order',observe(p,size),want);
      }
    }
    eq('heap valid',api(t,'HeapValidate',[heap,0,a]),1);
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,query,audit,init,hash:()=>sha(mem),state:()=>JSON.stringify([...vfs.files].map(([p,e])=>[p,{attrs:e.attrs,size:e._provider?e._size:e.data.length,times:keys.map(k=>e[k])}])),authorityState:()=>observe(a,64).toString('hex'),
    thread(tid){if(tid===1)return e;const t=instance();init(t,tid);return t;},
    close(){Atomics.store(pages,alias>>>12,original);
      for(const p of shared.reverse())eq('free shared',api(e,'HeapFree',[heap,0,p]),1);
      eq('destroy heap',api(e,'HeapDestroy',[heap]),1);
      for(const p of ranges.reverse())eq('free sparse',api(e,'VirtualFree',[p,0,0x8000]),1);
      for(const p of allocations.reverse())e.guest_free(p);
      vfs.closeAllDiskHandles();for(const c of contexts)c.stopAudio?.();
    }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:'build/wine-assembly.wasm');
  const module=new WebAssembly.Module(wasm);Object.assign(stats,{moduleSHA256:sha(wasm),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=fixture(module,4488);let b;
  try{
    let last;
    for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);
      a.api(last,'SetLastError',[0x65430000+tid]);a.query(a.e);
      if(tid!==1)eq('thread LastError isolation',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last,16);a.audit(last,false);a.api(last,'SetLastError',[0x76543210]);
    b=fixture(module,4489);const before=a.hash(),state=a.state(),authority=a.authorityState();b.audit(b.e,true);
    eq('first process memory isolated',a.hash(),before);eq('first VFS isolated',a.state(),state);eq('first authority isolated',a.authorityState(),authority);
    eq('first LastError isolated',a.api(last,'GetLastError'),0x76543210);
    b.close();b=null;a.query(last,{input:process.argv.includes('--literal')?'direct':'shared-cut'});
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetFileAttributesExA/W mapping contract');
  console.log('PASS literal nine DWORDs/A-W first NUL/current provider/ABI/authority/nonaffine/aliases/order/atomic failures/TIDs1..16/rejoin/two VFS');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
