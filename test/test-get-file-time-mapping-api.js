'use strict';
// Win98 emulator guest GetFileTime output compatibility only: public x86, authored in-memory VFS.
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
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['SetFileTime', 'GetFileTime',
  'CreateFileA', 'CloseHandle', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize',
  'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS();
  vfs.fileClock = () => 928240496789; // 1999-06-01T12:34:56.789Z
  const contexts = [], authorityWrites = [], bridgeCalls = []; let expectedException = false, lastException = null;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, wallNowMs: () => 928240496789,
      sharedHeapOperation(...args) {
        if (args[0] === 11) authorityWrites.push([args[1] >>> 0, args[2]]);
        return systemOperation(...args);
      } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const bridge = imports.host.fs_file_time;
    imports.host.fs_file_time = (...args) => { bridgeCalls.push(args.map(x => x >>> 0)); return bridge(...args); };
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
  const filename = 'c:\\set-file-time-' + pid + '.sav', payload = Buffer.from('81a300ff197d', 'hex');
  vfs.files.set(filename, { data: Uint8Array.from(payload), attrs: 0x80 });
  const entry = vfs.files.get(filename), name = str(filename);
  const open = access => { const h = api(e, 'CreateFileA', [name, access, 7, 0, 3, 0x80, 0]); assert(h && h !== 0xffffffff); handles.push(h); return h; };
  const writable = open(0xc0000000), attributes = open(0x100), readOnly = open(0x80000000), noAccess = open(0), dataOnly = open(2);
  const closed = open(0x100); eq('close fixture handle', api(e, 'CloseHandle', [closed]), 1); handles.pop();
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >>> 24 === 0x80); shared.push(p); return p; };
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4), lanes = [];
  for (let i = 0; i < 3; i++) {
    const base = 0x30000000 + i * 0x1000000;
    for (const p of [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000]) {
      assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
    }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine adjacent pages');
    const a = sharedAlloc(8192), b = sharedAlloc(8192); assert.equal(b, a + 8192, 'adjacent live authority extents');
    const alias = base + 0x200000, original = Atomics.load(pages, alias >>> 12);
    Atomics.store(pages, alias >>> 12, Atomics.load(pages, base >>> 12));
    lanes.push({ base, alias, original, replacement: base + 0x400000, direct: alloc(64), shared: a,
      spacer: e.guest_to_wasm(base + 0x800000) >>> 0 });
  }
  const at = (i, kind, cut) => {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  };
  const literal = Buffer.from('44332211e053bf0188776655e153bf01ccbbaa99e253bf01', 'hex');
  const current = Buffer.from('503c04282bacbe01503c04282bacbe01503c04282bacbe01', 'hex');
  function query(t, options = {}) {
    const { kinds = ['direct', 'direct', 'direct'], cut = 3, nullMask = 0,
      handle = writable, error = 0, alias = false, overlap = false,
      want = literal, source = values.map(v => v[1]), missingEntry = false } = options;
    stats.current = { pid, kinds, cut, nullMask, handle, alias, overlap };
    keys.forEach((k,i) => { if (source) entry[k] = {...source[i]}; else delete entry[k]; });
    const fh = vfs.getOpenFile(writable); fh.pos = 3;
    const savedEntry = fh.entry;
    if (missingEntry) { vfs.files.delete(filename); fh.entry = null; }
    const bases = kinds.map((kind,i) => at(i,kind,cut));
    const buffers = bases.map((p,i) => { const b=Buffer.alloc(40,0x93+i);put(t,p,b);return b; });
    let pointers = bases.map((p,i) => nullMask & 1<<i ? 0 : p+16);
    if(alias) pointers=pointers.map(p=>p?pointers.find(x=>x):0);
    if(overlap) pointers=pointers.map((p,i)=>p?pointers[0]+i*4:0);
    const expected=buffers.map(b=>Buffer.from(b));
    // Model only public output order, with independent literal bytes.
    if(!error) pointers.forEach((p,i)=>{ if(!p)return; for(let j=0;j<8;j++) {
      const bi=bases.findIndex(b=>p+j>=b&&p+j<b+40);assert(bi>=0);
      expected[bi][p+j-bases[bi]]=want[i*8+j];
    }});
    put(t,neighbor,Buffer.alloc(64,0xb5));
    for(const l of lanes)mem.fill(0xd3,l.spacer,l.spacer+128);
    const sink=Buffer.from(mem.subarray(0xf0,0x110)), count=bridgeCalls.length;
    api(t,'SetLastError',[0x87654321]);const start=authorityWrites.length;
    eq('BOOL',api(t,'GetFileTime',[handle,...pointers]),error?0:1);
    eq('LastError',api(t,'GetLastError'),error);
    eq('unaltered guest bridge arguments',bridgeCalls.slice(count),[[handle>>>0,0,...pointers]]);
    const writes=authorityWrites.slice(start);
    eq('authority writes confined to optional outputs',writes.every(([p,n])=>pointers.some(g=>g&&p>=g&&p+n<=g+8)),true);
    for(let i=0;i<3;i++)eq('whole output and guards '+i,observe(bases[i],40),expected[i]);
    eq('neighbor guard',observe(neighbor,64),Buffer.alloc(64,0xb5));
    for(const l of lanes)eq('nonaffine physical spacer',Buffer.from(mem.subarray(l.spacer,l.spacer+128)),Buffer.alloc(128,0xd3));
    eq('NULL sink',Buffer.from(mem.subarray(0xf0,0x110)),sink);
    eq('payload',Buffer.from(entry.data),payload);eq('attributes',entry.attrs,0x80);eq('cursor',fh.pos,3);
    if(!error)eq('provider six literal DWORDs',keys.map(k=>entry[k]),Array.from({length:3},(_,i)=>({lo:want.readUInt32LE(i*8),hi:want.readUInt32LE(i*8+4)})));
    if(missingEntry){vfs.files.set(filename,entry);fh.entry=savedEntry;}
    stats.queries++;
  }
  function audit(t,full) {
    eq('process identity',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(shared[0]),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,shared[0]+400,4,0x59d32a71,0);
    eq('authority to guest',t.guest_read32(shared[0]+400)>>>0,0x59d32a71);
    t.guest_write32(shared[0]+404,0x8e46b025);
    eq('guest to authority',systemOperation(10,shared[0]+404,4,0,0).value>>>0,0x8e46b025);
    const kinds=process.argv.includes('--literal')?['direct']:['direct','shared','sparse','cut','shared-cut','alias'];
    for(const kind of kinds)query(t,{kinds:[kind,kind,kind]});
    if(full){
      for(let mask=0;mask<8;mask++)query(t,{kinds:[kinds.at(-1),kinds[0],kinds[1]||kinds[0]],nullMask:mask});
      if(!process.argv.includes('--literal'))for(let field=0;field<3;field++)for(const kind of ['cut','shared-cut'])for(let cut=1;cut<=7;cut++){
        const mixed=['sparse','direct','shared'];mixed[field]=kind;query(t,{kinds:mixed,cut});
      }
      query(t,{alias:true});query(t,{overlap:true});
      query(t,{kinds:process.argv.includes('--literal')?['direct','direct','direct']:['shared','shared','shared'],overlap:true});
      // A tiny mounted provider must remain lazy; metadata may not read bytes.
      const provider={size:6,tryRead(){throw Error('GetFileTime materialized provider');},fill(){throw Error('GetFileTime filled provider');}};
      const providerName='c:\\provider-'+pid+'.sav';
      const providerEntry=vfs.setProviderFile(providerName,{provider});
      const providerPath=str(providerName),providerHandle=api(t,'CreateFileA',[providerPath,0x80000000,7,0,3,0x80,0]);
      assert(providerHandle&&providerHandle!==0xffffffff);handles.push(providerHandle);
      keys.forEach(k=>delete providerEntry[k]);
      const providerBuffers=lanes.map(l=>l.direct+8);
      for(const p of providerBuffers)put(t,p,Buffer.alloc(24,0x68));
      eq('lazy provider BOOL',api(t,'GetFileTime',[providerHandle,...providerBuffers.map(p=>p+8)]),1);
      for(const p of providerBuffers)eq('lazy provider literal time and guards',observe(p,24),Buffer.concat([Buffer.alloc(8,0x68),current.subarray(0,8),Buffer.alloc(8,0x68)]));
      eq('provider identity preserved',providerEntry._provider,provider);
      eq('provider metadata literal',keys.map(k=>providerEntry[k]),Array.from({length:3},()=>({lo:0x28043c50,hi:0x01beac2b})));
      const protectedOut=alloc(4);
      for(const protect of [1,0x104]){
        for(const l of lanes)eq('set current output page policy',api(t,'VirtualProtect',[l.base,4096,protect,protectedOut]),1);
        query(t,{kinds:['sparse','sparse','sparse']});
        for(const l of lanes)eq('restore current output page policy',api(t,'VirtualProtect',[l.base,4096,4,protectedOut]),1);
      }
      query(t,{source:null,want:current});
      query(t,{source:Array.from({length:3},()=>({lo:0x28043c50,hi:0x01beac2b})),want:current});
      // Getter permissions differ from setter permissions; retain current behavior.
      for(const h of [attributes,readOnly,noAccess,dataOnly])query(t,{handle:h});
      vfs.setDriveReadOnly('C');query(t);vfs.readOnlyDrives.delete('c');
      for(const h of [closed,0,0xffffffff,0xdeadbeef]){
        query(t,{handle:h,error:6});query(t,{handle:h,error:6,nullMask:7});
      }
      query(t,{missingEntry:true,error:6});
      if(!process.argv.includes('--literal')){
        const l=lanes[0],old=observe(l.base+112,40);
        Atomics.store(pages,l.alias>>>12,Atomics.load(pages,l.replacement>>>12));
        query(t,{kinds:['alias','shared-cut','sparse']});
        eq('former alias physical bytes untouched',observe(l.base+112,40),old);
        Atomics.store(pages,l.alias>>>12,Atomics.load(pages,l.base>>>12));
        const tiny=[sharedAlloc(1),sharedAlloc(1)];assert.equal(tiny[1],tiny[0]+8);
        eq('rounded extent requested size',api(t,'HeapSize',[heap,0,tiny[0]]),1);
        put(t,tiny[0],Buffer.alloc(16,0x67));
        eq('rounded extent BOOL',api(t,'GetFileTime',[writable,tiny[0]+7,0,0]),1);
        eq('rounded extent complete bytes',observe(tiny[0],16),Buffer.concat([Buffer.alloc(7,0x67),literal.subarray(0,8),Buffer.from([0x67])]));
        // Existing authority failure semantics: complete DWORDs commit in
        // creation/access/write order, but no bytes of the failing DWORD do.
        for(let field=0;field<3;field++)for(const cut of [1,2,3,5,6,7]){
          const isolated=sharedAlloc(8);const ptr=isolated+8-cut;
          const outs=lanes.map(l=>l.direct+16);outs[field]=ptr;
          for(const l of lanes)put(t,l.direct,Buffer.alloc(40,0x95));
          put(t,isolated,Buffer.alloc(8,0x74));
          api(t,'SetLastError',[0x87654321]);expectedException=true;
          const r=api(t,'GetFileTime',[writable,...outs]);expectedException=false;
          eq('invalid DWORD throws',!!lastException,true);eq('no synthetic BOOL on trap',r,0xdeadbeef);
          eq('LastError not committed on trap',api(t,'GetLastError'),0x87654321);
          for(let i=0;i<3;i++){
            const b=Buffer.alloc(40,0x95);if(i<field)literal.copy(b,16,i*8,i*8+8);
            eq('partial record ordering '+i,observe(lanes[i].direct,40),b);
          }
          const b=Buffer.alloc(8,0x74);if(cut>=4)literal.copy(b,8-cut,field*8,field*8+4);
          eq('failing DWORD atomic',observe(isolated,8),b);
        }
      }
    }
    eq('authority heap valid',api(t,'HeapValidate',[heap,0,shared[0]]),1);
  }
  function init(t,tid){t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);}
  return {e,api,query,audit,init,hash:()=>sha(mem),
    state:()=>JSON.stringify({files:[...vfs.files].map(([p,e])=>[p,e._provider?{attrs:e.attrs,size:e._size,times:keys.map(k=>e[k])}:e]),handles:[...vfs.handles].map(([h,f])=>[h,f.path,f.pos,f.access])}),
    authorityState:()=>shared.map(p=>observe(p,8).toString('hex')),
    thread(tid){if(tid===1)return e;const t=instance();init(t,tid);return t;},
    close(){
      for(const l of lanes)Atomics.store(pages,l.alias>>>12,l.original);
      for(const h of handles.reverse())eq('close handle',api(e,'CloseHandle',[h]),1);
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
  const a=fixture(module,4476);let b;
  try{
    let last;
    for(let tid=1;tid<=16;tid++){
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);a.audit(last,tid===1);
      a.api(last,'SetLastError',[0x65430000+tid]);a.query(a.e);
      if(tid!==1)eq('thread LastError isolation',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last,16);a.audit(last,false);a.api(last,'SetLastError',[0x76543210]);
    b=fixture(module,4477);const before=a.hash(),state=a.state(),authority=a.authorityState();b.audit(b.e,true);
    eq('first process memory isolated',a.hash(),before);eq('first VFS isolated',a.state(),state);eq('first authority isolated',a.authorityState(),authority);
    eq('first LastError isolated',a.api(last,'GetLastError'),0x76543210);
    b.close();b=null;a.query(last,{kinds:process.argv.includes('--literal')?['direct','direct','direct']:['shared-cut','shared-cut','shared-cut']});
  }finally{b?.close();a.close();}
  console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole GetFileTime output mapping contract');
  console.log('PASS literal six DWORDs/optional outputs/current provider/ABI/authority/nonaffine/aliases/order/atomic failures/TIDs1..16/rejoin/two VFS');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
