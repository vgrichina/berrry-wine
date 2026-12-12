'use strict';
// Public x86 guest API compatibility; two independent in-memory VFS instances.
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
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const encode = (s, w) => Buffer.from(s + '\0', w ? 'utf16le' : 'latin1');
const stats = { queries: 0, failures: 0, failed: {}, tids: [] };
const literal = process.argv.includes('--literal');
function eq(label, actual, expected) {
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, stats.current, { actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'GetCompressedFileSizeA', 'GetCompressedFileSizeW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc',
  'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(); vfs.fileClock = () => 0;
  vfs.cwd = 'c:\\sizes'; vfs.dirs.add('c:\\sizes'); vfs.dirs.add('c:\\directory');
  const salt = pid === 4356 ? 0 : 7;
  const sizes = new Map([
    ['c:\\sizes\\résumé[1]+$.bin', 0x200000031 + salt],
    ['c:\\sizes\\max.bin', 0x1ffffffff], ['c:\\sizes\\lowmax.bin', 0xffffffff],
    ['c:\\sizes\\empty.bin', 0], ['c:\\sizes\\' + 'x'.repeat(250), 73 + salt],
    ['c:\\sizes\\\u0100.bin', 89 + salt],
  ]);
  let fetches = 0;
  for (const [name, size] of sizes) vfs.setProviderFile(name, { provider: { size,
    readRangeSync() { fetches++; throw Error('metadata materialized payload'); },
    readRange() { fetches++; throw Error('metadata materialized payload'); },
  } });
  vfs.files.set('c:\\sizes\\plain.bin', { data: Uint8Array.from([1, 7, 9, 0, 3]), attrs: 0x20 });
  const contexts = [], accesses = [], opens = [], sizeCalls = [];
  let tracking = false;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const authority = imports.host.shared_heap, open = imports.host.fs_create_file, size = imports.host.fs_file_size_result;
    imports.host.shared_heap = (...a) => {
      if (tracking && [10, 11].includes(a[0])) accesses.push({ op: a[0], at: a[1] >>> 0, width: a[2] });
      return authority(...a);
    };
    imports.host.fs_create_file = (...a) => { opens.push(a); return open(...a); };
    imports.host.fs_file_size_result = (...a) => { sizeCalls.push(a); return size(...a); };
    imports.host.fs_find_first_file = () => { throw Error('metadata query enumerated'); };
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(), allocations = [], shared = [], ranges = [];
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)), 'public PE entry');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >= 0x80000000 && g < 0x81000000 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const code = alloc(1024), stackArea = alloc(1024), direct = alloc(2048), output = alloc(64);
  function api(t, name, args = [], opts = {}) {
    const cursor = t.guest_span_cursor_bytes(), stack = stackArea + 256;
    const body = []; for (const a of [...args].reverse()) body.push(0x68, ...word(a));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const program = Buffer.alloc(512, 0xcc); Buffer.from(body).copy(program);
    if (opts.codeInput) opts.codeInput.copy(program, 128);
    put(t, code, program); t.invalidate_code_range(code, program.length);
    const expected = Buffer.alloc(1024, 0x6d); expected.writeUInt32LE(0, 256);
    if (opts.stackInput) opts.stackInput.copy(expected, 512);
    put(t, stackArea, expected);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(code); let value;
    try {
      for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128);
      assert.equal(t.get_eip(), 0, 'bounded x86 return'); assert.equal(t.get_yield_reason(), 0);
      value = t.get_eax() >>> 0;
    } catch (error) {
      if (!process.argv.includes('--collect-red')) throw error;
      eq('public API exception', error.code || error.message, 'none'); value = 0xdeadbeef;
    }
    eq('stdcall', t.get_esp() >>> 0, stack + 4);
    eq('stack guard', bytes(stackArea, expected.length), expected); eq('code guard', bytes(code, program.length), program);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cursor', t.guest_span_cursor_bytes(), cursor); eq('span overflow', t.guest_span_overflow_count(), 0);
    return value;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  function share(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >= 0x80000000 && p < 0x81000000); shared.push(p); return p; }
  const large = share(8192), next = share(8192); assert.equal(next, large + 8192);
  const tiny = share(1), tinyNext = share(1); assert.equal(tinyNext, tiny + 8, 'independent rounded extents');
  assert.equal(share(32), tiny + 16, 'live storage for trailing output guards');
  const base = 0x30000000, spacer = base + 0x800000, following = base + 65536, alias = base + 0x200000, replacement = base + 0x400000;
  for (const p of [base, spacer, following, alias, replacement]) {
    assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
  }
  assert.notEqual(e.guest_to_wasm(following), e.guest_to_wasm(base) + 65536, 'nonaffine backing');
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const original = Atomics.load(pages, alias >>> 12);
  const remap = other => Atomics.store(pages, alias >>> 12, Atomics.load(pages, (other ? replacement : base) >>> 12));
  remap(false);
  function query(t, wide, text, size, error, opts = {}) {
    const { kind = 'direct', highKind = 'direct', cut = 1 } = opts;
    stats.current = { pid, wide, text, kind, highKind, cut };
    const input = opts.raw || encode(text, wide);
    let p = kind === 'shared' ? large + 64 : kind === 'shared-cut' ? next - cut :
      kind === 'cut' ? following - cut : kind === 'sparse' ? base + 64 : kind === 'alias' ? alias + 64 : direct + 16;
    const apiOptions = {};
    if (kind === 'stack') { p = stackArea + 512; apiOptions.stackInput = input; }
    if (kind === 'code') { p = code + 128; apiOptions.codeInput = input; }
    if (opts.address !== undefined) p = opts.address;
    const guard = Buffer.alloc(input.length + 32, 0xa7); input.copy(guard, 16);
    if (!opts.invalid && !['stack', 'code'].includes(kind)) {
      if (opts.address !== undefined) put(t, p, input); else put(t, p - 16, guard);
    }
    const high = opts.high !== undefined ? opts.high : highKind === 'shared' ? large + 2000 :
      highKind === 'shared-cut' ? next - 3 : highKind === 'tiny' ? tiny + 7 : highKind === 'cut' ? following - 3 : output + 16;
    const highGuard = Buffer.alloc(20, 0x59), highStart = high - 8;
    if (high && !opts.badHigh) put(t, highStart, highGuard);
    const spacerWA = e.guest_to_wasm(spacer); mem.fill(0xd3, spacerWA, spacerWA + 128);
    api(t, 'SetLastError', [0x87654321]); const sink = Buffer.from(mem.subarray(0xf0, 0x110));
    opens.length = sizeCalls.length = accesses.length = 0; tracking = true;
    let low;
    try { low = api(t, 'GetCompressedFileSize' + (wide ? 'W' : 'A'), [p, high], apiOptions); }
    finally { tracking = false; }
    eq('low DWORD', low, error ? 0xffffffff : size >>> 0);
    eq('LastError', api(t, 'GetLastError'), error || ((size >>> 0) === 0xffffffff ? 0 : 0x87654321));
    eq('open count', opens.length, opts.noOpen ? 0 : 1);
    if (opens.length) {
      eq('metadata access', opens[0][1], 0); eq('OPEN_EXISTING', opens[0][2], 3); eq('provider encoding', opens[0][4], Number(wide));
    }
    if (!error) eq('size bridge count', sizeCalls.length, 1);
    if (high && !opts.badHigh) {
      const expected = Buffer.from(highGuard); if (!error) expected.writeUInt32LE(Math.floor(size / 0x100000000), 8);
      eq('high DWORD and guards', bytes(highStart, 20), expected);
    }
    if (!opts.invalid && opts.address === undefined && !['stack', 'code'].includes(kind)) eq('input and guards', bytes(p - 16, guard.length), guard);
    if (!opts.invalid && opts.address !== undefined) eq('explicit input preserved', bytes(p, input.length), input);
    eq('spacer guard', Buffer.from(mem.subarray(spacerWA, spacerWA + 128)), Buffer.alloc(128, 0xd3));
    eq('sink guard', Buffer.from(mem.subarray(0xf0, 0x110)), sink);
    eq('temporary handles closed', [...vfs.handles.values()].filter(h => !h.closed).length, 0);
    eq('no payload fetch', fetches, 0);
    if (p >= 0x80000000 && p < 0x81000000) {
      const reads = accesses.filter(a => a.op === 10 && !(high >= 0x80000000 && high < 0x81000000 && a.at >= high && a.at + a.width <= high + 4));
      const end = p + (opts.readBytes || input.length);
      eq('bounded authority reads', reads.every(a => a.at >= p && a.at + a.width <= end), true);
      if (!error) eq('entire terminated input read', Array.from({ length: opts.readBytes || input.length }, (_, i) => p + i).every(g => reads.some(a => a.at <= g && g < a.at + a.width)), true);
    }
    stats.queries++;
  }
  const name = 'c:\\sizes\\résumé[1]+$.bin', size = sizes.get(name);
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(large), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, large + 400, 4, 0x59d32a71, 0);
    eq('authority rejoin read', t.guest_read32(large + 400) >>> 0, 0x59d32a71);
    t.guest_write32(large + 404, 0x8e46b025); eq('authority rejoin write', systemOperation(10, large + 404, 4, 0, 0).value >>> 0, 0x8e46b025);
    for (const wide of [false, true]) {
      for (const kind of (literal ? ['direct'] : ['direct', 'shared', 'cut', 'shared-cut', 'alias'])) query(t, wide, name, size, 0, { kind });
      for (const highKind of (literal ? ['direct'] : ['direct', 'shared', 'cut', 'shared-cut', 'tiny'])) query(t, wide, 'max.bin', 0x1ffffffff, 0, { highKind });
      query(t, wide, name, size, 0, { high: 0 });
      if (!full) continue;
      for (const kind of (literal ? ['direct'] : ['direct', 'shared', 'cut', 'shared-cut', 'stack', 'code'])) {
        for (const row of [['plain.bin', 5, 0], ['empty.bin', 0, 0], ['lowmax.bin', 0xffffffff, 0], ['missing', 0, 2],
          ['c:\\directory', 0, 2], ['', 0, 2], ['bad*', 0, 123], ['bad?', 0, 123]])
          query(t, wide, ...row, { kind, noOpen: row[2] === 123 || row[0] === '' });
      }
      query(t, wide, 'c:\\sizes\\' + 'x'.repeat(250), 73 + salt, 0);
      query(t, wide, 'x'.repeat(260), 0, 206, { raw: Buffer.alloc(260 * (wide ? 2 : 1), 0x61), noOpen: true });
      query(t, wide, '', 0, 87, { address: 0, invalid: true, noOpen: true });
      query(t, wide, '', 0, 87, { address: 0x4f000000, invalid: true, noOpen: true });
      query(t, wide, '', 0, 87, { address: 0xfffffffe, invalid: true, noOpen: true });
      for (const high of [0x4f000000, 0xfffffffe]) query(t, wide, name, 0, 87, { high, badHigh: true, noOpen: true });
      if (literal) continue;
      // The final mapped byte is readable; the next byte is absent. A wide
      // NUL still needs both bytes, whereas ANSI NUL ends the scan here.
      query(t, wide, '', 0, wide ? 87 : 2, { address: following + 65535,
        raw: Buffer.from([0]), noOpen: true });
      query(t, wide, '', 0, 87, { address: following + 65535,
        raw: Buffer.from([0x78]), noOpen: true });
      for (const kind of ['cut', 'shared-cut']) for (const cut of [1, 2, 3]) query(t, wide, name, size, 0, { kind, cut });
      for (const boundary of [next, following]) for (const cut of [1, 2, 3]) query(t, wide, name, size, 0, { high: boundary - cut });
      query(t, wide, name, size, 0, { kind: 'shared', highKind: 'tiny' });
      for (const delta of [5, 7]) query(t, wide, 'max.bin', 0x1ffffffff, 0, { address: tiny + delta });
      // The NUL itself ends the allocation; the next byte is not readable.
      query(t, wide, '', 0, 2, { address: tiny + 16 - (wide ? 2 : 1), noOpen: true });
      // No NUL within the limit must stop at exactly 260 TCHARs.
      query(t, wide, '', 0, 206, { kind: 'shared', raw: Buffer.alloc(260 * (wide ? 2 : 1), 0x61), noOpen: true });
      query(t, wide, 'max.bin\0bad*', 0x1ffffffff, 0, { kind: 'shared', readBytes: 8 * (wide ? 2 : 1) });
      if (wide) query(t, wide, 'c:\\sizes\\\u0100.bin', 89 + salt, 0, { kind: 'shared-cut' });
      // Alias refresh proves each API observes the current page publication.
      remap(true); query(t, wide, 'empty.bin', 0, 0, { kind: 'alias' });
      remap(false); query(t, wide, name, size, 0, { kind: 'alias' });
    }
    if (full) {
      const real = vfs.getFileSize;
      vfs.getFileSize = () => NaN;
      try {
        for (const wide of [false, true]) {
          query(t, wide, name, 0, 87);
          if (!literal) query(t, wide, name, 0, 87, { kind: 'shared', highKind: 'tiny' });
        }
      } finally { vfs.getFileSize = real; }
      eq('rounded allocation requested size', api(t, 'HeapSize', [heap, 0, tiny]), 1);
      eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, large]), 1);
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, init, query, hash: () => sha(mem),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    retained() {
      if (!e.compressed_test_span_in) return;
      put(e, large + 4000, Buffer.alloc(80, 0x5b));
      const a = e.compressed_test_span_in(large + 4000, 17), b = e.compressed_test_span_in(large + 4003, 29);
      eq('retained span bytes', e.guest_span_cursor_bytes(), 46);
      query(e, false, name, size, 0, { kind: 'shared' }); query(e, true, 'missing', 0, 2, { kind: 'shared-cut' });
      eq('retained span A', Buffer.from(mem.subarray(a, a + 17)), Buffer.alloc(17, 0x5b));
      eq('retained span B', Buffer.from(mem.subarray(b, b + 29)), Buffer.alloc(29, 0x5b));
      e.compressed_test_span_release(b, 29); e.compressed_test_span_release(a, 17);
      eq('LIFO released', e.guest_span_cursor_bytes(), 0);
    },
    close() {
      Atomics.store(pages, alias >>> 12, original);
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('free sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const c of contexts) c.stopAudio?.();
      eq('no open VFS handles', [...vfs.handles.values()].filter(h => !h.closed).length, 0);
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'), module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4356); let b;
  try {
    let last;
    for (let tid = 1; tid <= (process.argv.includes('--quick') ? 1 : 16); tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      if (tid !== 1) {
        a.query(a.e, false, 'max.bin', 0x1ffffffff, 0, { kind: literal ? 'direct' : 'shared' });
        eq('LastError thread isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
      }
    }
    a.init(last, stats.tids.at(-1)); a.audit(last, false); a.retained(); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4357); const before = a.hash(); b.audit(b.e, true);
    eq('other entire process memory', a.hash(), before); eq('other LastError', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null;
    a.query(last, true, 'c:\\sizes\\résumé[1]+$.bin', 0x200000031, 0, { kind: literal ? 'direct' : 'shared' });
  } finally { b?.close(); a.close(); }
  const identity = process.argv.find(s => s.startsWith('--identity='));
  if (identity) fs.writeFileSync(identity.slice(11), JSON.stringify(Object.keys(require.cache).sort().map(p => ({ path: p, sha256: sha(fs.readFileSync(p)) })), null, 2));
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'whole compressed file size mapping');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
