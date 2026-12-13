'use strict';
// Authored guest PE/VFS only: Win98 guest module lookup compatibility.
// Literal expectations preserve today's selection and LastError policies;
// this does not assert modern Windows semantics.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { systemOperation } = require('../lib/shared-heap');
const boot = require('../lib/process-boot');
const { BASE, SIZE, LAYOUT_HASH } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const encode = (s, wide) => Buffer.from(s, wide ? 'utf16le' : 'latin1');
const flags = new Set(process.argv.slice(2).filter(s => s.startsWith('--')));
const stats = { cases: 0, checks: 0, tids: [], asyncLookups: 0, terminal: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const names = ['GetModuleHandleA', 'GetModuleHandleW'];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...names, 'GetModuleFileNameA', 'GetModuleFileNameW',
  'LoadLibraryA', 'LoadLibraryW', 'FreeLibrary', 'GetProcAddress', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapFree',
  'HeapDestroy', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

// Two owned, position-independent DLLs with a real export and DllMain. No
// original assets, surrogate system DLLs, external files or invented handles.
function tinyDll(base, value) {
  const b = Buffer.alloc(1024), o = 0x58, section = o + 224, raw = r => r - 0x1000 + 512;
  b.write('MZ'); b.writeUInt32LE(0x40, 0x3c); b.write('PE\0\0', 0x40);
  b.writeUInt16LE(0x14c, 0x44); b.writeUInt16LE(1, 0x46); b.writeUInt16LE(224, 0x54); b.writeUInt16LE(0x210f, 0x56);
  b.writeUInt16LE(0x10b, o); b.writeUInt32LE(0x1000, o + 16); b.writeUInt32LE(base, o + 28);
  b.writeUInt32LE(4096, o + 32); b.writeUInt32LE(512, o + 36); b.writeUInt32LE(8192, o + 56);
  b.writeUInt32LE(512, o + 60); b.writeUInt16LE(2, o + 68); b.writeUInt32LE(16, o + 92);
  b.writeUInt32LE(0x1080, o + 96); b.writeUInt32LE(128, o + 100);
  b.write('.text', section); b.writeUInt32LE(4096, section + 8); b.writeUInt32LE(0x1000, section + 12);
  b.writeUInt32LE(512, section + 16); b.writeUInt32LE(512, section + 20); b.writeUInt32LE(0xe0000060, section + 36);
  Buffer.from([0xb8, 1, 0, 0, 0, 0xc2, 12, 0]).copy(b, raw(0x1000));
  Buffer.from([0xb8, ...word(value), 0xc3]).copy(b, raw(0x1020));
  for (const [off, v] of [[12, 0x10e0], [16, 1], [20, 1], [24, 1], [28, 0x10b0], [32, 0x10b4], [36, 0x10b8]])
    b.writeUInt32LE(v, raw(0x1080) + off);
  b.writeUInt32LE(0x1020, raw(0x10b0)); b.writeUInt32LE(0x10c0, raw(0x10b4));
  b.write('OwnedValue\0', raw(0x10c0)); b.write('owned.dll\0', raw(0x10e0)); return b;
}
const dllImages = [tinyDll(0x10000000, 0x19384756), tinyDll(0x11000000, 0x29485766), tinyDll(0x12000000, 0x39586776)];

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], allocations = [];
  const exe = pid === 4688 ? 'D:\\Owned\\Alpha.exe' : 'E:\\Other\\Beta.exe';
  const dllPaths = [exe.slice(0, exe.lastIndexOf('\\') + 1) + 'Probe.dll', 'C:\\Owned\\S#cond.dll', 'C:\\Second\\Probe.dll'];
  let terminal = false;
  dllPaths.forEach((p, i) => {
    if (flags.has('--provider')) vfs.setProviderFile(p, { length: dllImages[i].length, provider: {
      size: dllImages[i].length, tryRead: () => null,
      async readRange(off, n) { stats.providerReads = (stats.providerReads || 0) + 1; await new Promise(resolve => setImmediate(resolve)); return dllImages[i].subarray(off, off + n); },
    } });
    else vfs.files.set(p.toLowerCase(), { data: dllImages[i] });
  });
  vfs.cwd = exe.slice(0, exe.lastIndexOf('\\') + 1).toLowerCase();
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const t = new WebAssembly.Instance(module, imports).exports; ctx.exports = t; contexts.push(ctx); return t;
  }
  const e = instance(); mem.set(image, e.get_staging());
  assert(boot.checkLoadPeEntry(e.load_pe(image.length)), 'checked canonical authored PE');
  e.set_api_log(0); e.set_process_id(pid);
  boot.setExeName(e, memory.buffer, exe.slice(3)); boot.setExeDrive(e, exe);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const pc = alloc(256), stack = alloc(512), direct = alloc(32768), inputs = alloc(1024);
  const longInput = alloc(70000);
  async function api(t, name, args = [], options = {}) {
    assert(!terminal, 'no guest reentry after terminal error');
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    if (options.address) body.push(0xb8, ...word(options.address), 0xff, 0xd0, 0xc3);
    else body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(512, 0x6d); frame.writeUInt32LE(0, 256); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 252 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 256); t.set_eip(pc);
    try {
      for (let n = 0; n < 32 && t.get_eip(); n++) {
        t.run(128);
        if (t.get_yield_reason() === 5) {
          assert(['LoadLibraryA', 'LoadLibraryW', 'FreeLibrary'].includes(name));
          await boot.handleLoadLibraryYield({ exports: t, memoryBuffer: memory.buffer, exeBytes: image,
            findDll: async (file, full) => {
              stats.asyncLookups++; await new Promise(resolve => setImmediate(resolve));
              const p = boot.absoluteModulePath(t, full).toLowerCase();
              return vfs.files.has(p) ? await vfs.materialize(p) : null;
            } });
        }
      }
    } catch (error) {
      terminal = true;
      eq(read(t, stack, 512), frame, 'terminal whole stack');
      eq(t.get_eax() >>> 0, 0x81234567, 'terminal EAX unpublished');
      eq(t.get_esp() >>> 0, stack + 252 - args.length * 4, 'terminal frame retained');
      for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'terminal nonvolatile ' + r);
      if (!options.exception) throw error;
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'terminal authority failure'); return null;
    }
    assert(!options.exception, 'expected terminal authority error');
    eq(t.get_eip(), 0, 'finite x86 return'); eq(t.get_yield_reason(), 0, 'completed public call');
    eq(t.get_esp() >>> 0, stack + 260, 'stdcall');
    // The production async DLL loader uses a scratch stack for DllMain.
    if (!name.startsWith('LoadLibrary') && name !== 'FreeLibrary') eq(read(t, stack, 512), frame, 'whole call stack');
    eq(read(t, pc, 256), code, 'whole call code');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    eq(t.guest_span_cursor_bytes(), 0, 'span cleanup'); eq(t.guest_span_overflow_count(), 0, 'span overflow');
    return t.get_eax() >>> 0;
  }
  const shared = [], ranges = [], guards = [];
  let heap, s, rounded, base, alias, ptes, prior;
  function guard(g, n, sharedView = false) {
    const locations = sharedView ? null : Array.from({ length: n }, (_, i) => e.guest_to_wasm(g + i) >>> 0);
    const v = { g, n, locations, read: () => sharedView ? Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, g + i, 1, 0, 0).value))
      : Buffer.from(locations.map(p => mem[p])), fill: () => sharedView ? put(e, g, Buffer.alloc(n, 0xa7)) : locations.forEach(p => { mem[p] = 0xa7; }) };
    guards.push(v); return v;
  }
  guard(direct, 32768); guard(inputs, 1024);
  async function setup() {
    heap = await api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    async function sa(n) { const p = await api(e, 'HeapAlloc', [heap, 8, n]); assert.equal(p >>> 24, 0x80); shared.push(p); return p; }
    s = await sa(64); eq(await sa(64), s + 64, 'adjacent actual shared allocations'); guard(s, 128, true);
    rounded = await sa(1); for (let i = 1; i < 16; i++) eq(await sa(1), rounded + i * 8, 'rounded shared adjacency');
    eq(await api(e, 'HeapSize', [heap, 0, rounded]), 1, 'requested extent remains one'); guard(rounded, 128, true);
    base = 0x30000000; alias = base + 0x200000;
    for (const p of [base, base + 0x800000, base + 65536, alias]) {
      eq(await api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'public sparse allocation'); ranges.push(p);
    }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine output pages');
    guard(base + 61440, 8192); guard(base + 0x800000, 4096); guard(base, 4096);
    // Existing authored-process PTE helper pattern; never host or foreign PTEs.
    ptes = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
    prior = Atomics.load(ptes, alias >>> 12); Atomics.store(ptes, alias >>> 12, Atomics.load(ptes, base >>> 12));
    eq(e.guest_to_wasm(alias), e.guest_to_wasm(base), 'distinct addresses same physical page');
    put(e, base + 32, Buffer.from([0x19, 0xa7])); eq(read(e, alias + 32, 2), Buffer.from([0x19, 0xa7]), 'positive alias read oracle');
    put(e, alias + 33, Buffer.from([0x5c])); eq(read(e, base + 32, 2), Buffer.from([0x19, 0x5c]), 'positive alias write oracle');
  }
  let handles, kernel, user;
  async function lookup(t, wide, text, expected, p = direct + 128, label = 'ordinary', options = {}) {
    stats.current = { pid, wide, text, p, label }; stats.cases++;
    for (const v of guards) v.fill();
    if (text !== null && !options.invalid) put(t, p, encode(text + '\0', wide));
    const before = guards.map(v => v.read());
    const extra = options.guardBytes ? read(t, p, options.guardBytes) : null;
    const fetches = [stats.asyncLookups, stats.providerReads || 0];
    await api(t, 'SetLastError', [0x76543210]);
    eq(await api(t, names[+wide], [text === null ? 0 : p], options), expected, 'literal module selection');
    for (let i = 0; i < guards.length; i++) eq(guards[i].read(), before[i], 'complete input/backing guard ' + i);
    if (extra) eq(read(t, p, options.guardBytes), extra, 'complete additional input guard');
    eq(await api(t, 'GetLastError'), 0x76543210, 'existing LastError preserved');
    eq([stats.asyncLookups, stats.providerReads || 0], fetches, 'lookup preserves provider/cache policy');
  }
  async function load() {
    handles = [];
    for (let i = 0; i < dllPaths.length; i++) {
      put(e, inputs, encode(i === 0 ? 'Probe.dll\0' : dllPaths[i] + '\0', false));
      const h = await api(e, 'LoadLibraryA', [inputs]); assert(h && !handles.includes(h)); handles.push(h);
      put(e, inputs, Buffer.from('OwnedValue\0'));
      const address = await api(e, 'GetProcAddress', [h, inputs]); assert(address);
      eq(await api(e, 'OwnedValue', [], { address }), [0x19384756, 0x29485766, 0x39586776][i], 'actual owned DLL export');
    }
    put(e, inputs, Buffer.from('kernel32.dll\0')); kernel = await api(e, 'LoadLibraryA', [inputs]); assert(kernel);
    put(e, inputs, Buffer.from('GetLastError\0')); const address = await api(e, 'GetProcAddress', [kernel, inputs]); assert(address);
    await api(e, 'SetLastError', [0x1234abcd]); eq(await api(e, 'native GetLastError', [], { address }), 0x1234abcd, 'native module export');
    put(e, inputs, Buffer.from('user32.dll\0')); user = await api(e, 'LoadLibraryA', [inputs]); assert(user && user !== kernel);
  }
  const rows = () => [[null, 0x400000], ['', 0], ['Alpha.exe', 0], ['Beta.exe', 0], [exe, 0],
    ['Probe.dll', handles[0]], ['pRoBe.DlL', handles[0]], ['Probe', handles[0]],
    [dllPaths[0], handles[0]], [dllPaths[0].toLowerCase().replaceAll('\\', '/'), handles[0]],
    ['C:\\Second\\Probe.dll', handles[2]], ['C:/Second/Probe.dll', handles[2]],
    ['C:\\Missing\\Probe.dll', 0], ['.\\Probe.dll', 0], ['owned.dll', handles[0]],
    ['S#cond.dll', handles[1]], ['S\u0123cond.dll', handles[1]], ['C:\\Owned\\S#cond.dll', handles[1]],
    ['kernel32', kernel], ['KERNEL32.DLL', kernel], ['C:\\Anywhere\\kernel32.dll', kernel],
    ['user32', user], ['USER32.DLL', user], ['C:/Anywhere/user32.dll', user],
    ['no-such.dll', 0], ['Probe.dll.extra', 0], ['Probe.dll\0ignored', handles[0]], ['x'.repeat(1024), 0],
    ['x'.repeat(1024) + '\\Probe.dll', 0], ['x'.repeat(1024) + '\\user32.dll', user]];
  async function audit(t, full, mapped) {
    eq(await api(t, 'GetCurrentProcessId'), pid, 'process identity');
    if (s) {
      systemOperation(11, s + 8, 4, 0x59d32a71, 0); eq(t.guest_read32(s + 8) >>> 0, 0x59d32a71, 'authority rejoin read');
      t.guest_write32(s + 12, 0x8e46b025); eq(systemOperation(10, s + 12, 4, 0, 0).value >>> 0, 0x8e46b025, 'authority rejoin write');
    }
    for (const wide of flags.has('--wide-only') ? [true] : flags.has('--ansi-only') ? [false] : [false, true]) {
      for (const [text, expected] of full ? rows() : rows().slice(0, 24))
        await lookup(t, wide, text, expected);
      await lookup(t, wide, '', 0, 0xffffffff, 'invalid-pointer-current-sink', { invalid: true });
      if (!mapped) continue;
      // Meaningful mapping seams with identical literal policy established above.
      const layouts = [[s + 16, 'shared-interior'], [s + 63, 'shared-adjacent-WCHAR'],
        [rounded + 7, 'requested-one-byte-rounded'], [base + 65535, 'nonaffine-WCHAR'],
        [alias + 127, 'physical-page-alias'], [direct + 129, 'ordinary-overlap']];
      for (const [p, label] of layouts.filter(([, label]) => !flags.has('--nonaffine-only') || label === 'nonaffine-WCHAR')) for (const [text, expected] of [
        ['', 0], ['Probe.dll', handles[0]], ['user32.dll', user], ['no-such.dll', 0],
        ['C:\\Second\\Probe.dll', handles[2]], ['C:\\Missing\\Probe.dll', 0]])
        await lookup(t, wide, text, expected, p, label);
      // Split specifically the terminating WCHAR, independently of first unit.
      await lookup(t, wide, 'Probe.dll', handles[0], s + 63 - 9 * (wide ? 2 : 1), 'split-NUL');
      // Zero in the low byte alone is not a WCHAR terminator (default low-byte narrowing).
      if (wide) await lookup(t, true, 'Probe.dll\u0100ignored', handles[0], s + 63 - 18, 'first-NUL-codeunit');
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, setup, load, audit, init, lookup, hash: () => sha(mem),
    async boundaries() {
      for (const wide of [false, true]) for (const n of [259, 260, 261, 32767, 32768, 32769]) {
        const text = 'x'.repeat(n - 11) + '\\user32.dll';
        await lookup(e, wide, text, wide && n > 32768 ? 0 : user, longInput, 'existing-length-bound', { guardBytes: 70000 });
      }
    },
    sharedName() { put(e, s + 16, encode(dllPaths[0] + '\0', false)); return { p: s + 16, bytes: encode(dllPaths[0] + '\0', false) }; },
    async crossToken(token) {
      eq(read(e, token.p, token.bytes.length), token.bytes, 'positive system token read in independent process');
      await lookup(e, false, '', 0, token.p, 'other-process path absent here', { invalid: true, guardBytes: token.bytes.length });
    },
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    async lifecycle() {
      for (const wide of [false, true]) await lookup(e, wide, 'Probe.dll', handles[0]);
      eq(await api(e, 'FreeLibrary', [handles[0]]), 1, 'lookup adds no release reference');
      for (const wide of [false, true]) {
        await lookup(e, wide, dllPaths[0], 0, direct + 128, 'unloaded exact path');
        await lookup(e, wide, 'Probe.dll', handles[2], direct + 128, 'remaining duplicate basename');
      }
      handles[0] = 0;
    },
    async terminal() {
      const tail = await api(e, 'HeapAlloc', [heap, 8, 64]); assert(tail); shared.push(tail);
      const wide = !flags.has('--ansi'), p = tail + 63;
      put(e, p, Buffer.from([flags.has('--first-invalid') ? 0 : 80]));
      const before = read(e, tail, 64); await api(e, 'SetLastError', [0x76543210]);
      stats.current = { pid, wide, p, label: 'fresh-terminal' };
      await api(e, names[+wide], [flags.has('--first-invalid') ? tail + 64 : p], { exception: true });
      eq(read(e, tail, 64), before, 'terminal input unchanged');
      eq(e.test_get_last_error() >>> 0, 0x76543210, 'terminal LastError unpublished'); stats.terminal = true;
    },
    async close() {
      if (!terminal) {
        if (ptes) Atomics.store(ptes, alias >>> 12, prior);
        if (handles) for (const h of handles.filter(Boolean)) eq(await api(e, 'FreeLibrary', [h]), 1, 'unload owned DLL');
        if (kernel) eq(await api(e, 'FreeLibrary', [kernel]), 1, 'balance native module load');
        if (user) eq(await api(e, 'FreeLibrary', [user]), 1, 'balance static module load');
        for (const p of shared.reverse()) eq(await api(e, 'HeapFree', [heap, 0, p]), 1, 'free owned shared block');
        if (heap) eq(await api(e, 'HeapDestroy', [heap]), 1, 'destroy owned heap');
        for (const p of ranges.reverse()) eq(await api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'release owned range');
        for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free owned guest allocation');
      }
      vfs.closeAllDiskHandles(); for (const ctx of contexts) ctx.stopAudio?.();
    } };
}
async function main() {
  const wasm = fs.readFileSync(process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm');
  assert.equal(require('../tools/region-layout-hash').readSection(wasm), LAYOUT_HASH);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), dllSHA256: dllImages.map(sha), testSHA256: sha(fs.readFileSync(__filename)) });
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4688); let b;
  try {
    await a.load();
    await a.boundaries();
    // Literal current public policy is a separate first pass, before mapping fixtures.
    await a.audit(a.e, true, false);
    if (flags.has('--terminal')) { await a.setup(); await a.terminal(); return; }
    if (!flags.has('--ordinary')) await a.setup();
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq(await a.api(last, 'GetCurrentThreadId'), tid, 'real TID'); stats.tids.push(tid);
      await a.audit(last, tid === 1, !flags.has('--ordinary'));
      await a.api(last, 'SetLastError', [0x65430000 + tid]);
      if (tid !== 1) { await a.lookup(a.e, false, null, 0x400000); eq(await a.api(last, 'GetLastError'), 0x65430000 + tid, 'thread LastError isolation'); }
    }
    const token = flags.has('--ordinary') ? null : a.sharedName();
    const before = a.hash(); b = fixture(module, 4689); await b.load(); await b.boundaries(); if (!flags.has('--ordinary')) await b.setup();
    if (token) await b.crossToken(token);
    await b.audit(b.e, true, !flags.has('--ordinary')); await b.close(); b = null; eq(a.hash(), before, 'independent 512MiB process memory');
    a.init(last, 16); await a.audit(last, false, !flags.has('--ordinary')); await a.lifecycle();
  } finally { await b?.close(); await a.close(); }
}
main().then(() => { console.log(JSON.stringify(stats)); console.log('PASS module handle existing A/W guest contract'); })
  .catch(error => { console.log(JSON.stringify(stats)); console.error(error.stack || error); process.exitCode = 1; });
