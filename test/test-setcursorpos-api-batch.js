'use strict';
// Guest Win98 coordinates/input only. Real public x86 thunks, production
// renderer/imports, shared guest threads and a physically executing Worker.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { sigs } = require('../lib/host-import-sigs.generated.json');
const { REGIONS } = require('../lib/region-map.generated');
let passed = 0, failed = 0;
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
function check(label, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else { failed++; console.error('FAIL', label, JSON.stringify(actual), 'expected', JSON.stringify(expected)); }
}
async function actor(module, owner = null, tid = 1) {
  let metricHook = null;
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module, memory: owner?.memory,
    beforeInstantiate(ctx, host) {
      if (owner) ctx.renderer = owner.renderer;
      const get = host.get_screen_size;
      host.get_screen_size = () => { const size = get(); metricHook?.(); return size; };
    } });
  const e = f.exports, renderer = f.hostCtx.renderer;
  if (owner) {
    const m = owner.e;
    e.init_thread(tid - 1, m.get_image_base(), m.get_code_start(), m.get_code_end(),
      m.get_thunk_base(), m.get_thunk_end(), m.get_num_thunks(), m.get_rsrc_rva());
  } else {
    const pe = makeFixture(); new Uint8Array(f.memory.buffer).set(pe, e.get_staging());
    checkLoadPeEntry(e.load_pe(pe.length));
    e.init_dx_com_thunks();
  }
  e.set_api_log(0); assert.equal(e.get_current_thread_id(), tid);
  const allocations = [], guards = [], codeImages = [];
  const alloc = n => {
    const p = e.guest_alloc(n + 32) >>> 0; assert(p); allocations.push(p);
    for (const at of [p, p + 16 + n]) {
      guards.push(at); for (let i = 0; i < 16; i++) e.guest_write8(at + i, 0xa5);
    }
    return p + 16;
  };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const wr = (p, v) => e.guest_write32(p, v), rd = p => e.guest_read32(p) >>> 0;
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const text = s => input(Buffer.from(s + '\0'));
  const code = b => { const p = input(b); codeImages.push([p, Buffer.from(b)]); return p; };
  const stackBase = alloc(8192), stack = stackBase + 4096, caller = alloc(256), continued = alloc(4);
  wr(continued, 0); const continuation = code([0xff, 0x05, ...u32(continued), 0xc3]);
  function prepare(entry, args) {
    const body = [];
    for (const v of [...args].reverse()) body.push(0x68, ...u32(v));
    body.push(0xba, ...u32(entry), 0xff, 0xd2); const returned = caller + body.length;
    body.push(0xba, ...u32(continuation), 0xff, 0xe2);
    const image = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(image); put(caller, image);
    e.invalidate_code_range(caller, 256); put(stackBase, Buffer.alloc(8192, 0xa5)); wr(stack, 0);
    const count = rd(continued), saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    const setup = [['set_esp', stack], ['set_eip', caller], ['clear_yield']];
    for (const [r, v] of Object.entries(saved)) setup.push(['set_' + r, v]);
    return { setup, finish(regs = null) {
      const reg = n => regs ? regs[n] : e[n]();
      check('finite continuation', [reg('get_eip'), reg('get_yield_reason')], [0, 0]);
      check('stdcall and RET', reg('get_esp'), stack + 4);
      assert.equal(reg('get_eip'), 0, 'close failed public call at ' + entry.toString(16));
      assert.equal(reg('get_esp'), stack + 4, 'close failed ABI at ' + entry.toString(16));
      check('one continuation', rd(continued), count + 1);
      for (const [r, v] of Object.entries(saved)) check(r, reg('get_' + r) >>> 0, v);
      check('caller code unchanged', read(caller, 256).equals(image), true);
      check('lower stack canary', read(stackBase, 2048).every(v => v === 0xa5), true);
      check('upper caller frame', read(stack + 4, 4092).every(v => v === 0xa5), true);
      // Creation/callback APIs may reuse the completed argument area for
      // nested guest frames. Cursor APIs have no guest callback frame.
      if (['SetCursorPos', 'GetCursorPos', 'ClipCursor', 'GetClipCursor', 'GetMessagePos'].some(n => entries[n] === entry)) {
        const frame = Buffer.from([returned, ...args].flatMap(u32));
        check('public cursor argument frame', read(stack - frame.length, frame.length).equals(frame), true);
      }
      return reg('get_eax') >>> 0;
    } };
  }
  function invoke(entry, ...args) {
    const p = prepare(entry, args); for (const [n, ...a] of p.setup) e[n](...a);
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    return p.finish();
  }
  const entries = {};
  const user = invoke(rd(iat('GetModuleHandleA')), text('user32.dll'));
  const kernel = invoke(rd(iat('GetModuleHandleA')), text('kernel32.dll'));
  for (const name of ['SetCursorPos', 'GetCursorPos', 'ClipCursor', 'GetClipCursor', 'GetMessagePos',
    'GetSystemMetrics', 'ChangeDisplaySettingsA', 'RegisterClassA', 'CreateWindowExA', 'DestroyWindow', 'SetFocus', 'SetCapture',
    'ReleaseCapture', 'ShowWindow', 'SetWindowPos', 'GetWindowRect', 'mouse_event', 'PeekMessageA', 'DispatchMessageA', 'ClientToScreen', 'ScreenToClient',
    'VirtualAlloc', 'VirtualFree', 'HeapCreate', 'HeapAlloc', 'HeapFree', 'HeapDestroy']) {
    entries[name] = invoke(rd(iat('GetProcAddress')), /^(Virtual|Heap)/.test(name) ? kernel : user, text(name));
    assert(entries[name], name);
  }
  const api = (n, ...args) => invoke(entries[n], ...args);
  function resolve(dll, name) {
    const h = invoke(rd(iat('LoadLibraryA')), text(dll)); assert(h, dll);
    const entry = invoke(rd(iat('GetProcAddress')), h, text(name)); assert(entry, name); return entry;
  }
  const pointOut = alloc(8), rect = alloc(16);
  function point() { check('GetCursorPos BOOL', api('GetCursorPos', pointOut), 1); return [rd(pointOut) | 0, rd(pointOut + 4) | 0]; }
  function clip(bounds) {
    if (bounds) put(rect, bounds.flatMap(u32)); const before = read(rect, 16);
    check('ClipCursor BOOL', api('ClipCursor', bounds ? rect : 0), 1);
    check('const clipping rectangle', read(rect, 16).equals(before), true);
  }
  function cleanup() {
    for (const [p, b] of codeImages) check('callback code canary', read(p, b.length).equals(b), true);
    for (const p of guards) check('allocation canary', read(p, 16).every(v => v === 0xa5), true);
    for (const p of allocations.reverse()) e.guest_free(p);
    f.hostCtx.stopAudio?.(); renderer.wasm = null; renderer.wasmMemory = null;
  }
  return { ...f, e, renderer, alloc, put, read, wr, rd, code, text, api, entries, prepare, point, clip, cleanup, invoke, resolve,
    setMetricHook(fn) { metricHook = fn; } };
}
function state(a) {
  const names = ['CURSOR_THREAD_STATE', 'CLIP_CURSOR_STATE', 'DI_MOUSE_INPUT_STATE'];
  return names.map(n => { const r = REGIONS[n]; assert(r, n); return Buffer.from(new Uint8Array(a.memory.buffer, r.base, r.size)).toString('hex'); });
}
// Independent literal requested/expected points. The desktop has a single
// supported origin (0,0); windows below have nonzero signed client origins.
const cases = [
  [[0, 0], [0, 0]], [[639, 479], [639, 479]], [[37, 91], [37, 91]],
  [[37, 91], [37, 91]], [[-1, 21], [0, 21]], [[21, -1], [21, 0]],
  [[640, 480], [639, 479]], [[32767, 32767], [639, 479]],
  [[32768, 32768], [639, 479]], [[65536, 65536], [639, 479]],
  [[65537, -65535], [639, 0]], [[-65535, 65537], [0, 479]],
  [[2147483647, -2147483648], [639, 0]], [[-2147483648, 2147483647], [0, 479]],
];
function surface(a, label) {
  check(label + ' desktop metrics', [a.api('GetSystemMetrics', 0), a.api('GetSystemMetrics', 1)], [640, 480]);
  a.clip(null);
  for (const [requested, expected] of cases) {
    const before = state(a), msg = a.api('GetMessagePos');
    check(label + ' SetCursorPos BOOL', a.api('SetCursorPos', ...requested), 1);
    check(label + ' requested ' + requested, a.point(), expected);
    check(label + ' published ' + requested, [a.renderer._mouseX, a.renderer._mouseY], expected);
    check(label + ' warp preserves shared cursor/clip/DI storage', state(a), before);
    check(label + ' warp preserves message position', a.api('GetMessagePos'), msg);
  }
  for (const [bounds, points] of [
    [[101, 79, 211, 167], [[[101, 79], [101, 79]], [[210, 166], [210, 166]], [[-1, -1], [101, 79]], [[2147483647, 2147483647], [210, 166]]]],
    [[7, 11, 8, 12], [[[0, 0], [7, 11]], [[8, 12], [7, 11]], [[7, 11], [7, 11]]]],
    [[-20, -15, 30, 25], [[[-2147483648, -2147483648], [0, 0]], [[2147483647, 2147483647], [29, 24]]]],
  ]) {
    a.clip(bounds); const out = a.alloc(16);
    check('GetClipCursor BOOL', a.api('GetClipCursor', out), 1);
    check('exact clipping tuple', [0, 4, 8, 12].map(i => a.rd(out + i) | 0), bounds);
    for (const [requested, expected] of points) {
      const before = state(a);
      check('clipped warp BOOL', a.api('SetCursorPos', ...requested), 1);
      check('clipped requested ' + requested, a.point(), expected);
      check('clipped publication', [a.renderer._mouseX, a.renderer._mouseY], expected);
      check('clipped warp preserves storage', state(a), before);
    }
  }
  a.clip(null); check('release warp', a.api('SetCursorPos', 300, 240), 1);
  check('released bounds observed', a.point(), [300, 240]);
}
function windowCoordinates(a) {
  const wc = a.alloc(40), name = a.text('SetCursorPos3844'), proc = a.code([0xb8, 1, 0, 0, 0, 0xc2, 16, 0]);
  a.put(wc, Buffer.alloc(40)); a.wr(wc + 4, proc); a.wr(wc + 16, a.e.get_image_base()); a.wr(wc + 36, name);
  assert(a.api('RegisterClassA', wc));
  for (const [x, y, expectedClient] of [[31, 47, [69, 53]], [-19, -23, [119, 123]]]) {
    const hwnd = a.api('CreateWindowExA', 0, name, name, 0x90000000, x, y, 200, 150, 0, 0, a.e.get_image_base(), 0);
    assert(hwnd);
    // Creation has its own existing default-position policy. Establish the
    // signed origin explicitly through public positioning before testing it.
    check('establish signed window origin', a.api('SetWindowPos', hwnd, 0, x, y, 200, 150, 0x14), 1);
    const rect = a.alloc(16); check('GetWindowRect BOOL', a.api('GetWindowRect', hwnd, rect), 1);
    check('actual signed screen origin', [a.rd(rect) | 0, a.rd(rect + 4) | 0], [x, y]);
    a.api('SetFocus', hwnd); a.api('SetCapture', hwnd);
    check('screen warp for nonzero client origin', a.api('SetCursorPos', 100, 100), 1);
    check('screen coordinates independent of window origin', a.point(), [100, 100]);
    const p = a.alloc(8); a.put(p, [100, 100].flatMap(u32));
    check('ScreenToClient BOOL', a.api('ScreenToClient', hwnd, p), 1);
    check('signed nonzero client coordinates', [a.rd(p) | 0, a.rd(p + 4) | 0], expectedClient);
    check('ClientToScreen BOOL', a.api('ClientToScreen', hwnd, p), 1);
    check('client roundtrip', [a.rd(p) | 0, a.rd(p + 4) | 0], [100, 100]);
    a.api('ReleaseCapture'); check('DestroyWindow BOOL', a.api('DestroyWindow', hwnd), 1);
  }
}
function storage(a) {
  const base = 0x30000000, decoy = 0x28000000;
  for (const p of [base, decoy, base + 4096]) assert.equal(a.api('VirtualAlloc', p, 4096, 0x3000, 4), p);
  const wa = p => a.e.guest_to_wasm(p) >>> 0;
  assert.notEqual(wa(base + 4096), wa(base) + 4096);
  const heap = a.api('HeapCreate', 0x04000000, 4096, 0), shared = a.api('HeapAlloc', heap, 0, 64); assert(shared >= 0x80000000);
  try {
    a.api('SetCursorPos', 173, 219);
    for (const p of [base + 4096 - 4, base + 4096 - 3, base + 4096 - 2, base + 4096 - 1, shared + 16]) {
      const start = p - 16; a.put(start, Buffer.alloc(40, 0xa7)); const before = a.read(start, 40);
      const expected = Buffer.from(before); Buffer.from([173, 219].flatMap(u32)).copy(expected, 16);
      const other = a.read(decoy, 64);
      check('guarded observer BOOL', a.api('GetCursorPos', p), 1);
      check('entire sparse/shared observer and canaries', a.read(start, 40).equals(expected), true);
      check('sparse decoy unchanged', a.read(decoy, 64).equals(other), true);
    }
  } finally {
    check('shared free', a.api('HeapFree', heap, 0, shared), 1); check('heap destroy', a.api('HeapDestroy', heap), 1);
    for (const p of [base, decoy, base + 4096]) check('sparse free', a.api('VirtualFree', p, 0, 0x8000), 1);
  }
}
function displayMode(a, sibling) {
  const dm = sibling.alloc(156); sibling.put(dm, Buffer.alloc(156));
  sibling.wr(dm + 40, 0x00180000);
  for (const [width, height, expected] of [[800, 600, [799, 599]], [640, 400, [639, 399]]]) {
    sibling.wr(dm + 108, width); sibling.wr(dm + 112, height);
    check('establish supported guest display mode', sibling.api('ChangeDisplaySettingsA', dm, 0), 0);
    check('shared mode metrics', [a.api('GetSystemMetrics', 0), a.api('GetSystemMetrics', 1)], [width, height]);
    a.api('SetCursorPos', 2147483647, 2147483647);
    check('mode bounds before narrowing', a.point(), expected);
    check('mode bounds publication', [a.renderer._mouseX, a.renderer._mouseY], expected);
  }
  check('release guest display mode', sibling.api('ChangeDisplaySettingsA', 0, 0), 0);
  // The emulator deliberately retains a shared DirectDraw mode across the
  // NULL spelling. Complete that existing lifecycle through the public COM
  // restore method; a cursor test must not invent different mode semantics.
  const out = sibling.alloc(4);
  check('DirectDraw setup BOOL', sibling.invoke(sibling.resolve('ddraw.dll', 'DirectDrawCreate'), 0, out, 0), 0);
  const dd = sibling.rd(out); assert(dd); const vtable = sibling.rd(dd);
  check('restore shared display mode', sibling.invoke(sibling.rd(vtable + 19 * 4), dd), 0);
  sibling.invoke(sibling.rd(vtable + 2 * 4), dd);
  check('desktop metrics restored', [a.api('GetSystemMetrics', 0), a.api('GetSystemMetrics', 1)], [640, 480]);
}
async function worker(a, b) {
  const remote = new GuestThreadHost({ module: a.module, memory: a.memory, hostImports: b.host,
    sigs, clockIntervalMs: 0, workerUrl: path.resolve(__dirname, '../lib/guest-worker.js') });
  let link;
  try {
    await remote.start(); link = remote.link; const e = a.e;
    a.renderer._mousePointPublishers = new Set([(x, y) => remote.broker.publish({ mouseX: x, mouseY: y })]);
    await remote.callExport('init_thread', 15, e.get_image_base(), e.get_code_start(), e.get_code_end(),
      e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    await remote.callExport('set_api_log', 0);
    for (const [requested, expected] of cases) {
      const p = b.prepare(b.entries.SetCursorPos, requested);
      for (const [n, ...args] of p.setup) await remote.callExport(n, ...args);
      await remote.callExport('run', 2048);
      const regs = await remote.readExports(['get_eax', 'get_eip', 'get_esp', 'get_yield_reason', 'get_ebx', 'get_ebp', 'get_esi', 'get_edi']);
      check('Worker BOOL/ABI', p.finish(regs), 1);
      check('Worker publication before returned turn', [a.renderer._mouseX, a.renderer._mouseY], expected);
      check('idle sibling observes Worker', a.point(), expected);
    }
    // ClipCursor's existing synchronous barrier must order a queued warp
    // before installing a newer tuple, and NULL release must keep that order.
    a.clip([100, 80, 200, 140]);
    for (const [name, args, expected] of [['SetCursorPos', [300, 240], [199, 139]], ['ClipCursor', [0], [199, 139]], ['SetCursorPos', [300, 240], [300, 240]]]) {
      const p = b.prepare(b.entries[name], args);
      for (const [n, ...v] of p.setup) await remote.callExport(n, ...v);
      await remote.callExport('run', 2048);
      const regs = await remote.readExports(['get_eax', 'get_eip', 'get_esp', 'get_yield_reason', 'get_ebx', 'get_ebp', 'get_esi', 'get_edi']);
      check('Worker ordered public call', p.finish(regs), 1); check('Worker clip order', a.point(), expected);
    }
    // All five public calls in ONE actual guest run: no test-side RPC drain
    // may stand in for the existing ClipCursor/GetCursorPos ordering barrier.
    const rect = b.alloc(16), out = b.alloc(8), results = b.alloc(20), body = [];
    b.put(rect, [100, 80, 200, 140].flatMap(u32));
    let index = 0;
    for (const [name, args] of [['SetCursorPos', [150, 110]], ['ClipCursor', [rect]],
      ['SetCursorPos', [2147483647, -2147483648]], ['GetCursorPos', [out]], ['ClipCursor', [0]]]) {
      for (const v of [...args].reverse()) body.push(0x68, ...u32(v));
      body.push(0xba, ...u32(b.entries[name]), 0xff, 0xd2, 0xa3, ...u32(results + index++ * 4));
    }
    body.push(0xb8, 1, 0, 0, 0, 0xc3);
    const p = b.prepare(b.code(body), []);
    for (const [n, ...v] of p.setup) await remote.callExport(n, ...v);
    await remote.callExport('run', 8192);
    const regs = await remote.readExports(['get_eax', 'get_eip', 'get_esp', 'get_yield_reason', 'get_ebx', 'get_ebp', 'get_esi', 'get_edi']);
    check('Worker same-turn ABI', p.finish(regs), 1);
    check('Worker same-turn BOOL results', [0, 4, 8, 12, 16].map(i => b.rd(results + i)), [1, 1, 1, 1, 1]);
    check('Worker same-turn clamped observation', [b.rd(out) | 0, b.rd(out + 4) | 0], [199, 80]);
    check('Worker same-turn final publication', a.point(), [199, 80]);
  } finally {
    await remote.stop(); a.renderer._mousePointPublishers = null;
    if (link) { check('Worker physically retired', link._retirementComplete, true); check('Worker pending requests', link._pending.size, 0); }
    check('Worker endpoint closed', remote.link, null); check('Worker retirement owners released', remote._retirementLinks, null);
  }
}
async function main(module) {
  const a = await actor(module), actors = [a];
  try {
    // Nonzero reserved bytes catch unintended row/tuple stores. SetCursorPos
    // owns no display-count, cursor-image, clipping or DirectInput storage.
    const r = REGIONS.CURSOR_THREAD_STATE;
    for (let tid = 1; tid <= 16; tid++) new DataView(a.memory.buffer).setUint32(r.base + tid * 16 + 12, 0xcafe0000 + tid, true);
    surface(a, 'TID1'); windowCoordinates(a); storage(a);
    console.log('PASS public main coordinates/window/storage phase');
    for (let tid = 2; tid <= 16; tid++) {
      const b = await actor(module, a, tid); actors.push(b); surface(b, 'TID' + tid);
      check('sibling immediately sees position', a.point(), [300, 240]);
    }
    console.log('PASS all actual TID1..16 coordinate phase');
    displayMode(a, actors[15]); console.log('PASS public display-mode setup/restore phase');
    // Supported deterministic host reentry: a sibling updates shared bounds
    // while the caller samples the desktop metric. The later tuple wins.
    let entered = false;
    a.setMetricHook(() => {
      if (entered) return; entered = true;
      actors[1].clip([100, 80, 200, 140]);
    });
    a.api('SetCursorPos', 2147483647, -2147483648); a.setMetricHook(null);
    check('metric import reentry actually executed', entered, true);
    check('latest tuple after reentry', a.point(), [199, 80]); a.clip(null);
    console.log('PASS deterministic metric reentry phase');
    await worker(a, actors[15]); console.log('PASS physical Worker phase');
    const before = a.point(); a.e.reset_thread_message_queue(16);
    check('thread retirement preserves process point', a.point(), before);
    // The executing Worker has owned TID16's cache/register slices. A reused
    // TID must pass the real thread bootstrap again; the old idle instance's
    // private decoder cache is no longer an executing thread incarnation.
    actors[15].e.init_thread(15, a.e.get_image_base(), a.e.get_code_start(), a.e.get_code_end(),
      a.e.get_thunk_base(), a.e.get_thunk_end(), a.e.get_num_thunks(), a.e.get_rsrc_rva());
    check('retired thread may use same coordinates', actors[15].api('SetCursorPos', 173, 219), 1);
    check('reused thread publication', a.point(), [173, 219]);
  } finally { for (const b of actors.reverse()) b.cleanup(); }
}
(async () => {
  const bytes = fs.readFileSync(process.env.WINE_TEST_WASM || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  await main(new WebAssembly.Module(bytes)); console.log(JSON.stringify({ passed, failed }));
  assert.equal(failed, 0, 'SetCursorPos whole supported batch');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
