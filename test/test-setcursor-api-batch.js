'use strict';
// Whole supported SetCursor surface through public x86 thunks. Only guest
// cursor state and canvas CSS are observed; no OS cursor or game fixture.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { createHostImports } = require('../lib/host-imports');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { GuestThreadHost } = require('../lib/guest-thread-host');
const { ThreadManager } = require('../lib/thread-manager');
const { Win98Renderer } = require('../lib/renderer');
const { createCanvas } = require('../lib/canvas-compat');
const { sigs } = require('../lib/host-import-sigs.generated.json');
const { REGIONS } = require('../lib/region-map.generated');
const vm = require('node:vm');
const { inputEventHwnd } = require('../lib/host-window');
const hostScope = vm.createContext({ console, performance, WebAssembly, createHostImports, inputEventHwnd,
  require: require('node:module').createRequire(require.resolve('../host.js')), setTimeout, clearTimeout, setInterval, clearInterval });
vm.runInContext(fs.readFileSync(require.resolve('../host.js'), 'utf8'), hostScope);
const WineAssembly = vm.runInContext('WineAssembly', hostScope);
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
let passed = 0, failed = 0;
function check(label, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed++;
  else { failed++; console.error('FAIL', label, JSON.stringify(actual), 'expected', JSON.stringify(expected)); }
}
function resourceImage() {
  const b = Buffer.alloc(84); b.writeUInt16LE(1, 0); b.writeUInt16LE(2, 2);
  b.writeUInt32LE(40, 4); b.writeInt32LE(4, 8); b.writeInt32LE(8, 12);
  b.writeUInt16LE(1, 16); b.writeUInt16LE(1, 18); b.writeUInt32LE(32, 24);
  b.fill(255, 48, 51);
  for (let y = 0; y < 4; y++) b[52 + y * 4] = 0xa0;
  return b;
}
function fixture() {
  const pe = makeFixture(), root = 0x2400, raw = rva => rva - 0xe00;
  const dir = (off, count) => pe.writeUInt16LE(count, raw(root + off + 14));
  const entry = (off, id, child, directory = true) => {
    pe.writeUInt32LE(id, raw(root + off)); pe.writeUInt32LE((directory ? 0x80000000 + child : child) >>> 0, raw(root + off + 4));
  };
  dir(0, 2); entry(0x10, 1, 0x40); entry(0x18, 12, 0x70);
  dir(0x40, 1); entry(0x50, 9, 0xa0); dir(0x70, 1); entry(0x80, 77, 0xc0);
  dir(0xa0, 1); entry(0xb0, 0x409, 0x100, false);
  dir(0xc0, 1); entry(0xd0, 0x409, 0x110, false);
  const image = resourceImage(), group = Buffer.alloc(20);
  group.writeUInt16LE(2, 2); group.writeUInt16LE(1, 4); group[6] = 4; group[7] = 4;
  group.writeUInt16LE(1, 10); group.writeUInt16LE(2, 12); group.writeUInt32LE(image.length, 14); group.writeUInt16LE(9, 18);
  image.copy(pe, raw(0x2700)); group.copy(pe, raw(0x2600));
  for (const [off, rva, length] of [[0x100, 0x2700, image.length], [0x110, 0x2600, group.length]]) {
    pe.writeUInt32LE(rva, raw(root + off)); pe.writeUInt32LE(length, raw(root + off + 4));
  }
  pe.writeUInt32LE(root, 0x80 + 24 + 112); pe.writeUInt32LE(0x400, 0x80 + 24 + 116);
  return pe;
}
async function actor(module, owner = null, tid = 1) {
  const memory = owner?.memory || new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const canvas = owner?.canvas || createCanvas(640, 480), trace = [];
  if (!owner) { canvas.style ||= {}; canvas.style.cursor = 'crosshair'; }
  const renderer = owner?.renderer || new Win98Renderer(canvas);
  const ctx = { getMemory: () => memory.buffer, renderer, resourceJson: {} };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  let instance, publication;
  const wine = owner?.wine || new WineAssembly();
  for (const name of ['set_cursor', 'set_cursor_image']) {
    imports.host[name] = (...args) => {
      const pixels = name === 'set_cursor_image' && args[5]
        ? Buffer.from(new Uint8Array(memory.buffer, args[5] >>> 0, args[1] * args[2] * 4)).toString('hex') : null;
      const value = publication[name](...args); trace.push({ name, args, pixels, css: canvas.style.cursor }); return value;
    };
  }
  instance = await WebAssembly.instantiate(module, imports); const e = instance.exports;
  ctx.exports = e; ctx.instance = instance; ctx.wasmMemory = memory;
  if (owner) {
    const m = owner.e;
    e.init_thread(tid - 1, m.get_image_base(), m.get_code_start(), m.get_code_end(),
      m.get_thunk_base(), m.get_thunk_end(), m.get_num_thunks(), m.get_rsrc_rva());
  } else {
    const pe = fixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    checkLoadPeEntry(e.load_pe(pe.length));
  }
  assert.equal(e.get_current_thread_id(), tid); e.set_api_log(0);
  if (!owner) {
    e.set_process_id(wine.processId);
    wine.memory = memory; wine.instance = instance; wine.renderer = renderer;
    const main = wine.getImports(); main.host.memory = memory; wine._hostImports = main.host;
    wine.threadManager = new ThreadManager(module, memory, instance, threadId => {
      let executing;
      const scope = wine.getImports({ detached: true, threadId,
        instance: () => executing, exports: () => executing?.exports });
      scope.host.memory = memory; scope.__setInstance = value => { executing = value; }; return scope;
    });
    wine._processObject.mainThread = wine.threadManager._mainThreadState;
  }
  const mainCtx = wine.hostCtx;
  publication = wine.getImports({ detached: true, threadId: tid, instance, exports: e }).host;
  assert.equal(wine.hostCtx === mainCtx, true, 'detached imports retain main context');
  assert.equal(mainCtx.instance === wine.instance, true, 'main context retains primary instance');
  assert.equal(wine._processDirectory.get(wine.processId) === wine._processObject, true, 'constructor publishes process identity');
  assert.equal(e.get_process_id() >>> 0, wine.processId, 'actual guest process identity');
  assert.equal(wine.memory, memory, 'actual shared memory');
  const primary = wine._hostImports.duplicate_current_thread(1);
  assert(primary > 0, 'real primary alias');
  assert.equal(wine.threadManager._resolveThreadHandle(primary) === wine._processObject.mainThread, true, 'durable primary record');
  assert.equal(mainCtx.kernelHandleInformation(20, 0x7bad1234, 0), -6, 'unknown handle rejected');
  assert.equal(wine._hostImports.handle_information(21, primary, 5), 1, 'real reference flags');
  assert.equal(wine._hostImports.handle_information(20, primary, 0), 1, 'reference flag retained');
  assert.equal(wine.threadManager.closeSyncHandle(primary), true, 'close real alias');
  assert.equal(wine._hostImports.handle_information(20, primary, 0), -6, 'closed alias rejected');
  const initialCursor = e.get_thread_cursor(tid) >>> 0;
  const allocations = [], guards = [];
  const alloc = n => {
    const p = e.guest_alloc(n + 32) >>> 0; assert(p); allocations.push(p);
    for (const at of [p, p + 16 + n]) { guards.push(at); for (let i = 0; i < 16; i++) e.guest_write8(at + i, 0xa5); }
    return p + 16;
  };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const str = (s, wide = false) => input(Buffer.from(s + '\0', wide ? 'utf16le' : 'latin1'));
  const stackBase = alloc(8192), stack = stackBase + 4096, caller = alloc(256), continued = alloc(4);
  e.guest_write32(continued, 0);
  const continuation = input([0xff, 0x05, ...u32(continued), 0xc3]);
  function prepare(entry, args) {
    const body = [];
    for (const v of [...args].reverse()) body.push(0x68, ...u32(v));
    body.push(0xba, ...u32(entry), 0xff, 0xd2);
    const returned = caller + body.length;
    body.push(0xba, ...u32(continuation), 0xff, 0xe2);
    const code = Buffer.alloc(256, 0xcc); Buffer.from(body).copy(code); put(caller, code);
    e.invalidate_code_range(caller, 256); put(stackBase, Buffer.alloc(8192, 0xa5)); e.guest_write32(stack, 0);
    const count = e.guest_read32(continued) >>> 0;
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    const setup = [['set_esp', stack], ['set_eip', caller], ['clear_yield']];
    for (const [r, v] of Object.entries(saved)) setup.push(['set_' + r, v]);
    return { setup, finish(regs = null) {
      const reg = name => regs ? regs[name] : e[name]();
      check('finite guest continuation', [reg('get_eip'), reg('get_yield_reason')], [0, 0]);
      check('stdcall plus RET', reg('get_esp'), stack + 4);
      check('one continuation', e.guest_read32(continued) >>> 0, count + 1);
      for (const [r, v] of Object.entries(saved)) check(r, reg('get_' + r) >>> 0, v);
      check('call code const', read(caller, 256).equals(code), true);
      check('lower stack canary', read(stackBase, 2048).every(v => v === 0xa5), true);
      check('upper caller frame', read(stack + 4, 4092).every(v => v === 0xa5), true);
      const frame = Buffer.from([returned, ...args].flatMap(u32));
      check('actual public argument frame', read(stack - frame.length, frame.length).equals(frame), true);
      return reg('get_eax') >>> 0;
    } };
  }
  function invoke(entry, ...args) {
    const p = prepare(entry, args); for (const [n, ...a] of p.setup) e[n](...a);
    for (let n = 0; n < 128 && e.get_eip() && !e.get_yield_reason(); n++) e.run(2048);
    return p.finish();
  }
  const rd = p => e.guest_read32(p) >>> 0;
  const user = invoke(rd(iat('GetModuleHandleA')), str('user32.dll'));
  const entries = {};
  for (const name of ['SetCursor', 'GetCursor', 'LoadCursorA', 'LoadCursorW', 'LoadImageA', 'LoadImageW',
    'CreateCursor', 'CreateBitmap', 'CreateIconIndirect', 'CreateIconFromResourceEx', 'CopyImage',
    'GetIconInfo', 'DeleteObject', 'DestroyCursor', 'ShowCursor']) {
    entries[name] = invoke(rd(iat('GetProcAddress')), user, str(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => invoke(entries[name], ...args);
  // White-box storage guard, not an asserted Windows reserved-field value.
  // A nonzero sentinel catches accidental whole-row stores by SetCursor.
  new DataView(memory.buffer).setUint32(REGIONS.CURSOR_THREAD_STATE.base + tid * 16 + 12, 0xcafe0000 + tid, true);
  const cursors = new Set();
  function built(alternate = false, indirect = false) {
    const and = input(Buffer.alloc(8, 0)), xor = input(Buffer.alloc(8, alternate ? 0xf0 : 0x50));
    let h;
    if (indirect) {
      const mask = api('CreateBitmap', 4, 8, 1, 1, input([...read(and, 8), ...read(xor, 8)])); assert(mask);
      const info = input([0, 1, 2, mask, 0].flatMap(u32)); h = api('CreateIconIndirect', info);
      assert.equal(api('DeleteObject', mask), 1);
    } else h = api('CreateCursor', 0, 1, 2, 4, 4, and, xor);
    assert(h); cursors.add(h); return h;
  }
  function cleanup() {
    api('SetCursor', 0);
    for (const h of cursors) assert.equal(api('DestroyCursor', h), 1);
    for (const p of guards) check('allocation boundary canary', read(p, 16).every(v => v === 0xa5), true);
    for (const p of allocations.reverse()) e.guest_free(p);
    ctx.stopAudio?.(); imports.releaseMemoryCaches();
  }
  return { module, memory, imports, instance, e, ctx, wine, publication, renderer, canvas, trace, alloc, put, read, input, str, api, initialCursor,
    built, cursors, prepare, entries, cleanup };
}
function select(a, h, expectedCss, previous) {
  const region = REGIONS.CURSOR_THREAD_STATE;
  const state = new Uint8Array(a.memory.buffer, region.base, region.size);
  const expected = Buffer.from(state), at = a.e.get_current_thread_id() * 16;
  expected.writeUInt32LE(1, at); expected.writeUInt32LE(h, at + 4);
  check('SetCursor previous full handle', a.api('SetCursor', h), previous);
  check('GetCursor selected full handle', a.api('GetCursor'), h);
  check('entire actual cursor thread storage/count/reserved/other TIDs', Buffer.from(state).equals(expected), true);
  check('production host CSS', a.canvas.style.cursor, expectedCss);
}
async function main(module) {
  const a = await actor(module), actors = [a];
  try {
    const arrow = a.api('LoadCursorA', 0, 32512), cross = a.api('LoadCursorW', 0, 32515);
    const resize = a.api('LoadImageA', 0, 32644, 2, 0, 0, 0x8000);
    const wait = a.api('LoadImageW', 0, 32514, 2, 0, 0, 0x8000);
    assert(arrow && cross && resize && wait);
    // Establish a documented selection before checking previous values; no
    // Windows initial-handle, invalid-handle or LastError assumptions.
    a.api('SetCursor', arrow);
    for (const [h, css] of [[cross, 'crosshair'], [resize, 'ew-resize'], [wait, 'wait'], [0, 'none'], [0, 'none'], [arrow, 'default'], [arrow, 'default']]) {
      const prev = a.api('GetCursor'); select(a, h, css, prev);
    }
    for (const [id, css] of [[32512,'default'],[32513,'text'],[32514,'wait'],[32515,'crosshair'],[32516,'crosshair'],
      [32642,'nwse-resize'],[32643,'nesw-resize'],[32644,'ew-resize'],[32645,'ns-resize'],[32646,'move'],
      [32648,'not-allowed'],[32649,'pointer'],[32650,'progress'],[32651,'help']])
      for (const suffix of ['A','W']) select(a, a.api('LoadCursor'+suffix, 0, id), css, a.api('GetCursor'));
    const built = a.built(), indirect = a.built(true, true);
    a.api('SetCursor', built); const builtCss = a.canvas.style.cursor; assert(builtCss.startsWith('url('));
    a.api('SetCursor', indirect); const indirectCss = a.canvas.style.cursor; assert(indirectCss.startsWith('url(')); assert.notEqual(builtCss, indirectCss);
    const copy = a.api('CopyImage', built, 2, 0, 0, 0); assert(copy); a.cursors.add(copy);
    const wrapper = a.api('CopyImage', cross, 2, 0, 0, 0); assert(wrapper); a.cursors.add(wrapper);
    const resource = a.api('LoadCursorA', a.e.get_image_base(), 77);
    check('A/W resource handle', a.api('LoadCursorW', a.e.get_image_base(), 77), resource);
    a.api('SetCursor', resource); const resourceCss = a.canvas.style.cursor; assert(resourceCss.startsWith('url('));
    for (const suffix of ['A', 'W']) select(a, a.api('LoadImage'+suffix, a.e.get_image_base(), 77, 2, 0, 0, 0x8000), resourceCss, resource);
    const raw = resourceImage(), rawHandle = a.api('CreateIconFromResourceEx', a.input(raw), raw.length, 0, 0x30000, 0, 0, 0);
    assert(rawHandle); a.cursors.add(rawHandle); a.api('SetCursor', rawHandle); const rawCss = a.canvas.style.cursor; assert(rawCss.startsWith('url('));
    for (const [h, css] of [[built, builtCss], [built, builtCss], [0, 'none'], [copy, builtCss], [wrapper, 'crosshair'], [resource, resourceCss], [rawHandle, rawCss], [indirect, indirectCss]])
      select(a, h, css, a.api('GetCursor'));
    check('ShowCursor hide', a.api('ShowCursor', 0), 0xffffffff);
    select(a, built, builtCss, indirect); check('selection preserves display count', a.e.get_cursor_display_count(), -1);
    select(a, 0, 'none', built); check('NULL preserves display count', a.e.get_cursor_display_count(), -1);
    check('ShowCursor restore', a.api('ShowCursor', 1), 0);
    select(a, indirect, indirectCss, 0);
    const firstBits = a.trace.filter(x => x.name === 'set_cursor_image' && x.args[0] === built && x.pixels).length;
    check('same-host rasterization remains cached', firstBits, 1);
    const snapshots = new Map([[1, a.api('GetCursor')]]);
    for (let tid = 2; tid <= 16; tid++) {
      const b = await actor(module, a, tid); actors.push(b);
      const count = tid % 2 ? 1 : -1;
      check('independent public thread display count', b.api('ShowCursor', count > 0 ? 1 : 0), count >>> 0);
      b.api('SetCursor', cross);
      for (const [h, css] of [[built, builtCss], [indirect, indirectCss], [copy, builtCss], [0, 'none'], [wrapper, 'crosshair'], [resource, resourceCss], [rawHandle, rawCss], [built, builtCss], [built, builtCss]])
        select(b, h, css, b.api('GetCursor'));
      check('no second-instance rasterization', b.trace.filter(x => x.pixels).length, 0);
      snapshots.set(tid, built);
      for (const [id, h] of snapshots) check('actual shared cursor slot TID ' + id, a.e.get_thread_cursor(id) >>> 0, h);
    }
    // Delete only after deselection. Reused numeric slots must overwrite the
    // process image, including a sibling that previously cached the old art.
    for (const b of actors) b.api('SetCursor', arrow);
    assert.equal(a.api('DestroyCursor', built), 1); a.cursors.delete(built);
    const replacement = a.built(true); assert.equal(replacement, built, 'actual numeric slot reuse');
    a.api('SetCursor', replacement); const replacementCss = a.canvas.style.cursor; assert.notEqual(replacementCss, builtCss);
    for (const b of actors.slice(1)) select(b, replacement, replacementCss, arrow);
    for (const b of actors) b.api('SetCursor', arrow);
    // A real executing Worker publishes through its own production broker
    // scope; the idle page instance remains bound to the same shared storage.
    const b = actors[15], remote = new GuestThreadHost({ module, memory: a.memory, hostImports: b.imports.host,
      sigs, clockIntervalMs: 0, workerUrl: path.resolve(__dirname, '../lib/guest-worker.js') });
    let workerLink;
    try {
      await remote.start(); const e = a.e;
      workerLink = remote.link;
      await remote.callExport('init_thread', 15, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
      await remote.callExport('set_api_log', 0);
      for (const [h, css] of [[replacement, replacementCss], [0, 'none'], [wrapper, 'crosshair'], [indirect, indirectCss]]) {
        const prev = b.e.get_thread_cursor(16) >>> 0, p = b.prepare(b.entries.SetCursor, [h]);
        const r = REGIONS.CURSOR_THREAD_STATE;
        const expected = Buffer.from(new Uint8Array(a.memory.buffer, r.base, r.size));
        expected.writeUInt32LE(1, 16 * 16); expected.writeUInt32LE(h, 16 * 16 + 4);
        for (const [n, ...args] of p.setup) await remote.callExport(n, ...args);
        await remote.callExport('run', 2048);
        // Sync broker drain also flushes value-only SetCursor publications.
        const regs = await remote.readExports(['get_eax', 'get_eip', 'get_esp', 'get_yield_reason', 'get_ebx', 'get_ebp', 'get_esi', 'get_edi']);
        check('Worker previous', p.finish(regs), prev);
        check('Worker CSS', b.canvas.style.cursor, css);
        check('Worker actual shared TID16', e.get_thread_cursor(16) >>> 0, h);
        check('Worker whole actual cursor storage and canaries', Buffer.from(new Uint8Array(a.memory.buffer, r.base, r.size)).equals(expected), true);
        // Read actual Worker registers for ABI, never idle instance registers.
        check('Worker continuation', [regs.get_eip, regs.get_yield_reason], [0, 0]);
      }
    } finally {
      await remote.stop();
      if (workerLink) {
        check('Worker physical retirement', workerLink._retirementComplete, true);
        check('Worker pending requests retired', workerLink._pending.size, 0);
      }
      check('Worker endpoint closed', remote.link, null);
      check('Worker retirement owners released', remote._retirementLinks, null);
    }
    // Existing scheduler retirement seam, after the physical Worker is gone.
    // Reset exactly the actual owning TID, preserving every neighboring slot.
    for (const b of actors.slice(1)) {
      const tid = b.e.get_current_thread_id(), r = REGIONS.CURSOR_THREAD_STATE;
      const expected = Buffer.from(new Uint8Array(a.memory.buffer, r.base, r.size));
      expected.writeUInt32LE(0, tid * 16); expected.writeUInt32LE(0, tid * 16 + 8);
      a.e.reset_thread_message_queue(tid);
      check('retire only owning cursor thread storage', Buffer.from(new Uint8Array(a.memory.buffer, r.base, r.size)).equals(expected), true);
      check('retired TID cursor returns to initial fallback', b.api('GetCursor'), b.initialCursor);
      select(b, indirect, indirectCss, b.initialCursor);
    }
  } finally {
    for (const b of actors.reverse()) b.cleanup();
    for (const release of a.wine._importMemoryReleases || []) release();
    a.wine.stop({ releaseNow: true });
    assert.equal(a.wine._processObject.exited, true, 'real Stop retires cursor process');
    const stale = { type: 'mouse', hwnd: 0, msg: 0x200, wParam: 0, lParam: 0, pointerProcess: a.wine._processObject };
    a.renderer.inputQueue.push(stale);
    try {
      for (const b of actors) assert.equal(b.publication.check_input(), 0, 'retained dequeue refuses stopped cursor process');
      assert.equal(a.renderer.inputQueue.includes(stale), true, 'stopped cursor scope cannot consume queued input');
    } finally { const at = a.renderer.inputQueue.indexOf(stale); if (at >= 0) a.renderer.inputQueue.splice(at, 1); }
    a.wine.instance = null; a.wine.memory = null; a.wine.renderer = null;
  }
  if (process.env.SETCURSOR_MODE === 'shared') return;
  // Independent Memory and same numeric HCURSOR: cache sharing may never
  // turn the previous process's art into this process's cursor.
  const decoy = await actor(module);
  try {
    const h = decoy.built(true);
    // Explicit host-cache isolation seam: this unrelated Memory has never
    // uploaded h. A handle-only publication cannot find another process's art.
    decoy.imports.host.set_cursor_image(h, 4, 4, 1, 2, 0);
    check('unrelated Memory cache miss', decoy.canvas.style.cursor, 'crosshair');
    decoy.api('SetCursor', h); check('independent process pixels', decoy.trace.some(x => x.pixels), true);
  } finally {
    decoy.cleanup(); for (const release of decoy.wine._importMemoryReleases || []) release();
    decoy.wine.stop({ releaseNow: true });
    assert.equal(decoy.wine._processObject.exited, true, 'real Stop retires independent process');
    decoy.wine.instance = null; decoy.wine.memory = null; decoy.wine.renderer = null;
  }
}
(async () => {
  const bytes = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  await main(new WebAssembly.Module(bytes)); console.log(JSON.stringify({ passed, failed }));
  assert.equal(failed, 0, 'SetCursor whole supported batch');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
