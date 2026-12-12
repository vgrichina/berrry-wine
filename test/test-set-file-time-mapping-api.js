'use strict';
// Win98 emulator guest save metadata only: public x86, authored in-memory VFS.
// No host file timestamps, game assets, native drive queries or Windows oracle.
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
  if (!require('node:util').isDeepStrictEqual(actual, expected)) {
    stats.failures++; stats.failed[label] = (stats.failed[label] || 0) + 1;
    if (stats.failures <= 8) console.error(label, { scenario: stats.current, actual, expected });
  }
}
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const keys = ['creationTime', 'lastAccessTime', 'lastWriteTime'];
// Literal bytes and independently specified expected provider DWORDs. No
// production conversion helper and no identical-linear output as the oracle.
const values = [
  ['44332211e053bf01', { lo: 0x11223344, hi: 0x01bf53e0 }],
  ['88776655e153bf01', { lo: 0x55667788, hi: 0x01bf53e1 }],
  ['ccbbaa99e253bf01', { lo: 0x99aabbcc, hi: 0x01bf53e2 }],
];
const initial = [{ lo: 17, hi: 23 }, { lo: 31, hi: 37 }, { lo: 41, hi: 43 }];
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['SetFileTime', 'GetFileTime',
  'GetSystemTimeAsFileTime', 'CreateFileA', 'CloseHandle', 'SetLastError', 'GetLastError',
  'GetCurrentThreadId', 'GetCurrentProcessId', 'HeapCreate', 'HeapAlloc', 'HeapSize',
  'HeapValidate', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree', 'VirtualProtect'] } });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

function fixture(module, pid) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const mem = new Uint8Array(memory.buffer), vfs = new VirtualFS();
  vfs.fileClock = () => 928240496789; // 1999-06-01T12:34:56.789Z
  const contexts = [], authorityReads = [], bridgeCalls = [];
  function instance() {
    const ctx = { vfs, getMemory: () => memory.buffer, wallNowMs: () => 928240496789,
      sharedHeapOperation(...args) {
        if (args[0] === 10) authorityReads.push([args[1] >>> 0, args[2]]);
        return systemOperation(...args);
      } };
    const imports = createHostImports(ctx); imports.host.memory = memory;
    const bridge = imports.host.fs_file_time;
    imports.host.fs_file_time = (...args) => { bridgeCalls.push(args.map(x => x >>> 0)); return bridge(...args); };
    const e = new WebAssembly.Instance(module, imports).exports; ctx.exports = e; contexts.push(ctx); return e;
  }
  const e = instance(), allocations = [], shared = [], ranges = [], handles = [];
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)), 'authored public PE32');
  e.set_api_log(0); e.set_process_id(pid);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => { for (let i = 0; i < b.length; i++) t.guest_write8((p + i) >>> 0, b[i]); };
  // Observe authority bytes independently of each instance's local accessors.
  const observe = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => {
    const g = (p + i) >>> 0;
    return g >>> 24 === 0x80 ? systemOperation(10, g, 1, 0, 0).value : mem[e.guest_to_wasm(g) >>> 0];
  }));
  const pc = alloc(128), stackBase = alloc(512), neighbor = alloc(64);
  function api(t, name, args = []) {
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
      if (!process.argv.includes('--collect-red')) throw error;
      eq('public call exception', error.code || error.message, null); return 0xdeadbeef;
    }
    assert.equal(t.get_eip(), 0, 'bounded x86 return'); assert.equal(t.get_yield_reason(), 0);
    eq('stdcall', t.get_esp() >>> 0, stackBase + 260); eq('whole call stack', observe(stackBase, 512), expected);
    eq('code guards', observe(pc, 128), code);
    for (const [r, v] of Object.entries(saved)) eq('nonvolatile ' + r, t['get_' + r]() >>> 0, v);
    eq('span cleanup', t.guest_span_cursor_bytes(), 0); eq('span overflow', t.guest_span_overflow_count(), 0);
    return t.get_eax() >>> 0;
  }
  const str = text => { const b = Buffer.from(text + '\0'); const p = alloc(b.length); put(e, p, b); return p; };
  const filename = 'c:\\set-file-time-' + pid + '.sav', payload = Buffer.from('81a300ff197d', 'hex');
  vfs.files.set(filename, { data: Uint8Array.from(payload), attrs: 0x80 });
  const entry = vfs.files.get(filename), name = str(filename);
  const open = access => { const h = api(e, 'CreateFileA', [name, access, 7, 0, 3, 0x80, 0]); assert(h && h !== 0xffffffff); handles.push(h); return h; };
  const writable = open(0xc0000000), attributes = open(0x100), readOnly = open(0x80000000), noAccess = open(0), dataOnly = open(2);
  const closed = open(0x100); eq('close fixture handle', api(e, 'CloseHandle', [closed]), 1); handles.pop();
  const heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
  const sharedAlloc = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p >>> 24 === 0x80); shared.push(p); return p; };
  const pages = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4), lanes = [];
  for (let i = 0; i < 3; i++) {
    const base = 0x30000000 + i * 0x1000000;
    for (const p of [base, base + 0x800000, base + 65536, base + 0x200000, base + 0x400000]) {
      assert.equal(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p); ranges.push(p);
    }
    assert.notEqual(e.guest_to_wasm(base + 65536), e.guest_to_wasm(base) + 65536, 'nonaffine adjacent pages');
    const a = sharedAlloc(8192), b = sharedAlloc(8192); assert.equal(b, a + 8192, 'adjacent live authority extents');
    const alias = base + 0x200000, original = Atomics.load(pages, alias >>> 12);
    Atomics.store(pages, alias >>> 12, Atomics.load(pages, base >>> 12));
    lanes.push({ base, alias, original, replacement: base + 0x400000, direct: alloc(64), shared: a,
      spacer: e.guest_to_wasm(base + 0x800000) >>> 0 });
  }
  const output = alloc(40), clock = alloc(40), input = alloc(40);
  const at = (i, kind, cut) => {
    const l = lanes[i];
    return kind === 'shared' ? l.shared + 128 : kind === 'shared-cut' ? l.shared + 8192 - 16 - cut :
      kind === 'sparse' ? l.base + 128 : kind === 'cut' ? l.base + 65536 - 16 - cut :
      kind === 'alias' ? l.alias + 128 : l.direct;
  };
  let notifications = [];
  const notify = vfs._notifyChange.bind(vfs);
  vfs._notifyChange = (p, mask) => { notifications.push([p, mask]); notify(p, mask); };
  function query(t, options = {}) {
    const { kinds = ['direct', 'direct', 'direct'], cut = 4, nullMask = 0,
      records = values, expectedRecords = records.map(v => v[1]), alias = false,
      handle = writable, error = 0, driveReadOnly = false, missingEntry = false, pointerAddresses } = options;
    stats.current = { pid, kinds, cut, nullMask, alias, handle, error };
    keys.forEach((k, i) => { entry[k] = { ...initial[i] }; });
    const fh = vfs.getOpenFile(writable); fh.pos = 3;
    const bases = kinds.map((kind, i) => at(i, kind, cut));
    const buffers = bases.map((p, i) => { const b = Buffer.alloc(40, 0x93 + i); Buffer.from(records[i][0], 'hex').copy(b, 16); put(t, p, b); return b; });
    let pointers = bases.map((p, i) => nullMask & 1 << i ? 0 : p + 16);
    if (alias) pointers = pointers.map(p => p ? pointers.find(x => x) : 0);
    if (pointerAddresses) pointers = pointerAddresses;
    const expected = initial.map((v, i) => !error && pointers[i] && expectedRecords[i] ? { ...expectedRecords[i] } : { ...v });
    if (driveReadOnly) vfs.setDriveReadOnly('C');
    const savedEntry = fh.entry;
    if (missingEntry) { vfs.files.delete(filename); fh.entry = null; }
    put(t, neighbor, Buffer.alloc(64, 0xb5));
    for (const l of lanes) mem.fill(0xd3, l.spacer, l.spacer + 128);
    const sink = Buffer.from(mem.subarray(0xf0, 0x110)), count = bridgeCalls.length;
    api(t, 'SetLastError', [0x87654321]);
    notifications = []; const start = authorityReads.length;
    const result = api(t, 'SetFileTime', [handle, ...pointers]);
    const reads = authorityReads.slice(start);
    eq('BOOL', result, error ? 0 : 1); eq('LastError', api(t, 'GetLastError'), error);
    eq('guest pointers reach setter unchanged', bridgeCalls.slice(count), [[handle >>> 0, 1, ...pointers]]);
    eq('authority reads confined to optional records', reads.every(([p, width]) =>
      pointers.some(g => g && p >= g && p + width <= g + 8)), true);
    eq('all three literal provider fields', keys.map(k => entry[k]), expected);
    const changed = !error && expected.some((v, i) => v.lo !== initial[i].lo || v.hi !== initial[i].hi);
    eq('timestamp change notifications', notifications, changed ? [[filename, 0x10]] : []);
    eq('literal payload preserved', Buffer.from(entry.data), payload); eq('file attributes preserved', entry.attrs, 0x80);
    eq('cursor preserved', fh.pos, 3);
    for (let i = 0; i < 3; i++) eq('whole record allocation ' + i, observe(bases[i], 40), buffers[i]);
    eq('neighbor guard', observe(neighbor, 64), Buffer.alloc(64, 0xb5));
    for (const l of lanes) eq('nonaffine spacer guard', Buffer.from(mem.subarray(l.spacer, l.spacer + 128)), Buffer.alloc(128, 0xd3));
    eq('NULL sink unchanged', Buffer.from(mem.subarray(0xf0, 0x110)), sink);
    if (missingEntry) { vfs.files.set(filename, entry); fh.entry = savedEntry; }
    if (driveReadOnly) vfs.readOnlyDrives.delete('c');
    // Getter remains untouched: ordinary linear output, exact existing DWORDs.
    put(t, output, Buffer.alloc(40, 0x79));
    eq('existing getter BOOL', api(t, 'GetFileTime', [writable, output + 8, output + 16, output + 24]), 1);
    const want = Buffer.alloc(40, 0x79);
    expected.forEach((v, i) => { want.writeUInt32LE(v.lo, 8 + i * 8); want.writeUInt32LE(v.hi, 12 + i * 8); });
    eq('whole linear getter output', observe(output, 40), want); stats.queries++;
  }
  function audit(t, full) {
    eq('process identity', api(t, 'GetCurrentProcessId'), pid);
    assert.throws(() => t.guest_to_wasm(shared[0]), /ESHAREDHEAP_LINEAR_ACCESS/);
    systemOperation(11, shared[0] + 400, 4, 0x59d32a71, 0);
    eq('authority to guest', t.guest_read32(shared[0] + 400) >>> 0, 0x59d32a71);
    t.guest_write32(shared[0] + 404, 0x8e46b025);
    eq('guest to authority', systemOperation(10, shared[0] + 404, 4, 0, 0).value >>> 0, 0x8e46b025);
    const kinds = process.argv.includes('--literal') ? ['direct'] : ['direct', 'shared', 'sparse', 'cut', 'shared-cut', 'alias'];
    for (const kind of kinds) query(t, { kinds: [kind, kind, kind], cut: kind === 'shared-cut' ? 3 : 4 });
    if (full) {
      for (let mask = 0; mask < 8; mask++) query(t, { kinds: [kinds.at(-1), kinds[0], kinds[1] || kinds[0]], nullMask: mask });
      for (let field = 0; field < 3; field++) for (const kind of kinds) {
        const mixed = ['direct', 'direct', 'direct']; mixed[field] = kind; query(t, { kinds: mixed });
      }
      if (!process.argv.includes('--literal')) for (const kind of ['cut', 'shared-cut']) for (let cut = 1; cut <= 7; cut++)
        query(t, { kinds: [kind, kind, kind], cut });
      if (!process.argv.includes('--literal')) for (let field = 0; field < 3; field++) for (let cut = 1; cut <= 7; cut++) {
        const mixed = ['sparse', 'direct', 'shared']; mixed[field] = 'shared-cut'; query(t, { kinds: mixed, cut });
      }
      for (const record of [
        ['0000000000000000', { lo: 0, hi: 0 }],
        ['ffffffff00000000', { lo: 0xffffffff, hi: 0 }],
        ['0000000001000000', { lo: 0, hi: 1 }],
        ['ffffffffffffff7f', { lo: 0xffffffff, hi: 0x7fffffff }],
        ['0000000000000080', { lo: 0, hi: 0x80000000 }],
        ['feffffffffffffff', { lo: 0xfffffffe, hi: 0xffffffff }],
        ['ffffffffffffffff', null],
      ]) query(t, { records: [record, record, record] });
      for (let field = 0; field < 3; field++) {
        const records = [...values]; records[field] = ['ffffffffffffffff', null];
        query(t, { records, kinds: [kinds.at(-1), kinds.at(-1), kinds.at(-1)] });
      }
      query(t, { records: [['1100000017000000', initial[0]], ['1f00000025000000', initial[1]], ['290000002b000000', initial[2]]] });
      if (!process.argv.includes('--literal')) query(t, { kinds: ['shared-cut', 'shared-cut', 'shared-cut'], cut: 3,
        records: [values[0], ['ffffffffffffffff', null], values[2]], nullMask: 4 });
      query(t, { alias: true, expectedRecords: [values[0][1], values[0][1], values[0][1]] });
      // Partial record aliases: a+4 is a valid independent eight-byte record.
      // Use explicit bytes outside query's buffers and literal expected pairs.
      put(t, input, Buffer.from('44332211e053bf0188776655e153bf01', 'hex'));
      eq('overlap BOOL', api(t, 'SetFileTime', [attributes, input, input + 4, input + 8]), 1);
      eq('overlap literal fields', keys.map(k => entry[k]), [values[0][1], { lo: 0x01bf53e0, hi: 0x55667788 }, values[1][1]]);
      eq('overlap input preserved', observe(input, 16), Buffer.from('44332211e053bf0188776655e153bf01', 'hex'));
      // Current calendar output is just another FILETIME input; it is not a
      // special SetFileTime constant or an instruction to sample the clock.
      put(t, clock, Buffer.alloc(40, 0xab)); api(t, 'GetSystemTimeAsFileTime', [clock + 16]);
      eq('current time literal', observe(clock + 16, 8), Buffer.from('503c04282bacbe01', 'hex'));
      eq('current time setter', api(t, 'SetFileTime', [attributes, clock + 16, clock + 16, clock + 16]), 1);
      eq('current time provider', keys.map(k => entry[k]), Array.from({ length: 3 }, () => ({ lo: 0x28043c50, hi: 0x01beac2b })));
      for (const [handle, error] of [[attributes, 0], [readOnly, 5], [noAccess, 5], [dataOnly, 5], [closed, 6], [0, 6], [0xffffffff, 6], [0xdeadbeef, 6]]) {
        query(t, { handle, error }); query(t, { handle, error, nullMask: 7 });
        if (!process.argv.includes('--literal')) query(t, { handle, error, kinds: ['shared-cut', 'shared-cut', 'shared-cut'], cut: 3 });
      }
      query(t, { driveReadOnly: true, error: 5 }); query(t, { driveReadOnly: true, error: 5, nullMask: 7 });
      query(t, { missingEntry: true, error: 6 });
      // These pin the existing default emulator access policy, not a claimed
      // Win98 invalid-pointer contract. Misses (including wrapped QWORDs) read
      // the zero sink; PAGE_NOACCESS/GUARD metadata does not change this API's
      // current mapped-input reads. Do not invent ERROR_INVALID_PARAMETER.
      for (const p of [0x90000000, 0xfffffff8, 0xfffffffc, 0xfffffffe, 0xffffffff])
        query(t, { pointerAddresses: [p, p, p], expectedRecords: Array.from({ length: 3 }, () => ({ lo: 0, hi: 0 })) });
      query(t, { handle: 0xffffffff, error: 6, pointerAddresses: [0xfffffffe, 0xfffffffe, 0xfffffffe] });
      const oldProtect = alloc(4);
      for (const protect of [1, 0x104]) {
        for (const l of lanes) eq('set current page policy', api(t, 'VirtualProtect', [l.base, 4096, protect, oldProtect]), 1);
        query(t, { kinds: ['sparse', 'sparse', 'sparse'] });
        for (const l of lanes) eq('restore current page policy', api(t, 'VirtualProtect', [l.base, 4096, 4, oldProtect]), 1);
      }
      if (!process.argv.includes('--literal')) {
        const l = lanes[0]; Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, l.replacement >>> 12));
        query(t, { kinds: ['alias', 'shared', 'cut'] });
        Atomics.store(pages, l.alias >>> 12, Atomics.load(pages, l.base >>> 12));
        query(t, { kinds: ['alias', 'shared-cut', 'sparse'], cut: 3 });
        // HeapSize is a requested size, whereas the authority owns rounded
        // extents. A DWORD may cross two adjacent requested-one-byte blocks.
        const tiny = [sharedAlloc(1), sharedAlloc(1)]; assert.equal(tiny[1], tiny[0] + 8);
        eq('tiny requested size', api(t, 'HeapSize', [heap, 0, tiny[0]]), 1);
        put(t, tiny[0], Buffer.alloc(16, 0x67)); put(t, tiny[0] + 7, Buffer.from(values[1][0], 'hex'));
        const before = observe(tiny[0], 16);
        query(t, { pointerAddresses: [tiny[0] + 7, 0, tiny[0] + 7], expectedRecords: [values[1][1], null, values[1][1]] });
        eq('whole tiny authority extents preserved', observe(tiny[0], 16), before);
      }
    }
    eq('shared allocation valid', api(t, 'HeapValidate', [heap, 0, shared[0]]), 1);
    eq('shared requested extent', api(t, 'HeapSize', [heap, 0, shared[0]]), 8192);
  }
  function init(t, tid) { t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0); }
  return { e, api, query, audit, init, hash: () => sha(mem),
    state: () => JSON.stringify({ files: [...vfs.files], handles: [...vfs.handles], cwd: vfs.cwd, readOnlyDrives: [...vfs.readOnlyDrives] }),
    authorityState: () => shared.map((p, i) => observe(p, i < 6 ? 8192 : 8).toString('hex')),
    thread(tid) { if (tid === 1) return e; const t = instance(); init(t, tid); return t; },
    close() {
      for (const l of lanes) Atomics.store(pages, l.alias >>> 12, l.original);
      for (const h of handles.reverse()) eq('close owned file handle', api(e, 'CloseHandle', [h]), 1);
      vfs.files.delete(filename); eq('owned metadata removed', vfs.files.has(filename), false);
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
  const a = fixture(module, 4384); let b;
  try {
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq('real TID', a.api(last, 'GetCurrentThreadId'), tid); stats.tids.push(tid);
      a.audit(last, tid === 1); a.api(last, 'SetLastError', [0x65430000 + tid]);
      a.query(a.e); if (tid !== 1) eq('thread LastError isolation', a.api(last, 'GetLastError'), 0x65430000 + tid);
    }
    a.init(last, 16); a.audit(last, false); a.api(last, 'SetLastError', [0x76543210]);
    b = fixture(module, 4385); const before = a.hash(), beforeVfs = a.state(), beforeAuthority = a.authorityState(); b.audit(b.e, true);
    eq('other entire process memory unchanged', a.hash(), before);
    eq('other VFS metadata and handles unchanged', a.state(), beforeVfs);
    eq('other authority allocations unchanged', a.authorityState(), beforeAuthority);
    eq('other process LastError unchanged', a.api(last, 'GetLastError'), 0x76543210);
    b.close(); b = null; a.query(last, { kinds: ['shared', 'shared', 'shared'] });
  } finally { b?.close(); a.close(); }
  console.log(JSON.stringify(stats)); assert.equal(stats.failures, 0, 'whole SetFileTime guest mapping contract');
  console.log('PASS three optional records/literal provider state/NULL/sentinels/handles/errors/ABI/authority/nonaffine cuts/aliases/TIDs1..16/rejoin/two VFS/cleanup');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
