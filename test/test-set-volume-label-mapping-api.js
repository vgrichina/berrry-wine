'use strict';
// Win98 emulator guest volume compatibility. Authored in-memory VFS only.
// SetVolumeLabelA only; no host filesystem access or native volume mutation.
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
const stats = { queries: 0, checks: 0, failures: 0, failed: {}, tids: [] };
function eq(label, actual, expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 5) console.error(label, { ...stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['SetVolumeLabelA', 'GetVolumeInformationA', 'GetVolumeInformationW',
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const encode = (s, w) => Buffer.from(s + '\0', w ? 'utf16le' : 'latin1');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(); vfs.fileClock = () => 0;
  vfs.cwd = pid === 4332 ? 'Q:\\cwd\\' : 'R:\\cwd\\';
  const drive = pid === 4332 ? 'q' : 'r';
  vfs.driveTypes = new Map([[drive, 3], ['c', 3], ['s', 3], ['z', 5]]); vfs.readOnlyDrives.add('s');
  vfs.volumeLabels = new Map([[drive, 'ORIGINAL'], ['c', 'SYSTEM'], ['z', 'ZERO']]);
  const savedLabels = [...vfs.volumeLabels];
  vfs.volumeSerials = new Map([[drive, 0x7d12a903], ['c', 0x27182818], ['z', 0]]);
  const contexts = [], sharedReads = []; let providerCalls = 0;
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation(...args) {
      if (args[0] === 10) sharedReads.push([args[1] >>> 0, args[2]]);
      return systemOperation(...args);
    } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const original = imports.host.fs_set_volume_label;
    imports.host.fs_set_volume_label = (...args) => { providerCalls++; return original(...args); };
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(), mem = new Uint8Array(memory.buffer), allocations = [], shared = [], ranges = [];
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)), 'public PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  // Shared observations come from the production authority, never a JS mirror.
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >= 0x80000000 && g < 0x81000000 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(128), stackArea = alloc(512), neighbor = alloc(64);
  function api(t, name, args = [], stackBase = stackArea) {
    const stack = stackBase + 256, body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 128);
    const expected = Buffer.alloc(512, 0x6d); expected.writeUInt32LE(0, 256); put(t, stackBase, expected);
    args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 256 - args.length * 4 + i * 4));
    expected.writeUInt32LE(pc + body.length - 1, 256 - args.length * 4 - 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, v] of Object.entries(saved)) t['set_' + r](v);
    t.clear_yield(); t.set_esp(stack); t.set_eip(pc);
    let value;
    try {
      for (let i = 0; i < 32 && t.get_eip(); i++) t.run(128);
      assert.equal(t.get_eip(), 0, 'bounded public x86 return'); assert.equal(t.get_yield_reason(), 0);
      value = t.get_eax() >>> 0;
    } catch (error) {
      if (!process.argv.includes('--collect-red')) { console.error('public call exception', stats.current); throw error; }
      eq('public API exception', error.code || error.message, 'none'); value = 0xdeadbeef;
    }
    eq('stdcall', t.get_esp() >>> 0, stack + 4); eq('whole stack', observe(stackBase, 512), expected);
    eq('code guard', observe(pc, 128), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return value;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = () => { const p = api(e, 'HeapAlloc', [heap, 8, 8192]); assert(p >= 0x80000000 && p < 0x81000000); shared.push(p); return p; };
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const lanes = [];
  for (let i = 0; i < 2; i++) {
    const base = 0x30000000 + i * 0x1000000;
    for (const p of [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000]) {
      assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
    }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine backing');
    const a = sharedAlloc(), b = sharedAlloc(); assert.equal(b, a + 8192, 'adjacent authority extents');
    const alias = base + 0x200000;
    lanes.push({ base, alias, original: Atomics.load(pages, alias >>> 12), replacement: base + 0x400000,
      spacer: e.guest_to_wasm(base + 0x800000), direct: alloc(128), shared: a });
    Atomics.store(pages, alias >>> 12, Atomics.load(pages, base >>> 12));
  }
  function at(i, kind, cut) {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  }
  const vfsState = () => JSON.stringify([vfs.cwd, [...vfs.driveTypes], [...vfs.volumeLabels], [...vfs.volumeSerials],
    [...vfs.readOnlyDrives], [...vfs.files], [...vfs.dirs], [...vfs.handles], vfs._nextHandle, vfs.revision]);
  const out = alloc(96), rootW = alloc(16), oldProtect = alloc(4);
  function query(t, opts = {}) {
    const { rootKind = 'direct', labelKind = rootKind, cut = 1, rootText = 'C:\\', label = 'MiXeD_7',
      rootNull = false, labelNull = false, result = 1, error = 0x87654321, selected = 'c',
      rootAddress, labelAddress, provider = true, same = false } = opts;
    stats.current = { pid, rootKind, labelKind, cut, rootText, label, rootNull, labelNull, rootAddress, labelAddress };
    const bases = [at(0, rootKind, cut), at(1, labelKind, cut)];
    const buffers = bases.map(() => Buffer.alloc(64, 0xa7));
    encode(rootText).copy(buffers[0], 16); encode(label).copy(buffers[1], 16);
    for (let i = 0; i < 2; i++) put(t, bases[i], buffers[i]);
    const root = rootNull ? 0 : rootAddress ?? bases[0] + 16;
    const lp = labelNull ? 0 : same ? root : labelAddress ?? bases[1] + 16;
    const text = labelNull ? '' : same ? rootText : label.split('\0')[0];
    const saved = [...vfs.volumeLabels];
    const expectedLabels = new Map(saved);
    if (result) { if (text) expectedLabels.set(selected, text); else expectedLabels.delete(selected); }
    const before = vfsState(), sink = Buffer.from(mem.subarray(0xf0, 0x110)), count = providerCalls;
    put(t, neighbor, Buffer.alloc(64, 0xb5));
    for (const l of lanes) mem.fill(0xd3, l.spacer, l.spacer + 128);
    api(t, 'SetLastError', [0x87654321]);
    const readsStart = sharedReads.length;
    eq('BOOL', api(t, 'SetVolumeLabelA', [root, lp]), result);
    const reads = sharedReads.slice(readsStart);
    eq('bounded authority byte reads', reads.every(([p, width]) => width === 1 &&
      (root && p >= root && p < root + 4 || lp && p >= lp && p < lp + Math.min(12, text.length + 1))), true);
    eq('LastError', api(t, 'GetLastError'), error);
    eq('host reached after input validation', providerCalls - count, provider ? 1 : 0);
    eq('literal VFS label mutation', JSON.stringify([...vfs.volumeLabels]), JSON.stringify([...expectedLabels]));
    // Compare every other provider field including revision; only the label map may change.
    const changed = [...vfs.volumeLabels]; vfs.volumeLabels = new Map(saved);
    eq('all non-label VFS state unchanged', vfsState(), before); vfs.volumeLabels = new Map(changed);
    for (let i = 0; i < 2; i++) eq('whole input ' + i, observe(bases[i], 64), buffers[i]);
    eq('neighbor guard', observe(neighbor, 64), Buffer.alloc(64, 0xb5));
    for (const l of lanes) eq('nonaffine spacer guard', Buffer.from(mem.subarray(l.spacer, l.spacer + 128)), Buffer.alloc(128, 0xd3));
    eq('null sink guard', Buffer.from(mem.subarray(0xf0, 0x110)), sink);
    if (result) for (const wide of [false, true]) {
      put(t, rootW, encode(selected.toUpperCase() + ':\\', wide)); put(t, out, Buffer.alloc(96, 0xb7));
      const expected = Buffer.alloc(96, 0xb7); encode(text, wide).copy(expected, 17);
      eq('getter observes mutation', api(t, 'GetVolumeInformation' + (wide ? 'W' : 'A'), [rootW, out + 17, 24, 0, 0, 0, 0, 0]), 1);
      eq('whole getter output', observe(out, 96), expected);
    }
    vfs.volumeLabels = new Map(saved); stats.queries++;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(shared[0]), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, shared[0] + 400, 4, 0x59d32a71, 0);
    eq('authority to guest', t.guest_read32(shared[0] + 400) >>> 0, 0x59d32a71);
    t.guest_write32(shared[0] + 404, 0x8e46b025);
    eq('guest to authority', systemOperation(10, shared[0] + 404, 4, 0, 0).value >>> 0, 0x8e46b025);
    const kinds = process.argv.includes('--literal') ? ['direct'] : ['direct', 'shared', 'sparse', 'cut', 'shared-cut', 'alias'];
    for (const rootKind of kinds) {
      query(t, { rootKind });
      query(t, { rootKind, rootText: drive.toUpperCase() + ':\\', selected: drive, label: 'provider' });
      query(t, { rootKind, rootNull: true, selected: drive, label: 'current' });
      query(t, { rootKind, rootText: 'c:\\', label: 'ELEVENCHARS' });
      query(t, { rootKind, label: '' }); query(t, { rootKind, labelNull: true });
      // Preserve current byte/character policy, including punctuation and high ANSI bytes.
      query(t, { rootKind, label: 'a*?\xff' });
      query(t, { rootKind, label: 'AB\0IGNORED' });
      query(t, { rootKind, same: true });
      if (full) {
        query(t, { rootKind, label: 'TWELVECHARS!', result: 0, error: 154, provider: false });
        query(t, { rootKind, label: 'X'.repeat(32), result: 0, error: 154, provider: false });
        for (const rootText of ['', 'C:', 'C:/', 'C:\\x', '1:\\']) query(t, { rootKind, rootText, result: 0, error: 123, provider: false });
        for (const [rootText, error] of [['X:\\', 15], ['D:\\', 21], ['Z:\\', 19], ['S:\\', 19]])
          query(t, { rootKind, rootText, result: 0, error });
      }
    }
    if (full) {
      for (const [rootAddress, labelAddress] of [[0x90000000, undefined], [0xfffffffe, undefined], [undefined, 0x90000000], [undefined, 0xfffffffe]])
        query(t, { rootAddress, labelAddress, result: 0, error: 87, provider: false });
      if (!process.argv.includes('--literal')) {
        for (const rootKind of kinds) for (const labelKind of kinds) query(t, { rootKind, labelKind });
        for (const kind of ['cut', 'shared-cut']) for (let cut = 0; cut <= 12; cut++) query(t, { rootKind: kind, cut, label: 'ELEVENCHARS' });
        const l = lanes[0];
        Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, l.replacement >>> 12));
        query(t, { rootKind: 'alias', label: 'NEW_ALIAS' });
        Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, l.base >>> 12));
        query(t, { rootKind: 'alias', label: 'REJOIN' });
        // The authority owns rounded extents, not a local HeapSize mirror.
        // Two requested one-byte blocks each have eight accessible bytes.
        const tiny = [0, 1].map(() => {
          const p = api(t, 'HeapAlloc', [heap, 8, 1]); assert(p); shared.push(p);
          eq('requested size stays one', api(t, 'HeapSize', [heap, 0, p]), 1); return p;
        });
        assert.equal(tiny[1], tiny[0] + 8);
        put(t, tiny[0], Buffer.alloc(16, 0x69));
        put(t, tiny[0] + 7, encode('C:\\')); put(t, tiny[1] + 4, encode('ABC'));
        const tinyBefore = observe(tiny[0], 16);
        query(t, { rootAddress: tiny[0] + 7, labelAddress: tiny[1] + 4, label: 'ABC' });
        eq('whole tiny extents unchanged', observe(tiny[0], 16), tinyBefore);
      }
      // A terminator at the final readable byte succeeds. A missing terminator
      // at that boundary fails without reading the next NOACCESS/GUARD page.
      const p = lanes[1].base + 4096;
      for (const protect of [1, 0x104]) {
        eq('set boundary protection', api(t, 'VirtualProtect', [p, 4096, protect, oldProtect]), 1);
        for (const [label, address, result, error] of [['', p - 1, 1, 0x87654321], ['ELEVENCHARS', p - 12, 1, 0x87654321]]) {
          put(t, address, encode(label)); query(t, { label, labelAddress: address, result, error });
        }
        put(t, p - 11, Buffer.from('ELEVENCHARS'));
        query(t, { labelAddress: p - 11, result: 0, error: 87, provider: false });
        put(t, p - 12, Buffer.alloc(12, 0x58));
        query(t, { labelAddress: p - 12, result: 0, error: 154, provider: false });
        put(t, p - 4, encode('C:\\')); query(t, { rootAddress: p - 4 });
        query(t, { rootAddress: p - 3, result: 0, error: 87, provider: false });
        eq('restore boundary protection', api(t, 'VirtualProtect', [p, 4096, 4, oldProtect]), 1);
      }
    }
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, shared[0]]), 1);
    eq('shared allocation size', api(t, 'HeapSize', [heap, 0, shared[0]]), 8192);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, query, audit, init, hash: () => sha(mem),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      eq('labels restored before close', JSON.stringify([...vfs.volumeLabels]), JSON.stringify(savedLabels));
      for (const l of lanes) Atomics.store(pages, l.alias >>> 12, l.original);
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const c of contexts) c.stopAudio?.();
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'), module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4332); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, { rootKind: process.argv.includes('--literal') ? 'direct' : 'shared' });
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4333); const before = a.hash(); b.audit(b.e, true);
    eq('other entire process memory unchanged', a.hash(), before);
    eq('other process LastError unchanged', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null; a.query(last, { rootKind: process.argv.includes('--literal') ? 'direct' : 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'whole SetVolumeLabelA input mapping compatibility');
  console.log('PASS root/bounded label/NULL/errors/aliases/guards/TIDs1..16/authority rejoin/two VFS/ownership cleanup');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
