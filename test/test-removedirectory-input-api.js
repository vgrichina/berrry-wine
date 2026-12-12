'use strict';
// Win98 emulator RemoveDirectory data compatibility. Public x86 calls and production
// shared authority; literal expected membership, no private shared-memory mirror.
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
const live = [];
const stats = { queries: 0, checks: 0, failures: 0, failed: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++;
    stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 5) console.error(label, { actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'RemoveDirectoryA', 'RemoveDirectoryW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'SetFileApisToANSI', 'SetFileApisToOEM', 'AreFileApisANSI',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret();
const image = pe.build('entry');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(); vfs.fileClock = () => 0; live.push(vfs);
  const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e;
  new Uint8Array(memory.buffer, e.get_staging(), image.length).set(image);
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'canonical public PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const mem = new Uint8Array(memory.buffer), allocations = [], shared = [], contexts = [ctx];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >= 0x80000000 && g < 0x81000000 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(256), stackArea = alloc(512), stack = stackArea + 256;
  function api(t, name, ...args) {
    const body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code);
    put(t, pc, code); t.invalidate_code_range(pc, 256);
    const want = Buffer.alloc(512, 0x6d); want.writeUInt32LE(0, 256); put(t, stackArea, want);
    args.forEach((v, i) => want.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    want.writeUInt32LE(pc + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(pc);
    for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128);
    assert.equal(t.get_eip(), 0, 'bounded x86 return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stack + 4); eq('whole stack', observe(stackArea, 512), want);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('code unchanged', observe(pc, 256), code);
    eq('span cursor', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const heap = api(e, 'HeapCreate', 0x04000000, 4096, 0); assert(heap);
  function sharedAlloc(n) {
    const p = api(e, 'HeapAlloc', heap, 8, n); assert(p >= 0x80000000 && p < 0x81000000);
    shared.push(p); return p;
  }
  const direct = alloc(8192), neighbor = alloc(160), sharedOut = sharedAlloc(8192);

  // Three independent pairs: each mapping is independent of the other lanes.
  // A spacer allocated between adjacent guest ranges proves nonaffine backing.
  const lanes = [];
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  for (let lane = 0; lane < 3; lane++) {
    const base = 0x30000000 + lane * 0x01000000;
    const ranges = [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000];
    for (const p of ranges) assert.equal(api(e, 'VirtualAlloc', p, 65536, 0x3000, 4), p);
    const spacer = e.guest_to_wasm(ranges[1]) >>> 0;
    assert.equal(spacer, (e.guest_to_wasm(base) >>> 0) + 65536);
    assert.notEqual(e.guest_to_wasm(base + 65536), spacer);
    const a = sharedAlloc(8192), b = sharedAlloc(8192); assert.equal(b, a + 8192);
    const alias = ranges[3], original = Atomics.load(pages, alias >>> 12);
    lanes.push({ base, ranges, spacer, a, alias, original, direct: lane ? alloc(8192) : direct });
  }
  function mapped(lane, kind, cut) {
    if (Array.isArray(kind)) kind = kind[lane];
    if (process.argv.includes('--ordinary')) kind = 'direct';
    const l = lanes[lane];
    return kind === 'shared' ? l.a + 128 : kind === 'sparse' ? l.base + 128 :
      kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'shared-cut' ? l.a + 8192 - 16 - cut :
      kind === 'alias-cut' ? l.alias + 4096 - 16 - cut : l.direct;
  }
  function alias(replacement) {
    for (const l of lanes) {
      const src = replacement ? l.ranges[4] : l.base;
      Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, src >>> 12));
      assert.equal(e.guest_to_wasm(l.alias), e.guest_to_wasm(src));
    }
  }
  const encode = (s, wide) => Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1');
  // Literal current-provider policy, including nonempty/root/CWD removal.
  // These are compatibility observations, not a Windows reference oracle.
  const initialDirs = ['c:','c:\\','c:\\owned','c:\\owned\\empty','c:\\owned\\full',
    'c:\\owned\\full\\child','c:\\cwd','c:\\cwd\\empty','c:\\empty','c:\\unrelated',
    'd:','d:\\','d:\\locked','d:\\locked\\empty'];
  const serialize = f => JSON.stringify({dirs:[...f.dirs],files:[...f.files],cwd:f.cwd,ro:[...f.readOnlyDrives],ansi:f.fileApisAnsi});
  const long='c:\\owned\\'+'a'.repeat(251), deep='c:\\'+'aa\\'.repeat(70)+'leaf';
  const cases = [
    {path:'C:\\Owned\\Empty', removed:'c:\\owned\\empty'},
    {path:'C:\\Missing',result:0},
    {path:'C:\\file.bin',result:0},
    {path:'C:\\Owned\\Full',removed:'c:\\owned\\full'},
    {path:'C:\\Owned',removed:'c:\\owned'},
    {path:'D:\\Locked\\Empty',result:0},
    {path:'D:\\Missing',result:0},
    {path:'D:\\file.bin',result:0},
    {path:'',removed:'c:\\cwd'},
    {path:'',nullPath:true,removed:'c:\\cwd'},
    {path:'.',removed:'c:\\cwd'},
    {path:'C:\\',removed:'c:'},
    {path:'C:',removed:'c:\\cwd'},
    {path:'D:\\',result:0},
    {path:'Empty',removed:'c:\\cwd\\empty'},
    {path:'C:Empty',removed:'c:\\cwd\\empty'},
    {path:'\\Empty',removed:'c:\\empty'},
    {path:'C:/Owned/Empty/',removed:'c:\\owned\\empty'},
    {path:'C:\\Owned\\Empty\\',removed:'c:\\owned\\empty'},
    {path:'C:\\Owned\\Empty. ',removed:'c:\\owned\\empty'},
    {path:'C:\\Owned\\Full\\..\\Empty',removed:'c:\\owned\\empty'},
    {path:'C:\\Owned\\Empty\0Full',removed:'c:\\owned\\empty'},
    {path:'C:\\Owned\\'+'a'.repeat(251),existing:long,removed:long},
    {path:'C:\\Owned\\'+'a'.repeat(252),existing:long,removed:long},
    {path:'C:\\Owned\\'+'a'.repeat(2048),existing:long,removed:long},
    {path:deep,existing:deep,removed:deep},
    {path:'C:\\Owned\\Ā🌱',wideOnly:true,existing:'c:\\owned\\ā🌱',removed:'c:\\owned\\ā🌱'},
  ];
  function query(t, wide, opts = {}) {
    const { kind='direct', cut=3, sample=cases[0], security=0, foreign=null }=opts;
    const {path, result=1, removed}=sample;
    const input=sample.input || encode(path,wide), extent=Math.max(160,input.length+32);
    const p=(process.argv.includes('--ordinary')?null:foreign) ?? mapped(0,kind,cut), guard=Buffer.alloc(160,0xb3);
    put(t,neighbor,guard);
    for(const l of lanes) mem.fill(0xd3,l.spacer,l.spacer+8192);
    put(t,p,Buffer.alloc(extent,0xa7)); put(t,p+16,input);
    const before=observe(p,extent), sink=Buffer.alloc(160,0xc5);sink.fill(0,0,4);mem.set(sink,0xf0);
    vfs.dirs=new Set([...initialDirs,...(sample.existing?[sample.existing]:[])]); vfs.cwd='C:\\cwd\\'; vfs.readOnlyDrives=new Set(['d']);
    vfs.files=new Map([
      ['c:\\file.bin',{data:Uint8Array.of(17,34,255),attrs:128}],
      ['d:\\file.bin',{data:Uint8Array.of(51,68),attrs:1}],
      ['c:\\unrelated.bin',{data:Uint8Array.of(85,102),attrs:1}],
      ['c:\\owned\\full\\child.bin',{data:Uint8Array.of(0,255,42),attrs:128}],
    ]);
    const filesBefore=JSON.stringify([...vfs.files]);
    const expectedDirs=JSON.stringify([...vfs.dirs].filter(d=>d!==removed));
    const siblings=live.filter(v=>v!==vfs).map(v=>[v,serialize(v)]);
    const securityBefore=observe(sharedOut,160);
    const sentinel=0x67430000+(stats.queries&65535);
    api(t,'SetLastError',sentinel);
    let ret;
    try { ret=api(t,'RemoveDirectory'+(wide?'W':'A'),sample.nullPath?0:p+16); }
    catch(e) { eq('mapped call completes',e.message,'completed');t.set_eip(0);t.clear_yield(); }
    eq('result',ret,result);eq('LastError',api(t,'GetLastError'),sentinel);
    eq('entire directory membership',JSON.stringify([...vfs.dirs]),expectedDirs);
    eq('files unchanged',JSON.stringify([...vfs.files]),filesBefore);
    eq('CWD unchanged',vfs.cwd,'C:\\cwd\\');eq('readonly policy unchanged',JSON.stringify([...vfs.readOnlyDrives]),'["d"]');
    eq('existing file attributes',vfs.getFileAttributes('c:\\file.bin'),128);
    eq('readonly file attributes',vfs.getFileAttributes('d:\\file.bin'),1);
    eq('unrelated shared bytes',observe(sharedOut,160),securityBefore);
    eq('whole input and canaries',observe(p,extent),before);eq('neighbor',observe(neighbor,160),guard);
    for(const l of lanes) eq('physical spacer',Buffer.from(mem.subarray(l.spacer,l.spacer+8192)),Buffer.alloc(8192,0xd3));
    eq('NULL sink guards',Buffer.from(mem.subarray(0xf0,0xf0+160)),sink);
    for(const [v,snapshot] of siblings) eq('sibling VFS unchanged',serialize(v),snapshot);
    stats.queries++;
  }
  function authority(t) {
    assert.throws(() => t.guest_to_wasm(sharedOut), /ESHAREDHEAP_LINEAR_ACCESS/);
    assert.throws(() => t.test_g2w_slow(sharedOut), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, sharedOut + 144, 4, 0x59d32a71, 0);
    eq('authority to guest', t.guest_read32(sharedOut + 144) >>> 0, 0x59d32a71);
    t.guest_write32(sharedOut + 148, 0x8e46b025);
    eq('guest to authority', systemOperation(10, sharedOut + 148, 4, 0, 0).value >>> 0, 0x8e46b025);
  }
  function audit(t,full) {
    authority(t);eq('process identity',api(t,'GetCurrentProcessId'),pid);
    for(const wide of [false,true]) {
      for(const kind of ['direct','sparse','shared','cut','shared-cut','alias-cut']) {
        const samples=full?cases.filter(c=>wide||!c.wideOnly):cases.slice(0,8);
        for(const sample of samples) {
          const bytes=sample.input || encode(sample.path,wide);
          const cuts=full && ['cut','shared-cut','alias-cut'].includes(kind)
            ? [...new Set([0,...Array.from({length:Math.min(bytes.length,wide?522:261)},(_,i)=>i+1),kind==='alias-cut'?Math.min(bytes.length,4064):bytes.length])]
            : [3];
          for(const cut of cuts) query(t,wide,{kind,cut,sample,security:cut%3===0?0xffffffff:cut%3===1?sharedOut:0});
        }
      }
      if(full) {
        alias(true);for(const sample of cases.slice(0,8)) query(t,wide,{kind:'alias-cut',cut:5,sample});alias(false);
      }
    }
    if(full) for(const oem of [false,true]) {
      api(t,oem?'SetFileApisToOEM':'SetFileApisToANSI');eq('filename codepage',api(t,'AreFileApisANSI'),oem?0:1);
      for(const wide of [false,true]) for(const kind of ['direct','shared','cut','shared-cut','alias-cut']) {
        const input=wide?Buffer.from('C:\\Owned\\é€🌱\0','utf16le'):Buffer.from([67,58,92,79,119,110,101,100,92,oem?130:233,128,0]);
        const key=wide?'c:\\owned\\é€🌱':oem?'c:\\owned\\éç':'c:\\owned\\é€';
        for(let cut=0;cut<=input.length;cut++) {
          query(t,wide,{kind,cut,sample:{input,existing:key,removed:key}});
          // Same encoded bytes, now a missing target; every unrelated entry stays.
          query(t,wide,{kind,cut,sample:{input,result:0}});
        }
      }
    }
    api(t,'SetFileApisToANSI');
    eq('shared extent',api(t,'HeapSize',heap,0,sharedOut),8192);
    eq('shared valid',api(t,'HeapValidate',heap,0,sharedOut),1);
    console.log(JSON.stringify({pid,tid:api(t,'GetCurrentThreadId'),queries:stats.queries,failures:stats.failures}));
  }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    t.set_api_log(0);
  }
  return { e, api, audit, query, init, observe, sharedOut,
    thread(tid) {
      if (tid === 1) return e;
      const peer = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
      const host = createHostImports(peer); host.host.memory = memory;
      const t = new WebAssembly.Instance(module, host).exports; peer.exports = t; contexts.push(peer); init(t, tid); return t;
    },
    close() {
      live.splice(live.indexOf(vfs),1);
      for(const l of lanes) Atomics.store(pages,l.alias>>>12,l.original);
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', heap, 0, p), 1);
      eq('destroy heap', api(e, 'HeapDestroy', heap), 1);
      for (const p of lanes.flatMap(l=>l.ranges).reverse()) eq('release mapping', api(e, 'VirtualFree', p, 0, 0x8000), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const context of contexts) context.stopAudio?.();
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4204); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); eq('main TID', a.api(a.e, 'GetCurrentThreadId'), 1);
      a.query(a.e, false, { kind: 'shared' });
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', 0x76543210);
    b = fixture(module, 4205); b.audit(b.e, true);
    eq('process LastError isolated', a.api(last, 'GetLastError'), 0x76543210);
    b.query(b.e, true, { foreign: a.sharedOut });
    a.query(last, true, { kind: 'shared' });
    b.close(); b = null; a.query(a.e, true, { kind: 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats));
  assert.equal(stats.failures, 0, 'whole RemoveDirectory A/W mapping compatibility');
  console.log('PASS literal paths/remove/results/unchanged LastError/VFS/codepages/UTF16/NUL/provider limits/all byte cuts/authority/aliases/ABI/TIDs1..16/rejoin/two VFS/lifecycle');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
