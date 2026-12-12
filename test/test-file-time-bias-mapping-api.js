'use strict';
// Guest Windows save-time compatibility, through authored public x86 calls.
// The two isolated VFS/zone fixtures never change the host clock or timezone.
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
const stats = { scenarios: 0, failures: 0, failed: {}, tids: [], exceptions: {} };
function eq(label, actual, expected) {
  if (!require('node:util').isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const directions = [['FileTimeToLocalFileTime', -1], ['LocalFileTimeToFileTime', 1]];
// Literal original tick values, including values beyond Number precision,
// both DWORD carries, both signed halves, and modulo-2^64 under/overflow.
const originals = [0x01bf53e011223344n, 0x12345678ffffffffn, 0x8000000000000001n,
  0xffffffffffffffffn, 0n, 0x7fffffffffffffffn];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...directions.map(d => d[0]),
  'GetTimeZoneInformation', 'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy',
  'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid, initialBias) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], accesses = [];
  let bias = initialBias, samples = 0, providerOK = true;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer,
      sharedHeapOperation(...args) {
        if (args[0] === 10 || args[0] === 11) accesses.push([args[0], args[1] >>> 0, args[2]]);
        return systemOperation(...args);
      } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    // Same wall_clock kind-3 seam used by the existing timezone tests. The
    // production tz_bias_minutes provider remains part of every public call.
    imports.host.wall_clock = (out, kind) => {
      assert.equal(kind, 3, 'only existing bias-minute request'); samples++;
      if (providerOK) new DataView(memory.buffer).setInt32(out >>> 0, bias, true);
      return providerOK ? 1 : 0;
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
        assert.match(error.code || error.message, /ESHAREDHEAP_ACCESS/);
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
    const a = sharedAlloc(8192), b = sharedAlloc(8192); assert.equal(b, a + 8192, 'adjacent live authority extents');
    const alias = base + 0x200000, original = Atomics.load(pages, alias >>> 12);
    Atomics.store(pages, alias >>> 12, Atomics.load(pages, base >>> 12));
    lanes.push({ base, alias, original, replacement: base + 0x400000, direct: alloc(64), shared: a,
      spacer: e.guest_to_wasm(base + 0x800000) >>> 0 });
  }
  const at = (i, kind, cut) => {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  };
  function query(t, name, sign, options = {}) {
    const { kinds = ['direct', 'direct'], cut = 3, ticks = originals[0], overlap,
      nullMask = 0, custom } = options;
    stats.current = { pid, name, bias, providerOK, kinds, cut, ticks: ticks.toString(16), overlap, nullMask, custom };
    let bases = kinds.map((k, i) => at(i, k, cut));
    if (overlap !== undefined) bases = [bases[0], bases[0]];
    const buffers = bases.map((p, i) => Buffer.alloc(64, 0x93 + i));
    if (overlap !== undefined) buffers[1] = buffers[0];
    let src = bases[0] + 16, dst = bases[1] + 16 + (overlap || 0);
    buffers[0].writeBigUInt64LE(ticks, 16);
    for (let i = 0; i < 2; i++) put(t, bases[i], buffers[i]);
    if (nullMask & 1) src = 0; if (nullMask & 2) dst = 0;
    if (custom) [src, dst] = custom;
    const expected = buffers.map(b => Buffer.from(b));
    const input = custom ? 0n : ticks;
    // LONG multiplication wraps before sign extension in the existing model.
    // This expression is deliberately mathematical, independent of production
    // FILETIME/calendar helpers, and never treats linear output as an oracle.
    const minutes = BigInt.asIntN(32, BigInt(sign) * BigInt(providerOK ? bias : 0));
    const result = BigInt.asUintN(64, input + minutes * 600000000n);
    const valid = src !== 0 && dst !== 0;
    if (valid && !custom) {
      if (overlap !== undefined) { expected[0].writeBigUInt64LE(result, 16 + overlap); expected[1] = expected[0]; }
      else expected[1].writeBigUInt64LE(result, 16);
    }
    put(t, neighbor, Buffer.alloc(64, 0xb5));
    for (const l of lanes) mem.fill(0xd3, l.spacer, l.spacer + 128);
    const sink = Buffer.from(mem.subarray(0xf0, 0x110));
    api(t, 'SetLastError', [0x87654321]); const start = accesses.length, reads = samples;
    eq('BOOL', api(t, name, [src, dst]), valid ? 1 : 0);
    eq('LastError preserved', api(t, 'GetLastError'), 0x87654321);
    eq('bias sample count', samples - reads, valid ? 1 : 0);
    const traffic = accesses.slice(start);
    eq('authority record bounds', traffic.every(([op, p, n]) =>
      op === 10 ? p >= src && p + n <= src + 8 : p >= dst && p + n <= dst + 8), true);
    const firstWrite = traffic.findIndex(([op]) => op === 11);
    eq('entire shared input before output', firstWrite < 0 || !traffic.slice(firstWrite).some(([op]) => op === 10), true);
    for (let i = 0; i < 2; i++) eq('whole guarded allocation ' + i, observe(bases[i], 64), expected[i]);
    eq('neighbor guard', observe(neighbor, 64), Buffer.alloc(64, 0xb5));
    for (const l of lanes) eq('physical spacer guard', Buffer.from(mem.subarray(l.spacer, l.spacer + 128)), Buffer.alloc(128, 0xd3));
    if (!custom || !valid) eq('NULL sink unchanged', Buffer.from(mem.subarray(0xf0, 0x110)), sink);
    stats.scenarios++;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(shared[0]), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, shared[0] + 400, 4, 0x59d32a71, 0);
    eq('authority to guest', t.guest_read32(shared[0] + 400) >>> 0, 0x59d32a71);
    t.guest_write32(shared[0] + 404, 0x8e46b025);
    eq('guest to authority', systemOperation(10, shared[0] + 404, 4, 0, 0).value >>> 0, 0x8e46b025);
    const kinds = process.argv.includes('--linear') ? ['direct'] : ['direct', 'shared', 'sparse', 'cut', 'shared-cut', 'alias'];
    for (const [name, sign] of directions) {
      for (const kind of kinds) query(t, name, sign, { kinds: [kind, kind] });
      if (!full) continue;
      for (const a of kinds) for (const b of kinds) if (a !== b) query(t, name, sign, { kinds: [a, b] });
      for (const kind of kinds.filter(k => k === 'cut' || k === 'shared-cut')) for (let cut = 1; cut <= 7; cut++)
        for (const side of [0, 1]) { const pair = ['direct', 'direct']; pair[side] = kind; query(t, name, sign, { kinds: pair, cut }); }
      for (const kind of kinds.filter(k => ['direct', 'cut', 'shared-cut'].includes(k)))
        for (let overlap = -7; overlap <= 7; overlap++) query(t, name, sign, { kinds: [kind, kind], overlap });
      for (const ticks of originals.slice(1)) query(t, name, sign, { ticks });
      for (const kind of kinds) for (const nullMask of [1, 2, 3]) query(t, name, sign, { kinds: [kind, kind], nullMask });
      // NULL short-circuits even the current invalid shared authority pointer.
      for (const custom of [[0, 0x80fffffe], [0x80fffffe, 0]]) query(t, name, sign, { custom });
      for (const side of [0, 1]) {
        const src = lanes[0].direct + 16, dst = lanes[1].direct + 16;
        const before = [observe(src, 8), observe(dst, 8)], sink = Buffer.from(mem.subarray(0xf0, 0x110));
        api(t, 'SetLastError', [0x1234abcd]); const sample = samples;
        eq('invalid authority still rejects', api(t, name, side ? [src, 0x80fffffe] : [0x80fffffe, dst], true), null);
        eq('authority rejection LastError unchanged', api(t, 'GetLastError'), 0x1234abcd);
        eq('authority rejection bias ordering', samples - sample, side);
        eq('authority rejection input unchanged', observe(src, 8), before[0]);
        eq('authority rejection output unchanged', observe(dst, 8), before[1]);
        eq('authority rejection sink unchanged', Buffer.from(mem.subarray(0xf0, 0x110)), sink);
      }
      // Existing ordinary miss policy only; no new Windows pointer semantics.
      // Invalid source reads zero, while a NULL destination still short-circuits.
      const out = lanes[1].direct + 16, saved = observe(out, 8);
      const sample = samples; api(t, 'SetLastError', [0x65432109]);
      eq('ordinary missing source BOOL', api(t, name, [0x90000000, out]), 1);
      eq('ordinary missing source value', observe(out, 8).readBigUInt64LE(),
        BigInt.asUintN(64, BigInt.asIntN(32, BigInt(sign) * BigInt(bias)) * 600000000n));
      eq('ordinary missing source LastError', api(t, 'GetLastError'), 0x65432109);
      eq('ordinary missing source bias sample', samples - sample, 1); put(t, out, saved);
      // Pin the existing miss/wrap sink behavior, including the distinction
      // between the ordinary QWORD store and its two-DWORD crossing path.
      // This is an emulator-policy regression control, not pointer validation.
      for (const miss of [0x90000000, 0xfffffff8, 0xfffffffc, 0xfffffffe, 0xffffffff]) {
        const sink = Buffer.from(mem.subarray(0xf0, 0x110));
        mem.fill(0, 0xf0, 0xf8);
        eq('missing or wrapped input BOOL', api(t, name, [miss, out]), 1);
        eq('missing or wrapped input ticks', observe(out, 8).readBigUInt64LE(),
          BigInt.asUintN(64, BigInt.asIntN(32, BigInt(sign) * BigInt(bias)) * 600000000n));
        put(t, out, saved);
        const src = lanes[0].direct + 16, original = observe(src, 8), input = Buffer.alloc(8);
        input.writeBigUInt64LE(originals[0]); put(t, src, input); mem.fill(0, 0xf0, 0xf8);
        const wanted = Buffer.from(mem.subarray(0xf0, 0x110)), ticks = Buffer.alloc(8);
        ticks.writeBigUInt64LE(BigInt.asUintN(64, originals[0] + BigInt(sign * bias) * 600000000n));
        (miss === 0x90000000 || miss === 0xfffffff8 ? ticks : ticks.subarray(4)).copy(wanted);
        eq('missing or wrapped output BOOL', api(t, name, [src, miss]), 1);
        eq('existing complete sink store policy', Buffer.from(mem.subarray(0xf0, 0x110)), wanted);
        eq('missing output source unchanged', observe(src, 8), input);
        mem.set(sink, 0xf0); put(t, src, original);
      }
    }
    if (full) {
      const savedBias = bias;
      for (const value of [0, -345, 480, -2147483648, 2147483647]) {
        bias = value;
        for (const [name, sign] of directions) for (const ticks of [0n, originals[3], originals[2]]) query(t, name, sign, { ticks });
      }
      bias = savedBias; providerOK = false;
      for (const [name, sign] of directions) query(t, name, sign); providerOK = true;
      if (!process.argv.includes('--linear')) {
        // Authority extents round to eight bytes although HeapSize stays one.
        const tiny = [sharedAlloc(1), sharedAlloc(1), sharedAlloc(1), sharedAlloc(1)];
        assert.equal(tiny[3], tiny[0] + 24); eq('requested extent', api(t, 'HeapSize', [heap, 0, tiny[0]]), 1);
        for (const [name, sign] of directions) for (const [src, dst] of [[tiny[0] + 7, tiny[0] + 17], [tiny[0] + 17, tiny[0] + 7]]) {
          stats.current = { pid, name, bias, roundedExtents: true, src, dst };
          const bytes = Buffer.alloc(32, 0xb7); bytes.writeBigUInt64LE(originals[2], src - tiny[0]); put(t, tiny[0], bytes);
          bytes.writeBigUInt64LE(BigInt.asUintN(64, originals[2] + BigInt(sign * bias) * 600000000n), dst - tiny[0]);
          eq('rounded authority BOOL', api(t, name, [src, dst]), 1);
          eq('whole rounded authority bounds', observe(tiny[0], 32), bytes);
        }
        const l = lanes[0];
        for (const backing of [l.replacement, l.base]) {
          Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, backing >>> 12));
          for (const [name, sign] of directions) query(t, name, sign, { kinds: ['alias', 'shared-cut'] });
        }
      }
      const old = alloc(4);
      for (const protection of [1, 0x104]) {
        for (const l of lanes) eq('set existing page policy', api(t, 'VirtualProtect', [l.base, 4096, protection, old]), 1);
        for (const [name, sign] of directions) query(t, name, sign, { kinds: ['sparse', 'sparse'] });
        for (const l of lanes) eq('restore existing page policy', api(t, 'VirtualProtect', [l.base, 4096, 4, old]), 1);
      }
    }
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, shared[0]]), 1);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, audit, init, query, hash: () => sha(mem),
    state: () => JSON.stringify({ files: [...vfs.files], handles: [...vfs.handles], cwd: vfs.cwd }),
    authorityState: () => shared.map((p, i) => observe(p, i < 4 ? 8192 : 8).toString('hex')),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      for (const l of lanes) Atomics.store(pages, l.alias >>> 12, l.original);
      for (const p of shared.reverse()) eq('free authority allocation', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy authority heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release sparse allocation', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const c of contexts) c.stopAudio?.();
    } };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'build/wine-assembly.wasm');
  const module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4400, 480); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, ...directions[0]);
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); eq('rejoined TID', a.api(last, 'GetCurrentThreadId'), 16); a.audit(last, false);
    b = fixture(module, 4401, -345);
    a.api(last, 'SetLastError', [0x76543210]); const before = a.hash(), beforeVfs = a.state(), beforeAuthority = a.authorityState();
    b.audit(b.e, true);
    eq('other entire process memory unchanged', a.hash(), before); eq('other VFS unchanged', a.state(), beforeVfs);
    eq('other authority allocations unchanged', a.authorityState(), beforeAuthority);
    eq('other process LastError unchanged', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null; a.audit(last, false);
  } finally { b?.close(); a.close(); }
  delete stats.current;
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'paired FILETIME bias guest mapping contract');
  console.log('PASS paired public x86/bias fixtures/literal ticks/NULL/overlap/ABI/shared rounded extents/nonaffine cuts/TIDs1..16/rejoin/two VFS/cleanup');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
