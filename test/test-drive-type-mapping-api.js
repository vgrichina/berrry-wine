'use strict';
// Authored public x86 Win98 guest API calls; only in-memory VFS media.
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
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, stats.current, { actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const encode = (s, wide) => Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1');
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'GetDriveTypeA', 'GetDriveTypeW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc',
  'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(); vfs.fileClock = () => 0;
  const drive = pid === 4340 ? 'q' : 'r';
  vfs.cwd = drive + ':\\cwd';
  vfs.dirs.add(drive + ':\\'); vfs.dirs.add(drive + ':\\cwd');
  vfs.driveTypes = new Map([[drive, 5], ['c', 2], ['d', 3], ['s', 3], ['z', 6]]);
  vfs.volumeLabels = new Map([[drive, 'AUTHORED CD'], ['s', 'FAT']]);
  const contexts = [], providers = [], reads = []; let reading = false;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const provider = imports.host.fs_drive_type, authority = imports.host.shared_heap;
    imports.host.fs_drive_type = (...args) => {
      const result = provider(...args); providers.push({ args, result }); return result;
    };
    imports.host.shared_heap = (...args) => {
      if (reading && args[0] === 10) reads.push({ at: args[1] >>> 0, width: args[2] });
      return authority(...args);
    };
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
  }
  const e = instance(), allocations = [], shared = [], ranges = [];
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)), 'public PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >= 0x80000000 && g < 0x81000000 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(256), stackArea = alloc(512), direct = alloc(2048);
  function api(t, name, args = [], options = {}) {
    const cursor = t.guest_span_cursor_bytes(), stackBase = options.stackBase || stackArea;
    const codeAt = options.codeAt || pc, stack = stackBase + 256, body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code);
    if (options.codeRoot) options.codeRoot.copy(code, 64);
    put(t, codeAt, code); t.invalidate_code_range(codeAt, 128);
    const expected = Buffer.alloc(512, 0x6d); expected.writeUInt32LE(0, 256);
    if (options.stackRoot) options.stackRoot.copy(expected, 320);
    put(t, stackBase, expected);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE(codeAt + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(codeAt); let value;
    try {
      for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128);
      assert.equal(t.get_eip(), 0, 'bounded public x86 return'); assert.equal(t.get_yield_reason(), 0);
      value = t.get_eax() >>> 0;
    } catch (error) {
      if (!process.argv.includes('--collect-red')) throw error;
      eq('public API exception', error.code || error.message, 'none'); value = 0xdeadbeef;
    }
    eq('stdcall', t.get_esp() >>> 0, stack + 4); eq('whole stack', observe(stackBase, 512), expected);
    eq('code guard', observe(codeAt, 128), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cursor', t.guest_span_cursor_bytes(), cursor); eq('span overflow', t.guest_span_overflow_count(), 0);
    return value;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  function sharedAlloc(n) {
    const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >= 0x80000000 && p < 0x81000000); shared.push(p); return p;
  }
  const large = sharedAlloc(8192), next = sharedAlloc(8192); assert.equal(next, large + 8192);
  const tiny = sharedAlloc(1), tinyNext = sharedAlloc(1); assert.equal(tinyNext, tiny + 8, 'rounded authority extents');
  const base = 0x30000000, spacer = base + 0x800000, following = base + 65536, alias = base + 0x200000, replacement = base + 0x400000;
  for (const p of [base, spacer, following, alias, replacement]) {
    assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
  }
  assert.notEqual(e.guest_to_wasm(following), e.guest_to_wasm(base) + 65536, 'nonaffine backing');
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const original = Atomics.load(pages, alias >>> 12);
  const remap = other => Atomics.store(pages, alias >>> 12, Atomics.load(pages, (other ? replacement : base) >>> 12));
  remap(false);
  const state = () => JSON.stringify([vfs.cwd, [...vfs.driveTypes], [...vfs.volumeLabels], [...vfs.dirs], [...vfs.files], [...vfs.handles]]);
  function query(t, wide, text, expected, provider, opts = {}) {
    const { kind = 'direct', cut = 1, nullRoot = false } = opts;
    stats.current = { pid, wide, text, kind, cut, nullRoot };
    const bytes = encode(text, wide);
    let root = kind === 'shared' ? large + 64 : kind === 'shared-cut' ? large + 8192 - cut :
      kind === 'cut' ? following - cut : kind === 'sparse' ? base + 64 : kind === 'alias' ? alias + 64 : direct + 16;
    if (opts.rootAddress) root = opts.rootAddress;
    const apiOptions = {};
    if (kind === 'stack') { root = stackArea + 320; apiOptions.stackRoot = bytes; }
    if (kind === 'code') { root = pc + 64; apiOptions.codeRoot = bytes; }
    if (kind === 'split-stack-code') { apiOptions.stackBase = following - 260; apiOptions.codeAt = base + 4096 - 7; }
    const guard = Buffer.alloc(bytes.length + 32, 0xa7); bytes.copy(guard, 16);
    if (opts.invalid) { /* Existing unmapped-pointer sentinel behavior. */ }
    else if (opts.rootAddress) put(t, root, bytes);
    else if (!['stack', 'code'].includes(kind)) put(t, root - 16, guard);
    const spacerWA = e.guest_to_wasm(spacer); mem.fill(0xd3, spacerWA, spacerWA + 128);
    api(t, 'SetLastError', [0x87654321]); const before = state(), sink = Buffer.from(mem.subarray(0xf0, 0x110));
    providers.length = 0; reads.length = 0; reading = true;
    let value;
    try { value = api(t, 'GetDriveType' + (wide ? 'W' : 'A'), [nullRoot ? 0 : root], apiOptions); }
    finally { reading = false; }
    eq('drive type', value, expected); eq('one real provider call', providers.length, 1);
    eq('real provider result', providers[0]?.result, provider); eq('provider encoding', providers[0]?.args[1], Number(wide));
    if (nullRoot) eq('NULL provider pointer', providers[0]?.args[0], 0);
    eq('LastError unchanged', api(t, 'GetLastError'), 0x87654321);
    if (!opts.rootAddress && !opts.invalid && !['stack', 'code'].includes(kind)) eq('root and guards', observe(root - 16, guard.length), guard);
    eq('spacer guard', Buffer.from(mem.subarray(spacerWA, spacerWA + 128)), Buffer.alloc(128, 0xd3));
    eq('sink guard', Buffer.from(mem.subarray(0xf0, 0x110)), sink); eq('VFS unchanged', state(), before);
    if (root >= 0x80000000 && root < 0x81000000 && !nullRoot) {
      // Providers read at most sixteen TCHARs through their first NUL. The
      // fallback may additionally inspect the first two TCHARs, even for empty.
      const n = Math.min(16, text.indexOf('\0') < 0 ? text.length + 1 : text.indexOf('\0') + 1);
      const end = root + Math.max(n, provider ? 0 : 2) * (wide ? 2 : 1);
      eq('authority reads bounded', reads.every(r => r.at >= root && r.at + r.width <= end), true);
      const covered = new Set(reads.flatMap(r => Array.from({ length: r.width }, (_, i) => r.at + i)));
      eq('whole provider prefix read', Array.from({ length: n * (wide ? 2 : 1) }, (_, i) => root + i).every(p => covered.has(p)), true);
    }
    stats.queries++;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(large), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, large + 400, 4, 0x59d32a71, 0);
    eq('authority rejoin read', t.guest_read32(large + 400) >>> 0, 0x59d32a71);
    t.guest_write32(large + 404, 0x8e46b025);
    eq('authority rejoin write', systemOperation(10, large + 404, 4, 0, 0).value >>> 0, 0x8e46b025);
    const literal = process.argv.includes('--literal');
    const kinds = literal ? ['direct'] : ['direct', 'shared', 'sparse', 'cut', 'shared-cut', 'alias'];
    for (const wide of [false, true]) for (const kind of kinds) {
      // Literal compatibility expectations, independent of production parsing.
      for (const row of [[drive + ':\\', 5, 5], ['S:\\', 3, 3], ['C:\\', 2, 2], ['D:\\', 3, 3]]) query(t, wide, ...row, { kind });
      if (!full) continue;
      for (const row of [['', 5, 5], ['relative', 5, 5], ['\\', 5, 5], [':\\', 5, 5], ['1:\\', 5, 5],
        [drive.toUpperCase() + ':folder', 5, 5], ['C', 5, 5], ['Z:\\', 6, 6], ['X:\\', 1, 0],
        ['S:\\bad*', 3, 3], ['Z:\\\0C:\\', 6, 6], ['abcdefghijklmnopS:\\', 5, 5],
        ['S:\\' + 'a'.repeat(300), 3, 3]]) query(t, wide, ...row, { kind });
      query(t, wide, '', 5, 5, { kind, nullRoot: true });
      if (wide) query(t, wide, '\u0100:\\', 5, 5, { kind });
    }
    // Removing mounts distinguishes fallback from provider results. No path
    // validation or stricter Windows root policy is introduced by this test.
    const mounted = vfs.driveTypes; vfs.driveTypes = new Map();
    if (full) for (const wide of [false, true]) for (const rootAddress of [0x4f000000, 0xfffffffe])
      query(t, wide, '', 1, 0, { rootAddress, invalid: true });
    for (const wide of [false, true]) for (const kind of kinds) {
      for (const row of [['C:\\', 3, 0], ['d:help', 5, 0], ['X:\\', 1, 0]]) query(t, wide, ...row, { kind });
      if (full) for (const row of [['', 1, 0], ['C', 1, 0], ['c:', 3, 0], ['D:/bad*', 5, 0], ['relative', 1, 0], [':\\', 1, 0]]) query(t, wide, ...row, { kind });
      if (full && wide) {
        query(t, wide, '\u0143:\\', 3, 0, { kind }); // existing low-byte mask
        query(t, wide, 'C\u013a\\', 1, 0, { kind }); // full WCHAR colon check
      }
      if (full) query(t, wide, '', 3, 0, { kind, nullRoot: true });
    }
    if (full && !literal) for (const wide of [false, true]) {
      for (const kind of ['cut', 'shared-cut']) for (const cut of [1, 2, 3, 5, 7]) query(t, wide, 'D:\\', 5, 0, { kind, cut });
      for (const kind of ['stack', 'code', 'split-stack-code']) query(t, wide, 'C:\\', 3, 0, { kind });
      // A WCHAR straddling independently owned rounded allocations must be
      // assembled as two valid byte reads, not one authority width-two read.
      for (const delta of [5, 7]) {
        put(t, tiny, Buffer.alloc(16, 0x69)); put(t, tiny + delta, encode('D:\\', wide));
        const saved = observe(tiny, 16); query(t, wide, 'D:\\', 5, 0, { rootAddress: tiny + delta });
        eq('tiny extents guard', observe(tiny, 16), saved);
      }
    }
    vfs.driveTypes = mounted;
    if (full) for (const wide of [false, true]) {
      query(t, wide, '', 5, 5, { rootAddress: 0x4f000000, invalid: true });
      vfs.driveTypes.set('c', 1); query(t, wide, 'C:\\', 1, 1); vfs.driveTypes.set('c', 2);
    }
    if (full && !literal) for (const wide of [false, true]) {
      for (const text of ['S:\\', '']) {
        const data = encode(text, wide), root = tiny + 16 - data.length;
        put(t, tiny, Buffer.alloc(16, 0x69)); put(t, root, data);
        const saved = observe(tiny, 16);
        query(t, wide, text, text ? 3 : 5, text ? 3 : 5, { rootAddress: root });
        eq('minimal terminated extent guard', observe(tiny, 16), saved);
      }
      for (const kind of ['cut', 'shared-cut']) for (const cut of [1, 2, 3, 5, 7]) query(t, wide, drive + ':\\', 5, 5, { kind, cut });
      remap(true); query(t, wide, 'S:\\', 3, 3, { kind: 'alias' });
      remap(false); query(t, wide, 'Z:\\', 6, 6, { kind: 'alias' });
    }
    const cwd = vfs.cwd; vfs.cwd = 'X:\\missing';
    for (const wide of [false, true]) { query(t, wide, '', 3, 0, { nullRoot: true }); query(t, wide, '', 1, 0); }
    vfs.cwd = cwd;
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, large]), 1);
    eq('shared requested size', api(t, 'HeapSize', [heap, 0, tiny]), 1);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, query, init, hash: () => sha(mem),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    retained() {
      if (!e.drive_test_span_in) return;
      const p = large + 8192 - 7; put(e, p, Buffer.alloc(80, 0x5b));
      const a = e.drive_test_span_in(p, 17), b = e.drive_test_span_in(p + 3, 29);
      eq('retained span bytes', e.guest_span_cursor_bytes(), 46);
      query(e, false, drive + ':\\', 5, 5, { kind: 'shared' });
      const mounts = vfs.driveTypes; vfs.driveTypes = new Map();
      query(e, true, 'D:\\', 5, 0, { kind: 'shared-cut' }); vfs.driveTypes = mounts;
      eq('retained first span', Buffer.from(mem.subarray(a, a + 17)), Buffer.alloc(17, 0x5b));
      eq('retained second span', Buffer.from(mem.subarray(b, b + 29)), Buffer.alloc(29, 0x5b));
      e.drive_test_span_release(b, 29); e.drive_test_span_release(a, 17); eq('retained LIFO released', e.guest_span_cursor_bytes(), 0);
    },
    close() {
      Atomics.store(pages, alias >>> 12, original);
      for (const p of shared.reverse()) eq('free authority allocation', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy authority heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release sparse allocation', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const c of contexts) c.stopAudio?.(); eq('no VFS handles', vfs.handles.size, 0);
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'), module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4340); let b;
  try {
    let last;
    for (let tid = 1; tid <= (process.argv.includes('--quick') ? 1 : 16); tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, false, 'S:\\', 3, 3, { kind: process.argv.includes('--literal') ? 'direct' : 'shared' });
      if (tid !== 1) eq('LastError thread isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, stats.tids.at(-1)); a.audit(last, false); a.retained(); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4341); const before = a.hash(); b.audit(b.e, true);
    eq('other entire process memory', a.hash(), before); eq('other process LastError', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null; a.query(last, true, 'S:\\', 3, 3, { kind: process.argv.includes('--literal') ? 'direct' : 'shared' });
  } finally { b?.close(); a.close(); }
  const identity = process.argv.find(s => s.startsWith('--identity='));
  if (identity) fs.writeFileSync(identity.slice(11), JSON.stringify(Object.keys(require.cache).sort().map(p => ({ path: p, sha256: sha(fs.readFileSync(p)) })), null, 2));
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'whole GetDriveType A/W mapping compatibility');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
