'use strict';
// Win98 emulator compatibility: authored public x86 calls and in-memory VFS.
// Expected geometry is literal; no host disks, game binaries or Windows oracle.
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
    if (stats.failures <= 5) console.error(label, stats.current, { actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
  'GetDiskFreeSpaceA', 'GetDiskFreeSpaceW', 'GetDiskFreeSpaceExA', 'GetDiskFreeSpaceExW',
  'SetLastError', 'GetLastError', 'GetCurrentThreadId', 'GetCurrentProcessId',
  'HeapCreate', 'HeapAlloc', 'HeapSize', 'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree',
] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');
const encode = (s, wide) => Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1');
function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const vfs = new VirtualFS(); vfs.fileClock = () => 0;
  const drive = pid === 4316 ? 'q' : 'r', blocks = pid === 4316 ? 123457 : 0xfedcba98;
  vfs.cwd = drive.toUpperCase() + ':\\cwd';
  vfs.driveTypes = new Map([[drive, 5], ['c', 3], ['z', 5], ['s', 3]]);
  vfs.volumeSizes = new Map([[drive, blocks], ['z', 7]]);
  for (const dir of [drive + ':\\', drive + ':\\cwd', drive + ':\\cwd\\caf\u0100', 'z:\\', 'c:\\nested']) vfs.dirs.add(dir.toLowerCase());
  vfs.setDriveReadOnly('s', true);
  vfs.files.set(drive + ':\\cwd\\file.bin', { data: Uint8Array.of(1), attrs: 0x20 });
  const contexts = [], providers = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    for (const name of ['fs_disk_path_error', 'fs_drive_type', 'fs_volume_size']) {
      const original = imports.host[name];
      // Observe after delegation; expected results never come from this trace.
      imports.host[name] = (...args) => { const result = original(...args); providers.push({ name, args, result }); return result; };
    }
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(), mem = new Uint8Array(memory.buffer), allocations = [], shared = [], ranges = [];
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)), 'public PE32 entry');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8(p + i, b[i]); };
  // Read shared bytes from the production authority, not a local linear mirror.
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >= 0x80000000 && g < 0x81000000 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const longRoot = alloc(70032);
  const pc = alloc(128), stackArea = alloc(512), neighbor = alloc(64);
  function api(t, name, args = [], stackBase = stackArea) {
    const cursor = t.guest_span_cursor_bytes(), stack = stackBase + 256, body = [];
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
      if (!process.argv.includes('--collect-red')) throw error;
      eq('public API exception', error.code || error.message, 'none'); value = 0xdeadbeef;
    }
    eq('stdcall', t.get_esp() >>> 0, stack + 4); eq('whole stack', observe(stackBase, 512), expected);
    eq('code guard', observe(pc, 128), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span LIFO cursor', t.guest_span_cursor_bytes(), cursor); eq('span overflow', t.guest_span_overflow_count(), 0);
    return value;
  }
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = () => { const p = api(e, 'HeapAlloc', [heap, 8, 8192]); assert(p >= 0x80000000 && p < 0x81000000); shared.push(p); return p; };
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4), lanes = [];
  for (let i = 0; i < 6; i++) {
    const base = 0x30000000 + i * 0x01000000;
    const maps = [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000];
    for (const p of maps) { assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p); }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine backing');
    const a = sharedAlloc(), b = sharedAlloc(); assert.equal(b, a + 8192, 'individually valid adjacent authority allocations');
    lanes.push({ base, alias: maps[3], original: Atomics.load(pages, maps[3] >>> 12), replacement: maps[4],
      spacer: e.guest_to_wasm(maps[1]), direct: alloc(512), shared: a });
  }
  const aliases = replace => { for (const l of lanes) Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, (replace ? l.replacement : l.base) >>> 12)); };
  aliases(false);
  function at(i, kind, cut) {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  }
  const vfsState = () => JSON.stringify([vfs.cwd, [...vfs.driveTypes], [...vfs.volumeSizes], [...vfs.files], [...vfs.dirs], [...vfs.handles]]);
  function query(t, wide, ex, opts = {}) {
    const { kind = 'direct', cut = 1, rootKind = kind, rootText = drive.toUpperCase() + ':\\', nulls = 0,
      overlap = '', error = 0, cd = true, count = blocks, stackCut = false } = opts;
    stats.current = { pid, wide, ex, kind, cut, rootKind, rootText, nulls, overlap };
    const bases = lanes.slice(0, 5).map((_, i) => at(i, i ? kind : rootKind, cut));
    const rootData = encode(rootText, wide);
    if (rootData.length > 176 && rootKind === 'direct') bases[0] = longRoot;
    const ptrs = bases.map(b => b + 16), expected = bases.map((_, i) => Buffer.alloc(i ? 192 : Math.max(192, rootData.length + 32), 0xa7));
    rootData.copy(expected[0], 16);
    if (overlap === 'outputs') for (let i = 2; i < 5; i++) ptrs[i] = ptrs[1];
    if (overlap.startsWith('root-')) ptrs[Number(overlap.slice(5))] = ptrs[0];
    if (overlap === 'page-root-1') ptrs[1] = lanes[0].alias + 144;
    if (overlap === 'partial') { ptrs[2] = ptrs[1] + 1; ptrs[3] = ptrs[1] + 3; ptrs[4] = ptrs[1] + 5; }
    const arg = ptrs.map((p, i) => nulls & (1 << i) ? 0 : p);
    const write = (p, value, width) => {
      if (overlap === 'page-root-1' && p === ptrs[1]) p = ptrs[0];
      const i = bases.findIndex(base => p >= base && p + width <= base + 192); assert(i >= 0);
      for (let j = 0; j < width; j++) expected[i][p - bases[i] + j] = Number(value >> BigInt(j * 8) & 255n);
    };
    // Legacy writes the first three scalars before asking the size provider.
    // A clobbered root therefore resolves against cwd for that final lookup.
    const refreshed = !ex && arg[0] && (['root-1', 'root-2', 'root-3', 'page-root-1'].includes(overlap)) && arg[overlap === 'page-root-1' ? 1 : Number(overlap.slice(5))];
    const total = refreshed ? BigInt(blocks) : BigInt(count);
    // The one-byte fixture consumes a cluster when its drive is changed to
    // fixed media below. The other authored fixed drives contain no files.
    const fixedFree = 524287n - (!(nulls & 1) && rootText.toLowerCase().startsWith(drive + ':') ? 1n : 0n);
    const values = ex ? (cd ? [0n, BigInt(count) * 2048n, 0n] : [fixedFree * 4096n, 2147479552n, fixedFree * 4096n]) :
      (cd ? [1n, 2048n, 0n, total] : [8n, 512n, fixedFree, 524287n]);
    if (!error) values.forEach((v, i) => { if (arg[i + 1]) write(arg[i + 1], v, ex ? 8 : 4); });
    for (const l of lanes) mem.fill(0xd3, l.spacer, l.spacer + 256);
    put(t, neighbor, Buffer.alloc(64, 0xb5));
    for (let i = 0; i < bases.length; i++) put(t, bases[i], Buffer.alloc(expected[i].length, 0xa7)); put(t, ptrs[0], rootData);
    const before = vfsState(), sink = Buffer.from(mem.subarray(0xf0, 0x110));
    api(t, 'SetLastError', [0x87654321]); providers.length = 0;
    const result = api(t, 'GetDiskFreeSpace' + (ex ? 'Ex' : '') + (wide ? 'W' : 'A'), arg.slice(0, ex ? 4 : 5),
      stackCut ? lanes[5].base + 65536 - 256 + 26 : stackArea);
    eq('provider order', providers.map(p => p.name).join(','),
      ['fs_disk_path_error', ...(!error ? ['fs_drive_type', ...(cd && (ex || arg[4]) ? ['fs_volume_size'] : [])] : [])].join(','));
    eq('provider directory flag', providers[0]?.args[2], Number(ex));
    eq('provider encoding', providers[0]?.args[1], Number(wide));
    eq('path provider result', providers[0]?.result, error);
    if (!error) eq('type provider result', providers[1]?.result, cd ? 5 : 3);
    if (!error && cd && (ex || arg[4])) eq('size provider result', providers[2]?.result >>> 0, Number(ex ? BigInt(count) : total));
    eq('BOOL', result, error ? 0 : 1); eq('LastError', api(t, 'GetLastError'), error || 0x87654321);
    for (let i = 0; i < bases.length; i++) eq('whole root/output ' + i, observe(bases[i], expected[i].length), expected[i]);
    eq('unrelated guard', observe(neighbor, 64), Buffer.alloc(64, 0xb5));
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
    for (const wide of [false, true]) for (const ex of [false, true]) {
      for (const kind of kinds) {
        query(t, wide, ex, { kind });
        query(t, wide, ex, { kind, rootText: 'C:\\', cd: false });
        query(t, wide, ex, { kind, rootText: 'Z:\\', count: 7 });
        if (!full) continue;
        for (let nulls = 0; nulls < (ex ? 16 : 32); nulls++) query(t, wide, ex, { kind, nulls });
        for (const [rootText, error, cd, count] of [
          ['', 3], ['X:\\', 3], ['D:\\', 21], [':\\', 3], ['1:\\', 3], ['\\\\missing\\share\\', 3],
          ['Q:\\bad*', 3], [drive + ':\\missing', 3], [drive + ':\\cwd\\file.bin', 3],
          [drive + ':\\cwd', ex ? 0 : 3, true, blocks], ['.', ex ? 0 : 3, true, blocks],
          ['\\', 0, true, blocks], [drive + ':', ex ? 0 : 3, true, blocks],
          ['c:/', 0, false], ['s:\\', 0, false], ['C:\\nested', ex ? 0 : 3, false],
          [drive + ':\\cwd\\caf' + (wide ? '\u0100' : ''), wide && ex ? 0 : 3, true, blocks],
          ['Z:\\\0C:\\', 0, true, 7],
        ]) query(t, wide, ex, { kind, rootText, error, cd, count });
        for (const overlap of ['outputs', 'partial', 'root-1', 'root-2', 'root-3', ...(ex ? [] : ['root-4'])])
          query(t, wide, ex, { kind, overlap, rootText: 'Z:\\', count: 7 });
      }
      if (full && !process.argv.includes('--literal')) {
        // Every possible byte split through a DWORD/QWORD and the wide root.
        for (const kind of ['cut', 'shared-cut']) for (let cut = 0; cut <= 9; cut++) query(t, wide, ex, { kind, cut });
        for (const kind of kinds) for (const rootKind of kinds) query(t, wide, ex, { kind, rootKind, stackCut: true });
        query(t, wide, ex, { kind: 'sparse', overlap: 'page-root-1', rootText: 'Z:\\', count: 7 });
        aliases(true); query(t, wide, ex, { kind: 'alias' }); aliases(false); query(t, wide, ex, { kind: 'alias' });
      }
    }
    if (full) {
      for (const wide of [false, true]) for (const ex of [false, true]) {
        // Validation retains its 32768-TCHAR provider bound, independently of
        // the 16-TCHAR identity readers and the 16-KiB guest span arena.
        for (const length of [80, 8193, 32767, 32768, 32769]) {
          const rootText = drive + ':\\' + 'a'.repeat(length - 3);
          const retained = rootText.slice(0, 32768); vfs.dirs.add(retained);
          for (const rootKind of process.argv.includes('--literal') ? ['direct'] : ['direct', 'cut'])
            query(t, wide, ex, { rootKind, kind: 'direct', cut: 65, rootText, error: ex ? 0 : 3 });
          vfs.dirs.delete(retained);
        }
        const cwd = vfs.cwd; vfs.cwd = 'X:\\missing';
        query(t, wide, ex, { nulls: 1, error: 3 }); vfs.cwd = cwd;
        // All output masks also keep validation ahead of every write.
        query(t, wide, ex, { nulls: ex ? 14 : 30, rootText: 'D:\\', error: 21 });
      }
    }
    if (full) for (const wide of [false, true]) for (const ex of [false, true]) {
      vfs.volumeSizes.set(drive, 0x81234567);
      query(t, wide, ex, { count: 0x81234567 });
      vfs.driveTypes.set(drive, 3); query(t, wide, ex, { cd: false });
      vfs.driveTypes.set(drive, 5); vfs.volumeSizes.set(drive, blocks);
      query(t, wide, ex);
      const cwd = vfs.cwd; vfs.cwd = 'C:\\nested';
      query(t, wide, ex, { nulls: 1, cd: false }); vfs.cwd = cwd;
    }
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, shared[0]]), 1);
    eq('shared size', api(t, 'HeapSize', [heap, 0, shared[0]]), 8192);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  function retainedSpans() {
    if (!e.disk_test_span_in) return;
    const p = lanes[0].shared + 8192 - 7;
    put(e, p, Buffer.alloc(80, 0x5b));
    const a = e.disk_test_span_in(p, 17), b = e.disk_test_span_in(p + 3, 29);
    assert.equal(e.guest_span_cursor_bytes(), 46, 'two retained input copies');
    for (const wide of [false, true]) for (const ex of [false, true]) {
      query(e, wide, ex, { kind: 'shared-cut' });
      query(e, wide, ex, { kind: 'cut', rootText: 'X:\\', error: 3 });
    }
    eq('retained first span guard', Buffer.from(mem.subarray(a, a + 17)), Buffer.alloc(17, 0x5b));
    eq('retained second span guard', Buffer.from(mem.subarray(b, b + 29)), Buffer.alloc(29, 0x5b));
    e.disk_test_span_release(b, 29); eq('retained LIFO inner', e.guest_span_cursor_bytes(), 17);
    e.disk_test_span_release(a, 17); eq('retained LIFO outer', e.guest_span_cursor_bytes(), 0);
  }
  return { e, api, query, audit, init, retainedSpans, hash: () => sha(mem),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      for (const l of lanes) Atomics.store(pages, l.alias >>> 12, l.original);
      for (const p of shared.reverse()) eq('free shared', api(e, 'HeapFree', [heap, 0, p]), 1);
      eq('destroy heap', api(e, 'HeapDestroy', [heap]), 1);
      for (const p of ranges.reverse()) eq('release sparse', api(e, 'VirtualFree', [p, 0, 0x8000]), 1);
      for (const p of allocations.reverse()) e.guest_free(p);
      vfs.closeAllDiskHandles(); for (const c of contexts) c.stopAudio?.();
      eq('no VFS handles', vfs.handles.size, 0);
    },
  };
}
(async () => {
  const wasm = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'), module = new WebAssembly.Module(wasm);
  Object.assign(stats, { moduleSHA256: sha(wasm), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = fixture(module, 4316); let b;
  try {
    a.retainedSpans(); let last;
    for (let tid = 1; tid <= (process.argv.includes('--quick') ? 1 : 16); tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e, false, false, { kind: process.argv.includes('--literal') ? 'direct' : 'shared' });
      if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, stats.tids.at(-1)); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4317); const before = a.hash(); b.audit(b.e, true);
    eq('other entire process memory unchanged', a.hash(), before);
    eq('other process LastError unchanged', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null; a.query(last, true, true, { kind: process.argv.includes('--literal') ? 'direct' : 'shared' });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'whole disk space A/W/Ex mapping compatibility');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
