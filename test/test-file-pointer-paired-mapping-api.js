'use strict';
// Win98 emulator guest memory/API compatibility, through public x86 imports.
// Only authored memory-backed VFS metadata; no host files or payload reads.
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
const collect = process.argv.includes('--collect-red'), linear = process.argv.includes('--linear');
const stats = { calls: 0, failures: 0, exceptions: 0, failed: {}, tids: [], rejected: [] };
function eq(label, actual, expected) {
  try { assert.deepEqual(actual, expected); } catch (error) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures < 6) console.error(label, stats.current, error.message);
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'CreateFileA', 'CloseHandle', 'DuplicateHandle', 'SetFilePointer', 'SetFilePointerEx',
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(); vfs.fileClock = () => 0;
  let fetches = 0;
  const size = pid === 4468 ? 0x123456789ab : 0x124456789ac;
  vfs.setProviderFile('c:\\seek', { provider: { size,
    readRangeSync() { fetches++; throw Error('unexpected payload read'); },
    readRange() { fetches++; throw Error('unexpected payload read'); },
  } });
  vfs.files.set('c:\\small', { data: Uint8Array.from([0x19, 0x72, 0xa3]), attrs: 0x20 });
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
    const body = [0xb8, ...word(0x13579bdf)]; for (const a of [...args].reverse()) body.push(0x68, ...word(a));
    body.push(0xff, 0x15, ...word(pe.iat.get(apiName)), 0xc3);
    const program = Buffer.alloc(512, 0xcc); Buffer.from(body).copy(program); put(t, code, program); t.invalidate_code_range(code, 512);
    const expected = Buffer.alloc(1024, 0x6d), stack = stackArea + 256; expected.writeUInt32LE(0, 256); put(t, stackArea, expected);
    args.forEach((a, i) => expected.writeUInt32LE(a >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE(code + body.length - 1, 256 - args.length * 4 - 4);
    if (opts.inputHigh) {
      if (opts.stack) opts.inputHigh.copy(expected, 512);
      if (opts.code) opts.inputHigh.copy(program, 128);
      put(t, stackArea, expected); put(t, code, program);
    }
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(code); let error;
    try { for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128); } catch (err) { error = err.code || err.message; }
    const value = t.get_eax() >>> 0; stats.calls++;
    if (opts.reject) { eq('authority rejection', error, 'ESHAREDHEAP_ACCESS'); return { value, error }; }
    if (error) {
      stats.exceptions++; eq('public API exception', error, undefined);
      if (!collect) throw Error(error); return { value, error };
    }
    assert.equal(t.get_eip(), 0, 'bounded guest return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stack + 4);
    if (opts.stack) opts.stack.copy(expected, 512);
    if (opts.code) opts.code.copy(program, 128);
    eq('whole stack', bytes(stackArea, 1024), expected); eq('code guard', bytes(code, 512), program);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cursor', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return value;
  }
  function open(path, access = 0) {
    put(e, name, Buffer.from(path + '\0')); const h = api(e, 'CreateFileA', [name, access, 0, 0, 3, 0x80, 0]);
    assert(h && h !== 0xffffffff); handles.push(h); return h;
  }
  const file = open('c:\\seek'), small = open('c:\\small', 0x80000000), cached = open('c:\\small');
  const cache = Uint8Array.from([0x19, 0x72, 0xa3, 0x41, 0x62]); vfs.getOpenFile(cached).readData = cache;
  const closed = open('c:\\small'); assert.equal(api(e, 'CloseHandle', [closed]), 1); handles.pop();
  assert.equal(api(e, 'DuplicateHandle', [0xffffffff, file, 0xffffffff, direct, 0, 0, 2]), 1);
  const duplicate = e.guest_read32(direct) >>> 0; handles.push(duplicate);
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  function share(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >>> 24 === 0x80); shares.push(p); return p; }
  const large = share(8192), next = share(8192); assert.equal(next, large + 8192);
  const tiny = share(1), tinyNext = share(1); assert.equal(tinyNext, tiny + 8); share(64);
  const hole = share(8), freed = share(8); assert.equal(freed, hole + 8); share(32);
  const base = 0x30000000, spacer = 0x30800000, following = base + 65536, alias = 0x30200000, replacement = 0x30400000;
  for (const p of [base, spacer, following, alias, replacement]) { assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p); }
  const spacerWA = e.guest_to_wasm(spacer) >>> 0;
  assert.notEqual(e.guest_to_wasm(following), e.guest_to_wasm(base) + 65536);
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4), original = Atomics.load(pages, alias >>> 12);
  const remap = p => Atomics.store(pages, alias >>> 12, Atomics.load(pages, p >>> 12)); remap(base);
  const entry = vfs.fileEntry(vfs.getOpenFile(file)), provider = entry._provider;
  function seek(t, ex, p, row, opts = {}) {
    // row: handle, initial cursor, low distance, high distance, method,
    // literal low result, literal high result, literal cursor, literal error.
    const [h, start, low, high, method, outLow, outHigh, cursor, error] = row;
    const fh = vfs.getOpenFile(h); if (fh) fh.pos = start;
    stats.current = { pid, ex, p: p >>> 0, row, opts };
    const before = Buffer.alloc(32, 0x5b); if (!ex) Buffer.from(word(high)).copy(before, 12);
    put(t, p - 12, before); const expected = Buffer.from(before);
    const wanted = Buffer.from(ex ? [...word(outLow), ...word(outHigh)] : word(outHigh));
    if (!error && !opts.null) wanted.copy(expected, 12);
    const inactive = p === direct + 16 ? large + 512 : direct + 16;
    put(t, inactive, Buffer.alloc(32, 0xb9)); mem.fill(0xd3, spacerWA, spacerWA + 64);
    api(t, 'SetLastError', [0x76543210]);
    const dest = opts.null ? 0 : p;
    const result = api(t, ex ? 'SetFilePointerEx' : 'SetFilePointer', ex ? [h, low, high, dest, method] : [h, low, dest, method], {
      stack: !error && opts.stack ? wanted : undefined, code: !error && opts.code ? wanted : undefined,
      inputHigh: !ex && (opts.stack || opts.code) ? Buffer.from(word(high)) : undefined,
    });
    if (!result?.error) {
      eq('EAX', result, ex ? Number(!error) : error ? 0xffffffff : outLow);
      eq('LastError', api(t, 'GetLastError'), error);
      if (!opts.stack && !opts.code) eq('exact output with guards', bytes(p - 12, 32), expected);
    }
    if (fh) eq('provider cursor', fh.pos, cursor);
    eq('no payload read', fetches, 0); eq('provider size', entry._size, size); eq('provider identity', entry._provider, provider);
    eq('small bytes', Buffer.from(vfs.files.get('c:\\small').data), Buffer.from([0x19, 0x72, 0xa3]));
    eq('cache identity', vfs.getOpenFile(cached).readData, cache); eq('cache bytes', Buffer.from(cache), Buffer.from([0x19, 0x72, 0xa3, 0x41, 0x62]));
    eq('inactive output', bytes(inactive, 32), Buffer.alloc(32, 0xb9));
    eq('physical spacer', Buffer.from(mem.subarray(spacerWA, spacerWA + 64)), Buffer.alloc(64, 0xd3));
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(large), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, large + 600, 4, 0x59d32a71, 0); eq('authority read', t.guest_read32(large + 600) >>> 0, 0x59d32a71);
    const places = linear ? [direct + 16] : [direct + 16, large + 64, tiny + 5, alias + 64,
      ...[1, 2, 3, 4, 5, 6, 7].flatMap(c => [next - c, following - c])];
    for (const ex of [false, true]) {
      for (const p of places) seek(t, ex, p, [file, 7, 0x456789ab, 0x123, 0, 0x456789ab, 0x123, 0x123456789ab, 0]);
      if (!full) continue;
      // Input high = -1; output high = 0x124. This exposes a missing scatter
      // even when a gather-only repair makes the boundary call succeed.
      for (const p of places) seek(t, ex, p, [file, 0x12400000010, 0xfffffff0, 0xffffffff, 1, 0, 0x124, 0x12400000000, 0]);
      const endLow = pid === 4468 ? 0x456789a1 : 0x456789a2, endHigh = pid === 4468 ? 0x123 : 0x124;
      const rows = [
        [file, 7, 0xffffffff, 0, 0, 0xffffffff, 0, 0xffffffff, 0],
        [file, 0xffffffff, 1, 0, 1, 0, 1, 0x100000000, 0],
        [file, 0x100000003, 0xfffffffc, 0xffffffff, 1, 0xffffffff, 0, 0xffffffff, 0],
        [file, 7, 0xfffffff6, 0xffffffff, 2, endLow, endHigh, pid === 4468 ? 0x123456789a1 : 0x124456789a2, 0],
        [file, 7, 0x80000000, 0, 0, 0x80000000, 0, 0x80000000, 0],
        [file, 7, 0xffffffff, 0x1fffff, 0, 0xffffffff, 0x1fffff, 0x1fffffffffffff, 0],
        [file, 7, 0, 0x200000, 0, 0, 0, 7, 87],
        [file, 7, 0xffffffff, 0xffffffff, 0, 0, 0, 7, 131],
        [file, 7, 9, 0, 3, 0, 0, 7, 87],
        [small, 7, 0, 0, 2, 3, 0, 3, 0], [cached, 7, 0, 0, 2, 5, 0, 5, 0],
        [duplicate, 7, 0x24681357, 2, 0, 0x24681357, 2, 0x224681357, 0],
        [closed, 7, 9, 0, 0, 0, 0, 7, 6], [0, 7, 9, 0, 0, 0, 0, 7, 6],
      ];
      for (const row of rows) seek(t, ex, direct + 16, row);
      for (const place of ['stack', 'code']) seek(t, ex, place === 'stack' ? stackArea + 512 : code + 128,
        [file, 7, 0x24681357, 2, 0, 0x24681357, 2, 0x224681357, 0], { [place]: true });
      // NULL high selects the existing signed 32-bit arithmetic and ceiling.
      seek(t, ex, direct + 16, [file, 20, 0xfffffff6, 0xffffffff, 1, 10, 0, 10, 0], { null: true });
      seek(t, ex, direct + 16, [file, 7, 0x80000000, 0, 0, 0x80000000, 0, ex ? 0x80000000 : 7, ex ? 0 : 131], { null: true });
      seek(t, ex, direct + 16, [file, 0xffffffff, 1, 0, 1, 0, 1, ex ? 0x100000000 : 0xffffffff, ex ? 0 : 87], { null: true });
      remap(replacement); seek(t, ex, alias + 64, [small, 7, 0, 0, 2, 3, 0, 3, 0]); remap(base);
      seek(t, ex, alias + 64, [file, 7, 0x76543210, 3, 0, 0x76543210, 3, 0x376543210, 0]);
    }
    eq('rounded allocation requested size', api(t, 'HeapSize', [heap, 0, tiny]), 1);
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, large]), 1);
  }
  function invalid(t) {
    assert.equal(api(e, 'HeapFree', [heap, 0, freed]), 1); shares.splice(shares.indexOf(freed), 1);
    // Inherited per-DWORD rejection and Ex low-before-high order. The cursor
    // commits before Ex output, whereas a bad Pointer input rejects pre-seek.
    for (const [ex, p, lowWritten] of [[false, hole + 6, false], [true, hole + 6, false], [true, hole + 2, true], [true, hole + 14, false]]) {
      put(t, hole - 8, Buffer.alloc(16, 0x5b)); put(t, hole + 16, Buffer.alloc(24, 0x5b));
      vfs.getOpenFile(file).pos = 7; api(t, 'SetLastError', [0x76543210]);
      const r = api(t, ex ? 'SetFilePointerEx' : 'SetFilePointer', ex ? [file, 0x456789ab, 0x123, p, 0] : [file, 0x456789ab, p, 0], { reject: true });
      const expected = Buffer.alloc(16, 0x5b); if (lowWritten) Buffer.from('ab896745', 'hex').copy(expected, 10);
      eq('atomic DWORD and low-before-high', bytes(hole - 8, 16), expected);
      eq('invalid low prevents high', bytes(hole + 16, 24), Buffer.alloc(24, 0x5b));
      eq('fault cursor order', vfs.getOpenFile(file).pos, ex ? 0x123456789ab : 7);
      eq('fault EAX order', r.value, ex ? 0x456789ab : 0x13579bdf);
      eq('fault LastError', api(t, 'GetLastError'), 0x76543210);
      stats.rejected.push({ ex, offset: p - hole, eax: r.value, bytes: bytes(hole - 8, 16).toString('hex') });
    }
    // Ex provider validation precedes output; Pointer gathers high first.
    api(t, 'SetLastError', [0x76543210]);
    eq('Ex bad handle precedes output', api(t, 'SetFilePointerEx', [closed, 1, 0, freed + 2, 0]), 0);
    eq('Ex bad handle error', api(t, 'GetLastError'), 6);
    api(t, 'SetLastError', [0x76543210]);
    api(t, 'SetFilePointer', [closed, 1, freed + 2, 0], { reject: true });
    eq('Pointer input precedes handle', api(t, 'GetLastError'), 0x76543210);
    assert.equal(share(8), freed, 'restore authority extent');
    // Pin ordinary sparse misses' existing NULL-sentinel behavior. This is
    // emulator compatibility, not a claim about invalid Windows pointers.
    for (const ex of [false, true]) {
      mem.fill(0, 0xf0, 0x100); api(t, 'SetLastError', [0x76543210]);
      eq('unmapped return', api(t, ex ? 'SetFilePointerEx' : 'SetFilePointer', ex ? [file, 0x456789ab, 0x123, 0x4f000000, 0] : [file, 0x456789ab, 0x4f000000, 0]), ex ? 1 : 0x456789ab);
      const expected = Buffer.alloc(16); if (ex) Buffer.from('23010000', 'hex').copy(expected);
      eq('ordinary sparse sink order', Buffer.from(mem.subarray(0xf0, 0x100)), expected);
      eq('ordinary sparse LastError', api(t, 'GetLastError'), 0);
      eq('ordinary sparse cursor', vfs.getOpenFile(file).pos, ex ? 0x123456789ab : 0x456789ab);
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, invalid, init, hash: () => sha(mem), allocationFailure() {
    // Explicit fault-injection mode: the supplied module must replace ONLY
    // Ex's private four-byte allocation with zero. No allocator exhaustion.
    for (const p of [direct + 16, next - 3, 0]) for (const h of [file, closed]) {
      const before = Buffer.alloc(32, 0x5b); if (p) put(e, p - 12, before);
      vfs.getOpenFile(file).pos = 7; api(e, 'SetLastError', [0x76543210]);
      eq('allocation failure EAX', api(e, 'SetFilePointerEx', [h, 0x456789ab, 0x123, p, 0]), 0);
      eq('allocation failure LastError', api(e, 'GetLastError'), 8);
      eq('allocation failure cursor', vfs.getOpenFile(file).pos, 7);
      if (p) eq('allocation failure output', bytes(p - 12, 32), before);
    }
  }, thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; }, close() {
    Atomics.store(pages, alias >>> 12, original);
    for (const h of handles.reverse()) eq('close', api(e, 'CloseHandle', [h]), 1);
    for (const p of shares.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
    eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
    for (const p of ranges.reverse()) eq('free sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
    for (const p of allocations.reverse()) e.guest_free(p); vfs.closeAllDiskHandles(); for (const ctx of contexts) ctx.stopAudio?.();
  } };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'), module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4468); let b;
  try {
    if (process.argv.includes('--allocation-failure')) { a.allocationFailure(); return; }
    let last; for (let tid = 1; tid <= (process.argv.includes('--quick') ? 1 : 16); tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1);
    }
    a.init(last, stats.tids.at(-1)); a.audit(last, false); a.invalid(last);
    b = fixture(module, 4469); const before = a.hash(); b.audit(b.e, true); b.invalid(b.e); eq('independent entire memory', a.hash(), before);
  } finally { b?.close(); a.close(); console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'paired file pointer API mapping'); }
})().catch(err => { console.error(err.stack || err); process.exitCode = 1; });
