'use strict';
// Authored public PE: emulated guest cursor state and caller RECT storage.
// No real input, original game, fabricated allocator records or private state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const { REGIONS } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const option = name => process.argv.find(s => s.startsWith('--' + name + '='))?.split('=')[1];
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'USER32.dll': ['GetClipCursor', 'GetSystemMetrics', 'ClipCursor'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  let checkingOutput = false;
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => {
      if (checkingOutput) {
        const lock = REGIONS.LOCK_TABLE.base + 0x180;
        eq(Atomics.load(new Int32Array(ctx.wasmMemory.buffer), lock / 4), 0, 'window lock released before caller access');
        eq(Atomics.load(new Int32Array(ctx.wasmMemory.buffer), lock / 4 + 1), 0, 'window lock recursion released');
        stats.lockChecks = (stats.lockChecks || 0) + 1;
      }
      trace.push(args.map(v => v >>> 0)); return original(...args);
    };
  }
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(128), clip = alloc(16), frames = new Map();
  function api(t, name, args = [], expectedError = false) {
    assert(!terminal, 'terminal scopes are never recontacted');
    if (!frames.has(t)) frames.set(t, [alloc(128), alloc(2048)]);
    const [pc, stack] = frames.get(t), body = [];
    for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(128, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 128);
    const frame = Buffer.alloc(2048, 0x6d); frame.writeUInt32LE(0, 1536); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 1536 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 1532 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 1536); t.set_eip(pc);
    let error; checkingOutput = name === 'GetClipCursor';
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; stats.terminal = true; error = err; }
    finally { checkingOutput = false; }
    if (error || expectedError) {
      // Capture raw memory only, without invoking any terminal receiver export.
      terminal = true;
      eq(Buffer.from(mem.slice(eCode(pc), eCode(pc) + 128)), code, 'terminal code intact');
      eq(Buffer.from(mem.slice(eCode(stack), eCode(stack) + 2048)), frame, 'terminal frame intact');
      if (!expectedError) throw error;
      assert(error, 'expected existing terminal authority fault');
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'shared authority fault'); return null;
    }
    eq(read(t, pc, 128), code, 'whole code unchanged');
    if (name === 'GetClipCursor') eq(read(t, stack, 2048), frame, 'whole RECT call stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    eq(t.get_eip(), 0, 'bounded guest RET'); eq(t.get_yield_reason(), 0, 'synchronous return');
    eq(t.get_esp() >>> 0, stack + 1540, 'exact stdcall cleanup');
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans');
    return t.get_eax() >>> 0;
  }
  // Physical addresses are captured before an API can close its receiver.
  const physical = new Map();
  function eCode(p) { assert(physical.has(p)); return physical.get(p); }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0);
  }
  function thread(tid, fresh = false) {
    if (tid === 1 && !fresh) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    Object.assign(ctx, { exports: t, instance }); init(t, tid); return t;
  }
  function prepare(t) {
    api(t, 'GetCurrentThreadId');
    for (const p of frames.get(t)) physical.set(p, e.guest_to_wasm(p) >>> 0);
  }
  function setup() {
    heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = sa(64); eq(sa(64), shared + 64, 'independently live adjacent allocations');
    for (const p of blocks) {
      eq(api(e, 'HeapValidate', [heap, 0, p]), 1, 'real allocation live');
      eq(api(e, 'HeapSize', [heap, 0, p]), 64, 'real allocation size');
    }
    prepare(e);
  }
  function sa(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; }
  const outputs = () => [direct + 31, shared + 16, ...Array.from({ length: 15 }, (_, i) => shared + 63 - i)];
  function query(t, p, rect, storage) {
    stats.current = { pid, tid: t.get_current_thread_id(), p, rect }; stats.cases++;
    const isShared = p >= 0x80000000 && p < 0x81000000;
    const base = storage?.base ?? (isShared ? shared : direct), size = storage?.size ?? 128;
    const seed = Buffer.from(Array.from({ length: size }, (_, i) => (97 + i * 31) & 255));
    put(t, base, seed); eq(read(t, base, size), seed, 'positive per-byte RW including all sixteen RECT bytes');
    const expected = Buffer.from(seed); rect.forEach((v, i) => expected.writeInt32LE(v, p - base + i * 4));
    api(t, 'SetLastError', [0x76543210]); trace.length = 0;
    eq(api(t, 'GetClipCursor', [p]), 1, 'exact BOOL');
    const effects = trace.slice();
    eq(api(t, 'GetLastError'), 0x76543210, 'LastError preserved');
    eq(read(t, base, size), expected, 'all four signed LONGs and all guard bytes');
    if (isShared) {
      const actual = effects.map(r => r.slice(0, 3));
      // Original scalar transactions are already atomic when each fits one
      // allocation. A split scalar needs positive admission of every byte.
      if (JSON.stringify(actual) !== JSON.stringify([0, 1, 2, 3].map(j => [11, p + j * 4, 4])))
        eq(actual, [0, 1, 2, 3].flatMap(j => [10, 11].flatMap(op =>
          Array.from({ length: 4 }, (_, i) => [op, p + j * 4 + i, 1]))), 'complete each LONG admission before writes, left/top/right/bottom order');
    }
  }
  function nullQuery(t, p) {
    const sink = e.guest_to_wasm(0), before = Buffer.from(mem.slice(0, 256));
    const expected = Buffer.from(before); if (p) expected.writeInt32LE(431, sink);
    api(t, 'SetLastError', [0x76543210]);
    eq(api(t, 'GetClipCursor', [p]), p ? 1 : 0, 'existing NULL guard / ordinary sink BOOL');
    eq(api(t, 'GetLastError'), 0x76543210, 'NULL/sink LastError preserved');
    eq(Buffer.from(mem.slice(0, 256)), expected, 'NULL guard or ordinary final bottom sink and guards');
  }
  function setRect(t, values) {
    put(t, clip, Buffer.from(values.flatMap(word)));
    eq(api(t, 'ClipCursor', [clip]), 1, 'author actual guest clip');
    eq(read(t, clip, 16), Buffer.from(values.flatMap(word)), 'setter input unchanged');
  }
  function storageControl(kind) {
    const p = 0x30400000;
    eq(api(e, 'VirtualAlloc', [p, 4096, 0x3000, 4]), p, 'owned sparse mapping'); maps.push(p);
    put(e, p, Buffer.alloc(4096, 0xa7)); const backing = e.guest_to_wasm(p) >>> 0;
    if (kind === 'readonly') {
      eq(api(e, 'VirtualProtect', [p, 4096, 2, direct]), 1, 'actual PAGE_READONLY metadata');
      eq(api(e, 'IsBadReadPtr', [p + 31, 16]), 0, 'readable');
      eq(api(e, 'IsBadWritePtr', [p + 31, 16]), 1, 'no write authority');
    } else {
      eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'unowned mapping'); maps.pop();
      eq(api(e, 'IsBadReadPtr', [p + 31, 16]), 1, 'unowned unreadable');
      eq(api(e, 'IsBadWritePtr', [p + 31, 16]), 1, 'unowned unwritable');
    }
    const expected = Buffer.from(mem.slice(backing, backing + 4096));
    if (kind === 'readonly') [37, 59, 613, 431].forEach((v, j) => expected.writeInt32LE(v, 31 + j * 4));
    eq(api(e, 'GetClipCursor', [p + 31]), 1, 'existing ordinary scalar policy'); terminal = true;
    eq(Buffer.from(mem.slice(backing, backing + 4096)), expected, 'existing invalid-storage backing effects');
    stats.storageControl = { kind, positiveWriteAuthority: false, windowsParityClaim: false };
  }
  function fault(t, field, cut, kind) {
    const end = shared + 128, extent = kind === 'pool' ? 0x81000000 - end : 64;
    const tail = sa(extent); eq(tail, end, 'actual allocation at next authority address');
    const limit = tail + extent, p = limit - field * 4 - cut;
    const start = p - 8, n = limit - start, before = Buffer.alloc(n, 0xa7);
    put(e, start, before); eq(authorityRead(start, n), before, 'authorized prefix');
    assert.throws(() => systemOperation(10, limit, 1, 0, 0), { code: 'ESHAREDHEAP_ACCESS' }, 'first unavailable byte');
    api(t, 'SetLastError', [0x76543210]); prepare(t); trace.length = 0;
    api(t, 'GetClipCursor', [p], true);
    const expected = Buffer.from(before); [37, 59, 613, 431].slice(0, field).forEach((v, j) => expected.writeInt32LE(v, 8 + j * 4));
    eq(authorityRead(start, n), expected, 'per-DWORD atomicity and completed prefix before next field fault');
    const scalar = [...Array.from({ length: field }, (_, j) => [11, p + j * 4, 4]), [11, p + field * 4, 4]];
    const bytewise = [
      ...Array.from({ length: field }, (_, j) => [10, 11].flatMap(op => Array.from({ length: 4 }, (_, i) => [op, p + j * 4 + i, 1]))).flat(),
      ...Array.from({ length: cut + 1 }, (_, i) => [10, p + field * 4 + i, 1]),
    ];
    const actual = trace.map(r => r.slice(0, 3));
    eq(actual, JSON.stringify(actual) === JSON.stringify(scalar) ? scalar : bytewise,
      'same source authority through first missing byte; no partial scalar write');
    stats.fault = { kind, field, cut };
  }
  function poolControl(kind) {
    const tail = sa(0x81000000 - shared - 128);
    eq(tail, shared + 128, 'actual allocation through final pool byte');
    const p = 0x81000000 - (kind === 'pool-valid' ? 16 : 4);
    if (kind === 'pool-valid') query(e, p, [37, 59, 613, 431], { base: p - 8, size: 24 });
    else {
      put(e, p, Buffer.alloc(4, 0xa7));
      eq(authorityRead(p, 4), Buffer.alloc(4, 0xa7), 'positive final shared left bytes');
      const sink = e.guest_to_wasm(0), expected = Buffer.from(mem.slice(0, 256));
      expected.writeInt32LE(431, sink);
      eq(api(e, 'GetClipCursor', [p]), 1, 'top starts outside pool: existing ordinary scalar sink');
      eq(authorityRead(p, 4), Buffer.from(word(37)), 'completed final shared left');
      eq(Buffer.from(mem.slice(0, 256)), expected, 'authority selected separately for later fields');
    }
    stats.poolControl = kind;
  }
  function cleanup(abandon = false) {
    if (!terminal && !abandon) {
      for (const p of maps.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'release mapping');
      for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free shared allocation');
      if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'heap closure');
      for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free fixture memory');
    }
    contexts.forEach(ctx => { ctx.stopAudio?.(); ctx.vfs?.closeAllDiskHandles(); });
  }
  return { e, memory, renderer, setup, api, thread, prepare, query, outputs, nullQuery, setRect, fault, poolControl, cleanup, storageControl,
    shared: () => shared, clip, put, authorityRead, terminal: () => terminal };
}
async function main() {
  const file = process.argv.slice(2).find(a => !a.startsWith('--')) || process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm';
  const bytes = fs.readFileSync(file), module = new WebAssembly.Module(bytes);
  Object.assign(stats, { moduleSHA256: sha(bytes), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = await actor(module, 4900); let b, failed = true;
  try {
    // Terminal and scalar controls need only one actor. The positive whole
    // matrix alone allocates both independent 512 MiB process memories.
    if (option('case') === undefined && !option('kind')) b = await actor(module, 4901);
    eq(a.memory.buffer.byteLength, 512 * 1024 * 1024, 'A 512MiB');
    if (b) { eq(b.memory.buffer.byteLength, 512 * 1024 * 1024, 'B 512MiB'); assert.notEqual(a.memory.buffer, b.memory.buffer); }
    stats.processMemories = b ? 2 : 1;
    a.setup(); b?.setup();
    for (const c of [a, b].filter(Boolean)) {
      eq(c.api(c.e, 'GetSystemMetrics', [0]), 640, 'screen width'); eq(c.api(c.e, 'GetSystemMetrics', [1]), 480, 'screen height');
      c.setRect(c.e, [37, 59, 613, 431]);
    }
    if (option('case') !== undefined) {
      let values = [37, 59, 613, 431];
      if (option('state') === 'signed') { values = [-2147483648, -2000000000, 2000000000, 2147483647]; a.setRect(a.e, values); }
      if (option('state') === 'inactive') { eq(a.api(a.e, 'ClipCursor', [0]), 1, 'inactive screen source'); values = [0, 0, 640, 480]; }
      stats.sourceState = option('state') || 'active';
      a.query(a.e, a.outputs()[+option('case')], values); failed = false; return;
    }
    if (option('kind') === 'sinks') {
      for (const p of [0, 0x81000000, 0x7bad1234, 0xfffffffd, 0xffffffff]) a.nullQuery(a.e, p);
      failed = false; return;
    }
    if (option('kind') === 'pool-valid' || option('kind') === 'pool-boundary') {
      b?.cleanup(); b = null; a.poolControl(option('kind')); failed = false; return;
    }
    if (option('kind') === 'tail' || option('kind') === 'pool') {
      // Allocate the terminal extent after both actors' positive allocations.
      b?.cleanup(); b = null;
      const t = a.thread(16); eq(a.api(t, 'GetCurrentThreadId'), 16, 'fault actual TID');
      a.fault(t, +option('field'), +option('cut'), option('kind')); failed = false; return;
    }
    if (option('kind')) { a.storageControl(option('kind')); failed = false; return; }
    for (const c of [a, b].filter(Boolean)) {
      for (let tid = 1; tid <= 16; tid++) {
        const t = c.thread(tid); c.prepare(t);
        eq(c.api(t, 'GetCurrentThreadId'), tid, 'actual TID'); eq(c.api(t, 'GetCurrentProcessId'), c.e.get_process_id(), 'actual PID');
        stats.tids.push([c.e.get_process_id(), tid]);
        c.query(t, c.outputs()[tid % 17], [37, 59, 613, 431]);
        if (tid === 16) { const rejoined = c.thread(16, true); c.prepare(rejoined); c.query(rejoined, c.outputs()[2], [37, 59, 613, 431]); stats.rejoins = (stats.rejoins || 0) + 1; }
      }
      for (const p of c.outputs()) c.query(c.e, p, [37, 59, 613, 431]);
      // Real sparse mappings with deliberately nonadjacent backing. Each
      // RECT byte is positively RW before GetClipCursor crosses the seam.
      for (const p of [0x30000000, 0x30800000, 0x30010000]) {
        eq(c.api(c.e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'real sparse allocation');
      }
      assert.notEqual(c.e.guest_to_wasm(0x30010000), c.e.guest_to_wasm(0x30000000) + 65536, 'discontinuous backing');
      for (const offset of Array.from({ length: 15 }, (_, i) => i + 1)) c.query(c.e, 0x30010000 - offset, [37, 59, 613, 431], { base: 0x3000fff0, size: 32 });
      for (const p of [0x30010000, 0x30800000, 0x30000000]) eq(c.api(c.e, 'VirtualFree', [p, 0, 0x8000]), 1, 'release sparse allocation');
      // Active signed LONGs come from public ClipCursor; inactive output is
      // independently fixed by normal screen metrics, never private state.
      for (const values of [[-12, 34, 456, 378], [-32768, -1234, 32767, 23456],
        [-2147483648, -2000000000, 2000000000, 2147483647]]) {
        c.setRect(c.e, values);
        for (const p of c.outputs().slice(2)) c.query(c.e, p, values);
      }
      eq(c.api(c.e, 'ClipCursor', [0]), 1, 'release active clip');
      for (const p of c.outputs()) c.query(c.e, p, [0, 0, 640, 480]);
      c.setRect(c.e, [37, 59, 613, 431]);
      for (const p of [0, 0x81000000, 0x7bad1234, 0xfffffffd, 0xffffffff]) c.nullQuery(c.e, p);
    }
    // Process B writes A's independent shared allocations, with no private
    // process-memory mirror. A fresh B receiver rejoins the same authority.
    const t = b.thread(16, true); b.prepare(t);
    const ownerMemory = sha(new Uint8Array(a.memory.buffer));
    b.setRect(t, [-12, 34, 456, 378]);
    for (const p of a.outputs().slice(2)) {
      const before = Buffer.alloc(128, 0x6d); a.put(a.e, a.shared(), before);
      const expected = Buffer.from(before); [-12, 34, 456, 378].forEach((v, j) => expected.writeInt32LE(v, p - a.shared() + j * 4));
      eq(b.api(t, 'GetClipCursor', [p]), 1, 'cross-process shared RECT');
      eq(a.authorityRead(a.shared(), 128), expected, 'shared authority rejoin and all guards'); stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)), ownerMemory, 'cross-process shared output preserves owner linear memory');
    stats.crossProcess = 15; failed = false;
  } finally { b?.cleanup(failed || a.terminal()); a.cleanup(failed); stats.closed = true; }
}
async function suite() {
  if (process.argv.some(s => s === '--whole' || s.startsWith('--case=') || s.startsWith('--kind='))) return main();
  const { spawnSync } = require('node:child_process');
  const file = process.argv.slice(2).find(a => !a.startsWith('--')) || process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm';
  const modes = [['--whole'], ...['tail', 'pool'].flatMap(kind => [0, 1, 2, 3].flatMap(field => [1, 2, 3].map(cut =>
    [`--kind=${kind}`, `--field=${field}`, `--cut=${cut}`]))),
    ...['readonly', 'unowned', 'pool-valid', 'pool-boundary'].map(kind => ['--kind=' + kind])];
  for (const args of modes) {
    const c = spawnSync(process.execPath, [__filename, file, ...args], { stdio: 'inherit', timeout: 90000 });
    eq(c.error, undefined, 'finite fresh process'); eq(c.signal, null, 'normal process closure'); eq(c.status, 0, args.join(' '));
  }
  stats.freshProcesses = modes.length; stats.closed = true;
}
if (require.main === module) suite().then(() => console.log(JSON.stringify(stats))).catch(error => {
  console.error(error.code || '', error.stack || error); console.log(JSON.stringify(stats)); process.exitCode = 1;
});
