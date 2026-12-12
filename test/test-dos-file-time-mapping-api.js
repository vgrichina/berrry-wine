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
const stats = { scenarios: 0, failures: 0, failed: {}, tids: [], exceptions: {}, outcomes: {} };
function eq(label, actual, expected) {
  if (!require('node:util').isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const directions = [['FileTimeToDosDateTime', 0], ['DosDateTimeToFileTime', 1]];
// Packed DOS literals are independent of the conversion implementation.
const ft = ticks => { const b=Buffer.alloc(8); b.writeBigUInt64LE(ticks); return b; };
const utc = text => ft((BigInt(Date.parse(text))+11644473600000n)*10000n);
const dates = [
  {ft:Buffer.from('503c04282bacbe01','hex'), dos:[0x26c1,0x645c], decoded:utc('1999-06-01T12:34:56Z')},
  {ft:Buffer.from('9050e4ea1083bf01','hex'), dos:[0x285d,0xbf57], decoded:utc('2000-02-29T23:58:46Z')},
  {ft:utc('1980-01-01T00:00:00Z'),dos:[0x0021,0x0000]},
  {ft:utc('2107-12-31T23:59:58Z'),dos:[0xff9f,0xbf7d]},
];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...directions.map(d => d[0]),
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], accesses = [];
  let providerOK = true; const providerCalls = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer,
      sharedHeapOperation(...args) {
        if (args[0] === 10 || args[0] === 11) accesses.push([args[0], args[1] >>> 0, args[2]]);
        return systemOperation(...args);
      } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const provider = imports.host.fs_filetime_to_systemtime;
    imports.host.fs_filetime_to_systemtime = (src, dst) => {
      let input;
      try { input = src ? observe(src >>> 0,8) : Buffer.alloc(8); }
      catch (error) {
        // The observer must not manufacture the malformed-pointer exception;
        // leave that access to the actual provider below.
        if (error.code !== 'ESHAREDHEAP_ACCESS') throw error;
        input = null;
      }
      if (!providerOK) { providerCalls.push({ input, output: null, result: 0 }); return 0; }
      const result = provider(src, dst);
      const output = dst ? observe(dst >>> 0,16) : Buffer.from(mem.subarray(0xf0,0xf4));
      providerCalls.push({ input, output, result }); return result;
    };
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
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
  function query(t, name, reverse, options = {}) {
    const beforeFailures=stats.failures;
    const {kinds=['direct','direct'],cut=3,date=dates[0],overlap,aliasOverlap=false,
      nullMask=0,invalid=false,failProvider=false,wordDelta=2}=options;
    stats.current={pid,name,kinds,cut,date:date.ft.toString('hex'),overlap,aliasOverlap,nullMask,invalid,failProvider,wordDelta};
    let bases=kinds.map((k,i)=>at(i,k,cut));
    if(overlap!==undefined) bases[1]=bases[0];
    if(aliasOverlap) bases[1]=lanes[0].alias+128;
    const same=overlap!==undefined;
    const buffers=bases.map((p,i)=>Buffer.alloc(80,0x93+i));
    if(same)buffers[1]=buffers[0];
    if(!reverse)date.ft.copy(buffers[0],16);
    put(t,bases[0],buffers[0]);if(!same)put(t,bases[1],buffers[1]);
    let src=bases[0]+16,dst=bases[1]+16+(overlap||0),time=dst+wordDelta;
    if(nullMask&1)src=0;if(nullMask&2)dst=0;if(nullMask&4)time=0;
    const expected=buffers.map(b=>Buffer.from(b));
    const success=reverse ? !!dst&&!invalid : !invalid&&!failProvider&&!!src;
    if(success) {
      const target=expected[same?0:1],off=16+(overlap||0);
      if(reverse) (date.decoded||date.ft).copy(target,off);
      else {
        if(dst)target.writeUInt16LE(date.dos[0],off);
        if(time)target.writeUInt16LE(date.dos[1],off+wordDelta);
      }
      if(same)expected[1]=expected[0];
    }
    put(t,neighbor,Buffer.alloc(64,0xb5));for(const l of lanes)mem.fill(0xd3,l.spacer,l.spacer+128);
    const sink=Buffer.from(mem.subarray(0xf0,0x110));
    api(t,'SetLastError',[0x87654321]);const calls=providerCalls.length,access=accesses.length;
    providerOK=!failProvider;
    eq('BOOL',api(t,name,reverse?[...date.dos,dst]:[src,dst,time]),success?1:0);providerOK=true;
    eq('LastError preserved',api(t,'GetLastError'),0x87654321);
    eq('provider once',providerCalls.length-calls,reverse?0:1);
    if(!reverse&&providerCalls.length>calls)eq('complete provider FILETIME',providerCalls[calls].input,src?date.ft:ft(0n));
    const traffic=accesses.slice(access),outputRanges=reverse?[[dst,8]]:[[dst,2],[time,2]];
    eq('authority record bounds',traffic.every(([op,p,n])=>(op===10&&!reverse&&p>=src&&p+n<=src+8)||outputRanges.some(([p0,len])=>p0&&p>=p0&&p+n<=p0+len)),true);
    const firstWrite=traffic.findIndex(([op])=>op===11);
    eq('no input reread after output',firstWrite<0||!traffic.slice(firstWrite).some(([op,p,n])=>op===10&&!outputRanges.some(([p0,len])=>p>=p0&&p+n<=p0+len)),true);
    for(let i=0;i<2;i++)eq('whole guarded allocation '+i,observe(bases[i],80),expected[i]);
    eq('neighbor guard',observe(neighbor,64),Buffer.alloc(64,0xb5));
    for(const l of lanes)eq('physical spill guard',Buffer.from(mem.subarray(l.spacer,l.spacer+128)),Buffer.alloc(128,0xd3));
    eq('NULL sink unchanged',Buffer.from(mem.subarray(0xf0,0x110)),sink);mem.set(sink,0xf0);
    const group=[name,kinds.join('/'),'cut='+cut,same?'overlap':'separate',nullMask?'NULL':'record'].join(':');
    const outcome=stats.outcomes[group]||={calls:0,failures:0};outcome.calls++;outcome.failures+=stats.failures-beforeFailures;stats.scenarios++;
  }
  function audit(t,full) {
    eq('process identity',api(t,'GetCurrentProcessId'),pid);
    assert.throws(()=>t.guest_to_wasm(shared[0]),/ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11,shared[0]+400,4,0x59d32a71,0);eq('authority to guest',t.guest_read32(shared[0]+400)>>>0,0x59d32a71);
    t.guest_write32(shared[0]+404,0x8e46b025);eq('guest to authority',systemOperation(10,shared[0]+404,4,0,0).value>>>0,0x8e46b025);
    const linear=process.argv.includes('--linear');
    const kinds=linear?['direct']:['direct','shared','sparse','cut','shared-cut','alias'];
    for(const [name,reverse] of directions) {
      for(const kind of kinds)query(t,name,reverse,{kinds:[kind,kind]});
      if(!full)continue;
      if(!linear) {
        if(!reverse)for(const kind of ['shared-cut','cut'])for(let cut=1;cut<8;cut++)query(t,name,reverse,{kinds:[kind,'direct'],cut});
        for(const kind of ['shared-cut','cut'])for(let cut=1;cut<(reverse?8:4);cut++)query(t,name,reverse,{kinds:['direct',kind],cut});
      }
      for(const kind of kinds.filter(k=>['direct','cut','shared-cut','alias'].includes(k))) {
        if(!reverse)for(const overlap of [-7,-1,0,1,7])query(t,name,reverse,{kinds:[kind,kind],overlap});
        if(!reverse)for(const wordDelta of [-1,0,1])query(t,name,reverse,{kinds:[kind,kind],wordDelta});
        for(const nullMask of reverse?[2]:[1,2,4,6,7])query(t,name,reverse,{kinds:[kind,kind],nullMask});
      }
      for(const date of dates.slice(1))query(t,name,reverse,{date});
      if(!reverse) {
        for(const text of ['1979-12-31T23:59:59Z','2108-01-01T00:00:00Z'])query(t,name,reverse,{date:{ft:utc(text),dos:[0,0]},invalid:true});
        // FILETIME zero/max and fractional ticks retain the provider's range policy.
        for(const value of [0n,0x7fffffffffffffffn,0xffffffffffffffffn])query(t,name,reverse,{date:{ft:ft(value),dos:[0,0]},invalid:true});
        query(t,name,reverse,{date:{...dates[0],ft:ft(dates[0].ft.readBigUInt64LE()+9999n)}});
        for(const kind of kinds)query(t,name,reverse,{kinds:[kind,kind],failProvider:true});
      } else {
        // Preserve existing DOS policy: seconds 60/62 normalize; reject invalid
        // calendar dates, hours and minutes. Upper argument bits are ignored.
        for(const dos of [[0x0021,0x001e],[0x0021,0x001f],[0xffff0021,0xffff0000]])
          query(t,name,reverse,{date:{dos,ft:utc(dos[1]===0x1e?'1980-01-01T00:01:00Z':dos[1]===0x1f?'1980-01-01T00:01:02Z':'1980-01-01T00:00:00Z')}});
        for(const dos of [[0,0],[0x0001,0],[0x01a1,0],[0x0020,0],[0x005e,0],[0xf05d,0],[0x0021,0xc000],[0x0021,0x0780]])
          query(t,name,reverse,{date:{dos,ft:ft(0n)},invalid:true});
      }
    }
    if(full&&!linear) {
      for(const backing of [lanes[0].replacement,lanes[0].base]) {
        Atomics.store(pages,lanes[0].alias>>>12,Atomics.load(pages,backing>>>12));
        for(const d of directions)query(t,...d,{kinds:['alias','shared-cut']});
      }
      for(const overlap of [-7,1,7])query(t,...directions[0],{kinds:['sparse','alias'],overlap,aliasOverlap:true});
      const tiny=Array.from({length:8},()=>sharedAlloc(1));assert.equal(tiny[7],tiny[0]+56);
      eq('requested extent',api(t,'HeapSize',[heap,0,tiny[0]]),1);
      for(const [name,reverse] of directions) {
        stats.current={pid,name,rounded:true};const expected=Buffer.alloc(64,0xb7);
        if(!reverse)dates[0].ft.copy(expected,7);put(t,tiny[0],expected);
        if(reverse)(dates[0].decoded).copy(expected,31);
        else {expected.writeUInt16LE(0x26c1,31);expected.writeUInt16LE(0x645c,39);}
        eq('rounded authority BOOL',api(t,name,reverse?[...dates[0].dos,tiny[0]+31]:[tiny[0]+7,tiny[0]+31,tiny[0]+39]),1);
        eq('whole rounded grants',observe(tiny[0],64),expected);stats.scenarios++;
      }
      const tail=sharedAlloc(8),src=lanes[0].direct+16,dst=lanes[1].direct+16;
      stats.current={pid,invalidInput:true};put(t,dst,Buffer.alloc(8,0x92));put(t,tail,Buffer.alloc(8,0x71));
      api(t,'SetLastError',[0x31415926]);
      eq('invalid authority input',api(t,'FileTimeToDosDateTime',[tail+1,dst,dst+2],true),null);
      eq('error output unchanged',observe(dst,8),Buffer.alloc(8,0x92));eq('error LastError',api(t,'GetLastError'),0x31415926);
      // Each WORD is atomic on authority failure, and date is written before time.
      put(t,src,dates[0].ft);
      for(const badDate of [true,false]) {
        put(t,tail,Buffer.alloc(8,0x71));put(t,dst,Buffer.alloc(8,0x92));
        eq('invalid WORD rejects',api(t,'FileTimeToDosDateTime',[src,badDate?tail+7:dst,badDate?dst:tail+7],true),null);
        eq('failing WORD no byte prefix',observe(tail,8),Buffer.alloc(8,0x71));
        const want=Buffer.alloc(8,0x92);if(!badDate)want.writeUInt16LE(0x26c1);
        eq('date precedes time on error',observe(dst,8),want);
      }
      // Raw QWORD output previously rejects authority before writing any byte.
      for(let valid=1;valid<=7;valid++) {
        put(t,tail,Buffer.alloc(8,0x71));
        eq('invalid QWORD rejects',api(t,'DosDateTimeToFileTime',[0x26c1,0x645c,tail+8-valid],true),null);
        eq('QWORD no partial write',observe(tail,8),Buffer.alloc(8,0x71));
      }
    }
    if(full) {
      const dst=lanes[1].direct+16;put(t,dst,Buffer.alloc(8,0xa9));
      eq('missing FILETIME outside DOS range',api(t,'FileTimeToDosDateTime',[0x90000000,dst,dst+2]),0);
      eq('missing input output guards',observe(dst,8),Buffer.alloc(8,0xa9));
      const sink=Buffer.from(mem.subarray(0xf0,0x110)),wanted=Buffer.from(sink);dates[0].decoded.copy(wanted);
      eq('ordinary missing QWORD output BOOL',api(t,'DosDateTimeToFileTime',[0x26c1,0x645c,0x90000000]),1);
      eq('ordinary missing QWORD sink',Buffer.from(mem.subarray(0xf0,0x110)),wanted);mem.set(sink,0xf0);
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
  const a=fixture(module,4428);let b;
  try {
    let last;
    for(let tid=1;tid<=16;tid++) {
      last=a.thread(tid);eq('real TID',a.api(last,'GetCurrentThreadId'),tid);stats.tids.push(tid);
      a.audit(last,tid===1);a.api(last,'SetLastError',[0x65430000+tid]);
      a.query(a.e,...directions[0]);
      if(tid!==1)eq('thread LastError isolation',a.api(last,'GetLastError'),0x65430000+tid);
    }
    a.init(last,16);eq('rejoined TID',a.api(last,'GetCurrentThreadId'),16);a.audit(last,false);
    b=fixture(module,4429);a.api(last,'SetLastError',[0x76543210]);
    const before=a.hash(),vfs=a.state(),authority=a.authorityState();b.audit(b.e,true);
    eq('other entire process memory',a.hash(),before);eq('other VFS',a.state(),vfs);
    eq('other authority allocations',a.authorityState(),authority);eq('other LastError',a.api(last,'GetLastError'),0x76543210);
    b.close();b=null;a.audit(last,false);
  } finally {b?.close();a.close();}
  delete stats.current; console.log(JSON.stringify(stats));assert.equal(stats.failures,0,'paired DOS/FILETIME mapping');
  console.log('PASS paired public x86/all record bytes/literal calendars/guards/overlap/NULL/ABI/TIDs1..16/rejoin/two VFS/cleanup');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
