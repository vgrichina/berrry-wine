'use strict';
// Win98 emulator guest volume compatibility. Authored in-memory VFS only.
// A/W are exercised together; W is the intentional project extension.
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
const control = process.argv.find(a => a.startsWith('--control='))?.slice(10);
function eq(label, actual, expected) {
  stats.checks++;
  if (Buffer.isBuffer(expected) ? !expected.equals(actual) : actual !== expected) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 5) console.error(label, { ...stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['GetVolumeInformationA', 'GetVolumeInformationW',
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const encode = (s, w) => Buffer.from(s + '\0', w ? 'utf16le' : 'latin1');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(); vfs.fileClock = () => 0;
  vfs.cwd = pid === 4300 ? 'Q:\\cwd\\' : 'R:\\cwd\\';
  const drive = pid === 4300 ? 'q' : 'r', label = pid === 4300 ? 'MAPPED_CD' : 'SECOND_Ā🌱';
  const serial = pid === 4300 ? 0x9a37c2e1 : 0x7d12a903;
  vfs.driveTypes = new Map([[drive, 5], ['c', 3], ['z', 5]]);
  vfs.volumeLabels = new Map([[drive, label], ['c', ''], ['z', 'ZERO']]);
  vfs.volumeSerials = new Map([[drive, serial], ['c', 0x27182818], ['z', 0]]);
  const contexts = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    // Optional independent controls corrupt a provider observable after delegation.
    const original = imports.host.fs_volume_label;
    imports.host.fs_volume_label = (...args) => {
      const n = original(...args);
      if (control === 'output' && n >= 0) ctx.exports.guest_write8(args[2], 0x21);
      if (control === 'input') ctx.exports.guest_write8(ctx.root + 12, 0x21);
      return control === 'capacity' ? -1 : n;
    };
    if (control === 'drive') imports.host.fs_drive_type = () => 0;
    if (control === 'serial') imports.host.fs_volume_serial = () => 1;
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
    return control === 'error' && name === 'GetLastError' ? 0 : value;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = () => { const p = api(e, 'HeapAlloc', [heap, 8, 8192]); assert(p >= 0x80000000 && p < 0x81000000); shared.push(p); return p; };
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
  const lanes = [];
  for (let i = 0; i < 7; i++) {
    const base = 0x30000000 + i * 0x01000000;
    const maps = [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000];
    for (const p of maps) { assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p); }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine backing');
    const a = sharedAlloc(), b = sharedAlloc(); assert.equal(b, a + 8192, 'shared boundary');
    lanes.push({ base, alias: maps[3], original: Atomics.load(pages, maps[3] >>> 12), replacement: maps[4],
      spacer: e.guest_to_wasm(maps[1]), direct: alloc(512), shared: a });
  }
  function aliases(replace = false) {
    for (const l of lanes) Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, (replace ? l.replacement : l.base) >>> 12));
  }
  aliases();
  function at(i, kind, cut) {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  }
  const vfsState = () => JSON.stringify([vfs.cwd, [...vfs.driveTypes], [...vfs.volumeLabels], [...vfs.volumeSerials], [...vfs.files], [...vfs.dirs], [...vfs.handles], vfs._nextHandle]);
  function query(t, wide, opts = {}) {
    const { kind = 'direct', cut = 1, rootText = drive.toUpperCase() + ':\\', nulls = 0,
      nameCap = 24, fsCap = 16, overlap = '', stackKind = 'direct', rootKind = kind } = opts;
    stats.current = { pid, tid: t.get_current_thread_id?.(), wide, kind, cut, rootText, nulls, nameCap, fsCap, overlap };
    const enc = s => encode(s, wide), width = wide ? 2 : 1;
    const bases = lanes.slice(0, 6).map((_, i) => {
      const k = i ? kind : rootKind; return at(i, Array.isArray(k) ? k[i] : k, cut);
    });
    // Root + five fields are separately guarded; scalar cells may straddle a page.
    let pointers = bases.map(b => b + 16);
    const rootData = enc(rootText);
    const expected = bases.map(() => Buffer.alloc(160, 0xa7)); rootData.copy(expected[0], 16);
    if (overlap === 'scalars') pointers[3] = pointers[4] = pointers[2];
    if (overlap === 'strings') pointers[5] = pointers[1];
    if (overlap === 'root-serial') pointers[2] = pointers[0];
    if (overlap === 'root-max') pointers[3] = pointers[0];
    if (overlap === 'root-flags') pointers[4] = pointers[0];
    if (overlap === 'root-scalars') pointers[2] = pointers[3] = pointers[4] = pointers[0];
    if (overlap === 'outputs') for (let i = 2; i < 6; i++) pointers[i] = pointers[1];
    if (overlap === 'scalar-fs') pointers[5] = pointers[2];
    if (overlap === 'scalar-label') pointers[1] = pointers[2];
    if (overlap === 'root-serial-page') pointers[2] = lanes[0].alias + 144;
    if (overlap === 'root-fs') pointers[5] = pointers[0];
    if (overlap === 'root-label') pointers[1] = pointers[0];
    const arg = pointers.map((p, i) => nulls & (1 << i) ? 0 : p);
    // Literal provider selections, independent of provider calls or translations.
    const defaultDrive = drive;
    let selected = !arg[0] || !rootText ? defaultDrive : /^[A-Za-z]:/.test(rootText) ? rootText[0].toLowerCase() : defaultDrive;
    const cd = selected === drive || selected === 'z';
    const serialValue = selected === drive ? serial : selected === 'c' ? 0x27182818 : 0x12345678;
    const fsText = cd ? 'CDFS' : 'FAT';
    let labelText = selected === drive ? label : selected === 'z' ? 'ZERO' : '';
    // Root aliases remain live between provider operations: scalar or FS writes
    // replace its prefix, making the final label lookup use the current VFS cwd.
    if (arg[0] && (['root-serial', 'root-serial-page', 'root-scalars'].includes(overlap) && arg[2] || overlap === 'root-max' && arg[3] || overlap === 'root-flags' && arg[4] || overlap === 'root-fs' && arg[5] && fsCap > fsText.length)) labelText = label;
    const write = (p, b) => {
      if (overlap === 'root-serial-page' && p === pointers[2]) p = pointers[0];
      const i = bases.findIndex(base => p >= base && p + b.length <= base + 160);
      assert(i >= 0, 'expected output within owned allocation'); b.copy(expected[i], p - bases[i]);
    };
    const scalar = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
    if (arg[2]) write(arg[2], scalar(serialValue));
    if (arg[3]) write(arg[3], scalar(cd ? 221 : 255));
    if (arg[4]) write(arg[4], scalar(cd ? 0x4000 : 0x4006));
    let result = 1, error = 0x87654321;
    if (arg[5] && fsCap <= fsText.length) { result = 0; error = 111; }
    else {
      if (arg[5]) write(arg[5], enc(fsText));
      if (arg[1] && nameCap <= labelText.length) { result = 0; error = 111; }
      else if (arg[1]) { write(arg[1], enc(labelText)); if (!cd && !labelText.length) error = 2; }
    }
    for (const l of lanes) mem.fill(0xd3, l.spacer, l.spacer + 256);
    put(t, neighbor, Buffer.alloc(64, 0xb5));
    for (const b of bases) put(t, b, Buffer.alloc(160, 0xa7)); put(t, pointers[0], rootData);
    for (const ctx of contexts) ctx.root = pointers[0];
    const before = vfsState(), sink = Buffer.from(mem.subarray(0xf0, 0x110));
    api(t, 'SetLastError', [0x87654321]);
    const actual = api(t, wide ? 'GetVolumeInformationW' : 'GetVolumeInformationA',
      [arg[0], arg[1], nameCap, arg[2], arg[3], arg[4], arg[5], fsCap],
      stackKind === 'cut' ? lanes[6].base + 65536 - 256 + 26 : stackArea);
    eq('BOOL', actual, result); eq('LastError', api(t, 'GetLastError'), error);
    for (let i = 0; i < bases.length; i++) eq('whole field ' + i, observe(bases[i], 160), expected[i]);
    eq('unrelated input guard', observe(neighbor, 64), Buffer.alloc(64, 0xb5));
    for (const l of lanes) eq('nonaffine spacer guard', Buffer.from(mem.subarray(l.spacer, l.spacer + 256)), Buffer.alloc(256, 0xd3));
    eq('null sink guard', Buffer.from(mem.subarray(0xf0, 0x110)), sink); eq('VFS unchanged', vfsState(), before);
    stats.queries++;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(shared[0]), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, shared[0] + 400, 4, 0x59d32a71, 0);
    eq('authority to guest', t.guest_read32(shared[0] + 400) >>> 0, 0x59d32a71);
    t.guest_write32(shared[0] + 404, 0x8e46b025);
    eq('guest to authority', systemOperation(10, shared[0] + 404, 4, 0, 0).value >>> 0, 0x8e46b025);
    const kinds = process.argv.includes('--literal') ? ['direct'] : ['direct', 'shared', 'sparse', 'cut', 'shared-cut', 'alias'];
    for (const wide of [false, true]) for (const kind of kinds) {
      for (const rootText of [drive.toUpperCase() + ':\\', 'C:\\', 'Z:\\', 'X:\\', '', '.', 'relative', 'C:' + 'x'.repeat(40), 'a'.repeat(16) + ':Q:\\', 'c:\\\0Q:\\']) {
        query(t, wide, { kind, rootText });
      }
      if (full) {
        for (let nulls = 0; nulls < 64; nulls++) query(t, wide, { kind, nulls, nameCap: 0, fsCap: 0 });
        for (const nameCap of [0, 1, label.length, label.length + 1, 64, 0xffffffff])
          for (const fsCap of [0, 3, 4, 5, 64, 0xffffffff]) query(t, wide, { kind, nameCap, fsCap });
        for (const [nameCap, fsCap] of [[0, 0], [0, 4], [1, 3], [1, 4], [64, 4]])
          query(t, wide, { kind, rootText: 'C:\\', nameCap, fsCap });
        for (const overlap of ['scalars', 'strings', 'outputs', 'scalar-fs', 'scalar-label', 'root-serial', 'root-max', 'root-flags', 'root-scalars', 'root-fs', 'root-label'])
          for (const rootText of [drive.toUpperCase() + ':\\', 'C:\\']) query(t, wide, { kind, overlap, rootText });
      }
    }
    if (full && !process.argv.includes('--literal')) for (const wide of [false, true]) {
      // Every byte split through the root, three DWORDs, and both strings.
      for (const kind of ['cut', 'shared-cut']) for (let cut = 0; cut <= 32; cut++) query(t, wide, { kind, cut });
      for (const kind of kinds) for (const rootKind of kinds) query(t, wide, { kind, rootKind, stackKind: 'cut' });
      for (let rotate = 0; rotate < kinds.length; rotate++) {
        const mixed = kinds.map((_, i) => kinds[(rotate + i) % kinds.length]);
        query(t, wide, { kind: mixed });
      }
      query(t, wide, { kind: 'sparse', overlap: 'root-serial-page', rootText: 'C:\\' });
      aliases(true); query(t, wide, { kind: 'alias' }); aliases(); query(t, wide, { kind: 'alias' });
    }
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, shared[0]]), 1);
    eq('shared size', api(t, 'HeapSize', [heap, 0, shared[0]]), 8192);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, query, audit, init, hash: () => sha(mem),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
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
  const a = fixture(module, 4300); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, false, { kind: process.argv.includes('--literal') ? 'direct' : 'shared' });
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4301); const before = a.hash(); b.audit(b.e, true);
    eq('other entire process memory unchanged', a.hash(), before);
    eq('other process LastError unchanged', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null; a.query(last, true, { kind: process.argv.includes('--literal') ? 'direct' : 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'whole volume A/W mapping compatibility');
  console.log('PASS root/all scalar and string outputs/capacities/NULL/aliases/guards/TIDs1..16/authority rejoin/two VFS/retained span cleanup');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
