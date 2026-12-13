'use strict';
// Authored guest PE/VFS only: Win98 emulator resource-path compatibility.
// These literals preserve today's emulator policy, including size zero and
// invalid-handle ordering; they do not assert modern Windows semantics.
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
const names = ['GetModuleFileNameA', 'GetModuleFileNameW'];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [...names, 'GetModuleHandleA', 'GetModuleHandleW',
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
const dllImages = [tinyDll(0x10000000, 0x19384756), tinyDll(0x11000000, 0x29485766)];

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS(), contexts = [], allocations = [];
  const exe = pid === 4680 ? 'D:\\Owned\\Alpha.exe' : 'E:\\Other\\Beta.exe';
  const dllPaths = [exe.slice(0, exe.lastIndexOf('\\') + 1) + 'Probe.dll', 'C:\\Owned\\S#cond.dll'];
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
  const pc = alloc(256), stack = alloc(512), direct = alloc(1024), inputs = alloc(1024);
  async function api(t, name, args = [], options = {}) {
    assert(!terminal, 'no guest reentry after terminal error');
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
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
  guard(direct, 1024); guard(inputs, 1024);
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
  async function query(t, wide, handle, literal, buf, capacity, label, expectedError = 0x76543210) {
    stats.current = { pid, wide, handle, buf, capacity, label }; stats.cases++;
    for (const v of guards) v.fill();
    const before = guards.map(v => v.read()), expected = before.map(b => Buffer.from(b));
    // Independent literal path payload and byte destinations, never bytes read
    // from a filename provider. Size zero is deliberately today's policy.
    const kernelZero = handle === modules?.[4][0] && !capacity;
    const count = !literal || !buf || kernelZero ? 0
      : capacity === 0 ? literal.length : Math.min(literal.length, (capacity >>> 0) - 1);
    if (literal && buf && !kernelZero) {
      const payload = encode(literal.slice(0, count) + '\0', wide);
      for (let i = 0; i < payload.length; i++) {
        const g = buf + i, physical = g >>> 24 === 0x80 ? null : e.guest_to_wasm(g) >>> 0;
      if (label === 'invalid-output') continue;
      const index = guards.findIndex(v => v.locations ? v.locations.includes(physical) : g >= v.g && g < v.g + v.n);
        assert(index >= 0, 'expected output must belong to complete guarded backing');
        const off = guards[index].locations ? guards[index].locations.indexOf(physical) : g - guards[index].g;
        expected[index][off] = payload[i];
      }
    }
    await api(t, 'SetLastError', [0x76543210]);
    eq(await api(t, names[+wide], [handle, buf, capacity]), count, 'literal character count excludes NUL');
    if (label === 'invalid-output') eq(Buffer.from(mem.subarray(0xf0, 0xf4)), Buffer.alloc(4), 'existing invalid translation sink policy');
    for (let i = 0; i < guards.length; i++) eq(guards[i].read(), expected[i], 'complete output/backing guards ' + i);
    eq(await api(t, 'GetLastError'), expectedError, 'LastError/error precedence');
  }
  let modules;
  async function load() {
    put(e, inputs, encode('Probe.dll\0', false)); const a = await api(e, 'LoadLibraryA', [inputs]); assert(a);
    // The existing default page narrows U+0123 to byte 0x23; GetModuleFileNameW
    // widens that recorded byte to U+0023, rather than recovering U+0123.
    put(e, inputs, encode('C:\\Owned\\S\u0123cond.dll\0', true)); const b = await api(e, 'LoadLibraryW', [inputs]); assert(b && b !== a);
    put(e, inputs, encode('pRoBe.DlL\0', false)); eq(await api(e, 'LoadLibraryA', [inputs]), a, 'duplicate case load same real module');
    eq(await api(e, 'FreeLibrary', [a]), 1, 'balance duplicate reference');
    for (const wide of [false, true]) {
      put(e, inputs, encode('pRoBe.DlL\0', wide)); eq(await api(e, 'GetModuleHandle' + (wide ? 'W' : 'A'), [inputs]), a, 'case module lookup');
      eq(await api(e, 'GetModuleHandle' + (wide ? 'W' : 'A'), [0]), e.get_image_base() >>> 0, 'current EXE handle');
      put(e, inputs, encode(exe.split('\\').at(-1) + '\0', wide));
      eq(await api(e, 'GetModuleHandle' + (wide ? 'W' : 'A'), [inputs]), 0, 'existing named current-module lookup policy');
    }
    put(e, inputs, Buffer.from('OwnedValue\0')); assert(await api(e, 'GetProcAddress', [a, inputs]));
    put(e, inputs, Buffer.from('kernel32.dll\0')); const kernel = await api(e, 'GetModuleHandleA', [inputs]); assert(kernel);
    put(e, inputs, Buffer.from('user32.dll\0')); const user = await api(e, 'GetModuleHandleA', [inputs]); assert(user);
    modules = [[0, exe], [e.get_image_base() >>> 0, exe], [a, dllPaths[0]], [b, dllPaths[1]],
      [kernel, 'C:\\WINDOWS\\SYSTEM\\KERNEL32.dll'], [user, 'C:\\WINDOWS\\SYSTEM\\user32.dll']];
  }
  async function audit(t, full) {
    eq(await api(t, 'GetCurrentProcessId'), pid, 'process identity');
    if (s) {
      systemOperation(11, s + 8, 4, 0x59d32a71, 0); eq(t.guest_read32(s + 8) >>> 0, 0x59d32a71, 'authority rejoin read');
      t.guest_write32(s + 12, 0x8e46b025); eq(systemOperation(10, s + 12, 4, 0, 0).value >>> 0, 0x8e46b025, 'authority rejoin write');
    }
    // Ordinary provider policy MUST qualify before mapped cases.
    for (const wide of [false, true]) for (const [handle, literal] of modules) {
      for (const capacity of full ? [0, 1, 5, literal.length, literal.length + 1, 90, 0x80000000, 0xffffffff] : [90])
        await query(t, wide, handle, literal, direct + 128, capacity, handle === modules[4][0] ? 'kernel-zero' : 'ordinary');
      if (full) await query(t, wide, handle, literal, 0, 0, 'NULL-output');
      if (full) await query(t, wide, handle, literal, 0xffffffff, 5, 'invalid-output');
    }
    for (const wide of [false, true]) for (const buf of full ? [0, direct + 128, 0xffffffff, s ? s + 0x100000 : 0] : [direct + 128])
      await query(t, wide, 0x13572468, null, buf, 0, 'invalid-handle-first', 6);
    if (flags.has('--ordinary')) return;
    for (const wide of [false, true]) for (const [handle, literal] of modules) {
      const layouts = [[s + 16, 'shared-interior'], [s + 63, 'shared-adjacent-interior-WCHAR'],
        [rounded + 7, 'one-byte-rounded'], [base + 65535, 'nonaffine-interior-WCHAR'], [alias + 127, 'physical-page-alias']];
      for (const [buf, label] of layouts) for (const cap of full ? [0, 1, 5, literal.length, literal.length + 1, 90, 0x80000000, 0xffffffff] : [5])
        await query(t, wide, handle, literal, buf, cap, label);
      // Separate same-address output overlap control; this is not physical alias proof.
      if (full) await query(t, wide, handle, literal, direct + 129, 5, 'ordinary-output-overlap');
    }
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, setup, load, audit, init, query, hash: () => sha(mem),
    async metadata() {
      for (const [source, literal] of [['Solo.exe', 'D:\\Solo.exe'], ['Owned\\Café😀.exe', 'D:\\Owned\\Caf\xc3\xa9\xf0\x9f\x98\x80.exe']]) {
        boot.setExeName(e, memory.buffer, source); boot.setExeDrive(e, 'D:\\');
        for (const wide of [false, true]) for (const cap of [0, 1, 5, literal.length, literal.length + 1, 0xffffffff])
          await query(e, wide, 0, literal, direct + 128, cap, 'ordinary-metadata-byte-widening');
      }
    },
    async providerAlias() {
      const wide = !flags.has('--ansi'), handle = modules[2][0], table = e.get_dll_table(), paths = e.get_dll_path_table();
      const dv = new DataView(memory.buffer); let index = 0;
      while (index < 512 && dv.getUint32(table + index * 32, true) !== handle) index++;
      assert(index < 512); const p = dv.getUint32(paths + index * 4, true), before = read(e, p, dllPaths[0].length + 1);
      eq(before, Buffer.from(dllPaths[0] + '\0'), 'ordinary loader owns literal provider bytes');
      const expected = Buffer.from(before); let output = p;
      if (flags.has('--physical-provider-alias')) {
        const wa = e.guest_to_wasm(p) >>> 0, index = alias >>> 12;
        Atomics.store(ptes, index, ((wa & ~4095) | (Atomics.load(ptes, index) & 4095)) >>> 0);
        output = alias + (wa & 4095);
        eq(e.guest_to_wasm(output) >>> 0, wa, 'provider distinct virtual addresses same physical bytes');
        assert.notEqual(output, p); eq(read(e, output, before.length), before, 'positive provider alias read');
      }
      // Input and output really overlap: forward ANSI copying propagates D;
      // wide copying overwrites the next source byte with its zero high byte.
      Buffer.from(wide ? [68, 0, 0, 0, 0, 0, 0, 0, 0, 0] : [68, 68, 68, 68, 0]).copy(expected, wide ? 0 : 1);
      await api(e, 'SetLastError', [0x76543210]);
      eq(await api(e, names[+wide], [handle, output + (wide ? 0 : 1), 5]), 4, 'provider alias original count');
      eq(read(e, p, before.length), expected, 'literal forward provider alias bytes and guards');
      eq(await api(e, 'GetLastError'), 0x76543210, 'provider alias LastError'); stats.cases++;
    },
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    async terminal() {
      const wide = !flags.has('--ansi'), literal = 'D:\\Owned\\Alpha.exe';
      const remaining = flags.has('--first-invalid') ? 0 : flags.has('--terminator-invalid') ? literal.length * (wide ? 2 : 1) + (wide ? 1 : 0)
        : Number(process.argv.find(a => a.startsWith('--remaining='))?.split('=')[1] || 1);
      const tail = await api(e, 'HeapAlloc', [heap, 8, 64]); assert(tail); shared.push(tail);
      const v = guard(tail, 64, true), p = tail + 64 - remaining; v.fill();
      const before = v.read(); await api(e, 'SetLastError', [0x76543210]);
      stats.current = { pid, wide, label: 'fresh-terminal-output', p };
      await api(e, names[+wide], [0, p, 90], { exception: true });
      const expected = Buffer.from(before), complete = Math.floor(remaining / (wide ? 2 : 1));
      encode(literal.slice(0, complete), wide).copy(expected, 64 - remaining);
      eq(v.read(), expected, 'terminal WCHAR atomicity/preceding successful ANSI scalar');
      eq(e.test_get_last_error() >>> 0, 0x76543210, 'terminal LastError unpublished');
      stats.terminal = true;
    },
    async close() {
      if (!terminal) {
        if (ptes) Atomics.store(ptes, alias >>> 12, prior);
        if (modules) for (const [h] of modules.slice(2, 4)) eq(await api(e, 'FreeLibrary', [h]), 1, 'unload owned DLL');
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
  const module = new WebAssembly.Module(wasm), a = fixture(module, 4680); let b;
  try {
    if (flags.has('--terminal')) { await a.setup(); await a.terminal(); return; }
    if (flags.has('--metadata')) { await a.metadata(); return; }
    if (flags.has('--provider-alias')) { await a.load(); if (flags.has('--physical-provider-alias')) await a.setup(); await a.providerAlias(); return; }
    await a.load(); if (!flags.has('--ordinary')) await a.setup();
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq(await a.api(last, 'GetCurrentThreadId'), tid, 'real TID'); stats.tids.push(tid);
      await a.audit(last, tid === 1);
      await a.api(last, 'SetLastError', [0x65430000 + tid]);
      if (tid !== 1) { await a.query(a.e, false, 0, 'D:\\Owned\\Alpha.exe', 0, 0, 'main-thread-NULL'); eq(await a.api(last, 'GetLastError'), 0x65430000 + tid, 'thread LastError isolation'); }
    }
    if (!flags.has('--single-process')) {
      const before = a.hash(); b = fixture(module, 4681); await b.load(); if (!flags.has('--ordinary')) await b.setup();
      await b.audit(b.e, true); await b.close(); b = null; eq(a.hash(), before, 'independent 512MiB process memory');
    }
    a.init(last, 16); await a.audit(last, false);
  } finally { await b?.close(); await a.close(); }
}
main().then(() => { console.log(JSON.stringify(stats)); console.log('PASS module filename existing A/W guest contract'); })
  .catch(error => { console.log(JSON.stringify(stats)); console.error(error.stack || error); process.exitCode = 1; });
