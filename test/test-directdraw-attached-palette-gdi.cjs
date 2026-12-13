'use strict';

// Authored indexed graphics, not game media or a screenshot oracle. These
// asymmetric PALETTEENTRY RGBs and literal indices define the expected colors.
// Run against an explicitly supplied canonical module for reversion controls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');

async function workerCheck() {
  const { memory, module, init, slot, code, stack, result, bits, length } = workerData;
  const h = await bootRenderHarness({ fonts: 'none', memory, prebuiltModule: module });
  const e = h.exports;
  e.init_thread(slot, ...init); e.set_api_log(0);
  e.set_esp(stack); e.clear_yield(); e.set_eip(code);
  for (let i = 0; i < 128 && e.get_eip(); i++) {
    e.run(1000); assert.equal(e.get_yield_reason(), 0);
  }
  assert.equal(e.get_eip(), 0); assert.equal(e.get_esp() >>> 0, stack + 4);
  parentPort.postMessage({ tid: e.guest_read32(result) >>> 0,
    returns: [e.guest_read32(result + 4), e.guest_read32(result + 8)],
    pixels: Buffer.from(Array.from({ length }, (_, i) => e.guest_read8(bits + i))).toString('hex') });
  parentPort.close();
}

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 12,
    prebuiltModule: new WebAssembly.Module(wasm) });
  const e = h.exports, pe = makeFixture();
  new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0); e.init_dx_com_thunks();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const zero = n => { const p = alloc(n); put(p, Buffer.alloc(n)); return p; };
  const str = s => { const b = Buffer.from(s + '\0'); const p = alloc(b.length); put(p, b); return p; };
  const stack = alloc(8192) + 4096;
  let calls = 0;
  function call(entry, args) {
    assert(entry, 'public callable entry');
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body); w(stack, 0);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 128 && e.get_eip(); i++) {
      e.run(1000);
      assert.equal(e.get_yield_reason(), 0, 'synchronous public graphics API');
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall stack cleanup');
    assert.equal(e.guest_span_cursor_bytes(), 0, 'caller spans released');
    calls++;
    return e.get_eax() >>> 0;
  }
  const load = name => { const p = call(r(iat('LoadLibraryA')), [str(name)]); assert(p, name); return p; };
  const dlls = { kernel32: load('kernel32.dll'), gdi32: load('gdi32.dll'), user32: load('user32.dll'), ddraw: load('ddraw.dll') }, entries = {};
  const api = (dll, name, ...args) => {
    const key = dll + name;
    if (!entries[key]) entries[key] = call(r(iat('GetProcAddress')), [dlls[dll], str(name)]);
    return call(entries[key], args);
  };
  const gdi = (name, ...a) => api('gdi32', name, ...a);
  const user = (name, ...a) => api('user32', name, ...a);
  const com = (obj, slot, ...args) => call(r(r(obj) + slot * 4), [obj, ...args]);
  const ok = hr => assert.equal(hr, 0, 'DD_OK');
  const mappedOutput = api('kernel32', 'VirtualAlloc', 0x30000000, 8192, 0x3000, 4); assert(mappedOutput);
  const outputBase = mappedOutput + 4086; // DWORD output crosses a guest page
  put(outputBase, Buffer.alloc(32, 0xc7));
  const out = outputBase + 8, iid7 = zero(16);
  [0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797].forEach((v, i) => w(iid7 + i * 4, v));
  ok(api('ddraw', 'DirectDrawCreateEx', 0, out, iid7, 0));
  const dd = r(out); ok(com(dd, 20, 0, 8)); // DDSCL_NORMAL, no display-mode change
  const observations = [], failures = [];
  const check = (name, actual, expected) => {
    try { assert.deepEqual(actual, expected); observations.push({ name, pass: true }); }
    catch { observations.push({ name, pass: false, actual, expected }); failures.push(name); }
    console.log(JSON.stringify(observations.at(-1)));
  };
  const A = [[17, 34, 203], [61, 177, 29], [219, 43, 91]];
  const B = [[231, 19, 57], [37, 83, 191], [107, 211, 13]];
  const U = [[197, 71, 23], A[1], A[2]];
  const indices = [[17, 18, 19, 18, 17], [19, 17, 18, 17, 19], [18, 19, 17, 19, 18]];
  function palette(colors) {
    const p = zero(1024);
    colors.forEach((rgb, i) => put(p + (17 + i) * 4, [...rgb, 0]));
    const before = read(p, 1024);
    ok(com(dd, 5, 4, p, out, 0));
    assert.deepEqual(read(p, 1024), before, 'CreatePalette input unchanged');
    return r(out);
  }
  function surface(bpp = 8, caps = 0x840) {
    const desc = zero(124);
    for (const [o, v] of [[0, 124], [4, 0x1007], [8, 3], [12, 5], [72, 32],
      [76, bpp === 8 ? 0x60 : 0x40], [84, bpp], [88, bpp === 16 ? 0xf800 : 0xff0000],
      [92, bpp === 16 ? 0x7e0 : 0xff00], [96, bpp === 16 ? 0x1f : 0xff], [104, caps]]) w(desc + o, v);
    const before = read(desc, 124);
    ok(com(dd, 6, desc, out, 0)); const obj = r(out);
    assert.deepEqual(read(desc, 124), before, 'CreateSurface descriptor unchanged');
    const lock = zero(124); w(lock, 124); ok(com(obj, 25, 0, lock, 1, 0));
    const bits = r(lock + 36), pitch = r(lock + 16);
    assert(bits); assert(pitch >= Math.ceil(5 * bpp / 8));
    put(bits, Buffer.alloc(pitch * 3, 0xd7));
    if (bpp === 8) indices.forEach((row, y) => put(bits + y * pitch, row));
    ok(com(obj, 32, 0));
    return { obj, bits, pitch, bpp, original: read(bits, pitch * 3) };
  }
  function getdc(s) { ok(com(s.obj, 17, out)); return r(out); }
  function releasedc(s, dc) { ok(com(s.obj, 26, dc)); }
  function dib(bpp, width, height, colors = []) {
    const info = zero(40 + (bpp === 8 ? 1024 : 0));
    w(info, 40); w(info + 4, width); w(info + 8, height); w(info + 12, 1 | (bpp << 16));
    colors.forEach((rgb, i) => put(info + 40 + (17 + i) * 4, [rgb[2], rgb[1], rgb[0], 0]));
    const bitmap = gdi('CreateDIBSection', 0, info, 0, out, 0, 0), bits = r(out);
    assert(bitmap); assert(bits);
    const dc = gdi('CreateCompatibleDC', 0), old = gdi('SelectObject', dc, bitmap);
    assert(dc); assert(old);
    const pitch = (Math.ceil(width * bpp / 32) * 4), n = pitch * Math.abs(height);
    return { bitmap, bits, dc, old, pitch, n, width, height, bpp };
  }
  const a = surface(), b = surface(), unbound = surface();
  assert(a.pitch > 5, 'source has padding');
  const pa = palette(A), pb = palette(B);
  ok(com(a.obj, 31, pa)); ok(com(b.obj, 31, pb));
  const ad = getdc(a), bd = getdc(b), ud = getdc(unbound);
  for (const [label, dc, rgb] of [['A', ad, A[0]], ['B', bd, B[0]]]) {
    const cache = h.gdi.surfacePresentations.get(dc); assert(cache, 'GetDC created actual upload cache');
    cache.flush();
    check('GetDC ' + label + ' canonical upload bytes',
      Array.from(cache.canvas.getContext('2d').getImageData(0, 0, 1, 1).data), [...rgb, 255]);
  }
  const dest = dib(32, 8, 6); // positive height deliberately bottom-up
  const reset = () => put(dest.bits, Buffer.alloc(dest.n, 0xa5));
  const rgba = rgb => [rgb[2], rgb[1], rgb[0], 0];
  function expected(colors, { dx = 1, dy = 1, dw = 3, dh = 2, sx = 1, sy = 1, sw = 3, sh = 2, clip = [0, 0, 8, 6] } = {}) {
    const bytes = Buffer.alloc(dest.n, 0xa5);
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const xx = dx + x, yy = dy + y;
      if (xx < clip[0] || yy < clip[1] || xx >= clip[2] || yy >= clip[3]) continue;
      const index = indices[sy + Math.floor(y * sh / dh)][sx + Math.floor(x * sw / dw)];
      Buffer.from(rgba(colors[index - 17])).copy(bytes, (5 - yy) * dest.pitch + xx * 4);
    }
    return bytes;
  }
  function blit(name, dc, colors) {
    reset(); assert.equal(gdi('BitBlt', dest.dc, 1, 1, 3, 2, dc, 1, 1, 0xcc0020), 1);
    check(name, read(dest.bits, dest.n).toString('hex'), expected(colors).toString('hex'));
  }
  blit('attached A BitBlt to bottom-up BGRA', ad, A);
  blit('independent B BitBlt to bottom-up BGRA', bd, B);
  reset(); assert.equal(gdi('IntersectClipRect', dest.dc, 2, 1, 6, 4) > 0, true);
  assert.equal(gdi('StretchBlt', dest.dc, 0, 0, 6, 4, ad, 1, 0, 3, 2, 0xcc0020), 1);
  check('attached A StretchBlt scaling rectangle and clip', read(dest.bits, dest.n).toString('hex'),
    expected(A, { dx: 0, dy: 0, dw: 6, dh: 4, sx: 1, sy: 0, sw: 3, sh: 2, clip: [2, 1, 6, 4] }).toString('hex'));
  assert.equal(gdi('SelectClipRgn', dest.dc, 0) > 0, true);
  const gray = [17, 18, 19].map(i => [i, i, i]);
  blit('unattached grayscale fallback', ud, gray);
  const displayBefore = e.get_dx_primary_pal_wa();
  check('offscreen attachment did not mutate display palette', displayBefore, 0);
  const entriesBefore = zero(1024), entriesAfter = zero(1024);
  ok(com(pa, 4, 0, 0, 256, entriesBefore));
  const paletteExpected = read(entriesBefore, 1024);
  const update = zero(4); put(update, [...U[0], 0]);
  ok(com(pa, 6, 0, 17, 1, update));
  ok(com(pa, 4, 0, 0, 256, entriesAfter));
  Buffer.from([...U[0], 0]).copy(paletteExpected, 68);
  check('SetEntries changes exactly its literal PALETTEENTRY', read(entriesAfter, 1024).toString('hex'), paletteExpected.toString('hex'));
  blit('live SetEntries on held DC', ad, U);
  blit('A SetEntries preserves independent B', bd, B);
  check('SetEntries does not install global display palette', e.get_dx_primary_pal_wa(), displayBefore);
  // Real Node Worker transport of a compiled production module and shared
  // memory, with actual init_thread slots 1..15 (public TIDs 2..16). The main
  // loader is public TID 1. No source patches, extra exports or palette mocks.
  const tidEntry = call(r(iat('GetProcAddress')), [dlls.kernel32, str('GetCurrentThreadId')]);
  check('loader public TID', call(tidEntry, []), 1);
  for (let slot = 1; slot < 16; slot++) {
    reset(); const result = zero(12), workerStack = alloc(8192) + 4096, body = [];
    const word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    const invoke = (entry, args, output) => {
      for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
      body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xa3); word(output);
    };
    invoke(tidEntry, [], result);
    // Alternate palettes in one DC result; each half has a distinct source.
    invoke(entries.gdi32BitBlt, [dest.dc, 1, 1, 3, 2, ad, 1, 1, 0xcc0020], result + 4);
    invoke(entries.gdi32BitBlt, [dest.dc, 4, 1, 3, 2, bd, 1, 1, 0xcc0020], result + 8);
    body.push(0xc3); const code = alloc(body.length); put(code, body); w(workerStack, 0);
    const worker = new Worker(__filename, { workerData: { module: h.module, memory: h.memory,
      init: [e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), 0],
      slot, code, stack: workerStack, result, bits: dest.bits, length: dest.n } });
    let reply, workerError;
    worker.on('message', value => { reply = value; }); worker.on('error', error => { workerError = error; });
    const exit = await new Promise(resolve => worker.once('exit', resolve));
    assert.ifError(workerError); assert.equal(exit, 0); assert(reply, 'actual Worker reply before exit');
    check('Worker public TID ' + (slot + 1), reply.tid, slot + 1);
    check('Worker two public blit returns ' + (slot + 1), reply.returns, [1, 1]);
    const want = expected(U), right = expected(B, { dx: 4 });
    for (let y = 1; y < 3; y++) right.copy(want, (5 - y) * dest.pitch + 16, (5 - y) * dest.pitch + 16, (5 - y) * dest.pitch + 28);
    check('Worker independent palette pixels ' + (slot + 1), reply.pixels, want.toString('hex'));
  }
  // The actual production guest-worker and GuestRpc broker also carry the
  // GetDC create arguments to the real host cache. No transport method or
  // palette resolver is replaced here. This CPU route needs no GPU endpoint.
  const { GuestThreadHost } = require('../lib/guest-thread-host');
  const remoteLogs = [], remote = new GuestThreadHost({ module: h.module, memory: h.memory,
    hostImports: h.host, sigs: require('../lib/host-import-sigs.generated.json').sigs,
    clockIntervalMs: 0, countCalls: true,
    workerUrl: require('node:path').resolve(__dirname, '../lib/guest-worker.js'),
    log: text => remoteLogs.push(text) });
  const transported = surface(), transportedPalette = palette(B), rpcOut = zero(4);
  ok(com(transported.obj, 31, transportedPalette));
  const rpcStack = alloc(8192) + 4096;
  let link, productionWorker;
  async function rpcCall(entry, args) {
    const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    const code = alloc(body.length); put(code, body); w(rpcStack, 0);
    await remote.callExport('set_esp', rpcStack); await remote.callExport('clear_yield'); await remote.callExport('set_eip', code);
    for (let n = 0; n < 128 && await remote.callExport('get_eip'); n++) {
      await remote.callExport('run', 1000); assert.equal(await remote.callExport('get_yield_reason'), 0);
    }
    assert.equal(await remote.callExport('get_eip'), 0);
    assert.equal((await remote.callExport('get_esp')) >>> 0, rpcStack + 4);
    return (await remote.callExport('get_eax')) >>> 0;
  }
  const rpcCom = (obj, slot, ...args) => rpcCall(r(r(obj) + slot * 4), [obj, ...args]);
  try {
    await remote.start(); link = remote.link; productionWorker = link.worker;
    assert(productionWorker instanceof Worker);
    await remote.callExport('init_thread', 15, e.get_image_base(), e.get_code_start(), e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), 0);
    await remote.callExport('set_api_log', 0);
    check('production Worker public TID', await rpcCall(tidEntry, []), 16);
    ok(await rpcCom(transported.obj, 17, rpcOut)); const dc = r(rpcOut);
    const cache = h.gdi.surfacePresentations.get(dc); assert(cache, 'production RPC GetDC created real host cache');
    cache.flush();
    check('production RPC GetDC attached palette upload', Array.from(cache.canvas.getContext('2d').getImageData(0, 0, 1, 1).data), [...B[0], 255]);
    reset(); assert.equal(await rpcCall(entries.gdi32BitBlt, [dest.dc, 1, 1, 3, 2, dc, 1, 1, 0xcc0020]), 1);
    check('production RPC Worker BitBlt palette', read(dest.bits, dest.n).toString('hex'), expected(B).toString('hex'));
    const changed = [[149, 11, 227], B[1], B[2]]; put(update, [...changed[0], 0]);
    ok(await rpcCom(transportedPalette, 6, 0, 17, 1, update));
    reset(); assert.equal(await rpcCall(entries.gdi32BitBlt, [dest.dc, 1, 1, 3, 2, dc, 1, 1, 0xcc0020]), 1);
    check('production Worker SetEntries visible to raster conversion', read(dest.bits, dest.n).toString('hex'), expected(changed).toString('hex'));
    ok(await rpcCom(transported.obj, 26, dc));
    ok(await rpcCom(transported.obj, 17, rpcOut));
    const rebound = h.gdi.surfacePresentations.get(r(rpcOut)); rebound.flush();
    check('production RPC reacquire uses updated palette', Array.from(rebound.canvas.getContext('2d').getImageData(0, 0, 1, 1).data), [...changed[0], 255]);
    ok(await rpcCom(transported.obj, 26, r(rpcOut)));
  } finally {
    await remote.stop();
    assert.equal(remote.link, null); assert.equal(productionWorker?.threadId, -1);
    assert(link?._retirementComplete); assert.equal(remote._startingLinks.size, 0);
    assert.equal(remote._retirementLinks?.size || 0, 0);
  }
  check('production Worker transport logs contain no failures', remoteLogs.filter(s => /error|unexpected|failed/i.test(s)), []);
  assert.equal(com(transported.obj, 2), 0); assert.equal(com(transportedPalette, 2), 0);
  // Surface QI views share the same attachment and DC lock.
  const iid4 = zero(16);
  [0x0b2b8630, 0x11d0ad35, 0x6000a68e, 0x5bea9797].forEach((v, i) => w(iid4 + i * 4, v));
  ok(com(a.obj, 0, iid4, out)); const view = r(out); assert(view);
  check('COM view cannot acquire a second DC', com(view, 17, out), 0x8876026c);
  releasedc({ obj: view }, ad);
  const ad2 = getdc(a); blit('reacquired DC keeps live updated attachment', ad2, U);
  // Caller Release must leave one attachment-owned reference.
  check('palette caller reference release', com(pa, 2), 1);
  ok(com(a.obj, 20, out)); check('GetPalette retains the same attached object', r(out), pa);
  check('fetched palette reference release', com(r(out), 2), 1);
  blit('attachment owns palette after caller Release', ad2, U);
  releasedc(a, ad2);
  ok(com(view, 31, pb));
  const ad3 = getdc(a); blit('replace through COM view', ad3, B); releasedc(a, ad3);
  ok(com(view, 31, 0));
  const ad4 = getdc(a); blit('detach and reacquire restores fallback', ad4, gray);
  releasedc(a, ad4);
  // Ordinary selected DIBs have RGBQUADs, not the DirectDraw PALETTEENTRY order.
  const src = dib(8, 5, -3, A), src2 = dib(8, 5, 3, B);
  indices.forEach((row, y) => { put(src.bits + y * src.pitch, row); put(src2.bits + (2 - y) * src2.pitch, row); });
  blit('ordinary top-down DIB color table', src.dc, A);
  blit('ordinary bottom-up DIB color table', src2.dc, B);
  assert.equal(gdi('SelectObject', src2.dc, src2.old), src2.bitmap);
  assert.equal(gdi('SelectObject', src.dc, src2.bitmap), src.bitmap);
  blit('selected bitmap changes source palette', src.dc, B);
  assert.equal(gdi('SelectObject', src.dc, src.bitmap), src2.bitmap);
  assert.equal(gdi('SelectObject', src2.dc, src2.bitmap), src2.old);
  blit('restored selected bitmap restores palette', src.dc, A);
  // Explicit logical palettes still resolve PALETTEINDEX on the DC, without
  // replacing a DIB's physical RGBQUAD table merely on SelectPalette.
  const log = zero(16); w(log, 0x00030300); put(log + 4, [203, 34, 17, 0, 29, 177, 61, 0, 91, 43, 219, 0]);
  const logical = gdi('CreatePalette', log); assert(logical);
  const oldPal = gdi('SelectPalette', dest.dc, logical, 0); assert(oldPal);
  check('explicit logical palette selected', gdi('GetCurrentObject', dest.dc, 5), logical);
  const sourcePal = gdi('SelectPalette', bd, logical, 1); assert(sourcePal);
  blit('SelectPalette alone preserves attached source color table', bd, B);
  assert.equal(gdi('SelectPalette', bd, sourcePal, 1), logical);
  assert.equal(gdi('SetPixel', dest.dc, 0, 0, 0x01000001), 0x003db11d);
  check('explicit PALETTEINDEX resolves selected DC palette', read(dest.bits + 5 * dest.pitch, 4).subarray(0, 3).toString('hex'), '3db11d');
  blit('selected destination palette does not replace source DIB colors', src.dc, A);
  check('RealizePalette truecolor result', gdi('RealizePalette', dest.dc), 3);
  blit('realization preserves attached source B', bd, B);
  gdi('SelectPalette', dest.dc, oldPal, 0); assert.equal(gdi('DeleteObject', logical), 1);
  // Ordinary window DC, with an offset client origin; read native RGB via GDI.
  const hwnd = user('CreateWindowExA', 0, str('STATIC'), str('literal palette'), 0x10000000,
    0, 0, 12, 10, 0, 0, 0, 0); assert(hwnd);
  const wd = user('GetDC', hwnd); assert(wd);
  assert.equal(gdi('BitBlt', wd, 2, 3, 3, 2, bd, 1, 1, 0xcc0020), 1);
  check('window BitBlt RGB', gdi('GetPixel', wd, 2, 3), 0x003913e7);
  assert.equal(gdi('StretchBlt', wd, 1, 1, 6, 4, bd, 1, 0, 3, 2, 0xcc0020), 1);
  check('window StretchBlt RGB', gdi('GetPixel', wd, 1, 1), 0x00bf5325);
  assert.equal(user('ReleaseDC', hwnd, wd), 1); assert.equal(user('DestroyWindow', hwnd), 1);
  // Byte-for-byte source indices and padded row guards survive every conversion.
  for (const s of [a, b, unbound]) check('index/pitch guards ' + s.obj, read(s.bits, s.pitch * 3).toString('hex'), s.original.toString('hex'));
  // Truecolor DirectDraw surfaces retain native RGB interpretation even with a
  // palette object attached. These are native-format literal byte fixtures.
  for (const [bpp, bytes, color] of [[16, [0x1f, 0xf8], [255, 0, 255]],
    [24, [151, 73, 29], [29, 73, 151]], [32, [211, 31, 89, 0], [89, 31, 211]]]) {
    const s = surface(bpp); put(s.bits, bytes); ok(com(s.obj, 31, pb));
    const dc = getdc(s);
    reset(); assert.equal(gdi('BitBlt', dest.dc, 0, 0, 1, 1, dc, 0, 0, 0xcc0020), 1);
    check(bpp + 'bpp native RGB unchanged', read(dest.bits + 5 * dest.pitch, 3).toString('hex'), Buffer.from(rgba(color).slice(0, 3)).toString('hex'));
    releasedc(s, dc); assert.equal(com(s.obj, 2), 0);
  }
  // Public display palette fallback remains available only to unattached DX.
  const primary = surface(8, 0x200), pd = palette(A); ok(com(primary.obj, 31, pd));
  const ad5 = getdc(a); blit('unattached surface uses display palette fallback', ad5, A);
  ok(com(a.obj, 31, pb));
  blit('attachment still works with a display palette', ad5, B);
  releasedc(a, ad5); releasedc(b, bd); releasedc(unbound, ud);
  ok(com(primary.obj, 31, 0)); assert.equal(com(primary.obj, 2), 0);
  assert.equal(com(pd, 2), 0);
  assert.equal(com(view, 2), 0); // Release reports the view's count, not total.
  const surviving = getdc(a); blit('original surface survives COM view Release', surviving, B);
  releasedc(a, surviving); assert.equal(com(a.obj, 2), 0);
  assert.equal(com(b.obj, 2), 0); assert.equal(com(unbound.obj, 2), 0);
  check('all surface attachment references retired', com(pb, 2), 0);
  for (const d of [src, src2, dest]) {
    assert.equal(gdi('SelectObject', d.dc, d.old), d.bitmap);
    assert.equal(gdi('DeleteDC', d.dc), 1); assert.equal(gdi('DeleteObject', d.bitmap), 1);
  }
  assert.equal(com(dd, 2), 0);
  check('mapped caller output prefix untouched', read(outputBase, 8).toString('hex'), 'c7'.repeat(8));
  check('mapped caller output suffix untouched', read(outputBase + 12, 20).toString('hex'), 'c7'.repeat(20));
  assert.equal(api('kernel32', 'VirtualFree', mappedOutput, 0, 0x8000), 1);
  console.log(JSON.stringify({ calls, observations, failures, scope: 'authored public graphics APIs; no original game or native Windows parity claim' }, null, 2));
  assert.deepEqual(failures, [], 'attached palette conversion assertions');
}
(isMainThread ? main() : workerCheck()).catch(error => { console.error(error.stack || error); process.exitCode = 1; });
