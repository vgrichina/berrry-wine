'use strict';
// Win98 emulator guest file API compatibility. Public x86 calls and production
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
  'GetTempPathA', 'GetTempPathW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'SetFileApisToANSI', 'SetFileApisToOEM', 'AreFileApisANSI',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret();
const image = pe.build('entry');
// Current VFS default is fixed, independent of TEMP/TMP/CWD, and creates no
// directory. Its 16-character result includes the trailing separator.
const DEFAULT_A = Buffer.from([67,58,92,87,73,78,68,79,87,83,92,84,69,77,80,92,0]);
const DEFAULT_W = Buffer.from([67,0,58,0,92,0,87,0,73,0,78,0,68,0,79,0,87,0,83,0,92,0,84,0,69,0,77,0,80,0,92,0,0,0]);
// Authored provider exercises existing CP1252/CP437 and UTF16 code-unit policy.
const CUSTOM_A = Buffer.from([68,58,92,99,97,102,233,128,63,63,92,0]);
const CUSTOM_OEM = Buffer.from([68,58,92,99,97,102,130,63,63,63,92,0]);
const CUSTOM_W = Buffer.from([68,0,58,0,92,0,99,0,97,0,102,0,233,0,172,32,60,216,49,223,92,0,0,0]);
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS();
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
  const direct = alloc(160), neighbor = alloc(160), sharedOut = sharedAlloc(160);
  const edge = sharedAlloc(1024), after = sharedAlloc(1024); assert.equal(after, edge + 1024);
  const ranges = [0x30000000, 0x30800000, 0x30010000, 0x30200000, 0x30400000];
  for (const p of ranges) assert.equal(api(e, 'VirtualAlloc', p, 65536, 0x3000, 4), p);
  const spacer = e.guest_to_wasm(ranges[1]) >>> 0;
  assert.equal(spacer, (e.guest_to_wasm(ranges[0]) >>> 0) + 65536);
  assert.notEqual(e.guest_to_wasm(ranges[2]), spacer, 'nonaffine second allocation');
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const original = Atomics.load(pages, ranges[3] >>> 12);
  function alias(src) {
    Atomics.store(pages, ranges[3] >>> 12, Atomics.load(pages, src >>> 12));
    assert.equal(e.guest_to_wasm(ranges[3]), e.guest_to_wasm(src));
  }
  function output(kind, cut) {
    return kind === 'shared' ? sharedOut : kind === 'sparse' ? ranges[0] + 1024 :
      kind === 'cut' ? ranges[2] - 16 - cut : kind === 'shared-cut' ? edge + 1024 - 16 - cut :
      kind === 'alias-cut' ? ranges[3] + 4096 - 16 - cut : kind === 'alias' ? ranges[3] + 256 : direct;
  }
  const state = () => JSON.stringify({ cwd: vfs.cwd, files: [...vfs.files], dirs: [...vfs.dirs],
    counter: vfs._tempCounter, handles: [...vfs.findHandles], next: vfs._nextFindHandle });
  function query(t, wide, capacity, opts = {}) {
    const { kind = 'direct', cut = 0, literal = wide ? DEFAULT_W : DEFAULT_A, length = 16, foreign = null, exact = false, nullOut = false } = opts;
    const base = foreign ?? (exact ? sharedAlloc(literal.length) : output(kind, cut));
    const extent = exact ? literal.length : 160, offset = exact ? 0 : 16;
    put(t, base, Buffer.alloc(extent, 0xa7)); const want = observe(base, extent);
    // A buffer with no room for the NUL gets the required size and no write.
    const short = (capacity >>> 0) <= length;
    if (!nullOut && !short) literal.copy(want, offset);
    const guard = Buffer.alloc(160, 0xb3); put(t, neighbor, guard);
    const decoy = Buffer.alloc(160, 0xd3); mem.set(decoy, spacer);
    // Existing NULL-output policy returns the full length. The final zero sink
    // and its neighbors must remain unchanged, with no fabricated output view.
    const sink = Buffer.alloc(160, 0xc5); sink.fill(0, 0, 4); mem.set(sink, 0xf0);
    const before = state(), sentinel = 0x67430000 + (stats.queries & 65535);
    api(t, 'SetLastError', sentinel);
    let ret;
    try { ret = api(t, 'GetTempPath' + (wide ? 'W' : 'A'), capacity, nullOut ? 0 : base + offset); }
    catch (error) {
      eq('mapped call completes', error.message, 'completed'); t.set_eip(0); t.clear_yield();
    }
    eq('return count', ret, short ? length + 1 : length);
    eq('LastError preserved', api(t, 'GetLastError'), sentinel);
    eq('whole output and capacity policy', observe(base, extent), want);
    eq('unrelated allocation', observe(neighbor, 160), guard);
    eq('physical spacer', Buffer.from(mem.subarray(spacer, spacer + 160)), decoy);
    eq('NULL sink and guards', Buffer.from(mem.subarray(0xf0, 0xf0 + 160)), sink);
    eq('VFS selection and no directory creation', state(), before);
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
    authority(t); eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    for (const wide of [false, true]) {
      // Zero/undersized capacities are size queries; high-bit values are large.
      // Actual storage always fits the payload; all bytes after it are guards.
      const capacities = [0, 1, 15, 16, 17, 64, 0x80000000, 0xffffffff];
      for (const capacity of capacities) {
        for (const kind of ['direct', 'sparse', 'shared', 'alias']) {
          if (kind === 'alias') alias(ranges[0]);
          query(t, wide, capacity, { kind });
          if (kind === 'alias') { alias(ranges[4]); query(t, wide, capacity, { kind }); }
        }
        query(t, wide, capacity, { nullOut: true });
        if (full) for (const kind of ['cut', 'shared-cut', 'alias-cut']) {
          for (let cut = 0; cut <= (wide ? DEFAULT_W : DEFAULT_A).length; cut++) query(t, wide, capacity, { kind, cut });
        }
      }
      if (full) query(t, wide, 17, { exact: true });
    }
    if (full) {
      const provider = Object.getOwnPropertyDescriptor(vfs, 'getTempPath');
      const oldCwd = vfs.cwd; vfs.cwd = 'z:\\different\\';
      query(t, false, 17); query(t, true, 17);
      try {
        vfs.getTempPath = () => 'D:\\café€🌱\\';
        for (const oem of [false, true]) {
          api(t, oem ? 'SetFileApisToOEM' : 'SetFileApisToANSI');
          eq('file API codepage', api(t, 'AreFileApisANSI'), oem ? 0 : 1);
          for (const wide of [false, true]) for (const kind of ['direct', 'shared', 'cut', 'shared-cut', 'alias-cut']) {
            const literal = wide ? CUSTOM_W : oem ? CUSTOM_OEM : CUSTOM_A;
            for (let cut = 0; cut <= literal.length; cut++) query(t, wide, 12, { kind, cut, literal, length: 11 });
          }
        }
        vfs.getTempPath = () => '';
        for (const wide of [false, true]) query(t, wide, 1, { kind: 'shared', literal: Buffer.alloc(wide ? 2 : 1), length: 0 });
      } finally {
        api(t, 'SetFileApisToANSI'); vfs.cwd = oldCwd;
        if (provider) Object.defineProperty(vfs, 'getTempPath', provider); else delete vfs.getTempPath;
      }
      eq('provider restored', Object.getOwnPropertyDescriptor(vfs, 'getTempPath'), provider);
    }
    eq('shared extent', api(t, 'HeapSize', heap, 0, sharedOut), 160);
    eq('shared valid', api(t, 'HeapValidate', heap, 0, sharedOut), 1);
    console.log(JSON.stringify({ pid, tid: api(t, 'GetCurrentThreadId'), queries: stats.queries, failures: stats.failures }));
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
      Atomics.store(pages, ranges[3] >>> 12, original);
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', heap, 0, p), 1);
      eq('destroy heap', api(e, 'HeapDestroy', heap), 1);
      for (const p of [...ranges].reverse()) eq('release mapping', api(e, 'VirtualFree', p, 0, 0x8000), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const context of contexts) context.stopAudio?.();
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4164); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); eq('main TID', a.api(a.e, 'GetCurrentThreadId'), 1);
      a.query(a.e, false, 17, { kind: 'shared' });
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', 0x76543210);
    b = fixture(module, 4165); b.audit(b.e, true);
    eq('process LastError isolated', a.api(last, 'GetLastError'), 0x76543210);
    b.query(b.e, true, 17, { foreign: a.sharedOut });
    const want = Buffer.alloc(160, 0xa7); DEFAULT_W.copy(want, 16);
    eq('second VFS writes original authority', a.observe(a.sharedOut, 160), want);
    a.query(last, true, 17, { kind: 'shared' });
    b.close(); b = null; a.query(a.e, true, 17, { kind: 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats));
  assert.equal(stats.failures, 0, 'whole GetTempPath A/W output compatibility');
  console.log('PASS literal bytes/count/NUL/current capacity policy/all byte cuts/authority/aliases/ABI/errors/TIDs1..16/rejoin/two VFS/lifecycle');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
