'use strict';
// Authored public PE: guest GDI scaling, previous SIZE storage and resulting extents.
// Based on the extent-setter fixture; ratios are checked through independent getters.
// No real input, original game, fabricated allocator records or private state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const RegionMap = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const option = name => process.argv.find(s => s.startsWith('--' + name + '='))?.split('=')[1];
const setter = option('api') || 'ScaleWindowExtEx';
assert(['ScaleWindowExtEx', 'ScaleViewportExtEx'].includes(setter));
const extentSetter = setter.replace('Scale', 'Set');
const getter = setter.replace('Scale', 'Get');
const otherSetter = getter === 'GetWindowExtEx' ? 'SetViewportExtEx' : 'SetWindowExtEx';
const stats = { cases: 0, checks: 0, tids: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'GDI32.dll': ['ScaleWindowExtEx', 'ScaleViewportExtEx', 'SetWindowExtEx', 'SetViewportExtEx', 'GetWindowExtEx', 'GetViewportExtEx', 'CreateCompatibleDC', 'DeleteDC', 'SaveDC', 'RestoreDC', 'SetMapMode', 'GetMapMode'],
  'USER32.dll': ['RegisterClassA', 'UnregisterClassA', 'CreateWindowExA', 'DestroyWindow',
    'DefWindowProcA', 'GetDC', 'GetWindowDC', 'ReleaseDC', 'MoveWindow'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'HeapSize', 'HeapValidate',
    'VirtualAlloc', 'VirtualFree', 'VirtualProtect', 'IsBadReadPtr', 'IsBadWritePtr'],
} });
pe.label('wndproc'); pe.jmpImport('DefWindowProcA'); pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid) {
  const trace = [], contexts = [], allocations = [], blocks = [], maps = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    const original = host.shared_heap;
    host.shared_heap = (...args) => { trace.push(args.map(v => v >>> 0)); return original(...args); };
  }
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx, renderer } = f;
  Object.assign(hostCtx, { instance: f.instance, wasmMemory: memory, processId: pid });
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); checkLoadPeEntry(e.load_pe(image.length));
  e.set_api_log(0); e.set_process_id(pid);
  let terminal = false, heap, shared, hwnd, cls, memoryDC, clientDC, windowDC;
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  const direct = alloc(128), stateProbe = alloc(32), frames = new Map();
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
    let error;
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; stats.terminal = true; error = err; }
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
    if (name === setter) eq(read(t, stack, 2048), frame, 'whole SIZE call stack');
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
  const str = text => { const p = alloc(text.length + 1); put(e, p, Buffer.from(text + '\0')); return p; };
  function setup() {
    cls = str('ExtentScalePair5016_' + pid); const wc = alloc(40), proc = alloc(6);
    put(e, proc, [0xff, 0x25, ...word(pe.iat.get('DefWindowProcA'))]);
    put(e, wc, Buffer.alloc(40)); e.guest_write32(wc + 4, proc);
    e.guest_write32(wc + 16, e.get_image_base()); e.guest_write32(wc + 36, cls);
    assert(api(e, 'RegisterClassA', [wc]));
    hwnd = api(e, 'CreateWindowExA', [0, cls, str('Guest mapping extent'), 0x00cf0000, 317, 149, 237, 139, 0, 0, e.get_image_base(), 0]); assert(hwnd);
    memoryDC = api(e, 'CreateCompatibleDC', [0]); clientDC = api(e, 'GetDC', [hwnd]); windowDC = api(e, 'GetWindowDC', [hwnd]);
    assert(memoryDC && clientDC && windowDC);
    for (const dc of [memoryDC, clientDC, windowDC]) {
      put(e, direct, Buffer.alloc(16, 0x6d));
      eq(api(e, getter, [dc, direct + 4]), 1, 'fresh DC getter admission/adoption');
      eq(read(e, direct, 16), Buffer.from('6d6d6d6d01000000010000006d6d6d6d', 'hex'), 'fresh mapping extent with guards');
    }
    for (const dc of [memoryDC, clientDC, windowDC]) eq(api(e, 'SetMapMode', [dc, 8]), 1, 'MM_ANISOTROPIC from fresh MM_TEXT');
    // Author the other extent independently, for every DC provider.
    for (const dc of [memoryDC, clientDC, windowDC])
      eq(api(e, otherSetter, [dc, -31, 83, 0]), 1, 'author distinct other extent');
    heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    shared = sa(64); eq(sa(64), shared + 64, 'independently live adjacent allocations');
    for (const p of blocks) {
      eq(api(e, 'HeapValidate', [heap, 0, p]), 1, 'real allocation live');
      eq(api(e, 'HeapSize', [heap, 0, p]), 64, 'real allocation size');
    }
    prepare(e);
  }
  function sa(n) { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; }
  const outputs = () => [direct + 31, shared + 16, ...Array.from({ length: 7 }, (_, i) => shared + 63 - i)];
  function scaled(xy, r) {
    if (!r[1] || !r[3]) return null;
    const next = [0,1].map(i => Number(BigInt.asIntN(32, BigInt(xy[i]) * BigInt(r[i*2]) / BigInt(r[i*2+1]))));
    return next.every(v => v !== 0) ? next : null;
  }
  function scale(t, dc, r, p, fault = false) { return api(t, setter, [dc, ...r, p], fault); }
  function query(t, p, xy, storage) {
    stats.current = { pid, tid: t.get_current_thread_id(), p, xy, ratios: storage?.request || [3,2,-5,4] }; stats.cases++;
    const provider = storage?.provider || option('provider') || 'window';
    xy = authorExtent(t, xy, provider); const dc = provider === 'memory' ? memoryDC : provider === 'client' ? clientDC : windowDC;
    const isShared = p >= 0x80000000 && p < 0x81000000;
    const base = storage?.base ?? (isShared ? shared : direct), size = storage?.size ?? 128;
    const seed = Buffer.from(Array.from({ length: size }, (_, i) => (97 + i * 31) & 255));
    put(t, base, seed); eq(read(t, base, size), seed, 'positive per-byte RW including all eight SIZE bytes');
    const expected = Buffer.from(seed); xy.forEach((v, i) => expected.writeInt32LE(v, p - base + i * 4));
    const watched = p >= 0x30000000 && p < 0x31000000 ? maps.map(guest => {
      const physical = e.guest_to_wasm(guest) >>> 0;
      return {guest, physical, before: Buffer.from(mem.slice(physical, physical + 65536))};
    }) : [];
    const backingExpected = watched.map(s => Buffer.from(s.before));
    for (let i = 0; i < 8 && watched.length; i++) {
      const physical = e.guest_to_wasm(p + i) >>> 0;
      const j = watched.findIndex(s => physical >= s.physical && physical < s.physical + 65536);
      assert(j >= 0, 'every valid guest byte belongs to a watched mapping');
      backingExpected[j][physical - watched[j].physical] = expected[p - base + i];
    }
    const saved = storage?.saved ? api(t, 'SaveDC', [dc]) : 0;
    if (storage?.saved) assert(saved, 'save extent before scaling');
    api(t, 'SetLastError', [0x76543210]); trace.length = 0;
    // Keep external shared sentinels observable even if this receiver faults.
    const request = storage?.request || [3, 2, -5, 4];
    const computed = scaled(xy, request), accepted = computed !== null;
    const next = computed || xy;
    try { eq(scale(t, dc, request, p), accepted ? 1 : 0, 'exact BOOL'); }
    catch (error) {
      if (isShared) stats.sharedFaultEvidence = { before: seed.toString('hex'),
        after: authorityRead(base, size).toString('hex'), authority: trace.map(r => r.slice(0, 3)) };
      throw error;
    }
    const effects = trace.slice();
    checkState(t, dc, next, 'new extent after previous SIZE output');
    if (watched.length) {
      stats.backingEffects = watched.map((s, j) => {
        const after = Buffer.from(mem.slice(s.physical, s.physical + 65536));
        const changes = [];
        for (let i = 0; i < after.length; i++) if (after[i] !== s.before[i]) changes.push([i, s.before[i], after[i]]);
        return {guest: s.guest, changes, expectedSHA256: sha(backingExpected[j]), actualSHA256: sha(after)};
      });
    }
    eq(api(t, 'GetLastError'), 0x76543210, 'LastError preserved');
    eq(read(t, base, size), expected, 'both signed LONGs and all guard bytes');
    stats.backingEffects?.forEach(s => eq(s.actualSHA256, s.expectedSHA256, 'entire sparse backing including physical decoy'));
    if (isShared) {
      const actual = effects.map(r => r.slice(0, 3));
      // Positive admission of each scalar precedes its stores.
      if (JSON.stringify(actual) !== JSON.stringify([[11, p, 4], [11, p + 4, 4]]))
        eq(actual, [0, 1].flatMap(j => [10, 11].flatMap(op =>
          Array.from({ length: 4 }, (_, i) => [op, p + j * 4 + i, 1]))), 'admit whole X then store X; admit whole Y then store Y');
    }
    if (saved) {
      eq(api(t, 'RestoreDC', [dc, saved]), 1, 'restore state saved before scaling');
      checkState(t, dc, xy, 'scaling is reverted by RestoreDC');
    }
  }
  function authorExtent(t, xy = [317, 149], provider = 'window') {
    const dc = provider === 'memory' ? memoryDC : provider === 'client' ? clientDC : windowDC;
    eq(api(t, 'GetMapMode', [dc]), 8, 'anisotropic mode preserved');
    eq(api(t, extentSetter, [dc, ...xy, 0]), 1, 'author literal signed mapping extent');
    const outer = api(t, 'SaveDC', [dc]); assert(outer);
    eq(api(t, extentSetter, [dc, -71, 93, 0]), 1, 'middle mapping extent');
    const inner = api(t, 'SaveDC', [dc]); eq(inner, outer + 1, 'nested saved DC');
    eq(api(t, extentSetter, [dc, 127, -211, 0]), 1, 'inner mapping extent');
    eq(api(t, 'RestoreDC', [dc, -1]), 1, 'relative inner restore');
    const probe = (expected, label) => checkState(t, dc, expected, label);
    probe([-71,93], 'nested restored');
    eq(api(t, 'RestoreDC', [dc, outer]), 1, 'absolute outer restore');
    probe(xy, 'original restored');
    const seed = Buffer.alloc(16, 0xa7), want = Buffer.from(seed);
    want.writeInt32LE(-31, 4); want.writeInt32LE(83, 8); put(t, direct, seed);
    eq(api(t, otherSetter.replace('Set','Get'), [dc, direct + 4]), 1, 'other extent getter BOOL');
    eq(read(t, direct, 16), want, 'other extent independent through nested restore');
    return xy;
  }
  function checkState(t, dc, xy, label) {
    const seed = Buffer.alloc(16, 0x6d), expected = Buffer.from(seed);
    xy.forEach((v,i)=>expected.writeInt32LE(v,4+i*4)); put(t,stateProbe,seed);
    eq(api(t,getter,[dc,stateProbe+4]),1,label+' independent getter BOOL');
    eq(read(t,stateProbe,16),expected,label+' independent signed getter with guards');
  }
  function nullQuery(t, p) {
    authorExtent(t); const sink = e.guest_to_wasm(0), before = Buffer.from(mem.slice(0, 256));
    const expected = Buffer.from(before); if (p) expected.writeInt32LE(149, sink);
    api(t, 'SetLastError', [0x76543210]);
    eq(scale(t, windowDC, [3,2,-5,4], p), 1, 'optional NULL output or ordinary scalar sink BOOL');
    checkState(t, windowDC, [475,-186], 'NULL/sink updates new state');
    const actual = Buffer.from(mem.slice(0, 256));
    stats.sinks ||= []; stats.sinks.push({p, before:before.toString('hex'), after:actual.toString('hex')});
    if (!option('observe')) eq(actual, expected, 'NULL no-write or per-scalar unmapped sink guards');
    eq(api(t, 'GetLastError'), 0x76543210, 'NULL/sink LastError preserved');
  }
  function admission() {
    const retired = api(e, 'CreateCompatibleDC', [0]); eq(api(e, 'DeleteDC', [retired]), 1, 'retire actual memory DC');
    for (const dc of [0,0x7fffffff,0xffffffff,retired]) {
      const seed=Buffer.alloc(128,0xa7); put(e,shared,seed);
      const expected=Buffer.from(seed); expected.writeInt32LE(1,16); expected.writeInt32LE(1,20);
      api(e,'SetLastError',[0x76543210]);
      eq(scale(e,dc,[3,2,-5,4],shared+16),1,'existing invalid DC scaler BOOL');
      eq(authorityRead(shared,128),expected,'existing default previous output and guards');
      eq(api(e,'GetLastError'),0x76543210,'invalid DC LastError unchanged'); stats.cases++;
    }
    for(const dc of [memoryDC,clientDC,windowDC]) {
      authorExtent(e,[317,149],dc===memoryDC?'memory':dc===clientDC?'client':'window');
      api(e,'SetLastError',[0x76543210]); trace.length=0;
      eq(scale(e,dc,[3,2,-5,4],0),1,'optional NULL succeeds');
      eq(trace,[],'NULL does not contact output authority');
      eq(api(e,'GetLastError'),0x76543210,'NULL LastError unchanged');
      checkState(e,dc,[475,-186],'NULL still updates state'); stats.cases++;
    }
  }
  function mapping() {
    for (const mode of [1,2,3,4,5,6,7,8]) {
      for (const request of [[3,2,-5,4],[-7,3,11,-5],[2,4,3,8],[1,1,1,2],[0,19,23,17],[23,17,0,19],[1,0,3,4],[1,2,3,0],[1,0,3,0]]) {
        const prior=api(e,'GetMapMode',[windowDC]);
        eq(api(e,'SetMapMode',[windowDC,8]),prior,'start mode reset');
        eq(api(e,extentSetter,[windowDC,317,-149,0]),1,'author extents before mode');
        eq(api(e,'SetMapMode',[windowDC,mode]),8,'select mapping mode');
        // Fixed-mode defaults are implementation policy; obtain them independently
        // before the call and require the setter to leave them unchanged.
        put(e,stateProbe,Buffer.alloc(16,0x6d));
        eq(api(e,getter,[windowDC,stateProbe+4]),1,'read old SIZE independently');
        const old=read(e,stateProbe+4,8), xy=[old.readInt32LE(0),old.readInt32LE(4)];
        const p=outputs()[mode<=6?2:6], seed=Buffer.alloc(128,0xa7), want=Buffer.from(seed);
        old.copy(want,p-shared); put(e,shared,seed);
        api(e,'SetLastError',[0x76543210]);
        const denominators = request[1] !== 0 && request[3] !== 0;
        const computed = scaled(xy,request);
        const accepted=denominators && (mode<=6 || computed !== null);
        eq(scale(e,windowDC,request,p),accepted?1:0,'mapping request exact BOOL');
        eq(authorityRead(shared,128),want,'fixed/adjustable old SIZE before validation');
        checkState(e,windowDC,mode<=6 || !accepted ? xy : computed,'fixed ignore or adjustable validation');
        eq(api(e,'GetMapMode',[windowDC]),mode,'mode unchanged');
        eq(api(e,'GetLastError'),0x76543210,'mode/zero LastError unchanged'); stats.cases++;
      }
    }
  }
  function storageControl(kind) {
    authorExtent(e);
    const p = 0x30400000;
    eq(api(e, 'VirtualAlloc', [p, 4096, 0x3000, 4]), p, 'owned sparse mapping'); maps.push(p);
    put(e, p, Buffer.alloc(4096, 0xa7)); const backing = e.guest_to_wasm(p) >>> 0;
    if (kind === 'readonly') {
      eq(api(e, 'VirtualProtect', [p, 4096, 2, direct]), 1, 'actual PAGE_READONLY metadata');
      eq(api(e, 'IsBadReadPtr', [p + 31, 8]), 0, 'readable');
      eq(api(e, 'IsBadWritePtr', [p + 31, 8]), 1, 'no write authority');
    } else {
      eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'unowned mapping'); maps.pop();
      eq(api(e, 'IsBadReadPtr', [p + 31, 8]), 1, 'unowned unreadable');
      eq(api(e, 'IsBadWritePtr', [p + 31, 8]), 1, 'unowned unwritable');
    }
    const expected = Buffer.from(mem.slice(backing, backing + 4096));
    if (kind === 'readonly') { expected.writeInt32LE(317, 31); expected.writeInt32LE(149, 35); }
    eq(scale(e, windowDC, [3,2,-5,4], p + 31), 1, 'existing ordinary scalar policy');
    checkState(e,windowDC,[475,-186],'ordinary policy new state'); terminal = true;
    eq(Buffer.from(mem.slice(backing, backing + 4096)), expected, 'existing invalid-storage backing effects');
    stats.storageControl = { kind, positiveWriteAuthority: false, windowsParityClaim: false };
  }
  function sparseControl() {
    for (const p of [0x30000000, 0x30800000, 0x30010000]) {
      eq(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'real sparse allocation'); maps.push(p);
    }
    assert.notEqual(e.guest_to_wasm(0x30010000), e.guest_to_wasm(0x30000000) + 65536, 'discontinuous backing');
    for (const cut of option('cut') ? [+option('cut')] : [1,2,3,4,5,6,7]) query(e, 0x30010000 - cut,
      [-305419896, 16909060], { base: 0x3000fff0, size: 32 });
  }
  function sparseTail(cut) {
    const first = 0x30000000, decoy = 0x30800000, limit = first + 65536, p = limit - cut;
    for (const address of [first, decoy]) {
      eq(api(e, 'VirtualAlloc', [address, 65536, 0x3000, 4]), address, 'actual owned mapping'); maps.push(address);
    }
    const physical = e.guest_to_wasm(first), decoyPhysical = e.guest_to_wasm(decoy);
    eq(decoyPhysical, physical + 65536, 'physically adjacent but guest-unrelated allocation');
    const before = Buffer.alloc(65536, 0xa7); put(e, decoy, before);
    put(e, limit - 16, Buffer.alloc(16, 0x6d)); authorExtent(e);
    eq(api(e, 'IsBadWritePtr', [p, 8]), 1, 'genuinely missing suffix has no caller write authority');
    eq(api(e, 'IsBadWritePtr', [decoy, 8]), 0, 'decoy is owned only at unrelated guest address');
    const sink = e.guest_to_wasm(0), sinkBefore = Buffer.from(mem.slice(0, 256));
    eq(scale(e, windowDC, [3,2,-5,4], p), 1, 'ordinary scalar invalid-storage policy');
    checkState(e,windowDC,[475,-186],'missing sparse suffix new state');
    // Read captured physical memory only, without translating the missing guest bytes.
    const after = Buffer.from(mem.slice(decoyPhysical, decoyPhysical + 65536));
    stats.sparseTail = {cut, beforePrefix: before.subarray(0, 16).toString('hex'), afterPrefix: after.subarray(0, 16).toString('hex'),
      sink, sinkBefore: sinkBefore.toString('hex'), sinkAfter: Buffer.from(mem.slice(0, 256)).toString('hex'), windowsParityClaim: false};
    const prefix = Buffer.alloc(16, 0x6d), point = Buffer.from([...word(317), ...word(149)]);
    point.copy(prefix, 16 - cut, 0, cut);
    eq(Buffer.from(mem.slice(physical + 65520, physical + 65536)), prefix, 'authorized prefix effects and guards');
    if (!option('observe')) eq(sha(after), sha(before), 'missing guest suffix cannot overwrite physical decoy');
  }
  function fault(t, field, cut, kind) {
    const end = shared + 128, extent = kind === 'pool' ? 0x81000000 - end : 64;
    const tail = sa(extent); eq(tail, end, 'actual allocation at next authority address');
    const limit = tail + extent, p = limit - field * 4 - cut;
    const start = p - 8, n = limit - start, before = Buffer.alloc(n, 0xa7);
    put(e, start, before); eq(authorityRead(start, n), before, 'authorized prefix');
    assert.throws(() => systemOperation(10, limit, 1, 0, 0), { code: 'ESHAREDHEAP_ACCESS' }, 'first unavailable byte');
    authorExtent(t);
    if (option('mode')) eq(api(t,'SetMapMode',[windowDC,+option('mode')]),8,'fault mapping mode');
    const old = option('mode') ? [1,1] : [317,149];
    api(t, 'SetLastError', [0x76543210]); prepare(t); trace.length = 0;
    const sinkBefore = Buffer.from(mem.slice(0, 256));
    // Capture already initialized DC state before the terminal call. No private writes,
    // and no export on any terminal receiver after the fault.
    const region=RegionMap.REGIONS.GDI_DC_STATE_TABLE;
    const dcBefore=Buffer.from(mem.slice(region.base,region.end));
    scale(t, windowDC, option('zero') ? [3,0,-5,0] : [3,2,-5,4], p, true);
    const dcAfter=Buffer.from(mem.slice(region.base,region.end));
    stats.stateAfterFault={beforeSHA256:sha(dcBefore),afterSHA256:sha(dcAfter),observation:'raw captured entire DC table; no receiver recontact'};
    eq(dcAfter,dcBefore,'output fault leaves entire initialized DC state unchanged');
    eq(Buffer.from(mem.slice(0, 256)), sinkBefore, 'terminal fault preserves ordinary sink and guards');
    const expected = Buffer.from(before); if (field) expected.writeInt32LE(old[0], 8);
    stats.faultEvidence = {before:before.toString('hex'), after:authorityRead(start,n).toString('hex'),
      authority:trace.map(r => r.slice(0,3)), kind, field, cut};
    if (option('observe')) return;
    eq(authorityRead(start, n), expected, 'per-DWORD atomicity and completed X before Y fault');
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
    authorExtent(e);
    const tail = sa(0x81000000 - shared - 128);
    eq(tail, shared + 128, 'actual allocation through final pool byte');
    const p = 0x81000000 - (kind === 'pool-valid' ? 8 : 4);
    if (kind === 'pool-valid') query(e, p, [317, 149], { base: p - 8, size: 16 });
    else {
      put(e, p, Buffer.alloc(4, 0xa7));
      eq(authorityRead(p, 4), Buffer.alloc(4, 0xa7), 'positive final shared X bytes');
      const sink = e.guest_to_wasm(0), expected = Buffer.from(mem.slice(0, 256));
      expected.writeInt32LE(149, sink);
      eq(scale(e, windowDC, [3,2,-5,4], p), 1, 'Y starts outside pool: existing ordinary scalar sink');
      checkState(e,windowDC,[475,-186],'pool boundary new state');
      eq(authorityRead(p, 4), Buffer.from(word(317)), 'completed final shared X');
      eq(Buffer.from(mem.slice(0, 256)), expected, 'authority selected separately for Y');
    }
    stats.poolControl = kind;
  }
  function cleanup(abandon = false) {
    if (!terminal && !abandon) {
      if (hwnd) {
        eq(api(e,'ReleaseDC',[hwnd,clientDC]),1,'release client DC');
        eq(api(e,'ReleaseDC',[hwnd,windowDC]),1,'release window DC');
        eq(api(e,'DestroyWindow',[hwnd]),1,'destroy authored window');
      }
      eq(api(e,'DeleteDC',[memoryDC]),1,'delete memory DC');
      eq(api(e,'UnregisterClassA',[cls,e.get_image_base()]),1,'unregister class');
      for (const p of maps.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'release mapping');
      for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free shared allocation');
      if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'heap closure');
      for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free fixture memory');
    }
    contexts.forEach(ctx => { ctx.stopAudio?.(); ctx.vfs?.closeAllDiskHandles(); });
  }
  return { e, memory, renderer, setup, api, thread, prepare, query, outputs, nullQuery, fault, poolControl, cleanup, mapping, storageControl, sparseControl, sparseTail, admission, authorExtent, checkState, dc: () => windowDC,
    shared: () => shared, put, authorityRead, terminal: () => terminal };
}
async function main() {
  const file = process.argv.slice(2).find(a => !a.startsWith('--')) || process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm';
  const bytes = fs.readFileSync(file), module = new WebAssembly.Module(bytes);
  Object.assign(stats, { api: setter, moduleSHA256: sha(bytes), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const a = await actor(module, 5016); let b, failed = true;
  try {
    if (option('case') === undefined && !option('kind')) b = await actor(module, 5017);
    eq(a.memory.buffer.byteLength, 512 * 1024 * 1024, 'A 512MiB');
    if (b) { eq(b.memory.buffer.byteLength, 512 * 1024 * 1024, 'B 512MiB'); assert.notEqual(a.memory.buffer, b.memory.buffer); }
    stats.processMemories = b ? 2 : 1;
    a.setup(); b?.setup();

    if (option('case') !== undefined) { a.query(a.e, a.outputs()[+option('case')], option('state') === 'signed' ? [-305419896, 16909060] : [317, 149]); failed = false; return; }
    if (option('kind') === 'mapping') { a.mapping(); failed=false; return; }
    if (option('kind') === 'admission') { a.admission(); failed=false; return; }
    if (option('kind') === 'sinks') {
      for (const p of [0, 0x81000000, 0x7bad1234, 0xfffffffd, 0xffffffff]) a.nullQuery(a.e, p);
      failed = false; return;
    }
    if (option('kind') === 'sparse') { a.sparseControl(); failed = false; return; }
    if (option('kind') === 'sparse-tail') { a.sparseTail(+option('cut')); failed = false; return; }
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
        c.query(t, c.outputs()[tid % 9], [317, 149]);
        if (tid === 16) { const rejoined = c.thread(16, true); c.prepare(rejoined); c.query(rejoined, c.outputs()[2], [317, 149]); stats.rejoins = (stats.rejoins || 0) + 1; }
      }
      // All within-LONG cuts on one provider, representative providers elsewhere.
      for (const p of c.outputs()) c.query(c.e,p,[317,149],{provider:'memory'});
      for (const provider of ['client','window']) for (const index of [0,2,6])
        c.query(c.e,c.outputs()[index],[317,149],{provider});
      // Independent signed literals cover positive/negative requests, disjoint bit pairs,
      // and zeros on each axis without a Cartesian storage/state product.
      for (const [index,xy,request] of [
        [0,[-317,149],[-7,3,11,-5]], [1,[83,-271],[1,2,3,4]],
        [2,[-305419896,16909060],[71,-93,-17,29]],
        [6,[2147483647,-2147483648],[0,1,-1,1]],
        [8,[-2147483648,2147483647],[-1,1,0,1]],
        [0,[317,-149],[1,0,1,2]], [1,[-317,149],[-2147483648,2147483647,3,4]],
        [0,[1,149],[1,300,1,1]], [1,[317,1],[1,1,1,300]],
      ]) c.query(c.e,c.outputs()[index],xy,{request,saved:index===0});
      for (const p of [0, 0x81000000, 0x7bad1234, 0xfffffffd, 0xffffffff]) c.nullQuery(c.e, p);
    }
    // Process B writes A's independent shared allocations, with no private
    // process-memory mirror. A fresh B receiver rejoins the same authority.
    const t = b.thread(16, true); b.prepare(t);
    const ownerMemory = sha(new Uint8Array(a.memory.buffer));
    b.authorExtent(t,[83,-271]);
    for (const p of a.outputs().slice(2)) {
      const before = Buffer.alloc(128, 0x6d); a.put(a.e, a.shared(), before);
      const expected = Buffer.from(before); expected.writeInt32LE(83, p - a.shared()); expected.writeInt32LE(-271, p - a.shared() + 4);
      b.authorExtent(t,[83,-271]);
      eq(b.api(t, setter, [b.dc(),3,2,-5,4,p]), 1, 'cross-process shared SIZE');
      b.checkState(t,b.dc(),[124,338],'cross-process independent scaler state');
      eq(a.authorityRead(a.shared(), 128), expected, 'shared authority rejoin and all guards'); stats.cases++;
    }
    eq(sha(new Uint8Array(a.memory.buffer)), ownerMemory, 'cross-process shared output preserves owner linear memory');
    stats.crossProcess = 7; failed = false;
  } finally { b?.cleanup(failed || a.terminal()); a.cleanup(failed); stats.closed = true; }
}
async function suite() {
  if (process.argv.some(s => s === '--whole' || s.startsWith('--case=') || s.startsWith('--kind='))) return main();
  const { spawnSync } = require('node:child_process');
  const file = process.argv.slice(2).find(a => !a.startsWith('--')) || process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm';
  const modes = [['--whole'], ['--kind=mapping'],
    ['--kind=tail','--field=1','--cut=1','--zero=1'],
    ['--kind=tail','--field=1','--cut=1','--mode=1','--zero=1'], ...[0,1].flatMap(field => [1,2,3].map(cut =>
    ['--kind=tail', '--field='+field, '--cut='+cut])),
    ...[0,1].map(field => ['--kind=pool', '--field='+field, '--cut=1']),
    ...[1,5,7].map(cut => ['--kind=sparse-tail', '--cut=' + cut]),
    ...['admission','sparse','sinks','readonly', 'unowned', 'pool-valid', 'pool-boundary'].map(kind => ['--kind=' + kind])];
  for (const api of ['ScaleWindowExtEx', 'ScaleViewportExtEx']) for (const args of modes) {
    const c = spawnSync(process.execPath, [__filename, file, '--api=' + api, ...args], { stdio: 'inherit', timeout: 90000 });
    eq(c.error, undefined, 'finite fresh process'); eq(c.signal, null, 'normal process closure'); eq(c.status, 0, args.join(' '));
  }
  stats.freshProcesses = modes.length * 2; stats.closed = true;
}
if (require.main === module) suite().then(() => console.log(JSON.stringify(stats))).catch(error => {
  console.error(error.code || '', error.stack || error); console.log(JSON.stringify(stats)); process.exitCode = 1;
});
