'use strict';
// Win98 emulator GetTempFileName data compatibility. Public x86 calls and production
// shared authority; literal expected bytes, no private shared-memory mirror.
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
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++;
    stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 5) console.error(label, { actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'GetTempFileNameA', 'GetTempFileNameW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'SetFileApisToANSI', 'SetFileApisToOEM', 'AreFileApisANSI',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret();
const image = pe.build('entry');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(); vfs.fileClock = () => 0;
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

  // Three independent pairs: each API call exercises both inputs and output.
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
  function query(t, wide, opts = {}) {
    const { kind = 'direct', cuts = [0,0,0], path = 'C:\\Owned\\', prefix = 'WaS',
      expected = 'C:\\Owned\\WaS1234.tmp', unique = 0x1234, result = unique,
      nullPath = false, nullPrefix = false, nullOut = false, overlap = '',
      inputPath = null, inputPrefix = null, key = null, beforeCounter = 9, afterCounter = beforeCounter,
      foreign = null, collision = true, sameInputs = false } = opts;
    const p = mapped(0,kind,cuts[0]), q = sameInputs ? p : mapped(1,kind,cuts[1]);
    let o = foreign ?? mapped(2,kind,cuts[2]);
    if (overlap === 'path') o = p; if (overlap === 'prefix') o = q;
    if (overlap === 'path-tail') o = p + 2;
    const pathBytes = inputPath || encode(path,wide), prefixBytes = inputPrefix || encode(prefix,wide);
    const literal = encode(expected,wide);
    const extent = Math.max(160, literal.length + 32, pathBytes.length + 32, prefixBytes.length + 32);
    const regions = [...new Set([p,q,o])].map(base => ({base, size: extent + 2}));
    const guard = Buffer.alloc(160,0xb3); put(t,neighbor,guard);
    for (const l of lanes) mem.fill(0xd3,l.spacer,l.spacer+8192);
    for (const r of regions) put(t,r.base,Buffer.alloc(r.size,0xa7));
    if (!nullPath) put(t,p+16,pathBytes); if (!nullPrefix) put(t,q+16,prefixBytes);
    const sink = Buffer.alloc(160,0xc5); sink.fill(0,0,4); mem.set(sink,0xf0);
    const before = regions.map(r => observe(r.base,r.size));
    const wants = before.map(b => Buffer.from(b));
    if (!nullOut) for (let i=0;i<literal.length;i++) for (let r=0;r<regions.length;r++) {
      const at = o+16+i-regions[r].base;
      if (at>=0 && at<regions[r].size) wants[r][at]=literal[i];
    }
    vfs._tempCounter = beforeCounter;
    // A collision is deliberately overwritten today; missing directories also
    // do not reject this API. Pin that behavior rather than inventing policy.
    vfs.files.clear();
    vfs.files.set('c:\\unrelated.bin',{data:Uint8Array.of(17,34),attrs:1});
    if (key && collision) vfs.files.set(key,{data:Uint8Array.of(51,68,85),attrs:1});
    const expectedFiles = [...vfs.files].filter(([k])=>k!==key);
    if (key) expectedFiles.push([key, {data:new Uint8Array(0),attrs:128,
      creationTime:{lo:3577643008,hi:27111902},lastAccessTime:{lo:3577643008,hi:27111902},lastWriteTime:{lo:3577643008,hi:27111902}}]);
    const dirsBefore=JSON.stringify([...vfs.dirs]), sentinel=0x67430000+(stats.queries&65535);
    api(t,'SetLastError',sentinel);
    let ret;
    try { ret=api(t,'GetTempFileName'+(wide?'W':'A'),nullPath?0:p+16,nullPrefix?0:q+16,unique,nullOut?0:o+16); }
    catch(error) { eq('mapped call completes',error.message,'completed'); t.set_eip(0);t.clear_yield(); }
    eq('result',ret,result); eq('LastError preserved',api(t,'GetLastError'),sentinel);
    regions.forEach((r,i)=>eq('whole inputs/output/canaries',observe(r.base,r.size),wants[i]));
    eq('neighbor',observe(neighbor,160),guard);
    for(const l of lanes) eq('physical spacer',Buffer.from(mem.subarray(l.spacer,l.spacer+8192)),Buffer.alloc(8192,0xd3));
    eq('NULL sink and guards',Buffer.from(mem.subarray(0xf0,0xf0+160)),sink);
    eq('counter',vfs._tempCounter,afterCounter);
    eq('entire VFS files',JSON.stringify([...vfs.files]),JSON.stringify(expectedFiles));
    eq('directories unchanged',JSON.stringify([...vfs.dirs]),dirsBefore);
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
  function audit(t, full) {
    authority(t); eq('process identity',api(t,'GetCurrentProcessId'),pid);
    for(const wide of [false,true]) {
      for(const kind of ['direct','sparse','shared','cut','shared-cut','alias-cut']) query(t,wide,{kind,cuts:[3,2,7]});
      if(full) {
        for (const pk of ['direct','cut','shared-cut']) for (const qk of ['direct','cut','shared-cut'])
          for (const ok of ['direct','cut','shared-cut']) query(t,wide,{kind:[pk,qk,ok],cuts:[3,1,7]});
        const pathN=encode('C:\\Owned\\',wide).length, prefixN=encode('WaS',wide).length;
        const outputN=encode('C:\\Owned\\WaS1234.tmp',wide).length;
        // Cartesian input cuts plus every output cut in the same whole API
        // call matrix. Every byte (including UTF16 halves and NUL) is cut.
        for(const kind of ['cut','shared-cut','alias-cut']) {
          for(let pc=0;pc<=pathN;pc++) for(let qc=0;qc<=prefixN;qc++) {
            for(const oc of [0,(pc+qc)%(outputN+1),outputN]) {
              query(t,wide,{kind,cuts:[pc,qc,oc]});
              query(t,wide,{kind,cuts:[pc,qc,oc],unique:0,beforeCounter:0xbeee,afterCounter:0xbeef,result:0xbeef,
                expected:'C:\\Owned\\WaSbeee.tmp',key:'c:\\owned\\wasbeee.tmp',collision:(pc+qc+oc)%2===0});
            }
          }
          for(let oc=0;oc<=outputN;oc++) query(t,wide,{kind,cuts:[oc%(pathN+1),oc%(prefixN+1),oc]});
        }
        alias(true); query(t,wide,{kind:'alias-cut',cuts:[3,1,11]}); alias(false);
        for(const kind of ['direct','shared','cut','shared-cut','alias-cut']) {
          for(const overlap of ['path','prefix','path-tail']) query(t,wide,{kind,cuts:[3,1,11],overlap});
          query(t,wide,{kind,cuts:[3,1,11],nullPath:true,expected:'\\WaS1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],nullPrefix:true,expected:'C:\\Owned\\tmp1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],path:'',prefix:'',expected:'\\tmp1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],prefix:'LongPrefix',expected:'C:\\Owned\\LongPrefix1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],unique:0xabcdef,expected:'C:\\Owned\\WaSabcdef.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],unique:0xffffffff,expected:'C:\\Owned\\WaS-1.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],path:'Z:\\Missing',unique:0,beforeCounter:15,afterCounter:16,result:16,
            expected:'Z:\\Missing\\WaSf.tmp',key:'z:\\missing\\wasf.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],unique:0,beforeCounter:16,afterCounter:17,result:17,
            expected:'C:\\Owned\\WaS10.tmp',key:'c:\\owned\\was10.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],sameInputs:true,prefix:'C:\\Owned\\',expected:'C:\\Owned\\C:\\Owned\\1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],nullOut:true});
          query(t,wide,{kind,cuts:[3,1,11],nullPath:true,nullPrefix:true,expected:'\\tmp1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],inputPath:encode('C:\\Owned\\\0ignored',wide),inputPrefix:encode('WaS\0ignored',wide)});
          query(t,wide,{kind,cuts:[3,1,11],path:'R'.repeat(260),prefix:'S'.repeat(260),expected:'R'.repeat(260)+'\\'+'S'.repeat(260)+'1234.tmp'});
          query(t,wide,{kind,cuts:[3,1,11],path:'P'.repeat(270),prefix:'Q'.repeat(270),
            expected:'P'.repeat(260)+'\\'+'Q'.repeat(260)+'1234.tmp'});
        }
      }
    }
    if(full) {
      const p=Buffer.from('D:\\Ā\\\0','utf16le'),q=Buffer.from('Ā\0','utf16le');
      for(const kind of ['direct','cut','shared-cut','alias-cut']) for(let cut=0;cut<=p.length;cut++)
        query(t,true,{kind,cuts:[cut,cut%q.length,cut],inputPath:p,inputPrefix:q,expected:'D:\\Ā\\Ā1234.tmp'});
    }
    if(full) for(const oem of [false,true]) {
      api(t,oem?'SetFileApisToOEM':'SetFileApisToANSI');
      eq('file API codepage',api(t,'AreFileApisANSI'),oem?0:1);
      for(const wide of [false,true]) for(const kind of ['direct','shared','cut','shared-cut','alias-cut']) {
        const inputPath=wide?Buffer.from('D:\\café€🌱\\\0','utf16le'):Buffer.from([68,58,92,99,97,102,oem?130:233,128,92,0]);
        const inputPrefix=wide?Buffer.from('é€\0','utf16le'):Buffer.from([oem?130:233,128,0]);
        // Encoded output uses the same filename codepage; W keeps code units.
        const expected=wide?'D:\\café€🌱\\é€1234.tmp':String.fromCharCode(68,58,92,99,97,102,oem?130:233,128,92,oem?130:233,128)+'1234.tmp';
        for(let cut=0;cut<=inputPath.length;cut++) query(t,wide,{kind,cuts:[cut,cut%inputPrefix.length,cut],inputPath,inputPrefix,expected});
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
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4180); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); eq('main TID', a.api(a.e, 'GetCurrentThreadId'), 1);
      a.query(a.e, false, { kind: 'shared' });
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', 0x76543210);
    b = fixture(module, 4181); b.audit(b.e, true);
    eq('process LastError isolated', a.api(last, 'GetLastError'), 0x76543210);
    b.query(b.e, true, { foreign: a.sharedOut });
    const want = Buffer.alloc(162, 0xa7); Buffer.from('C:\\Owned\\WaS1234.tmp\0','utf16le').copy(want,16);
    eq('second VFS writes original authority', a.observe(a.sharedOut,162),want);
    a.query(last, true, { kind: 'shared' });
    b.close(); b = null; a.query(a.e, true, { kind: 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats));
  assert.equal(stats.failures, 0, 'whole GetTempFileName A/W mapping compatibility');
  console.log('PASS literal inputs/names/results/NUL/VFS creation/collision/counter/codepages/all byte cuts/authority/aliases/ABI/LastError/TIDs1..16/rejoin/two VFS/lifecycle');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
