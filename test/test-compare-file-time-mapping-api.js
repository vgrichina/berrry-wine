'use strict';
// Guest Windows save-time compatibility, through authored public x86 calls.
// Two isolated in-memory VFS contexts; no host clock, metadata or zone changes.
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
const stats = { scenarios: 0, failures: 0, failed: {}, tids: [], exceptions: {}, outcomes: {}, rejections: [], results: [] };
function eq(label, actual, expected) {
  if (!require('node:util').isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
// Literal pairs and expected signs: no copy of the handler's comparison logic.
const ft = n => { const b=Buffer.alloc(8); b.writeBigUInt64LE(n); return b; };
const cases = [
  [0n,0n,0], [0n,1n,-1], [1n,0n,1],
  [0xffffffffn,0x100000000n,-1], [0x100000000n,0xffffffffn,1],
  [0x780000000n,0x77fffffffn,1], [0x77fffffffn,0x780000000n,-1],
  [0x7fffffffffffffffn,0x8000000000000000n,-1],
  [0x8000000000000000n,0x7fffffffffffffffn,1],
  [0xffffffff00000000n,0xfffffffeffffffffn,1],
  [0xffffffff00000000n,0xffffffffffffffffn,-1],
  [0xffffffffffffffffn,0n,1], [0n,0xffffffffffffffffn,-1],
  [0xffffffffffffffffn,0xffffffffffffffffn,0],
  [0x87654321fedcba98n,0x87654321fedcba98n,0],
];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['CompareFileTime',
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], accesses = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer,
      sharedHeapOperation(...args) {
        if(args[0]===10 || args[0]===11) accesses.push([args[0],args[1]>>>0,args[2]]);
        return systemOperation(...args);
      } };
    const imports=createHostImports(ctx); imports.host.memory=memory;
    const e=new WebAssembly.Instance(module,imports).exports;ctx.exports=e;contexts.push(ctx);return e;
  }
  const e = instance(), allocations = [], shared = [], ranges = [];
  mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length)); e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  // Authority observation does not reuse either instance's guest accessors.
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >>> 24 === 0x80 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(128), stackBase = alloc(512), neighbor = alloc(64);
  function api(t, name, args = [], authorityRejection = false) {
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
    try { for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); }
    catch (error) {
      if (authorityRejection) {
        assert.match(error.code || error.message, /ESHAREDHEAP_(?:ACCESS|LINEAR_ACCESS)/);
        eq('failure EAX unchanged',t.get_eax()>>>0,0x81234567);
        eq('failure ESP at imported call',t.get_esp()>>>0,stackBase+244);
        eq('failure stack unchanged',observe(stackBase,512),expected);
        stats.rejections.push({scenario:stats.current,error:error.code});
        t.set_eip(0); t.clear_yield(); return null;
      }
      if (!process.argv.includes('--collect-red')) throw error;
      const label = JSON.stringify(stats.current);
      stats.exceptions[label] = error.code || error.message;
      eq('public call exception', error.code || error.message, null); t.set_eip(0); t.clear_yield(); return 0xdeadbeef;
    }
    eq('required authority rejection', authorityRejection, false);
    assert.equal(t.get_eip(), 0, 'bounded x86 return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stackBase + 260); eq('whole call stack', observe(stackBase, 512), expected);
    eq('code guards', observe(pc, 128), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >>> 24 === 0x80); shared.push(p); return p; };
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4), lanes = [];
  for (let i = 0; i < 2; i++) {
    const base = 0x30000000 + i * 0x1000000;
    for (const p of [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000]) {
      assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
    }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'actual nonaffine neighbors');
    assert.equal(e.guest_to_wasm(base+0x800000),e.guest_to_wasm(base)+65536,'owned physical spill guard');
    const a = sharedAlloc(8192), b = sharedAlloc(8192); assert.equal(b, a + 8192, 'adjacent live authority extents');
    const alias = base + 0x200000, original = Atomics.load(pages, alias >>> 12);
    Atomics.store(pages, alias >>> 12, Atomics.load(pages, base >>> 12));
    lanes.push({ base, alias, original, replacement: base + 0x400000, direct: alloc(80), shared: a,
      spacer: e.guest_to_wasm(base + 0x800000) >>> 0 });
  }
  const at = (i, kind, cut) => {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  };
  // Each test initializes and observes complete guarded records independently
  // of the module's accessors, including physically aliased mappings.
  function query(t, options={}) {
    const {kinds=['direct','direct'],cut=3,values=cases[7],overlap,aliasOverlap=false,
      nullMask=0,custom,expectedSign,reject=false,adjacent=false,errorGuest}=options;
    stats.current={pid,kinds,cut,values:values.map(String),overlap,aliasOverlap,nullMask,custom,reject,adjacent};
    const failuresBefore=stats.failures;
    const bases=kinds.map((k,i)=>at(i,k,cut));
    if(overlap!==undefined) bases[1]=aliasOverlap?lanes[0].alias+128:bases[0];
    if(adjacent)bases[1]=bases[0];
    const buffers=bases.map((_,i)=>Buffer.alloc(80,0x93+i));
    if(overlap!==undefined) {
      buffers[0]=Buffer.from(Array.from({length:80},(_,i)=>i+1));buffers[1]=buffers[0];
      put(t,bases[0],buffers[0]);
    } else if(adjacent) {
      ft(values[0]).copy(buffers[0],16);ft(values[1]).copy(buffers[0],24);buffers[1]=buffers[0];
      put(t,bases[0],buffers[0]);
    } else {
      ft(values[0]).copy(buffers[0],16);ft(values[1]).copy(buffers[1],16);
      put(t,bases[0],buffers[0]);put(t,bases[1],buffers[1]);
    }
    let a=bases[0]+16,b=bases[1]+16+(adjacent?8:overlap||0);
    if(nullMask&1)a=0;if(nullMask&2)b=0;if(custom)[a,b]=custom;
    put(t,neighbor,Buffer.alloc(64,0xb5));
    for(const l of lanes)mem.fill(0xd3,l.spacer,l.spacer+128);
    const sink=Buffer.from(mem.subarray(0xf0,0x110));
    // Existing translation of NULL/unmapped pointers zeros the four-byte sink.
    // Seed it to verify that current side effect as well as comparison.
    mem.fill(0,0xf0,0x110);mem.set([0x78,0x56,0x34,0x12],0xf0);
    const sinkExpected=Buffer.from(mem.subarray(0xf0,0x110));
    api(t,'SetLastError',[0x87654321]);const start=accesses.length;
    const actual=api(t,'CompareFileTime',[a,b],reject),traffic=accesses.slice(start);
    if(!a||!b||custom&&!reject)sinkExpected.fill(0,0,4);
    eq('signed EAX',actual===null?null:actual|0,reject?null:expectedSign??values[2]);
    eq('LastError preserved',api(t,'GetLastError'),0x87654321);
    if(reject&&errorGuest!==undefined)eq('existing fault order',traffic.at(-1)?.[1],errorGuest);
    eq('read only authority traffic',traffic.every(([op])=>op===10),true);
    eq('bounded authority traffic',traffic.every(([,p,n])=>
      (p>=a&&p+n<=a+8)||(p>=b&&p+n<=b+8)),true);
    if(!reject && actual!==0xdeadbeef) {
      const wanted=[a,b].flatMap(p=>p>>>24===0x80?Array.from({length:8},(_,i)=>(p+i)>>>0):[]).sort((a,b)=>a-b);
      const seen=traffic.flatMap(([,p,n])=>Array.from({length:n},(_,i)=>p+i)).sort((a,b)=>a-b);
      eq('both complete records read exactly once',seen,wanted);
    }
    for(let i=0;i<2;i++)eq('whole guarded input '+i,observe(bases[i],80),buffers[i]);
    eq('neighbor guard',observe(neighbor,64),Buffer.alloc(64,0xb5));
    for(const l of lanes)eq('nonaffine physical spacer guard',Buffer.from(mem.subarray(l.spacer,l.spacer+128)),Buffer.alloc(128,0xd3));
    eq('NULL sink unchanged',Buffer.from(mem.subarray(0xf0,0x110)),sinkExpected);mem.set(sink,0xf0);
    const group=kinds.join('/')+':'+cut+':'+(overlap===undefined?'separate':'overlap')+':'+nullMask+':'+reject;
    const result=stats.outcomes[group]||={calls:0,failures:0};result.calls++;result.failures+=stats.failures-failuresBefore;
    stats.results.push({scenario:stats.current,actual,failures:stats.failures-failuresBefore});
    stats.scenarios++;
  }
  function audit(t,full) {
    eq('process identity',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(shared[0]),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,shared[0]+400,4,0x59d32a71,0);
    eq('authority to guest',t.guest_read32(shared[0]+400)>>>0,0x59d32a71);
    t.guest_write32(shared[0]+404,0x8e46b025);
    eq('guest to authority',systemOperation(10,shared[0]+404,4,0,0).value>>>0,0x8e46b025);
    const kinds=process.argv.includes('--linear')?['direct']:['direct','shared','sparse','cut','shared-cut','alias'];
    for(const kind of kinds)query(t,{kinds:[kind,kind]});
    if(!full)return;
    for(const values of cases)query(t,{values});
    if(!process.argv.includes('--linear')) {
      // Every internal byte cut: WORD, DWORD and QWORD boundaries in either
      // input, then simultaneous cuts in the two independent records.
      for(const kind of ['cut','shared-cut']) for(let cut=1;cut<8;cut++) {
        query(t,{kinds:[kind,'direct'],cut});query(t,{kinds:['direct',kind],cut});
        query(t,{kinds:[kind,kind],cut,values:cases[9]});
      }
      for(const pair of [['cut','shared-cut'],['shared-cut','cut']])query(t,{kinds:pair});
    }
    query(t,{adjacent:true,values:cases[9]});
    if(!process.argv.includes('--linear')) for(const kind of ['cut','shared-cut'])
      for(let cut=1;cut<16;cut++)query(t,{kinds:[kind,kind],cut,adjacent:true,values:cases[9]});
    for(const kind of kinds.filter(k=>['direct','shared','cut','shared-cut'].includes(k)))
      for(const [overlap,expectedSign] of [[-7,1],[-1,1],[0,0],[1,-1],[7,-1]])
        query(t,{kinds:[kind,kind],overlap,expectedSign});
    for(const kind of kinds) for(const nullMask of [1,2,3])
      query(t,{kinds:[kind,kind],values:[1n,1n,0],nullMask,
        expectedSign:nullMask===1?-1:nullMask===2?1:0});
    if(!process.argv.includes('--linear')) {
      for(const [overlap,expectedSign] of [[-7,1],[0,0],[7,-1]])
        query(t,{kinds:['sparse','alias'],overlap,aliasOverlap:true,expectedSign});
      // Rebind a live alias twice to reject cached translations/private copies.
      for(const backing of [lanes[0].replacement,lanes[0].base]) {
        Atomics.store(pages,lanes[0].alias>>>12,Atomics.load(pages,backing>>>12));
        query(t,{kinds:['alias','shared-cut']});
      }
      const tiny=Array.from({length:8},()=>sharedAlloc(1));assert.equal(tiny[7],tiny[0]+56);
      eq('requested extent',api(t,'HeapSize',[heap,0,tiny[0]]),1);
      const bytes=Buffer.alloc(64,0xb7);ft(cases[9][0]).copy(bytes,7);ft(cases[9][1]).copy(bytes,33);
      put(t,tiny[0],bytes);stats.current={pid,rounded:true};api(t,'SetLastError',[0x87654321]);
      eq('rounded grants ordering',api(t,'CompareFileTime',[tiny[0]+7,tiny[0]+33])|0,1);
      eq('rounded input guards',observe(tiny[0],64),bytes);eq('rounded LastError',api(t,'GetLastError'),0x87654321);stats.scenarios++;
      // End-of-authority faults: either record, low or high DWORD. Also a bad
      // high DWORD of A with a bad low DWORD of B checks the existing order.
      const tail=sharedAlloc(8);put(t,tail,ft(1n));
      const good=lanes[1].direct+16;
      for(const valid of [0,1,3,4,5,7]) for(const badFirst of [true,false]) {
        const bad=tail+8-valid;
        query(t,{custom:badFirst?[bad,good]:[good,bad],reject:true});
        eq('faulting shared input unchanged',observe(tail,8),ft(1n));
      }
      query(t,{custom:[tail+4,tail+16],reject:true,errorGuest:tail+16});
    }
    // Current NULL and ordinary unmapped DWORD reads both zero the sink
    // and return zero. No BOOL/error reinterpretation is introduced for these pointers.
    for(const custom of [[0x90000000,0],[0,0x90000000],[0x90000000,0x90001000]])
      query(t,{custom,expectedSign:0});
    for(const missing of [0,0x90000000]) {
      query(t,{custom:[missing,lanes[1].direct+16],expectedSign:-1});
      query(t,{custom:[lanes[0].direct+16,missing],expectedSign:1});
    }
    eq('shared allocation valid',api(t,'HeapValidate',[heap,0,shared[0]]),1);
  }
  function init(t,tid) { t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva()); t.set_api_log(0); }
  return {e,api,audit,init,query,hash:()=>sha(mem),
    state:()=>JSON.stringify({files:[...vfs.files],handles:[...vfs.handles],cwd:vfs.cwd}),
    authorityState:()=>shared.map((p,i)=>observe(p,i<4?8192:8).toString('hex')),
    thread(tid) {if(tid===1)return e;const t=instance();init(t,tid);return t;},
    close() {
      for(const l of lanes) Atomics.store(pages,l.alias>>>12,l.original);
      for(const p of shared.reverse()) eq('free authority allocation',api(e,'HeapFree',[heap,0,p]),1);
      eq('destroy authority heap',api(e,'HeapDestroy',[heap]),1);
      for(const p of ranges.reverse()) eq('release sparse allocation',api(e,'VirtualFree',[p,0,0x8000]),1);
      for(const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles();for(const c of contexts)c.stopAudio?.();
    }};
}
(async()=>{
  const wasm=fs.readFileSync(process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:'build/wine-assembly.wasm');
  const module=new WebAssembly.Module(wasm);
  Object.assign(stats,{moduleSHA256:sha(wasm),fixtureSHA256:sha(image),testSHA256:sha(fs.readFileSync(__filename))});
  const a=fixture(module,4444);let b;
  try {
    let last;
    for(let tid=1;tid<=16;tid++) {
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);
      a.audit(last,tid===1);a.api(last,'SetLastError',[0x65430000+tid]);
      a.query(a.e);
      if(tid!==1)eq('thread LastError isolation',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last,16);eq('rejoined TID',a.api(last,'GetCurrentThreadId'),16);a.audit(last,false);
    b=fixture(module,4445);a.api(last,'SetLastError',[0x76543210]);
    const before=a.hash(),vfs=a.state(),authority=a.authorityState();b.audit(b.e,true);
    eq('other entire process memory',a.hash(),before);eq('other VFS',a.state(),vfs);
    eq('other authority allocations',a.authorityState(),authority);eq('other LastError',a.api(last,'GetLastError'),0x76543210);
    b.close();b=null;a.audit(last,false);
  }finally{b?.close();a.close();}
  delete stats.current;console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'whole CompareFileTime mapping');
  console.log('PASS public x86 CompareFileTime/both complete records/literal ordering/guards/overlap/NULL/ABI/TIDs1..16/rejoin/two VFS/cleanup');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
