'use strict';
// Emulator compatibility: public compiled x86, authored in-memory metadata only.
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
const stats = { queries: 0, failures: 0, failed: {}, exceptions: 0, invalid: [], tids: [] };
const literal = process.argv.includes('--literal');
function eq(label, actual, expected) {
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, stats.current, { actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'CreateFileA', 'CloseHandle', 'DuplicateHandle', 'GetFileSize', 'GetFileSizeEx',
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
// Independent 64-bit literals, including carry, sign bits and safe-integer end.
const rows = [
  [0, '0000000000000000'], [0x100000000, '0000000001000000'],
  [0x80000000, '0000008000000000'], [0xffffffff, 'ffffffff00000000'],
  [0x123456789ab, 'ab89674523010000'], [0x1ffffffff, 'ffffffff01000000'],
  [0x1fffffffffffff, 'ffffffffffff1f00'],
];
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(); vfs.fileClock = () => 0;
  let fetches = 0;
  const localRows = rows.map(r => [...r]);
  if (pid === 4457) localRows[4] = [0x124456789ac, 'ac89674524010000'];
  localRows.forEach(([size], i) => vfs.setProviderFile('c:\\size' + i, { provider: { size,
    readRangeSync() { fetches++; throw Error('payload fetch'); }, readRange() { fetches++; throw Error('payload fetch'); },
  } }));
  vfs.files.set('c:\\ordinary', { data: Uint8Array.from([0x19, 0x72, 0xa3]), attrs: 0x20 });
  // Existing known-size field; invalid metadata is rejected before output.
  for (const [i, size] of [NaN, -1, 1.5, 0x20000000000000].entries())
    vfs.files.set('c:\\invalid' + i, { _size: size, data: Uint8Array.from([0x63]), attrs: 0x20 });
  const contexts = [], allocations = [], shares = [], handles = [], ranges = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
  }
  const e = instance(); mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length));
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8((p + i) >>> 0, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >>> 24 === 0x80 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const code = alloc(512), stackArea = alloc(1024), direct = alloc(128), name = alloc(64);
  function api(t, apiName, args = [], opts = {}) {
    const body = []; for (const a of [...args].reverse()) body.push(0x68, ...word(a));
    body.push(0xff, 0x15, ...word(pe.iat.get(apiName)), 0xc3);
    const program = Buffer.alloc(512, 0xcc); Buffer.from(body).copy(program); put(t, code, program); t.invalidate_code_range(code, 512);
    const expected = Buffer.alloc(1024, 0x6d), stack = stackArea + 256; expected.writeUInt32LE(0, 256); put(t, stackArea, expected);
    args.forEach((a, i) => expected.writeUInt32LE(a >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(code); let error;
    try { for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128); }
    catch (err) { error = err.code || err.message; }
    const value = t.get_eax() >>> 0;
    if (opts.throws) { eq('expected authority rejection', error, 'ESHAREDHEAP_ACCESS'); return { value, error }; }
    if (error) {
      stats.exceptions++; eq('public API exception', error, undefined);
      if (!process.argv.includes('--collect-red')) throw Error(error);
      return { value, error };
    }
    assert.equal(t.get_eip(), 0, 'bounded guest return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stack + 4);
    if (opts.output) opts.output.copy(expected, 512);
    if (opts.codeOutput) opts.codeOutput.copy(program, 128);
    eq('whole stack', bytes(stackArea, 1024), expected); eq('code guard', bytes(code, 512), program);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cursor', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return value;
  }
  function open(text, access = 0) {
    put(e, name, Buffer.from(text + '\0')); const h = api(e, 'CreateFileA', [name, access, 0, 0, 3, 0x80, 0]);
    assert(h && h !== 0xffffffff); handles.push(h); return h;
  }
  const sizes = localRows.map((r, i) => open('c:\\size' + i, i === 1 ? 0x40000000 : 0));
  const ordinary = open('c:\\ordinary', 0x80000000), bad = [0, 1, 2, 3].map(i => open('c:\\invalid' + i));
  const translated = open('c:\\ordinary');
  const translatedBytes = Uint8Array.from([0x19, 0x72, 0xa3, 0x41, 0x62]);
  vfs.getOpenFile(translated).readData = translatedBytes;
  const closed = open('c:\\ordinary'); assert.equal(api(e, 'CloseHandle', [closed]), 1); handles.pop();
  assert.equal(api(e, 'DuplicateHandle', [0xffffffff, sizes[4], 0xffffffff, direct, 0, 0, 2]), 1);
  const duplicate = e.guest_read32(direct) >>> 0; handles.push(duplicate);
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  function share(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >>> 24 === 0x80); shares.push(p); return p; }
  const large = share(8192), next = share(8192); assert.equal(next, large + 8192);
  const tiny = share(1), tinyNext = share(1); assert.equal(tinyNext, tiny + 8); share(64);
  const hole = share(8), freed = share(8); assert.equal(freed, hole + 8); share(32);
  // The hole is opened only during invalid-pointer checks, then filled again.
  const base = 0x30000000, spacer = 0x30800000, following = base + 65536, alias = 0x30200000, replacement = 0x30400000;
  for (const p of [base, spacer, following, alias, replacement]) { assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p); }
  const spacerWA = e.guest_to_wasm(spacer) >>> 0;
  assert.notEqual(e.guest_to_wasm(following), e.guest_to_wasm(base) + 65536);
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4), original = Atomics.load(pages, alias >>> 12);
  const remap = p => Atomics.store(pages, alias >>> 12, Atomics.load(pages, p >>> 12)); remap(base);
  function query(t, ex, p, handle, hex, error = 0, opts = {}) {
    stats.current = { pid, ex, p: p >>> 0, handle, hex, error }; const width = ex ? 8 : 4;
    const before = Buffer.from(Array.from({ length: 32 }, (_, i) => (0x53 + i * 17) & 255));
    put(t, p - 12, before); const inactive = p === direct + 16 ? large + 512 : direct + 16;
    put(t, inactive, Buffer.alloc(32, 0xb9)); mem.fill(0xd3, spacerWA, spacerWA + 64);
    const metadata = [...vfs.handles.values()].map(h => [h.position, h.closed]);
    const entries = [...vfs.files].map(([path, entry]) => ({ path, entry, size: entry._size, offset: entry._offset, provider: entry._provider }));
    api(t, 'SetLastError', [0x87654321]);
    const wanted = Buffer.from(hex, 'hex'), expected = Buffer.from(before);
    if (!error && !opts.null) (ex ? wanted : wanted.subarray(4)).copy(expected, 12);
    const dest = opts.null ? 0 : p;
    const output = opts.stack ? (ex ? wanted : wanted.subarray(4)) : undefined;
    const result = api(t, ex ? 'GetFileSizeEx' : 'GetFileSize', [handle, dest], { output, codeOutput: opts.code ? (ex ? wanted : wanted.subarray(4)) : undefined });
    if (!result?.error) {
      eq('EAX', result, ex ? Number(!error) : error ? 0xffffffff : wanted.readUInt32LE());
      eq('LastError', api(t, 'GetLastError'), error || (ex ? 0x87654321 : 0));
      if (!opts.stack && !opts.code) eq('exact output with guards', bytes(p - 12, 32), expected);
    }
    eq('inactive output', bytes(inactive, 32), Buffer.alloc(32, 0xb9));
    eq('physical spacer', Buffer.from(mem.subarray(spacerWA, spacerWA + 64)), Buffer.alloc(64, 0xd3));
    eq('no payload fetch', fetches, 0); eq('cursor/lifetime guards', JSON.stringify([...vfs.handles.values()].map(h => [h.position, h.closed])), JSON.stringify(metadata));
    eq('metadata entry count', vfs.files.size, entries.length);
    for (const old of entries) {
      eq('entry identity', vfs.files.get(old.path), old.entry); eq('metadata size', Object.is(old.entry._size, old.size), true);
      eq('metadata offset', old.entry._offset, old.offset); eq('metadata provider', old.entry._provider, old.provider);
    }
    eq('translated read cache identity', vfs.getOpenFile(translated).readData, translatedBytes);
    eq('translated read cache bytes', Buffer.from(translatedBytes), Buffer.from([0x19, 0x72, 0xa3, 0x41, 0x62]));
    eq('ordinary payload', Buffer.from(vfs.files.get('c:\\ordinary').data), Buffer.from([0x19, 0x72, 0xa3]));
    stats.queries++;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(large), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, large + 600, 4, 0x59d32a71, 0); eq('authority read', t.guest_read32(large + 600) >>> 0, 0x59d32a71);
    t.guest_write32(large + 604, 0x8e46b025); eq('authority write', systemOperation(10, large + 604, 4, 0, 0).value >>> 0, 0x8e46b025);
    for (const ex of [false, true]) {
      const places = literal ? [direct + 16] : [direct + 16, large + 64, tiny + 5, alias + 64, ...[1, 2, 3, 4, 5, 6, 7].flatMap(c => [next - c, following - c])];
      for (const p of places) query(t, ex, p, sizes[4], localRows[4][1]);
      if (!full) continue;
      for (const [i, [, hex]] of localRows.entries()) for (const p of literal ? [direct + 16] : [direct + 16, next - 3]) query(t, ex, p, sizes[i], hex);
      query(t, ex, direct + 16, translated, '0500000000000000');
      query(t, ex, direct + 16, ordinary, '0300000000000000'); query(t, ex, direct + 16, duplicate, localRows[4][1]);
      for (const h of [closed, 0, 0xffffffff, 0x6bad, ...bad]) for (const p of literal ? [direct + 16] : [direct + 16, next - 3]) query(t, ex, p, h, localRows[4][1], bad.includes(h) ? 87 : 6);
      query(t, ex, direct + 16, sizes[4], localRows[4][1], ex ? 998 : 0, { null: true });
      query(t, ex, direct + 16, closed, localRows[4][1], ex ? 998 : 6, { null: true });
      query(t, ex, stackArea + 512, sizes[4], localRows[4][1], 0, { stack: true });
      query(t, ex, code + 128, sizes[4], localRows[4][1], 0, { code: true });
      remap(replacement); query(t, ex, alias + 64, ordinary, '0300000000000000'); remap(base); query(t, ex, alias + 64, sizes[4], localRows[4][1]);
    }
    eq('rounded allocation requested size', api(t, 'HeapSize', [heap, 0, tiny]), 1);
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, large]), 1);
  }
  function invalid(t) {
    // Pin inherited atomic DWORD rejection, high-before-low partial writes,
    // and provider-before-output errors. No new invalid pointer policy.
    assert.equal(api(e, 'HeapFree', [heap, 0, freed]), 1); shares.splice(shares.indexOf(freed), 1);
    for (const [ex, p] of [[false, hole + 6], [true, hole + 2], [true, hole + 14]]) {
      put(t, hole - 8, Buffer.alloc(16, 0x5b)); put(t, hole + 16, Buffer.alloc(24, 0x5b)); api(t, 'SetLastError', [0x76543210]);
      const r = api(t, ex ? 'GetFileSizeEx' : 'GetFileSize', [sizes[4], p], { throws: true });
      const after = bytes(hole - 8, 16), expected = Buffer.alloc(16, 0x5b);
      const tail = Buffer.alloc(24, 0x5b);
      if (ex && p === hole + 14) Buffer.from(pid === 4457 ? '24010000' : '23010000', 'hex').copy(tail, 2);
      eq('high before invalid low', bytes(hole + 16, 24), tail);
      eq('invalid DWORD partial ordering', after, expected); eq('EAX before rejected store', r.value, pid === 4457 ? 0x456789ac : 0x456789ab);
      eq('throw preserves LastError', api(t, 'GetLastError'), 0x76543210);
      stats.invalid.push({ ex, p: p - hole, eax: r.value, error: r.error, bytes: after.toString('hex'), tail: bytes(hole + 16, 24).toString('hex') });
    }
    // Invalid handles and unsafe metadata win over invalid output authority.
    for (const ex of [false, true]) for (const h of [closed, bad[0]]) {
      api(t, 'SetLastError', [0x76543210]);
      eq('handle before pointer', api(t, ex ? 'GetFileSizeEx' : 'GetFileSize', [h, freed + 2]), ex ? 0 : 0xffffffff);
      eq('handle metadata error', api(t, 'GetLastError'), h === closed ? 6 : 87);
    }
    assert.equal(share(8), freed, 'restore freed grant before second VFS');
    // Existing ordinary unmapped pointers write the emulator's NULL sink.
    // These are inherited emulator outcomes, not a Windows pointer policy.
    for (const ex of [false, true]) {
      api(t, 'SetLastError', [0x76543210]); mem.fill(0x5b, 0xf0, 0x100);
      const value = api(t, ex ? 'GetFileSizeEx' : 'GetFileSize', [sizes[4], 0x4f000000]);
      eq('unmapped return', value, ex ? 1 : pid === 4457 ? 0x456789ac : 0x456789ab);
      const sink = Buffer.from(mem.subarray(0xf0, 0x100));
      const want = Buffer.alloc(16, 0x5b); Buffer.from(localRows[4][1], 'hex').copy(want, 0, ex ? 0 : 4, ex ? 4 : 8);
      eq('unmapped sink bytes', sink, want);
      eq('unmapped LastError', api(t, 'GetLastError'), ex ? 0x76543210 : 0);
      stats.invalid.push({ ex, unmapped: true, eax: value, sink: sink.toString('hex') });
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, invalid, init, hash: () => sha(mem), thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; }, close() {
    Atomics.store(pages, alias >>> 12, original);
    for (const h of handles.reverse()) eq('close handle', api(e, 'CloseHandle', [h]), 1);
    for (const p of shares.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
    eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
    for (const p of ranges.reverse()) eq('free sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
    for (const p of allocations.reverse()) e.guest_free(p); vfs.closeAllDiskHandles(); for (const ctx of contexts) ctx.stopAudio?.();
  } };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'), module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4456); let b;
  try {
    let last; for (let tid = 1; tid <= (process.argv.includes('--quick') ? 1 : 16); tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1);
    }
    a.init(last, stats.tids.at(-1)); a.audit(last, false); a.invalid(last);
    b = fixture(module, 4457); const before = a.hash(); b.audit(b.e, true); b.invalid(b.e); eq('independent entire memory', a.hash(), before);
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'paired file size API mapping');
})().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
