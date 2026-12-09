'use strict';
// Authored Win32 custom windows. Run real guest wndprocs through public API
// thunks; a host z-order call alone cannot satisfy the pixel or traversal oracle.
const { checkLoadPeEntry } = require('../../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('../render-helper');
const { makeFixture, iat } = require('../../tools/kernel32-native-fixture');

module.exports = async function checkBringWindowPaint() {
  const { exports: e, memory, renderer, canvas } = await bootRenderHarness({ fonts: 'none' });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  const allocations = [], windows = [], bitmaps = [], dcs = [], brushes = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  const raw = bytes => { const p = alloc(bytes.length); new Uint8Array(memory.buffer, e.guest_to_wasm(p), bytes.length).set(bytes); return p; };
  const str = s => raw(Buffer.from(s + '\0'));
  const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
  const stack = alloc(16384) + 12288;
  function call(entry, args) {
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let n = 0; n < 128 && e.get_eip(); n++) e.run(4096);
    assert.equal(e.get_eip(), 0, 'finite public stdcall return');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4);
    assert.equal(e.get_sync_msg_depth(), 0);
    return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), [str('user32.dll')]);
  const gdi = call(rd(iat('GetModuleHandleA')), [str('gdi32.dll')]);
  const entries = {};
  for (const [dll, names] of [[user, ['RegisterClassA', 'CreateWindowExA', 'DefWindowProcA', 'BeginPaint', 'EndPaint', 'FillRect', 'ShowWindow', 'UpdateWindow', 'InvalidateRect', 'BringWindowToTop', 'SetWindowPos', 'GetTopWindow', 'GetWindow', 'DestroyWindow']], [gdi, ['CreateCompatibleDC', 'CreateCompatibleBitmap', 'SelectObject', 'CreateSolidBrush', 'BitBlt', 'DeleteObject', 'DeleteDC']]]) {
    for (const name of names) { entries[name] = call(rd(iat('GetProcAddress')), [dll, str(name)]); assert(entries[name], name); }
  }
  const api = (name, ...args) => call(entries[name], args);
  function window(name, color, style, parent, x, y, w, h) {
    const ps = alloc(64), count = alloc(4), rect = alloc(16);
    wr(count, 0); [0, 0, w, h].forEach((v, i) => wr(rect + i * 4, v));
    const dc = api('CreateCompatibleDC', 0), bitmap = api('CreateCompatibleBitmap', 0, w, h);
    assert(dc && bitmap); const oldBitmap = api('SelectObject', dc, bitmap);
    dcs.push({ dc, oldBitmap }); bitmaps.push(bitmap);
    const brush = api('CreateSolidBrush', color); assert(brush); brushes.push(brush);
    assert(api('FillRect', dc, rect, brush));
    const invoke = n => [0xb8, ...u32(entries[n]), 0xff, 0xd0];
    const push = n => [0x68, ...u32(n)];
    const paint = [0xff, 0x05, ...u32(count), ...push(ps), 0xff, 0x74, 0x24, 8, ...invoke('BeginPaint'),
      ...[0x00cc0020, 0, 0, dc, h, w, 0, 0].flatMap(push), 0x50, ...invoke('BitBlt'),
      ...push(ps), 0xff, 0x74, 0x24, 8, ...invoke('EndPaint'), 0x31, 0xc0, 0xc2, 16, 0];
    assert(paint.length < 128);
    const def = [...Array.from({ length: 4 }, () => [0xff, 0x74, 0x24, 16]).flat(), ...invoke('DefWindowProcA'), 0xc2, 16, 0];
    const proc = raw([0x83, 0x7c, 0x24, 8, 15, 0x75, paint.length, ...paint, ...def]);
    const cls = str(name), wc = alloc(40);
    for (let i = 0; i < 40; i += 4) wr(wc + i, 0);
    wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, cls);
    assert(api('RegisterClassA', wc));
    const hwnd = api('CreateWindowExA', 0, cls, cls, style, x, y, w, h, parent, 0, 0x400000, 0);
    assert(hwnd); const item = { hwnd, count }; windows.push(item); return item;
  }
  const pixel = () => { renderer.repaint(); return Array.from(canvas.getContext('2d').getImageData(80, 90, 1, 1).data).slice(0, 3); };
  const paint = item => { api('InvalidateRect', item.hwnd, 0, 0); api('UpdateWindow', item.hwnd); };
  const observations = [];
  try {
    const main = window('bring-paint-main', 0xff, 0x90000000, 0, 40, 40, 240, 180);
    paint(main);
    const first = window('bring-paint-first', 0xff0000, 0x54000000, main.hwnd, 10, 20, 120, 100);
    paint(first);
    const later = window('bring-paint-later', 0xff00, 0x44000000, main.hwnd, 10, 20, 120, 100);
    api('UpdateWindow', later.hwnd);
    assert.equal(rd(later.count), 0, 'hidden negative control sends no WM_PAINT');
    assert.deepEqual(pixel(), [0, 0, 255]);
    api('ShowWindow', later.hwnd, 5);
    // Explicitly establish BOTTOM: ShowWindow's visibility policy is not the
    // oracle for either the initial order or BringWindowToTop's contract.
    assert(api('SetWindowPos', later.hwnd, 1, 0, 0, 0, 0, 0x13));
    paint(later);
    assert(rd(later.count) > 0, 'a successful guest paint can still be fully clipped');
    assert.equal(api('GetTopWindow', main.hwnd), first.hwnd);
    assert.deepEqual(pixel(), [0, 0, 255], 'BOTTOM negative control preserves the first sibling');
    assert(api('BringWindowToTop', later.hwnd));
    paint(later);
    const raised = { top: api('GetTopWindow', main.hwnd), next: api('GetWindow', later.hwnd, 2), pixel: pixel(), painted: rd(later.count), nativeAbove: e.wnd_z_is_above_sibling(first.hwnd, later.hwnd) };
    observations.push(raised);
    // Record the independent SetWindowPos control even on a failing baseline.
    assert(api('SetWindowPos', later.hwnd, 0, 0, 0, 0, 0, 0x13)); paint(later);
    assert.deepEqual(pixel(), [0, 255, 0], 'SetWindowPos TOP is the positive pixel control');
    assert.equal(raised.top, later.hwnd, 'BringWindowToTop must update native sibling traversal');
    assert.equal(raised.next, first.hwnd);
    assert.equal(raised.nativeAbove, 1, 'GDI visible-region order agrees with the requested raise');
    assert.deepEqual(raised.pixel, [0, 255, 0], 'the raised custom child BitBlt reaches the composite');
    // A lower sibling's later WM_PAINT must respect the same native order.
    paint(first); assert.deepEqual(pixel(), [0, 255, 0]);
    const before = rd(later.count); api('UpdateWindow', later.hwnd);
    assert.equal(rd(later.count), before, 'clean UpdateWindow does not invent paint');
    return observations;
  } finally {
    for (const w of windows.reverse()) assert(api('DestroyWindow', w.hwnd));
    for (const { dc, oldBitmap } of dcs) { api('SelectObject', dc, oldBitmap); assert(api('DeleteDC', dc)); }
    for (const obj of [...bitmaps, ...brushes]) assert(api('DeleteObject', obj));
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log(JSON.stringify({ bringWindowPaint: observations, cleanup: true }));
  }
};
