'use strict';
// Authored guest-buffer Win98 API compatibility. Built-in C:/D: provider retained.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { BASE, SIZE, LAYOUT_HASH } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const flags = new Set(process.argv.slice(2).filter(s => s.startsWith('--')));
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
// Independent complete root lists, including each root NUL and final NUL.
const fixtures = [
  { assignments: [], required: 9, a: '433a5c00443a5c0000', w: '43003a005c00000044003a005c0000000000' },
  { assignments: ['z', 'e', 'A', 'not-a-letter'], required: 21,
    a: '413a5c00433a5c00443a5c00453a5c005a3a5c0000',
    w: '41003a005c00000043003a005c00000044003a005c00000045003a005c0000005a003a005c0000000000' }
];
const names = ['GetLogicalDriveStringsA', 'GetLogicalDriveStringsW'];
const capacities = required => [0, 1, required - 1, required, required + 1, 260,
  0x7fffffff, 0x80000000, 0xffffffff];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...names, 'GetModuleHandleA',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'GetLogicalDrives', 'SetLastError', 'GetLastError',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], allocations = [];
  let terminal = false, heap, shared, rounded, ptes, prior;
  let literals, required;
  function select(index) { const f = fixtures[index]; vfs.driveTypes = new Map(f.assignments.map(c => [c, 3])); required = f.required; literals = [Buffer.from(f.a, 'hex'), Buffer.from(f.w, 'hex')];
    eq(literals[0].length, required, 'independent ANSI size'); eq(literals[1].length, required * 2, 'independent WCHAR size'); }
  select(0);
  const blocks = [], ranges = [], guards = [], entries = new Map();
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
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
      ? Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, g + i, 1, 0, 0).value))
      : Buffer.concat(segments.map(s => Buffer.from(mem.subarray(s.p, s.p + s.n)))), fill: bytes => authority
      ? put(e, g, bytes) : segments.forEach(s => mem.set(bytes.subarray(s.offset, s.offset + s.n), s.p)) };
    guards.push(v); return v;
  }
  guard(direct, 256);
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
  function query(t, wide, p, cap, label, sentinel = false) {
    stats.current = { pid, tid: t.get_current_thread_id(), wide, p, cap, label }; stats.cases++;
    const expected = guards.map(v => Buffer.from(v.seed));
    guards.forEach((v, i) => v.fill(expected[i]));
    const writes = p !== 0 && (cap >>> 0) >= required, literal = literals[+wide];
    if (writes && sentinel) {
      // Existing g2w invalid translation clears its four-byte sentinel, and
      // the final ANSI/WCHAR NUL leaves all four bytes zero.
      expected[guards.indexOf(sink)].fill(0, 64, 68);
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
      assert(found, 'oracle output lies in guarded owned memory');
    }
    api(t, 'SetLastError', [0x76543210]);
    eq(api(t, names[+wide], [cap, p]), (cap >>> 0) < required ? required : p === 0 ? 0 : required - 1, 'literal TCHAR return count');
    eq(api(t, 'GetLastError'), !p && (cap >>> 0) >= required ? 87 : 0x76543210, 'existing LastError policy');
    guards.forEach((v, i) => eq(v.read(), expected[i], 'full backing/allocation guard ' + i));
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function audit(t, mapped, full) {
    eq(api(t, 'GetCurrentProcessId'), pid, 'real process');
    for (let assignment = 0; assignment < fixtures.length; assignment++) {
      select(assignment); eq(api(t, 'GetLogicalDrives'), assignment ? 0x0200001d : 12, 'unchanged actual provider');
      for (const wide of [false, true]) {
      for (const cap of (full ? capacities(required) : [0, required - 1, required, 0x80000000])) {
        query(t, wide, direct + 31, cap, 'ordinary'); query(t, wide, 0, cap, 'NULL no access');
        query(t, wide, 0x35000000, cap, 'invalid ordinary sentinel policy', true);
        if ((cap >>> 0) < required) query(t, wide, 0x80fffff0, cap, 'invalid shared short no access');
      }
      if (!mapped) continue;
      const locations = [[shared + 16, 'shared interior'], [shared + 63, 'first WCHAR split'],
        [shared + 63 - (required - 1) * 2, 'final NUL WCHAR split'], [rounded + 7, 'rounded requested one'],
        [base + 65535, 'nonaffine WCHAR split'], [alias + 127, 'physical alias'],
        [alias + 4095, 'physical alias page boundary']];
      for (const [p, label] of locations) for (const cap of (full ? [required - 1, required, 0x80000000] : [required])) query(t, wide, p, cap, label);
      if (full) for (let cut = 0; cut < literals[+wide].length; cut++) {
        query(t, wide, shared + 63 - cut, required, 'each shared character/terminator boundary ' + cut);
        query(t, wide, rounded + 63 - cut, 0x80000000, 'each rounded boundary ' + cut);
      }
      if (full) for (let cut = 0; cut < literals[+wide].length; cut++) {
        query(t, wide, base + 65535 - cut, required, 'each nonaffine character/terminator boundary ' + cut);
        query(t, wide, alias + 4095 - cut, required, 'each physical alias character/terminator boundary ' + cut);
      }
    }
    }
    select(0);
  }
  return { e, api, setup, audit, query, init,
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    hash: () => sha(mem), token: () => shared + 16,
    cross(t, p) { for (const wide of [false, true]) {
      const b = Buffer.alloc(64, 0xa7); put(t, p, b); literals[+wide].copy(b);
      api(t, 'SetLastError', [0x76543210]); eq(api(t, names[+wide], [0xffffffff, p]), required - 1, 'cross-process shared token output');
      eq(Buffer.from(Array.from({ length: 64 }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value)), b, 'cross-process literal authority');
      eq(api(t, 'GetLastError'), 0x76543210, 'cross-process LastError');
    } },
    terminal() {
      const tail = api(e, 'HeapAlloc', [heap, 8, 64]); assert(tail); blocks.push(tail);
      const wide = !flags.has('--ansi'), first = flags.has('--first-invalid');
      const nul = flags.has('--nul-invalid'), middle = flags.has('--middle-invalid');
      const t = middle ? instance() : e;
      if (middle) { init(t, 16); eq(api(t, 'GetCurrentThreadId'), 16, 'terminal real TID16'); }
      const p = first ? tail + 64 : middle ? tail + (wide ? 57 : 60) : nul ? tail + (wide ? 47 : 56) : tail + 63;
      put(e, tail, Buffer.alloc(64, 0xa7)); api(t, 'SetLastError', [0x76543210]);
      stats.current = { pid, tid: t.get_current_thread_id(), wide, p, label: 'fresh terminal invalid output', first, middle, nul };
      api(t, names[+wide], [required, p], true);
      const expected = Buffer.alloc(64, 0xa7);
      if (middle) literals[+wide].copy(expected, p - tail, 0, wide ? 6 : 4);
      else if (nul && !first) literals[+wide].copy(expected, p - tail, 0, wide ? 16 : 8);
      else if (!first && !wide) expected[63] = 67;
      eq(Buffer.from(Array.from({ length: 64 }, (_, i) => systemOperation(10, tail + i, 1, 0, 0).value)), expected, 'preserved partial WCHAR atomicity/error access order');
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
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4720); let b;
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
    const before = a.hash(); b = fixture(module, 4721); if (mapped) b.setup();
    b.audit(b.e, mapped, false); if (mapped) b.cross(b.e, a.token());
    b.close(); b = null; eq(a.hash(), before, 'independent 512MiB process memory unchanged');
    a.init(last, 16); a.audit(last, mapped, false); stats.authorityRejoin = true;
  } finally { b?.close(); a.close(); stats.closed = true; }
}
function suite() {
  if (['--whole', '--ordinary', '--terminal'].some(flag => flags.has(flag))) return main();
  // Fatal authority errors close their process. Run each error role in a fresh
  // child, after the whole matrix child has released its two process memories.
  const { spawnSync } = require('node:child_process');
  const modulePath = process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm';
  const modes = [['--whole']];
  for (const width of [[], ['--ansi']]) for (const role of [[], ['--first-invalid'], ['--middle-invalid'], ['--nul-invalid']]) {
    modes.push(['--terminal', ...width, ...role]);
  }
  for (const mode of modes) {
    const child = spawnSync(process.execPath, [__filename, modulePath, ...mode], { stdio: 'inherit', timeout: 45000 });
    assert.equal(child.error, undefined, 'finite fresh process ' + mode.join(' '));
    assert.equal(child.signal, null, 'no cancelled child ' + mode.join(' '));
    assert.equal(child.status, 0, 'fresh process ' + mode.join(' '));
  }
  stats.freshProcesses = modes.length;
  stats.closed = true;
}
try { suite(); console.log(JSON.stringify(stats)); console.log('PASS existing LogicalDriveStrings A/W whole output contract'); }
catch (error) { console.log(JSON.stringify(stats)); console.error(error.stack || error); process.exitCode = 1; }
