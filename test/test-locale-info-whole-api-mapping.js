'use strict';
// Win98 guest-memory compatibility; no host locale or environment queried.
// Public x86 A/W entry, fixed literal oracle, physical and authority guards.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE, LAYOUT_HASH } = require('../lib/region-map.generated');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const flags = new Set(process.argv.slice(2).filter(s => s.startsWith('--')));
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
// Representative existing branches, with independent literal text/count or DWORD.
// This is deliberately not a copy of the production field lookup table.
const rows = [
  [0x1002, 'United States\0', 14], [3, 'ENU\0', 4],
  [0x1d, '/\0', 2], [0x1e, ':\0', 2], [0x1f, 'M/d/yy\0', 7],
  [0x20, 'dddd, MMMM d, yyyy\0', 19], [0x1003, 'h:mm:ss tt\0', 11],
  [0x28, 'AM\0', 3], [0x29, 'PM\0', 3], [0x21, '0\0', 2],
  [0x1009, '1\0', 2], [0x100c, '6\0', 2], [0x100b, '0\0', 2],
  [0x2a, 'Monday\0', 7], [0x37, 'Sun\0', 4], [0x38, 'January\0', 8], [0x4f, 'Dec\0', 4],
  [0xe, '.\0', 2], [0xf, ',\0', 2], [0xdead, '0\0', 2],
  [0x20000005, '0\0', 2], // existing unsupported fallback ignores flags
  [0x1000dead, '0\0', 2],
  [0x80000003, 'ENU\0', 4], [0x40000003, 'ENU\0', 4],
  [0xc0001002, 'United States\0', 14], [0xc000001f, 'M/d/yy\0', 7],
  [0x2000100c, [6, 0, 0, 0], [4, 2]],
  [0xe0001009, [1, 0, 0, 0], [4, 2]],
  [0x20000021, [0, 0, 0, 0], [4, 2]],
  [0x20000003, null, 0], [0x10000003, null, 0],
  [0x2000000e, null, 0], [0x1000000f, null, 0],
  [0x20001002, null, 0], [0x10001002, null, 0],
  [0x2000001f, null, 0], [0x10000021, null, 0],
].map(([type, text, count]) => ({type, text, count}));
const overrideRows = [
  {type: 0xe, text: '::\0', count: 3}, {type: 0x4000000f, text: '_\0', count: 2},
  {type: 0x8000000e, text: '.\0', count: 2}, {type: 0xc000000f, text: ',\0', count: 2},
];
const names = ['GetLocaleInfoA', 'GetLocaleInfoW'];
const capacities = required => [...new Set([0, 1, Math.max(0, required - 1), required || 4,
  (required || 4) + 1, 80, 0x7fffffff, 0x80000000, 0xffffffff])];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...names, 'GetModuleHandleA',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'SetLocaleInfoA', 'SetLastError', 'GetLastError',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid, bridge) {
  const memory = bridge?.memory || new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], allocations = [];
  let terminal = false, heap, shared, rounded, ptes, prior;
  const authorityByte = g => bridge ? bridge.imports.shared_heap(10, g, 1, 0, 0) : systemOperation(10, g, 1, 0, 0).value;
  let literals, required, row, activeWide;
  function select(r, wide) {
    row = r; activeWide = wide;
    required = Array.isArray(r.count) ? r.count[+wide] : r.count;
    literals = Array.isArray(r.text) ? [Buffer.from(r.text), Buffer.from(r.text)]
      : r.text === null ? [Buffer.alloc(0), Buffer.alloc(0)]
      : [Buffer.from(r.text, 'latin1'), Buffer.from(r.text, 'utf16le')];
    if (r.text !== null) eq(literals[+wide].length, Array.isArray(r.text) ? 4 : required * (wide ? 2 : 1), 'literal size/count');
  }
  select(rows[0], false);
  const blocks = [], ranges = [], guards = [], entries = new Map();
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    if (bridge) Object.assign(imports.host, bridge.imports);
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
  }
  const e = instance(); mem.set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked authored canonical PE');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const pc = alloc(256), stack = alloc(512), direct = alloc(256), input = alloc(64);
  function api(t, name, args = [], exception = false) {
    assert(!terminal, 'no reentry after terminal invalid-memory call');
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    if (entries.has(name)) body.push(0xb8, ...word(entries.get(name)), 0xff, 0xd0, 0xc3);
    else body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 256); t.set_eip(pc);
    try { for (let n = 0; n < 32 && t.get_eip(); n++) t.run(128); }
    catch (error) {
      terminal = true; stats.error = { code: error.code, message: error.message };
      eq(read(t, stack, 512), frame, 'terminal whole stack');
      eq(read(t, pc, 256), code, 'terminal whole caller code');
      eq(t.get_eax() >>> 0, entries.get(name) ?? 0x81234567, 'terminal return unpublished (MOV EAX public entry)');
      eq(t.get_esp() >>> 0, stack + 252 - args.length * 4, 'terminal stdcall frame retained');
      for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'terminal ' + r);
      if (!exception) throw error;
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'terminal shared authority error'); return null;
    }
    assert(!exception, 'expected terminal shared error');
    eq(t.get_eip(), 0, 'bounded actual x86 return'); eq(t.get_yield_reason(), 0, 'synchronous call');
    eq(t.get_esp() >>> 0, stack + 260, 'stdcall removes exactly the public arguments');
    eq(read(t, stack, 512), frame, 'entire stack guards'); eq(read(t, pc, 256), code, 'entire caller code');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans'); eq(t.guest_span_overflow_count(), 0, 'no overflow');
    return t.get_eax() >>> 0;
  }
  // Inspect the native PE export directly. No GetProcAddress fixture/helper.
  put(e, input, Buffer.from('kernel32.dll\0'));
  const kernel = api(e, 'GetModuleHandleA', [input]), u32 = p => e.guest_read32(p) >>> 0;
  eq(u32(kernel) & 0xffff, 0x5a4d, 'native PE MZ'); const nt = kernel + u32(kernel + 0x3c);
  eq(u32(nt), 0x4550, 'native PE signature'); const dir = kernel + u32(nt + 120), count = u32(dir + 24);
  assert(count && count < 4096);
  for (let i = 0; i < count; i++) {
    const p = kernel + u32(kernel + u32(dir + 32) + i * 4); let name = '';
    for (let j = 0; j < 128; j++) { const c = e.guest_read8(p + j); if (!c) break; name += String.fromCharCode(c); }
    if (!names.includes(name)) continue;
    const ord = kernel + u32(dir + 36) + i * 2, index = e.guest_read8(ord) | e.guest_read8(ord + 1) << 8;
    const entry = kernel + u32(kernel + u32(dir + 28) + index * 4);
    const thunk = e.guest_read8(entry) === 0xe9 ? (entry + 5 + (u32(entry + 1) | 0)) >>> 0 : entry;
    eq(u32(thunk + 4), require('../src/api_table.json').find(r => r.name === name).id, 'canonical public export thunk');
    entries.set(name, entry);
  }
  eq(entries.size, 2, 'both public exports');
  function guard(g, n, authority = false, raw = false) {
    const locations = authority ? null : Array.from({ length: n }, (_, i) => raw ? g + i : e.guest_to_wasm(g + i) >>> 0);
    const segments = [];
    if (locations) for (let i = 0; i < n;) {
      let end = i + 1; while (end < n && locations[end] === locations[i] + end - i) end++;
      segments.push({ offset: i, p: locations[i], n: end - i }); i = end;
    }
    const seed = Buffer.from(Array.from({ length: n }, (_, i) => (i * 17 + guards.length * 31 + 0xa7) & 255));
    const v = { g, n, locations, segments, seed, read: () => authority
      ? Buffer.from(Array.from({ length: n }, (_, i) => authorityByte(g + i)))
      : Buffer.concat(segments.map(s => Buffer.from(mem.subarray(s.p, s.p + s.n)))), fill: bytes => authority
      ? put(e, g, bytes) : segments.forEach(s => mem.set(bytes.subarray(s.offset, s.offset + s.n), s.p)) };
    guards.push(v); return v;
  }
  guard(direct, 256);
  guard(input, 64);
  const sink = guard(0xb0, 160, false, true);
  eq(e.guest_to_wasm(0x35000000), 0xf0, 'existing invalid ordinary pointer sentinel');
  const base = 0x30000000, decoy = 0x30800000, alias = 0x30200000;
  function setup() {
    heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    const sa = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; };
    shared = sa(64); eq(sa(64), shared + 64, 'adjacent live allocations'); guard(shared, 128, true);
    rounded = sa(1); for (let i = 1; i < 16; i++) eq(sa(1), rounded + i * 8, 'rounded one-byte adjacency');
    eq(api(e, 'HeapSize', [heap, 0, rounded]), 1, 'requested extent stays one'); guard(rounded, 128, true);
    for (const p of [base, decoy, base + 65536, alias]) {
      eq(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'owned sparse allocation'); ranges.push(p);
    }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine backing');
    guard(base + 61440, 8192); guard(decoy, 65536); guard(base, 4096);
    // Existing authored-memory PTE helper pattern, using current generated layout.
    ptes = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
    prior = [Atomics.load(ptes, alias >>> 12), Atomics.load(ptes, (alias >>> 12) + 1)];
    for (let i = 0; i < 2; i++) Atomics.store(ptes, (alias >>> 12) + i, Atomics.load(ptes, base >>> 12));
    eq(e.guest_to_wasm(alias), e.guest_to_wasm(base), 'distinct VAs share one physical page');
    put(e, base + 32, Buffer.from([0x19, 0xa7])); eq(read(e, alias + 32, 2), Buffer.from([0x19, 0xa7]), 'independent positive alias read');
    put(e, alias + 33, Buffer.from([0x5c])); eq(read(e, base + 32, 2), Buffer.from([0x19, 0x5c]), 'independent positive alias write');
    eq(read(e, alias + 4096 + 32, 2), Buffer.from([0x19, 0x5c]), 'second alias page independently rejoins same physical memory');
  }
  function query(t, wide, p, cap, label, sentinel = false, locale = 0x0409) {
    stats.current = { pid, tid: t.get_current_thread_id(), wide, type: row.type, p, cap, label, locale }; stats.cases++;
    const expected = guards.map(v => Buffer.from(v.seed));
    guards.forEach((v, i) => v.fill(expected[i]));
    const error = (cap | 0) < 0 ? 87 : cap && !p ? 122 : row.text === null ? 1004 : cap && cap < required ? 122 : null;
    const writes = !error && cap !== 0, literal = literals[+wide];
    if (writes && sentinel) {
      // Each existing ordinary miss clears its four-byte sentinel; the final
      // unit is NUL (numeric final DWORD is 0 or 1 or 6).
      const x = expected[guards.indexOf(sink)]; x.fill(0, 64, 68);
      if (Array.isArray(row.text)) literal.copy(x, 64);
    }
    if (writes && !sentinel) for (let i = 0; i < literal.length; i++) {
      const g = p + i, authority = g >= 0x80000000 && g < 0x81000000;
      const physical = authority ? null : e.guest_to_wasm(g) >>> 0;
      let found = false;
      guards.forEach((v, j) => {
        const segment = authority ? null : v.segments.find(s => physical >= s.p && physical < s.p + s.n);
        const k = authority ? (!v.locations ? g - v.g : -1) : segment ? segment.offset + physical - segment.p : -1;
        if (k >= 0 && k < v.n) { expected[j][k] = literal[i]; found = true; }
      });
      assert(found, 'literal output lies in guarded owned memory');
    }
    api(t, 'SetLastError', [0x76543210]);
    eq(api(t, names[+wide], [locale, row.type, p, cap]), error ? 0 : required, 'literal TCHAR return count');
    eq(api(t, 'GetLastError'), error ?? 0x76543210, 'existing LastError and precedence');
    guards.forEach((v, i) => eq(v.read(), expected[i], 'full physical/allocation guard ' + i));
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function audit(t, mapped, full, overrides = false) {
    eq(api(t, 'GetCurrentProcessId'), pid, 'real process');
    const cases = overrides ? overrideRows : flags.has('--numeric-only') ? rows.filter(r => r.type === 0x2000100c) : rows;
    for (const r of cases) for (const wide of [false, true]) {
      select(r, wide);
      for (const cap of (full ? capacities(required) : [required || 4])) {
        query(t, wide, direct + 31, cap, 'ordinary');
        if (full) {
          query(t, wide, 0, cap, 'NULL precedence');
          query(t, wide, 0x35000000, cap, 'ordinary sentinel policy', true);
          if (!cap || cap < required || (cap | 0) < 0 || !required)
            query(t, wide, 0x80fffff0, cap, 'invalid shared no access');
        }
      }
      if (full) for (const locale of [0, 0x407, 0x400, 0x800, 0xffffffff]) query(t, wide, direct + 31, required || 4, 'ignored locale', false, locale);
      if (!mapped) continue;
      const len = literals[+wide].length;
      const locations = [[shared + 16, 'shared interior'], [shared + 63, 'first unit split'],
        [shared + 63 - Math.max(0, len - (wide ? 2 : 1)), 'NUL unit split'],
        [rounded + 7, 'rounded requested one'], [base + 65535, 'nonaffine first unit'],
        [base + 65535 - Math.floor(len / 2), 'nonaffine interior'],
        [base + 65535 - Math.max(0, len - (wide ? 2 : 1)), 'nonaffine NUL unit'],
        [alias + 127, 'physical alias'], [alias + 4095, 'alias boundary']];
      for (const [p, label] of (full ? locations : locations.slice(0, 2)))
        query(t, wide, p, required || 4, label);
      if (full && [3, 0xe, 0x1002, 0x2000100c].includes(r.type)) for (let cut = 0; cut < len; cut++) {
        query(t, wide, shared + 63 - cut, required, 'each shared unit cut ' + cut);
        query(t, wide, rounded + 63 - cut, required, 'each rounded unit cut ' + cut);
        query(t, wide, base + 65535 - cut, required, 'each nonaffine unit cut ' + cut);
        query(t, wide, alias + 4095 - cut, required, 'each alias unit cut ' + cut);
      }
    }
  }
  return { e, api, setup, audit, query, init,
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    hash: () => sha(mem), token: () => shared + 16,
    override(t) {
      put(t, input, Buffer.from('::\0')); eq(api(t, 'SetLocaleInfoA', [0x409, 0xe, input]), 1, 'ordinary qualified separator setup');
      select(rows.find(r => r.type === 0xf), false);
      query(t, false, direct + 31, 2, 'existing key but missing override value fallback');
      put(t, input, Buffer.from('_\0')); eq(api(t, 'SetLocaleInfoA', [0x409, 0xf, input]), 1, 'ordinary qualified thousand setup');
    },
    update(t) {
      put(t, input, Buffer.from(';\0')); eq(api(t, 'SetLocaleInfoA', [0x409, 0xe, input]), 1, 'public mutable provider update');
      for (const wide of [false, true]) {
        select({ type: 0xe, text: ';\0', count: 2 }, wide);
        query(t, wide, direct + 31, 2, 'current provider value after update');
        if (shared) query(t, wide, shared + 63, 2, 'current provider value split after update');
      }
    },
    cross(t, p) { for (const wide of [false, true]) {
      select(rows[1], wide); const b = Buffer.alloc(64, 0xa7); put(t, p, b); literals[+wide].copy(b);
      api(t, 'SetLastError', [0x76543210]); eq(api(t, names[+wide], [0x407, 3, p, 4]), 4, 'cross-process shared token output');
      eq(Buffer.from(Array.from({ length: 64 }, (_, i) => authorityByte(p + i))), b, 'cross-process literal authority');
      eq(api(t, 'GetLastError'), 0x76543210, 'cross-process LastError');
    } },
    terminal() {
      const tail = api(e, 'HeapAlloc', [heap, 8, 64]); assert(tail); blocks.push(tail);
      const wide = !flags.has('--ansi'), first = flags.has('--first-invalid');
      const nul = flags.has('--nul-invalid'), middle = flags.has('--middle-invalid');
      const numeric = flags.has('--numeric'), provider = flags.has('--provider');
      const selected = numeric ? rows.find(r => r.type === 0x2000100c) : provider ? overrideRows[0] : rows[1];
      if (provider) this.override(e);
      select(selected, wide);
      const t = middle ? instance() : e;
      if (middle) { init(t, 16); eq(api(t, 'GetCurrentThreadId'), 16, 'terminal real TID16'); }
      const unit = numeric ? 4 : provider ? 1 : wide ? 2 : 1;
      const len = literals[+wide].length;
      const p = first ? tail + 64 : middle ? tail + 64 - (numeric ? 2 : wide ? 3 : 2) : nul ? tail + 64 - (len - 1) : tail + 63;
      put(e, tail, Buffer.alloc(64, 0xa7)); api(t, 'SetLastError', [0x76543210]);
      stats.current = { pid, tid: t.get_current_thread_id(), wide, p, label: 'fresh terminal invalid output', first, middle, nul, numeric, provider };
      api(t, names[+wide], [0x409, selected.type, p, required], true);
      const expected = Buffer.alloc(64, 0xa7), available = 64 - (p - tail);
      const written = Math.floor(Math.max(0, available) / unit) * unit;
      literals[+wide].copy(expected, p - tail, 0, written);
      eq(Buffer.from(Array.from({ length: 64 }, (_, i) => authorityByte(tail + i))), expected, 'failing unit atomicity/earlier writes/provider byte order');
      eq(t.test_get_last_error() >>> 0, 0x76543210, 'terminal LastError unchanged'); stats.terminal = true;
    },
    close() {
      if (!terminal) {
        if (ptes) prior.forEach((v, i) => Atomics.store(ptes, (alias >>> 12) + i, v));
        for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free owned shared allocation');
        if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'destroy owned heap');
        for (const p of ranges.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'free owned sparse range');
        for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free owned ordinary allocation');
      }
      vfs.closeAllDiskHandles(); contexts.forEach(ctx => ctx.stopAudio?.());
    } };
}
function main() {
  const wasm = fs.readFileSync(process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm');
  eq(require('../tools/region-layout-hash').readSection(wasm), LAYOUT_HASH, 'current layout');
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4740); let b;
  try {
    a.audit(a.e, false, true); stats.ordinaryBaseline = stats.cases;
    if (flags.has('--terminal')) { a.setup(); a.terminal(); return; }
    const mapped = !flags.has('--ordinary'); if (mapped) a.setup();
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq(a.api(last, 'GetCurrentThreadId'), tid, 'real TID'); stats.tids.push(tid);
      a.audit(last, mapped, tid === 1);
      a.api(last, 'SetLastError', [0x65430000 + tid]);
      if (tid !== 1) { a.query(a.e, false, 0, 0, 'authority switches back to TID1'); eq(a.api(last, 'GetLastError'), 0x65430000 + tid, 'thread LastError isolation'); }
    }
    const before = a.hash(); b = fixture(module, 4741); if (mapped) b.setup();
    b.audit(b.e, mapped, false); if (mapped) b.cross(b.e, a.token());
    b.close(); b = null; eq(a.hash(), before, 'independent 512MiB process memory unchanged');
    a.init(last, 16); a.audit(last, mapped, false); stats.authorityRejoin = true;
    a.override(a.e); a.audit(a.e, mapped, true, true); a.audit(last, mapped, false, true);
    a.update(last);
    stats.mutableOverrides = true;
  } finally { b?.close(); a.close(); stats.closed = true; }
}
function suite() {
  if (['--whole', '--ordinary', '--terminal'].some(flag => flags.has(flag))) return main();
  // Fatal authority errors close their process. Run each error role in a fresh
  // child, after the whole matrix child has released its two process memories.
  const { spawnSync } = require('node:child_process');
  const modulePath = process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm';
  const modes = [['--whole'], ['--async-provider']];
  for (const width of [[], ['--ansi']]) for (const role of [[], ['--first-invalid'], ['--middle-invalid'], ['--nul-invalid']]) {
    modes.push(['--terminal', ...width, ...role]);
  }
  modes.push(['--terminal', '--numeric'], ['--terminal', '--numeric', '--ansi', '--middle-invalid'], ['--terminal', '--provider'], ['--terminal', '--provider', '--nul-invalid']);
  for (const mode of modes) {
    const child = spawnSync(process.execPath, [__filename, modulePath, ...mode], { stdio: 'inherit', timeout: 60000 });
    assert.equal(child.error, undefined, 'finite fresh process ' + mode.join(' '));
    assert.equal(child.signal, null, 'no cancelled child ' + mode.join(' '));
    assert.equal(child.status, 0, 'fresh process ' + mode.join(' '));
  }
  stats.freshProcesses = modes.length;
  stats.closed = true;
}
// The provider still owns mutable registry data. Exercise its asynchronous
// broker completion as well as local imports; do not cache or copy its value
// into the getter. Only authored registry and heap imports cross this broker.
async function asyncProvider() {
  const RPC = require('../lib/guest-rpc');
  const sigs = Object.fromEntries(['reg_open_key', 'reg_create_key', 'reg_query_value',
    'reg_set_value', 'reg_close_key', 'shared_heap'].map(n =>
    [n, require('../lib/host-import-sigs.generated.json').sigs[n]]));
  if (!isMainThread) {
    const bridge = RPC.createWorkerImports(workerData.memory, sigs,
      m => parentPort.postMessage(m), { slot: 3 });
    const a = fixture(workerData.module, 4742,
      { memory: workerData.memory, imports: bridge.imports.host });
    try {
      a.setup(); a.override(a.e);
      const t = a.thread(2); eq(a.api(t, 'GetCurrentThreadId'), 2, 'broker real TID2');
      a.audit(t, true, true, true);
      a.init(t, 2); a.audit(t, true, false, true);
      a.update(t);
      stats.asyncProvider = true;
    } finally { a.close(); stats.closed = true; }
    parentPort.postMessage({ t: 'locale-done', stats }); parentPort.close(); return;
  }
  const bytes = fs.readFileSync(process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm');
  const module = new WebAssembly.Module(bytes);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(), ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e;
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length)), 'checked broker authority PE'); e.set_api_log(0);
  let delayed = 0, done;
  const broker = RPC.createMainBroker(memory, { ...imports.host,
    reg_query_value: async (...args) => {
      await new Promise(resolve => setTimeout(resolve, 1)); delayed++;
      return imports.host.reg_query_value(...args);
    } }, sigs);
  const worker = new Worker(__filename, { workerData: { module, memory, localeProvider: true } });
  try {
    await new Promise((resolve, reject) => {
      worker.on('error', reject);
      worker.on('message', m => {
        if (m.t === 'rpc') broker.serveRpc(m.slot);
        else if (m.t === 'calls') broker.serveCalls(m);
        else if (m.t === 'locale-done') done = m.stats;
      });
      worker.on('exit', code => code === 0 ? resolve() : reject(Error('provider Worker exit ' + code)));
    });
    assert(done?.asyncProvider && done.closed, 'provider Worker closed after assertions');
    assert(delayed > 0, 'actual Promise provider completions');
    Object.assign(stats, { asyncProviderWorker: done, delayedProviderCalls: delayed, closed: true });
  } finally { await worker.terminate(); vfs.closeAllDiskHandles(); ctx.stopAudio?.(); }
}
async function run() {
  try {
    if (workerData?.localeProvider || flags.has('--async-provider')) await asyncProvider();
    else suite();
    console.log(JSON.stringify(stats)); console.log('PASS existing GetLocaleInfo A/W whole output contract');
  } catch (error) { console.log(JSON.stringify(stats)); console.error(error.stack || error); process.exitCode = 1; }
}
run();
