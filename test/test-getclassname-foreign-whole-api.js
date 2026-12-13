'use strict';
// Win98 emulator compatibility, authored guest windows and caller buffers only.
// Canonical module, public PE imports, independent process memories and real
// renderer publications. No WND/class/creator rows are fabricated. Existing
// narrow W-registration and renderer spelling policies are explicit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { bootRenderHarness } = require('./render-helper');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { systemOperation } = require('../lib/shared-heap');
const { BASE, SIZE } = require('../lib/region-map.generated');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const word = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const flags = new Set(process.argv.slice(2).filter(s => s.startsWith('--')));
const stats = { cases: 0, checks: 0, failures: [], tids: [], domains: [], closed: false };
function eq(a, b, label) { stats.checks++; assert.deepEqual(a, b, label + ' ' + JSON.stringify(stats.current)); }
const pe = new MiniPe({ imports: {
  'USER32.dll': ['RegisterClassA', 'RegisterClassW', 'UnregisterClassA', 'UnregisterClassW',
    'CreateWindowExA', 'CreateWindowExW', 'DestroyWindow', 'GetClassNameA', 'GetClassNameW', 'GetClassInfoA'],
  'KERNEL32.dll': ['GetCurrentThreadId', 'GetCurrentProcessId', 'SetLastError', 'GetLastError',
    'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy', 'VirtualAlloc', 'VirtualFree'],
  'GDI32.dll': ['CreateDIBSection', 'DeleteObject'],
} });
pe.label('entry'); pe.ret(); const image = pe.build('entry');

async function actor(module, pid, renderer) {
  const trace = [], contexts = [], allocations = [], registrations = [], live = new Set();
  const hooks = {};
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { if (renderer) ctx.renderer = renderer; ctx.sharedHeapOperation = systemOperation; instrument(ctx, host); } });
  const { memory, exports: e, hostCtx } = f;
  renderer = hostCtx.renderer; hostCtx.instance = f.instance; hostCtx.wasmMemory = memory; hostCtx.processId = pid;
  const mem = new Uint8Array(memory.buffer);
  mem.set(image, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(image.length)));
  e.set_api_log(0); e.set_process_id(pid); e.set_hwnd_base(pid * 0x10000 + 1);
  let terminal = false, heap, shared, rounded, dib, bits, ptes, prior;
  const maps = [], blocks = [], guards = [];
  function instrument(ctx, host) {
    contexts.push(ctx);
    for (const name of ['get_window_class', 'set_window_class', 'get_window_text', 'get_window_text_length']) {
      const original = host[name];
      host[name] = (...args) => { trace.push([name, ...args]); const value = original(...args); hooks.call?.(name, args); return value; };
    }
  }
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (t, p, b) => b.forEach((v, i) => t.guest_write8(p + i, v));
  const read = (t, p, n) => Buffer.from(Array.from({ length: n }, (_, i) => t.guest_read8(p + i)));
  const input = b => { const p = alloc(b.length); put(e, p, b); return p; };
  const text = (s, wide = false) => input(Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'));
  const pc = alloc(256), stack = alloc(2048), direct = alloc(256), callbackCount = alloc(4);
  put(e, callbackCount, Buffer.alloc(4));
  // Every callback, including WM_GETTEXT, increments this counter. Querying
  // class metadata must never enter it or invoke a text host import.
  const proc = input([0xff, 0x05, ...word(callbackCount), 0xb8, 1, 0, 0, 0, 0xc2, 16, 0]);
  function api(t, name, args = [], expectedError = false) {
    assert(!terminal, 'no calls after terminal authority error');
    const body = []; for (const arg of [...args].reverse()) body.push(0x68, ...word(arg));
    body.push(0xff, 0x15, ...word(pe.iat.get(name)), 0xc3);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(t, pc, code); t.invalidate_code_range(pc, 256);
    const frame = Buffer.alloc(2048, 0x6d); frame.writeUInt32LE(0, 1536); put(t, stack, frame);
    args.forEach((v, i) => frame.writeUInt32LE(v >>> 0, 1536 - args.length * 4 + i * 4));
    frame.writeUInt32LE(pc + body.length - 1, 1532 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x3456789a, esi: 0x456789ab, edi: 0x56789abc };
    for (const [r, value] of Object.entries(saved)) t['set_' + r](value);
    t.clear_yield(); t.set_eax(0x81234567); t.set_esp(stack + 1536); t.set_eip(pc);
    let error;
    try { for (let n = 0; n < 128 && t.get_eip() && !t.get_yield_reason(); n++) t.run(256); }
    catch (err) { terminal = true; error = err; }
    eq(read(t, pc, 256), code, 'whole caller code');
    // Create/Destroy callbacks legitimately use the caller's lower stack.
    if (name.startsWith('GetClassName') || expectedError) eq(read(t, stack, 2048), frame, 'whole query stack');
    for (const [r, value] of Object.entries(saved)) eq(t['get_' + r]() >>> 0, value, 'nonvolatile ' + r);
    stats.calls = (stats.calls || 0) + 1;
    if (error) {
      eq(t.get_eax() >>> 0, 0x81234567, 'terminal return unpublished');
      eq(t.get_esp() >>> 0, stack + 1536, 'existing getter advances stdcall before output');
      if (!expectedError) throw error;
      eq(error.code, 'ESHAREDHEAP_ACCESS', 'existing terminal authority policy'); return null;
    }
    assert(!expectedError, 'expected terminal authority error');
    eq(t.get_eip(), 0, 'finite actual guest return'); eq(t.get_yield_reason(), 0, 'synchronous call');
    eq(t.get_esp() >>> 0, stack + 1540, 'exact stdcall cleanup and guest RET');
    eq(t.guest_span_cursor_bytes(), 0, 'no pending spans'); eq(t.guest_span_overflow_count(), 0, 'no overflow');
    return t.get_eax() >>> 0;
  }
  function init(t, tid) {
    t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva()); t.set_api_log(0);
  }
  function thread(tid) {
    if (tid === 1) return e;
    const ctx = { getMemory: () => memory.buffer, renderer, processId: pid, wasmMemory: memory, sharedHeapOperation: systemOperation };
    const imports = createHostImports(ctx); imports.host.memory = memory; instrument(ctx, imports.host);
    const instance = new WebAssembly.Instance(module, imports), t = instance.exports;
    ctx.exports = t; ctx.instance = instance; init(t, tid); return t;
  }
  function register(name, wide = false, superclass = false) {
    const p = text(name, wide), wc = alloc(40); put(e, wc, Buffer.alloc(40));
    if (superclass) eq(api(e, 'GetClassInfoA', [0, text('STATIC'), wc]), 1, 'real stock superclass');
    else e.guest_write32(wc + 4, proc);
    e.guest_write32(wc + 16, 0x400000); e.guest_write32(wc + 36, p);
    const atom = api(e, 'RegisterClass' + (wide ? 'W' : 'A'), [wc]); assert(atom);
    registrations.push([p, wide]); return { p, atom, wide, name };
  }
  const custom = register('AuthoredClass' + pid), wide = register('WideClass' + pid, true);
  const extended = register('Caf\u00e9Class' + pid), superclass = register('SuperStatic' + pid, false, true);
  function create(cls = custom, style = 0x80000000, parent = 0, atom = false, t = e) {
    const h = api(t, 'CreateWindowEx' + (cls.wide ? 'W' : 'A'), [0, atom ? cls.atom : cls.p,
      text('Caption differs from class', cls.wide), style, 31, 47, 80, 60, parent, 0, 0x400000, 0]);
    assert(h); eq(e.wnd_lookup_live(h), 1, 'actual USER publication'); live.add(h); return h;
  }
  function destroy(h, t = e) { eq(api(t, 'DestroyWindow', [h]), 1, 'actual DestroyWindow'); live.delete(h); }
  const authorityRead = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => systemOperation(10, p + i, 1, 0, 0).value));
  function guard(g, n, sharedAuthority = false) {
    const locations = sharedAuthority ? null : Array.from({ length: n }, (_, i) => e.guest_to_wasm(g + i) >>> 0);
    const seed = Buffer.from(Array.from({ length: n }, (_, i) => (0xa7 + i * 17 + guards.length * 31) & 255));
    const v = { g, n, locations, seed, read: () => sharedAuthority ? authorityRead(g, n)
      : Buffer.from(locations.map(p => mem[p])), fill: b => sharedAuthority ? put(e, g, b) : locations.forEach((p, i) => { mem[p] = b[i]; }) };
    guards.push(v); return v;
  }
  guard(direct, 256);
  function setup() {
    const bmi = alloc(40), bitsOut = alloc(4), header = Buffer.alloc(40);
    header.writeUInt32LE(40); header.writeInt32LE(16, 4); header.writeInt32LE(-16, 8);
    header.writeUInt16LE(1, 12); header.writeUInt16LE(32, 14); put(e, bmi, header);
    dib = api(e, 'CreateDIBSection', [0, bmi, 0, bitsOut, 0, 0]); assert(dib);
    bits = e.guest_read32(bitsOut) >>> 0; assert(bits >= 0x50000000 && bits < 0x54000000);
    guard(bits, 256);
    heap = api(e, 'HeapCreate', [0x04000000, 4096, 0]); assert(heap);
    const sa = n => { const p = api(e, 'HeapAlloc', [heap, 8, n]); assert(p); blocks.push(p); return p; };
    shared = sa(64); eq(sa(64), shared + 64, 'adjacent actual shared allocations'); guard(shared, 128, true);
    rounded = sa(1); for (let i = 1; i < 16; i++) eq(sa(1), rounded + i * 8, 'actual rounded allocation extent'); guard(rounded, 128, true);
    for (const p of [0x30000000, 0x30800000, 0x30010000, 0x30200000]) {
      eq(api(e, 'VirtualAlloc', [p, 65536, 0x3000, 4]), p, 'owned sparse allocation'); maps.push(p);
    }
    assert.notEqual(e.guest_to_wasm(0x30010000), e.guest_to_wasm(0x30000000) + 65536, 'nonaffine split');
    eq(e.guest_to_wasm(0x30801000), e.guest_to_wasm(0x30800000) + 4096, 'ordinary affine sparse boundary');
    guard(0x3000f000, 8192); guard(0x30800000, 65536); guard(0x30000000, 4096);
    // Fixture-owned mappings only. Generated BASE, no foreign/host PTE writes.
    ptes = new Uint32Array(memory.buffer, BASE.GUEST_PAGE_TABLE, SIZE.GUEST_PAGE_TABLE / 4);
    prior = [Atomics.load(ptes, 0x30200), Atomics.load(ptes, 0x30201)];
    for (let i = 0; i < 2; i++) Atomics.store(ptes, 0x30200 + i, Atomics.load(ptes, 0x30000));
    eq(e.guest_to_wasm(0x30200000), e.guest_to_wasm(0x30000000), 'physical alias translation');
    put(e, 0x30000020, [0x19, 0xa7]); eq(read(e, 0x30200020, 2), Buffer.from([0x19, 0xa7]), 'independent positive alias READ');
    put(e, 0x30200021, [0x5c]); eq(read(e, 0x30000020, 2), Buffer.from([0x19, 0x5c]), 'independent positive alias WRITE');
    eq(read(e, 0x30201020, 2), Buffer.from([0x19, 0x5c]), 'second alias page rejoins same physical page');
  }
  function query(t, h, name, suffix, p = direct + 31, cap = 64, retained = false) {
    stats.current = { pid, tid: t.get_current_thread_id(), h, name, suffix, p, cap, retained }; stats.cases++;
    const expected = guards.map(v => Buffer.from(v.seed)); guards.forEach((v, i) => v.fill(expected[i]));
    const count = !p || (cap | 0) <= 0 || retained ? 0 : Math.min(name.length, cap - 1);
    if (p && (cap | 0) > 0 && !retained) {
      const bytes = Buffer.from(name.slice(0, count) + '\0', suffix === 'A' ? 'latin1' : 'utf16le');
      for (let i = 0; i < bytes.length; i++) {
        const g = p + i, sharedAuthority = g >= 0x80000000 && g < 0x81000000;
        const physical = sharedAuthority ? null : e.guest_to_wasm(g) >>> 0; let found = false;
        guards.forEach((v, j) => { const k = sharedAuthority ? (!v.locations ? g - v.g : -1) : v.locations?.indexOf(physical) ?? -1;
          if (k >= 0 && k < v.n) { expected[j][k] = bytes[i]; found = true; } });
        assert(found, 'literal byte in guarded owned caller storage');
      }
    }
    api(t, 'SetLastError', [0x76543210]); const callbacks = e.guest_read32(callbackCount); trace.length = 0;
    let value;
    try { value = api(t, 'GetClassName' + suffix, [h, p, cap]); }
    catch (error) { stats.failures.push({ ...stats.current, error: error.message, terminal: true }); throw error; }
    const effects = trace.slice(), last = api(t, 'GetLastError');
    const verify = fn => { try { fn(); } catch (error) { stats.failures.push({ ...stats.current, error: error.message }); } };
    verify(() => eq(value, count, 'literal character count'));
    verify(() => eq(last, 0x76543210, 'existing LastError policy'));
    verify(() => eq(e.guest_read32(callbackCount), callbacks, 'no guest WNDPROC messaging'));
    verify(() => eq(effects.filter(x => x[0].startsWith('get_window_text')), [], 'no text import'));
    guards.forEach((v, i) => verify(() => eq(v.read(), expected[i], 'complete physical/allocation guards ' + i)));
  }
  function outputs(name, suffix) {
    const bytes = (name.length + 1) * (suffix === 'A' ? 1 : 2);
    return [shared + 16, shared + 63, shared + 64 - bytes + 1, rounded + 7,
      0x3000ffff, 0x30010000 - Math.floor(bytes / 2), 0x30010000 - bytes + 1,
      0x3020007f, 0x30200fff, bits + 31, 0x30800fff];
  }
  function cleanup() {
    delete hooks.call;
    if (!terminal) {
      for (const h of [...live].reverse()) if (e.wnd_lookup_live(h)) destroy(h);
      for (const [p, wide] of registrations.reverse()) eq(api(e, 'UnregisterClass' + (wide ? 'W' : 'A'), [p, 0x400000]), 1, 'unregister owned class');
      if (ptes) prior.forEach((v, i) => Atomics.store(ptes, 0x30200 + i, v));
      for (const p of blocks.reverse()) eq(api(e, 'HeapFree', [heap, 0, p]), 1, 'free owned shared block');
      if (heap) eq(api(e, 'HeapDestroy', [heap]), 1, 'destroy owned heap');
      if (dib) eq(api(e, 'DeleteObject', [dib]), 1, 'delete owned DIB output');
      for (const p of maps.reverse()) eq(api(e, 'VirtualFree', [p, 0, 0x8000]), 1, 'free owned mapping');
      for (const p of allocations.reverse()) eq(e.guest_free(p), 1, 'free owned fixture allocation');
    }
    contexts.forEach(ctx => { ctx.stopAudio?.(); ctx.vfs?.closeAllDiskHandles(); });
  }
  return { e, memory, renderer, trace, hooks, custom, wide, extended, superclass, register, create, destroy, api, thread, init, query, setup,
    text, direct, outputs, read, put, authorityRead, cleanup, token: () => shared + 16,
    state: () => ['WND_RECORDS', 'WND_LOOKUP_RETIRED', 'WND_CLASS_SLOT_TABLE', 'CLASS_RECORDS', 'CONTROL_TABLE'].map(n => [n, sha(Buffer.from(memory.buffer, BASE[n], SIZE[n]))]),
    hash: () => sha(mem), isTerminal: () => terminal,
    terminal(t, h, name, suffix, role) {
      const tail = api(e, 'HeapAlloc', [heap, 8, 64]); assert(tail); blocks.push(tail);
      const len = (name.length + 1) * (suffix === 'A' ? 1 : 2), unit = suffix === 'A' ? 1 : 2;
      const p = role === 'first' ? tail + 64 : role === 'middle' ? tail + 64 - (unit + 1) : tail + 64 - (len - 1);
      put(e, tail, Buffer.alloc(64, 0xa7)); api(t, 'SetLastError', [0x76543210]);
      stats.current = { pid, suffix, role, p }; api(t, 'GetClassName' + suffix, [h, p, 64], true);
      // Existing W unit stores fail atomically at a shared extent boundary.
      const expected = Buffer.alloc(64, 0xa7), available = 64 - (p - tail), written = Math.floor(available / unit) * unit;
      Buffer.from(name + '\0', suffix === 'A' ? 'latin1' : 'utf16le').copy(expected, p - tail, 0, written);
      eq(authorityRead(tail, 64), expected, 'existing partial-error write prefix');
      eq(t.test_get_last_error() >>> 0, 0x76543210, 'terminal LastError unchanged');
    } };
}

async function main() {
  const bytes = fs.readFileSync(process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm');
  Object.assign(stats, { moduleSHA256: sha(bytes), fixtureSHA256: sha(image), testSHA256: sha(fs.readFileSync(__filename)) });
  const module = new WebAssembly.Module(bytes), a = await actor(module, 4756); let b;
  try {
    b = await actor(module, 4757, a.renderer);
    assert.notEqual(a.memory.buffer, b.memory.buffer); eq(a.memory.buffer.byteLength, 512 * 1024 * 1024, 'process A 512MiB');
    eq(b.memory.buffer.byteLength, 512 * 1024 * 1024, 'process B 512MiB');
    const roots = [a.create(), b.create()];
    const domains = [];
    for (const [i, owner] of [a, b].entries()) {
      const root = roots[i];
      for (const [label, cls, style, parent, atom, local, foreign] of [
        ['top', owner.custom, 0, 0, false, owner.custom.name, owner.custom.name],
        ['popup', owner.extended, 0x80000000, root, false, owner.extended.name, owner.extended.name],
        ['child', owner.custom, 0x40000000, root, false, owner.custom.name, owner.custom.name],
        ['atom', owner.custom, 0x80000000, 0, true, owner.custom.name, owner.custom.name],
        ['registered W existing narrow local', owner.wide, 0x80000000, 0, false, 'W', owner.wide.name],
        ['stock Button published spelling', {p: owner.text('BUTTON')}, 0x40000000, root, false, 'Button', 'BUTTON'],
        ['stock Static published spelling', {p: owner.text('STATIC')}, 0x40000000, root, false, 'Static', 'STATIC'],
        ...[['EDIT', 'Edit'], ['LISTBOX', 'ListBox'], ['COMBOBOX', 'ComboBox'], ['SCROLLBAR', 'ScrollBar'],
          ['SysTreeView32', 'SysTreeView32'], ['msctls_progress32', 'msctls_progress32'],
          ['SysListView32', 'SysListView32'], ['msctls_trackbar32', 'msctls_trackbar32'],
          ['ToolbarWindow32', 'ToolbarWindow32']].map(([stock, local]) =>
          ['stock ' + stock, {p: owner.text(stock)}, 0x40000000, root, false, local, stock]),
        ['superclass', owner.superclass, 0x40000000, root, false, owner.superclass.name, owner.superclass.name],
      ]) {
        const h = owner.create(cls, style, parent, atom);
        domains.push({owner, h, local, foreign, label});
        stats.domains.push({pid: owner.e.get_process_id(), h, label, renderer: !!a.renderer.windows[h], local, foreign});
      }
    }
    function audit(caller, t, mapped, full) {
      const before = [a.state(), b.state()];
      for (const d of [...domains.filter(d => d.owner !== caller), ...domains.filter(d => d.owner === caller)]) for (const suffix of ['A', 'W']) {
        const name = d.owner === caller ? d.local : d.foreign;
        for (const cap of full ? [...new Set([-1, -2147483648, 0, 1, 2, 5, name.length, name.length + 1, 64])] : [64])
          caller.query(t, d.h, name, suffix, caller.direct + 31, cap);
        if (full) for (const cap of [-1, 0, 1, 64]) caller.query(t, d.h, name, suffix, 0, cap);
        if (mapped) for (const p of full ? caller.outputs(name, suffix) : caller.outputs(name, suffix).slice(0, 2)) {
          caller.query(t, d.h, name, suffix, p, 64);
          if (full && d.label === 'top') for (const cap of [0, 1, 5, name.length, name.length + 1]) caller.query(t, d.h, name, suffix, p, cap);
        }
      }
      // Inherited NULL-HWND/empty-slot fallback (also documented by the NE
      // retired-target suite): the first authored class is returned here.
      // Preserve this emulator limitation; it is not Windows NULL-HWND parity.
      for (const suffix of ['A', 'W']) caller.query(t, 0, caller.custom.name, suffix);
      for (const h of [0x10000, 0x7bad1234]) for (const suffix of ['A', 'W']) caller.query(t, h, '', suffix);
      eq([a.state(), b.state()], before, 'all class/window metadata unchanged');
    }
    audit(a, a.e, false, true); audit(b, b.e, false, false); stats.ordinaryBaseline = stats.cases;
    if (flags.has('--ordinary')) return;
    const mapped = !flags.has('--retirement-only');
    if (mapped) { a.setup(); b.setup(); }
    if (flags.has('--terminal')) {
      const t = a.thread(16); eq(a.api(t, 'GetCurrentThreadId'), 16, 'terminal real TID16');
      a.terminal(t, roots[1], b.custom.name, flags.has('--ansi') ? 'A' : 'W',
        flags.has('--first') ? 'first' : flags.has('--middle') ? 'middle' : 'nul'); return;
    }
    let last;
    for (let tid = 1; tid <= 16; tid++) {
      last = a.thread(tid); eq(a.api(last, 'GetCurrentThreadId'), tid, 'real TID'); stats.tids.push(tid);
      eq(a.api(last, 'GetCurrentProcessId'), 4756, 'real process identity'); audit(a, last, mapped, tid === 1);
    }
    audit(b, b.e, mapped, true);
    let bLast;
    for (let tid = 2; tid <= 16; tid++) {
      bLast = b.thread(tid); eq(b.api(bLast, 'GetCurrentThreadId'), tid, 'second process real TID');
      eq(b.api(bLast, 'GetCurrentProcessId'), 4757, 'second process identity');
      for (const suffix of ['A', 'W']) {
        b.query(bLast, roots[0], a.custom.name, suffix);
        if (mapped) b.query(bLast, roots[0], a.custom.name, suffix, b.outputs(a.custom.name, suffix)[1]);
      }
    }
    b.init(bLast, 16); b.query(bLast, roots[0], a.custom.name, 'W'); stats.secondProcessTids = 16;
    // The same guest VA in independent memories must touch only the caller.
    eq(a.direct, b.direct, 'deliberately equal caller guest output addresses');
    const bHash = b.hash(); a.query(last, roots[1], b.custom.name, 'W', a.direct + 31); eq(b.hash(), bHash, 'foreign process physical bytes unchanged');
    const aHash = a.hash(); b.query(b.e, roots[0], a.custom.name, 'A', b.direct + 31); eq(a.hash(), aHash, 'opposite process unchanged');
    // A real shared-heap allocation is accessible through both callers; neither
    // process's ordinary PTE/linear address is the shared authority.
    if (mapped) { const shared = a.token(); const aBefore = a.hash();
    b.put(b.e, shared, Buffer.alloc(48, 0xa7));
    const value = b.api(b.e, 'GetClassNameW', [roots[0], shared, 32]); eq(value, a.custom.name.length, 'cross-process shared output count');
    const literal = Buffer.from(a.custom.name + '\0', 'utf16le'), expected = Buffer.alloc(48, 0xa7); literal.copy(expected);
    eq(a.authorityRead(shared, 48), expected, 'shared output visible through owner authority'); eq(a.hash(), aBefore, 'shared output never writes owner linear memory'); }
    a.init(last, 16); eq(a.api(last, 'GetCurrentThreadId'), 16, 'authority rejoin TID16');
    a.query(last, roots[1], b.custom.name, 'W', mapped ? a.outputs(b.custom.name, 'W')[0] : a.direct + 31); stats.authorityRejoin = true;
    // Actual same-process TID16 creation, not a forged creator row.
    const workerWindow = a.create(a.custom, 0x80000000, 0, false, last);
    a.query(a.e, workerWindow, a.custom.name, 'A'); b.query(b.e, workerWindow, a.custom.name, 'W'); a.destroy(workerWindow, last);
    // Observe real retained/deletion boundaries without publishing fake HWNDs.
    let reuseBase = 4757 * 0x10000 + 0x1000;
    for (const cls of [b.custom, b.wide, {p: b.text('BUTTON')}, b.superclass]) {
      const retired = b.create(cls); let retained = 0, published = 0;
      const probes = () => { for (const suffix of ['A', 'W']) for (const cap of [0, 1, 5, 64]) {
        a.query(a.e, retired, '', suffix, a.direct + 31, cap);
        if (mapped) a.query(a.e, retired, '', suffix, a.outputs('', suffix)[cap % 9], cap);
      } };
      b.hooks.call = (name, args) => { if (name === 'set_window_class' && args[0] === retired && args[1] === -2) {
        retained++; eq(b.e.wnd_lookup_retired(retired), 1, 'real retained retirement'); probes();
      } };
      const registry = a.renderer.windows;
      a.renderer.windows = new Proxy(registry, { deleteProperty(object, key) {
        if (Number(key) === retired) { published++; probes(); }
        return Reflect.deleteProperty(object, key);
      } });
      try { b.destroy(retired); } finally { a.renderer.windows = registry; delete b.hooks.call; }
      eq(retained, 1, 'retained boundary observed'); eq(published, 1, 'deletion boundary observed');
      for (const suffix of ['A', 'W']) { a.query(a.e, retired, '', suffix); b.query(b.e, retired, '', suffix); }
      // Reusing the actual numeric HWND must expose the new generation/name.
      const generation = b.e.wnd_lookup_generation(retired); b.e.set_hwnd_base(retired);
      const replacement = b.create(b.extended); b.e.set_hwnd_base(reuseBase); reuseBase += 0x100;
      eq(replacement, retired, 'actual public creation reuses numeric HWND');
      assert.notEqual(b.e.wnd_lookup_generation(replacement), generation);
      for (const suffix of ['A', 'W']) a.query(a.e, replacement, b.extended.name, suffix); b.destroy(replacement);
    }
    stats.retirement = true;
  } finally { b?.cleanup(); a.cleanup(); stats.closed = true; }
}
async function suite() {
  if (['--whole', '--ordinary', '--terminal', '--retirement-only'].some(f => flags.has(f))) return main();
  const { spawnSync } = require('node:child_process');
  const file = process.argv.slice(2).find(a => !a.startsWith('--')) || 'build/wine-assembly.wasm';
  const modes = [['--whole']];
  for (const width of [[], ['--ansi']]) for (const role of [['--first'], ['--middle'], []]) modes.push(['--terminal', ...width, ...role]);
  for (const mode of modes) {
    const child = spawnSync(process.execPath, [__filename, file, ...mode], {stdio: 'inherit', timeout: 60000});
    assert.equal(child.error, undefined, 'finite fresh process'); assert.equal(child.signal, null, 'no cancelled child');
    assert.equal(child.status, 0, 'fresh process ' + mode.join(' '));
  }
  stats.freshProcesses = modes.length; stats.closed = true;
}
if (require.main === module) suite().then(() => {
  console.log(JSON.stringify(stats)); assert.equal(stats.failures.length, 0, 'whole A/W class-name contract');
}).catch(error => { console.error(error.stack || error); console.log(JSON.stringify(stats)); process.exitCode = 1; });
