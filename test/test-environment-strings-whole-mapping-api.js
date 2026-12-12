'use strict';
// Authored Win98 guest API compatibility. No games or host environment data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const getters = ['GetEnvironmentStrings', 'GetEnvironmentStringsA', 'GetEnvironmentStringsW'];
const frees = ['FreeEnvironmentStringsA', 'FreeEnvironmentStringsW'];
// Literal policy oracle, independent of the runtime's returned block/scanner.
const defaults = 'COMSPEC=C:\\COMMAND.COM\0TEMP=C:\\WINDOWS\\TEMP\0TMP=C:\\WINDOWS\\TEMP\0windir=C:\\WINDOWS\0SystemDrive=C:\0APPDATA=C:\\WINDOWS\\Application Data\0USERPROFILE=C:\\WINDOWS\0PATH=C:\\WINDOWS;C:\\WINDOWS\\COMMAND\0';
const bytes = (s, wide = false) => Buffer.from(s, wide ? 'utf16le' : 'latin1');
const block = (entries = '', wide = false) => bytes(defaults + entries + '\0', wide);
const stats = { cases: 0, checks: 0, failures: 0, failed: {}, tids: [], layouts: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (!isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...getters, ...frees,
  'SetEnvironmentVariableA', 'SetEnvironmentVariableW', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize',
  'HeapValidate', 'HeapFree', 'HeapDestroy', 'GetProcessHeap', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], allocations = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
  }
  const e = instance(); mem.set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const pc = alloc(256), stack = alloc(512), direct = alloc(512);
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  function api(t, name, args = []) {
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 256); t.set_eip(pc);
    for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128);
    eq('finite x86 return', t.get_eip(), 0); eq('synchronous public call', t.get_yield_reason(), 0);
    eq('stdcall return and argument cleanup', t.get_esp() >>> 0, stack + 260);
    eq('whole call stack', read(t, stack, 512), frame); eq('whole call code', read(t, pc, 256), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const counters = t => [t.heap_stat(0), t.heap_stat(1)];
  function counted(t, name, args, expectedAlloc, expectedFree) {
    api(t, 'SetLastError', [0x76543210]); const before = counters(t);
    const result = api(t, name, args), after = counters(t);
    eq('exact allocation delta', after[0] - before[0], BigInt(expectedAlloc));
    eq('exact free delta', after[1] - before[1], BigInt(expectedFree));
    eq('current LastError preserved', api(t, 'GetLastError'), 0x76543210);
    return result;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const shared = [];
  function sharedAlloc(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert.equal(p >>> 24, 0x80); shared.push(p); return p; }
  const s = sharedAlloc(64), next = sharedAlloc(64); assert.equal(next, s + 64);
  const rounded = Array.from({ length: 8 }, () => sharedAlloc(1));
  rounded.forEach((p, i) => assert.equal(p, rounded[0] + i * 8));
  eq('rounded allocation requested size', api(e, 'HeapSize', [heap, 0, rounded[0]]), 1);
  const base = 0x30000000, spacer = base + 0x800000, ranges = [base, spacer, base + 65536];
  for (const p of ranges) assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p);
  assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'public nonaffine adjacent reservations');
  const guarded = [[direct, 512], [s, 128], [rounded[0], 64], [base + 61440, 8192], [spacer, 4096]];
  // Only test-owned public allocations are written. No PTE/provider/private-state edits.
  const layouts = [[direct + 9, direct + 170, 'direct-interior'], [s + 9, s + 92, 'shared-interior'],
    [s + 63, direct + 170, 'shared-adjacent-name'], [direct + 9, s + 63, 'shared-adjacent-value'],
    [rounded[0] + 7, direct + 170, 'rounded-name'], [direct + 9, rounded[0] + 7, 'rounded-value'],
    [base + 65533, direct + 170, 'nonaffine-name'], [direct + 9, base + 65533, 'nonaffine-value'],
    [s + 9, s + 9, 'same-input-alias'], [s + 9, s + 13, 'substring-input-alias']];
  function set(t, key, value, wide = false) {
    put(t, direct, bytes(key + '\0', wide));
    if (value !== null) put(t, direct + 160, bytes(value + '\0', wide));
    eq('public setter', api(t, 'SetEnvironmentVariable' + (wide ? 'W' : 'A'), [direct, value === null ? 0 : direct + 160]), 1);
  }
  const live = new Map(), initialized = new Set();
  function get(t, variant, entries) {
    const wide = variant === 2, expected = block(entries, wide);
    const p = counted(t, getters[variant], [], initialized.has(t) ? 1 : 2, 0); initialized.add(t);
    assert(p, 'fresh non-null environment block');
    eq('distinct concurrently owned copy', live.has(p), false);
    live.set(p, { expected, owner: t });
    eq('whole double-NUL block literal', read(t, p, expected.length), expected);
    return p;
  }
  function release(t, p, variant, valid = true) {
    eq('FreeEnvironmentStrings current BOOL', counted(t, frees[variant], [p], 0, valid ? 1 : 0), 1);
    if (valid) live.delete(p);
  }
  function preserve(t, label) {
    for (const [p, saved] of live) eq(label, read(t, p, saved.expected.length), saved.expected);
  }
  function audit(t, full) {
    eq('public process identity', api(t, 'GetCurrentProcessId'), pid);
    get(t, 0, ''); const initial = [...live.keys()].at(-1); release(t, initial, 0);
    const selected = full ? layouts : [layouts[4], layouts[6]];
    for (const [ng, vg, label] of selected) for (const wide of [false, true]) {
      stats.current = { pid, tid: api(t, 'GetCurrentThreadId'), wide, label }; stats.layouts.push(label);
      for (const [g, n] of guarded) put(t, g, Buffer.alloc(n, 0x93));
      const key = 'ES4576', value = ng === vg ? key : label === 'substring-input-alias' ? '4576' : wide ? '\u0141\u0162=9' : 'Ab=9';
      const valueAt = label === 'substring-input-alias' ? ng + (wide ? 4 : 2) : vg;
      put(t, ng, bytes(key + '\0IGNORE', wide)); if (ng !== valueAt) put(t, valueAt, bytes(value + '\0IGNORE', wide));
      const guards = guarded.map(([g, n]) => read(t, g, n));
      eq('create from mapped input', api(t, 'SetEnvironmentVariable' + (wide ? 'W' : 'A'), [ng, valueAt]), 1);
      // The public setters retain low-byte narrowing in the ANSI provider.
      const narrowed = wide ? [...value].map(c => String.fromCharCode(c.charCodeAt(0) & 255)).join('') : value;
      const copies = getters.map((_, v) => get(t, v, key + '=' + narrowed + '\0'));
      guarded.forEach(([g, n], i) => eq('complete mapped input guards', read(t, g, n), guards[i]));
      // Copy ownership: replacing/deleting the provider never edits old copies.
      set(t, 'es4576', 'New7'); preserve(t, 'old snapshots survive replacement');
      const changed = get(t, 2, 'es4576=New7\0');
      set(t, 'es4576', null); preserve(t, 'old snapshots survive deletion');
      const empty = get(t, 1, ''); release(t, empty, 1);
      for (const [i, p] of copies.entries()) {
        // Interior WCHAR and byte pointers are invalid generic frees under the
        // current policy. Both spellings preserve BOOL/LastError on rejection.
        for (const off of [1, 2]) for (const f of [0, 1]) release(t, p + off, f, false);
        preserve(t, 'invalid interior free leaves all live copies');
        release(t, p, i % 2); release(t, p, 1 - i % 2, false);
        preserve(t, 'sibling copies survive valid and duplicate free');
      }
      release(t, changed, 0); stats.cases++;
    }
    for (const f of [0, 1]) for (const p of [0, 0xffffffff, base + 1, s, s + 1, s + 63, rounded[0] + 7]) {
      const before = guarded.map(([g, n]) => read(t, g, n));
      release(t, p, f, false);
      guarded.forEach(([g, n], i) => eq('invalid free preserves ordinary and shared backing', read(t, g, n), before[i]));
    }
    eq('shared allocation remains live', api(t, 'HeapValidate', [heap, 0, s]), 1);
    // Current malformed-name and deletion policies are deliberately retained.
    if (full) {
      set(t, 'ES4576=part', 'V'); const p = get(t, 1, 'ES4576=part=V\0');
      set(t, 'ES4576=part', null); preserve(t, 'malformed-name copy remains owned'); release(t, p, 0);
      set(t, 'Empty4576', ''); const q = get(t, 2, 'Empty4576=\0'); set(t, 'Empty4576', null); release(t, q, 1);
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
    e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function guardedCopies(t, entries) {
    // Prime the exact allocator bin through public HeapAlloc/HeapFree. The
    // next environment copy must occupy that allocation, without changing its
    // header, rounded padding or the independently allocated neighbour.
    const processHeap = api(t, 'GetProcessHeap'); assert(processHeap);
    for (const variant of [0, 1, 2]) {
      const expected = block(entries, variant === 2), n = expected.length;
      const extent = Math.max(16, (n + 11) & ~7) - 4;
      const seed = api(t, 'HeapAlloc', [processHeap, 0, n]); assert(seed);
      const neighbour = api(t, 'HeapAlloc', [processHeap, 0, 80]); assert(neighbour);
      put(t, seed, Buffer.alloc(extent, 0xa5)); put(t, neighbour, Buffer.alloc(80, 0x97));
      const header = read(t, seed - 4, 4);
      eq('prime output bin', api(t, 'HeapFree', [processHeap, 0, seed]), 1);
      // The current allocator clears the complete recycled payload. Padding
      // is therefore zero; neither free-list links nor our old fill survives.
      const guardedOutput = Buffer.alloc(extent); expected.copy(guardedOutput);
      const p = get(t, variant, entries);
      eq('copy uses primed exact allocation', p, seed);
      eq('copy preserves allocator header', read(t, p - 4, 4), header);
      eq('whole output plus rounded padding', read(t, p, extent), guardedOutput);
      eq('independent adjacent output guard', read(t, neighbour, 80), Buffer.alloc(80, 0x97));
      release(t, p, variant % 2);
      eq('release output neighbour', api(t, 'HeapFree', [processHeap, 0, neighbour]), 1);
    }
  }
  function sparse() {
    const processHeap = api(e, 'GetProcessHeap'), held = [];
    try {
      // Occupy low arenas with real public allocations, without changing any
      // cursor/PTE. A fresh instance then exercises naturally sparse provider
      // and returned blocks. This is bounded guest allocation, not more RAM.
      for (let i = 0; i < 280 && !e.get_heap_sparse_ptr(); i++) {
        const p = api(e, 'HeapAlloc', [processHeap, 0, 256 * 1024 - 4]); assert(p); held.push(p);
      }
      assert(e.get_heap_sparse_ptr(), 'bounded public allocations reached sparse heap');
      const t = instance(); init(t, 16);
      const p = get(t, 1, '');
      assert(t.guest_to_wasm(p) >= BASE.VIRTUAL_BACKING_BASE, 'returned block really resides in sparse backing');
      release(t, p, 0);
      // Long input belongs to a public virtual allocation; returned W blocks
      // span pages. The whole literal includes both final WCHAR NULs.
      const value = 'A9='.repeat(1200), entries = 'Long4576=' + value + '\0';
      put(t, base + 1024, bytes('Long4576\0')); put(t, base + 2048, bytes(value + '\0'));
      eq('public long variable', api(t, 'SetEnvironmentVariableA', [base + 1024, base + 2048]), 1);
      guardedCopies(t, entries);
      set(t, 'Long4576', null); guardedCopies(t, ''); stats.cases++;
    } finally { for (const p of held.reverse()) eq('release low-heap pressure allocation', api(e, 'HeapFree', [processHeap, 0, p]), 1); }
  }
  return { e, api, audit, init, get, release, preserve, read, live, sparse, guardedCopies,
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    hash: () => sha(mem), authority: () => read(e, s, 128),
    close() {
      for (const [p, saved] of live) release(saved.owner, p, 0);
      for (const p of shared.reverse()) eq('free authored shared allocation', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy shared heap handle', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release public reservation', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) eq('release fixture allocation', e.guest_free(p), 1);
      vfs.closeAllDiskHandles(); for (const ctx of contexts) ctx.stopAudio?.();
    } };
}
const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
try {
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4576); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid); a.audit(last, tid === 1);
      const p = a.get(last, tid % 3, ''); a.release(a.e, p, tid % 2); // cross-instance release
    }
    const retained = a.get(last, 2, ''); a.init(last, 16); a.preserve(last, 'copy survives same-TID rejoin');
    a.audit(last, false); a.release(a.e, retained, 0);
    const cross = a.get(last, 1, '');
    b = fixture(module, 4577); const before = a.hash(), authority = a.authority(); b.audit(b.e, true);
    eq('independent process memory', a.hash(), before); eq('shared authority unrelated bytes', a.authority(), authority);
    // A numeric address in A is not a transferable allocation in B. Choose
    // A's thread arena, disjoint from B's main arena; do not assume globally
    // unique virtual pointers when process address spaces happen to coincide.
    eq('foreign pointer disjoint from live B copies', b.live.has(cross), false);
    for (const f of [0, 1]) b.release(b.e, cross, f, false);
    a.preserve(last, 'other process cannot free this copy'); a.release(last, cross, 1);
    b.close(); b = null; a.audit(a.e, false); a.guardedCopies(a.e, ''); a.sparse();
  } finally { b?.close(); a.close(); }
} finally { console.log(JSON.stringify(stats)); }
assert.equal(stats.failures, 0, 'whole Get/FreeEnvironmentStrings alias+A/W mapping and lifetime contract');
console.log('PASS authored whole environment blocks/alias/A/W/exact allocate-free-invalidfree/guards/publicPE/TIDs1..16/rejoin/two-processes');
