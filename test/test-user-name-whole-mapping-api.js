'use strict';
// Authored public PE32 calls: Win98 guest API/memory compatibility only.
// user is a literal emulator identity; this test never queries host identity.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const names = ['GetUserNameA', 'GetUserNameW'];
const stats = { queries: 0, checks: 0, failures: 0, exceptions: 0, expectedExceptions: 0, failed: {}, scenarios: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    const tag = stats.current?.label || label; stats.scenarios[tag] = (stats.scenarios[tag] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'ADVAPI32.dll': names, 'KERNEL32.dll': ['SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize',
  'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [];
  let active = false, transfers = [], lastException = null, retirement = null;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: (op, a, b, c, d) => {
      // Observe actual authority reads/writes; a rejected scalar publishes no bytes.
      const r = systemOperation(op, a, b, c, d);
      if (active && (op === 10 || op === 11)) transfers.push([op, a >>> 0, b, c >>> 0]);
      if (active && op === 11 && retirement && !retirement.fired && (a >>> 0) === retirement.buffer) {
        assert.equal(systemOperation(4, heap, 0, retirement.block, 0).value, 1);
        retirement.fired = true;
      }
      return r;
    } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(); mem.set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const allocations = [], shared = [], ranges = [], views = [], pages = new Map();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  const pc = alloc(256), stackBase = alloc(512), direct = alloc(512);
  const physical = g => g >>> 24 === 0x80 ? 's' + g : pages.has(g & ~4095)
    ? pages.get(g & ~4095) + (g & 4095) : 0xf0;
  function view(g, n, sharedView = false) {
    if (!sharedView) for (let p = g & ~4095; p < g + n; p += 4096) pages.set(p, e.guest_to_wasm(p) >>> 0);
    const p = sharedView ? g : e.guest_to_wasm(g) >>> 0;
    const v = { g, n, shared: sharedView, p,
      read: () => sharedView ? Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, g + i, 1, 0, 0).value))
        : Buffer.from(mem.subarray(p, p + n)),
      fill: () => sharedView ? put(e, g, Buffer.alloc(n, 0x93)) : mem.fill(0x93, p, p + n) };
    views.push(v); return v;
  }
  view(pc, 256); view(stackBase, 512); view(direct, 512);
  views.push({ g: 0, n: 80, p: 0xe0, read: () => Buffer.from(mem.subarray(0xe0, 0x130)),
    fill: () => mem.fill(0x57, 0xe0, 0x130) });
  function api(t, name, args = [], options = {}) {
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stackBase, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 256 - args.length * 4 - 4);
    options.before?.(code, frame);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stackBase + 256); t.set_eip(pc);
    lastException = null; transfers = []; active = names.includes(name);
    try { for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); }
    catch (error) {
      lastException = error.code || error.message; stats.exceptions++;
      if (!options.exception && !process.argv.includes('--collect-red')) throw error;
    } finally { active = false; }
    if (lastException) {
      eq('exception EAX unchanged', t.get_eax() >>> 0, 0x81234567);
      eq('exception API stack', t.get_esp() >>> 0, stackBase + 256 - args.length * 4 - 4);
    } else {
      eq('finite x86 return', t.get_eip(), 0); eq('synchronous public call', t.get_yield_reason(), 0);
      eq('stdcall', t.get_esp() >>> 0, stackBase + 260);
    }
    if (!options.before) {
      eq('whole call stack', Buffer.from(mem.subarray(physical(stackBase), physical(stackBase) + 512)), frame);
      eq('whole call code', Buffer.from(mem.subarray(physical(pc), physical(pc) + 256)), code);
    }
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert.equal(p >>> 24, 0x80); shared.push(p); return p; };
  const a = sharedAlloc(64), b = sharedAlloc(64); assert.equal(b, a + 64); view(a, 128, true);
  const tiny = Array.from({ length: 8 }, () => sharedAlloc(1));
  for (let i = 1; i < tiny.length; i++) assert.equal(tiny[i], tiny[0] + i * 8);
  view(tiny[0], 64, true); eq('rounded requested HeapSize', api(e, 'HeapSize', [heap, 0, tiny[0]]), 1);
  const base = 0x30000000, spacerGuest = base + 0x800000, alias = base + 0x200000;
  for (const p of [base, spacerGuest, base + 65536, alias]) {
    assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
  }
  assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine ordinary pages');
  view(base + 61440, 4096); view(base + 65536, 4096); view(spacerGuest, 4096);
  const ptes = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const original = [Atomics.load(ptes, alias >>> 12), Atomics.load(ptes, (alias + 4096) >>> 12)];
  function remap() {
    Atomics.store(ptes, alias >>> 12, Atomics.load(ptes, (base + 61440) >>> 12));
    Atomics.store(ptes, (alias + 4096) >>> 12, Atomics.load(ptes, (base + 65536) >>> 12));
    pages.set(alias, pages.get(base + 61440)); pages.set(alias + 4096, pages.get(base + 65536));
  }
  remap();
  // Whole backing guards, independent literal oracle, scalar atomicity at
  // invalid shared WORD/DWORDs, and output-before-final-size ordering.
  function query(t, name, buf, size, capacity, label, retire = null) {
    stats.current = { pid, name, buf, size, capacity, label };
    for (const v of views) if (v.g !== pc && v.g !== stackBase) v.fill();
    let expected, wantedError = 0x87654321, wantedException = null, wantedResult = 0x81234567;
    const wantedWrites = [], sharedReads = [];
    api(t, 'SetLastError', [wantedError]);
    const result = api(t, name, [buf, size], { exception: true, before(code, frame) {
      if (size) for (let i = 0; i < 4; i++) {
        const key = !pages.has(size & ~4095) && size >>> 24 !== 0x80 ? 0xf0 + i : physical(size + i), value = capacity >>> (i * 8) & 255;
        if (typeof key === 'string') {
          try { systemOperation(11, size + i, 1, value, 0); } catch (error) { assert.equal(error.code, 'ESHAREDHEAP_ACCESS'); }
        } else mem[key] = value;
      }
      retirement = retire ? { buffer: buf, block: retire, fired: false } : null;
      expected = views.map(v => v.read());
      expected[views.findIndex(v => v.g === stackBase)] = Buffer.from(frame);
      let virtualRetired = false;
      const locate = (g, key = physical(g)) => {
        if (virtualRetired && g >= retire && g < retire + 8) throw 'ESHAREDHEAP_ACCESS';
        const index = views.findIndex(v => typeof key === 'string'
          ? v.shared && g >= v.g && g < v.g + v.n : !v.shared && key >= v.p && key < v.p + v.n);
        if (index < 0) throw 'ESHAREDHEAP_ACCESS';
        return [index, typeof key === 'string' ? g - views[index].g : key - views[index].p];
      };
      const scalarKey = (g, i) => !pages.has(g & ~4095) && g >>> 24 !== 0x80 ? 0xf0 + i : physical(g + i);
      const read = (g, offset) => { const [i, off] = locate(g + offset, scalarKey(g, offset)); return expected[i][off]; };
      const clearMiss = g => {
        if (!pages.has(g & ~4095) && g >>> 24 !== 0x80) {
          const index = views.findIndex(v => v.p === 0xe0); expected[index].fill(0, 16, 20);
        }
      };
      const store = (g, bytes) => {
        // Validate an entire scalar before publishing any byte, while retaining
        // earlier successful scalars if a later one is rejected.
        const places = bytes.map((_, i) => locate(g + i, scalarKey(g, i)));
        clearMiss(g); // Existing g2w miss clears the four-byte sink per access.
        places.forEach(([j, off], i) => { expected[j][off] = bytes[i];
          if (g >>> 24 === 0x80) wantedWrites.push([g + i, bytes[i]]); });
        if (retire && g === buf) virtualRetired = true;
      };
      try {
        if (!size) { wantedResult = 0; wantedError = 87; return; }
        clearMiss(size);
        let count = 0;
        for (let i = 0; i < 4; i++) { count |= read(size, i) << (i * 8); if (size >>> 24 === 0x80) sharedReads.push(size + i); }
        if (!buf || (count >>> 0) < 5) { store(size, [5, 0, 0, 0]); wantedResult = 0; wantedError = 122; return; }
        // Independent literal bytes, including NUL. Each WCHAR is one atomic scalar.
        const literal = name.endsWith('W')
          ? [[117, 0], [115, 0], [101, 0], [114, 0], [0, 0]]
          : [[117], [115], [101], [114], [0]];
        literal.forEach((bytes, i) => store(buf + i * bytes.length, bytes));
        store(size, [5, 0, 0, 0]); wantedResult = 1; wantedError = 0;
      } catch (error) { assert.equal(error, 'ESHAREDHEAP_ACCESS'); wantedException = error; }
    } });
    const observedTransfers = transfers.slice(), exception = lastException;
    if (retirement?.fired) {
      // Reclaim with flags=0 to inspect the unchanged retired bytes as well.
      // The hook models a separate guest owner's lifetime change, not Windows
      // API policy: all acceptance/rejection still comes from real authority.
      eq('reclaim retired neighbor', systemOperation(3, heap, 0, 8, 0).value >>> 0, retire);
    }
    retirement = null;
    if (wantedException) stats.expectedExceptions++;
    eq('exception contract', exception, wantedException); eq('BOOL or unchanged EAX', result, wantedResult);
    for (let i = 0; i < views.length; i++) eq('whole backing and ABI guards ' + i, views[i].read(), expected[i]);
    eq('LastError order', api(t, 'GetLastError'), wantedError);
    const writes = observedTransfers.filter(r => r[0] === 11).flatMap(([, g, n, value]) =>
      Array.from({ length: n }, (_, i) => [g + i, value >>> (i * 8) & 255]));
    eq('authority byte publication order', writes, wantedWrites);
    // At least the eager size read must precede every output access, including
    // NULL buffer. Validation reads for output atomicity may follow it.
    const reads = observedTransfers.filter(r => r[0] === 10).flatMap(([, g, n]) => Array.from({ length: n }, (_, i) => g + i));
    if (!wantedException || sharedReads.length === 4)
      eq('eager capacity read order', reads.slice(0, sharedReads.length), sharedReads);
    stats.queries++;
    return observedTransfers;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(a), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, a + 8, 4, 0x59d32a71, 0); eq('authority rejoin read', t.guest_read32(a + 8) >>> 0, 0x59d32a71);
    t.guest_write32(a + 12, 0x8e46b025); eq('authority rejoin write', systemOperation(10, a + 12, 4, 0, 0).value >>> 0, 0x8e46b025);
    for (const name of names) {
      const layouts = full ? [[direct + 128, direct + 256, 'direct'], [a + 16, a + 40, 'shared-interior'],
        [base + 65533, direct + 256, 'nonaffine-output'], [direct + 128, base + 65533, 'nonaffine-size'],
        [alias + 4093, alias + 2048, 'alias-output']]
        : [[a + 16, a + 40, 'thread-interior']];
      if (!process.argv.includes('--ordinary')) layouts.push([a + 61, direct + 256, 'adjacent-shared-output'],
        [direct + 128, a + 62, 'adjacent-shared-size']);
      for (const [buf, cell, label] of layouts) for (const cap of full && label === 'direct'
        ? [0, 1, 2, 3, 4, 5, 17, 0x80000000, 0xffffffff] : [5])
        query(t, name, buf, cell, cap, label);
      if (!full) continue;
      // NULL buffer must perform exactly the same capacity read as an ordinary
      // short-buffer call. Comparing their complete authority traces avoids
      // mistaking the final DWORD writer's validation reads for the eager read.
      for (const cell of process.argv.includes('--ordinary') ? [a + 40] : [a + 40, a + 62]) {
        const short = query(t, name, direct + 128, cell, 4, 'eager-short-pair');
        const nil = query(t, name, 0, cell, 4, 'eager-NULL-pair');
        eq('NULL and short capacity access order', nil, short);
      }
      for (const [buf, cell] of [[direct + 128, direct + 256], [a + 16, a + 40], [0, 0]]) {
        query(t, name, 0, cell, 5, 'NULL-buffer'); query(t, name, buf, 0, 5, 'NULL-size');
      }
      query(t, name, stackBase + 352, pc + 192, 5, 'stack-output-code-size');
      query(t, name, pc + 160, stackBase + 352, 5, 'code-output-stack-size');
      for (const origin of [direct + 128, a + 40, alias + 4093]) for (const delta of [-8, -3, -1, 0, 1, 3, 8])
        query(t, name, origin, origin + delta, 5, 'overlap-' + delta);
      if (!process.argv.includes('--ordinary')) {
        for (let cut = 1; cut <= 9; cut++) for (const cap of [4, 5]) {
          query(t, name, a + 64 - cut, a + 96, cap, 'shared-output-cut-' + cut);
          query(t, name, base + 65536 - cut, direct + 256, cap, 'ordinary-output-cut-' + cut);
        }
        for (let cut = 1; cut <= 3; cut++) for (const cap of [0, 1, 2, 5, 17, 0xffffffff]) {
          query(t, name, a + 61, a + 64 - cut, cap, 'shared-size-cut-overlap-' + cut);
          query(t, name, 0, a + 64 - cut, cap, 'eager-NULL-shared-size-cut-' + cut);
        }
        for (const offset of [1, 5, 7]) {
          query(t, name, tiny[0] + 16 + offset, tiny[0] + 40 + offset, 5, 'rounded-one-byte-' + offset);
          query(t, name, 0, tiny[0] + 40 + offset, 2, 'rounded-overflow-' + offset);
        }
        // Missing shared bytes preserve WORD/DWORD atomicity and earlier scalar
        // writes. The terminal allocation has no live neighbor.
        const terminal = sharedAlloc(8), terminalView = view(terminal, 8, true);
        for (let remaining = 1; remaining <= 10; remaining++) {
          query(t, name, terminal + 8 - remaining, direct + 256, 5, 'terminal-output-' + remaining);
          query(t, name, direct + 128, terminal + 8 - remaining, 5, 'terminal-size-' + remaining);
          query(t, name, 0, terminal + 8 - remaining, 0, 'terminal-eager-NULL-' + remaining);
          query(t, name, terminal + 7, 0, 5, 'size-NULL-before-invalid-output');
        }
        eq('terminal free', api(e, 'HeapFree', [heap, 0, terminal]), 1); shared.pop(); views.splice(views.indexOf(terminalView), 1);
        // The size read succeeds; another owner retires its trailing allocation
        // at the first output write. Final DWORD validation must fail atomically
        // after user/NUL output, before changing size, BOOL, or LastError.
        const head = sharedAlloc(8), tail = sharedAlloc(8); assert.equal(tail, head + 8);
        const headView = view(head, 8, true), tailView = view(tail, 8, true);
        for (const cut of [1, 2, 3]) query(t, name, a + 16, head + 8 - cut, 5, 'final-size-retired-tail-' + cut, tail);
        for (const p of [tail, head]) { eq('retirement block free', api(e, 'HeapFree', [heap, 0, p]), 1); shared.pop(); }
        views.splice(views.indexOf(headView), 1); views.splice(views.indexOf(tailView), 1);
      }
      // Current ordinary unmapped sentinel behavior is deliberately retained.
      query(t, name, 0x48000000, direct + 256, 5, 'unmapped-buffer-sentinel');
      query(t, name, direct + 128, 0x48000000, 5, 'unmapped-size-sentinel');
    }
    eq('heap valid', api(t, 'HeapValidate', [heap, 0, a]), 1);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
    e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, init, query, destination: direct + 128, cell: direct + 256,
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    hash: () => sha(mem), authority: () => views.find(v => v.g === a).read().toString('hex'),
    close() {
      original.forEach((p, i) => Atomics.store(ptes, (alias >>> 12) + i, p));
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('free sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const ctx of contexts) ctx.stopAudio?.();
    } };
}
const wasm = fs.readFileSync(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'build/wine-assembly.wasm');
Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
try {
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4536); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1);
      a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, names[0], a.destination, a.cell, 5, 'main-after-thread');
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4537); const before = a.hash(), authority = a.authority(); b.audit(b.e, true);
    eq('independent process memory', a.hash(), before); eq('independent authority allocation', a.authority(), authority);
    eq('independent LastError', a.api(last, 'GetLastError'), 0x76543210); b.close(); b = null;
  } finally { b?.close(); a.close(); }
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole GetUserNameA/W mapping contract');
console.log('PASS literal user/NUL/size5-including-NUL/BOOL/error/order/atomicity/publicPE/ABI/TIDs1..16/rejoin/two-processes');
