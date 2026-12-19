'use strict';

// Literal authored colors, no game assets or saved runtime observations.
// Microsoft: Get/SetSystemPaletteUse concern the physical device palette;
// changing the DC or restoring its saved attributes must not change that use.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');

(async () => {
  const h = await bootRenderHarness({ fonts: 'none', width: 80, height: 64 });
  const e = h.exports, failures = [];
  const pe = makeFixture();
  new Uint8Array(h.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.set_api_log(0);
  let checks = 0;
  const check = (name, actual, expected) => {
    checks++;
    try { assert.deepEqual(actual, expected); }
    catch { failures.push({ name, actual, expected }); }
  };
  const put = data => {
    const p = e.guest_alloc(data.length);
    assert(p);
    data.forEach((v, i) => e.guest_write8(p + i, v));
    return p;
  };
  // GetSystemPaletteEntries has no generated test adapter. Exercise its real
  // public thunk using the existing synthetic PE, including stdcall cleanup.
  const pc = put(Buffer.alloc(128)), stack = put(Buffer.alloc(4096)) + 2048;
  const call = (entry, args) => {
    const body = [], word = value => {
      const b = Buffer.alloc(4); b.writeUInt32LE(value >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
    assert(body.length <= 128);
    body.forEach((v, i) => e.guest_write8(pc + i, v));
    e.guest_write32(stack, 0); e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
    for (let n = 0; n < 64 && e.get_eip(); n++) {
      e.run(64); assert.equal(e.get_yield_reason(), 0, 'synchronous public palette API');
    }
    assert.equal(e.get_eip(), 0, 'finite authored x86 return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'public stdcall cleanup');
    return e.get_eax() >>> 0;
  };
  const text = s => put(Buffer.from(s + '\0'));
  const gdi = call(e.guest_read32(iat('LoadLibraryA')), [text('gdi32.dll')]);
  assert(gdi);
  const getSystemEntries = call(e.guest_read32(iat('GetProcAddress')), [gdi, text('GetSystemPaletteEntries')]);
  assert(getSystemEntries);
  const rgb = i => i === 0 ? [0, 0, 0] : i === 255 ? [255, 255, 255]
    : [(i * 37 + 3) & 255, (i * 13 + 71) & 255, i];
  const logical = (colors, flags) => {
    const b = Buffer.alloc(4 + colors.length * 4);
    b.writeUInt16LE(0x300); b.writeUInt16LE(colors.length, 2);
    colors.forEach((c, i) => b.set([...c, flags(i)], 4 + i * 4));
    const pal = e.test_call_CreatePalette(put(b));
    assert(pal);
    return pal;
  };
  const physical = dc => {
    const out = put(Buffer.alloc(1024, 0xa5));
    assert.equal(call(getSystemEntries, [dc, 0, 256, out]), 256);
    return Array.from({ length: 256 }, (_, i) =>
      [0, 1, 2].map(k => e.guest_read8(out + i * 4 + k)));
  };
  const staticColors = [
    [0,0,0], [128,0,0], [0,128,0], [128,128,0], [0,0,128],
    [128,0,128], [0,128,128], [192,192,192], [192,220,192], [166,202,240],
    [255,251,240], [160,160,164], [128,128,128], [255,0,0], [0,255,0],
    [255,255,0], [0,0,255], [255,0,255], [0,255,255], [255,255,255],
  ];
  const staticSlots = [...Array(10).keys(), ...Array.from({ length: 10 }, (_, i) => 246 + i)];
  const reserved = (name, dc) => {
    const p = physical(dc);
    check(name, staticSlots.map(i => p[i]), staticColors);
  };
  let a = e.test_call_GetDC(0);
  assert(a);
  check('truecolor has no physical palette usage', e.test_call_GetSystemPaletteUse(a), 0);
  check('truecolor rejects palette usage changes', e.test_call_SetSystemPaletteUse(a, 2), 0);
  e.test_call_SetSystemPaletteUse(a, 1); // contain baseline's invalid truecolor mutation
  e.set_desktop_color_depth(8);
  const c = e.test_call_GetDC(0);
  assert(c && a !== c);
  const hwnd = 0x10003, style = 0x10000000;
  h.renderer.createWindow(hwnd, style, 0, 0, 40, 32, 'Device palette control', 0, h.instance, h.memory);
  e.wnd_table_set(hwnd, 0); e.ctrl_set_geom(hwnd, 0, 0, 40, 32);
  e.wnd_set_style_export(hwnd, style);
  h.renderer.getWindowCanvas(hwnd);
  e.test_gdi_client_rect_set(hwnd, 4, 6, 38, 30);
  const b = e.test_call_GetDC(hwnd);
  assert(b && b !== a && b !== c);
  const usage = () => [a, b, c].map(dc => e.test_call_GetSystemPaletteUse(dc));
  check('fresh display DCs share STATIC', usage(), [1, 1, 1]);
  reserved('initial literal static colors', c);
  assert.equal(e.test_call_SaveDC(a), 1);
  check('set on A returns previous device use', e.test_call_SetSystemPaletteUse(a, 2), 1);
  check('B and C see A changing device use', usage(), [2, 2, 2]);
  assert.equal(e.test_call_RestoreDC(a, -1), 1);
  check('RestoreDC cannot restore physical device use', usage(), [2, 2, 2]);
  // Repeat after RestoreDC so the baseline's incorrect per-DC save does not
  // prevent the independently checked cross-DC realization failure below.
  e.test_call_SetSystemPaletteUse(a, 2);
  const colors = Array.from({ length: 256 }, (_, i) => rgb(i));
  const pal = logical(colors, i => i === 0 || i === 255 ? 0 : 4); // PC_NOCOLLAPSE
  assert.equal(e.test_call_SelectPalette(b, pal, 0), 0x3001f);
  check('realize through B can program all 254 nonstatic colors', e.test_call_RealizePalette(b), 254);
  const p = physical(c), keys = new Set(p.slice(1, 255).map(v => v.join(',')));
  check('C sees every literal nonstatic color', colors.slice(1, 255).every(v => keys.has(v.join(','))), true);
  check('NOSTATIC preserves black and white', [p[0], p[255]], [[0,0,0], [255,255,255]]);
  check('unchanged realization has no new changes', e.test_call_RealizePalette(b), 0);

  const source = e.test_call_CreateCompatibleDC(0);
  assert(source);
  const targetRecord = e.test_gdi_window_surface_record(hwnd);
  assert(targetRecord);
  const dv = new DataView(h.memory.buffer);
  assert.equal(dv.getUint32(targetRecord + 24, true), 8, 'actual indexed window backing');
  assert.equal(dv.getUint32(targetRecord + 20, true), 40, 'one byte per indexed pixel');
  // Positive and negative DIB heights, 17 pixels with DWORD stride20 and
  // poisoned padding. Capture every layer without an await or another draw.
  for (const topDown of [true, false]) {
    const bmi = Buffer.alloc(1064);
    bmi.writeUInt32LE(40); bmi.writeInt32LE(17, 4); bmi.writeInt32LE(topDown ? -16 : 16, 8);
    bmi.writeUInt16LE(1, 12); bmi.writeUInt16LE(8, 14); bmi.writeUInt32LE(256, 32);
    colors.forEach(([r,g,blue], i) => bmi.set([blue,g,r,0], 40 + i * 4));
    const out = put(Buffer.alloc(4));
    const bitmap = e.test_call_CreateDIBSection(source, put(bmi), 0, out, 0, 0);
    assert(bitmap);
    const old = e.test_call_SelectObject(source, bitmap), bits = e.guest_read32(out) >>> 0;
    const input = Buffer.alloc(320, 0xad);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 17; x++)
      input[(topDown ? y : 15 - y) * 20 + x] = (y * 17 + x) & 255;
    input.forEach((v, i) => e.guest_write8(bits + i, v));
    assert.equal(e.test_call_BitBlt(b, 1, 2, 17, 16, source, 0, 0, 0xcc0020), 1);
    const bytes = new Uint8Array(h.memory.buffer);
    const target = bytes.slice(dv.getUint32(targetRecord + 16, true),
      dv.getUint32(targetRecord + 16, true) + 40 * 32);
    const sourceCopy = Array.from({ length: 320 }, (_, i) => e.guest_read8(bits + i));
    const palette = physical(c);
    const origin = [e.get_client_rect_l(hwnd), e.get_client_rect_t(hwnd)];
    const canvas = h.renderer.windows[hwnd]._backCanvas;
    assert(canvas);
    const renderer = canvas.getContext('2d').getImageData(5, 8, 17, 16).data;
    check('synchronous client offset', origin, [4, 6]);
    check('source indices and padding preserved', sourceCopy, [...input]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 17; x++) {
      const expected = colors[(y * 17 + x) & 255];
      const index = target[(8 + y) * 40 + 5 + x];
      check(`physical RGB ${topDown}/${x}/${y}`, palette[index], expected);
      check(`renderer RGB ${topDown}/${x}/${y}`, [...renderer.slice((y * 17 + x) * 4, (y * 17 + x) * 4 + 4)], [...expected, 255]);
    }
    assert.equal(e.test_call_SelectObject(source, old), bitmap);
    assert.equal(e.test_call_DeleteObject(bitmap), 1);
  }

  const beforeInvalid = physical(c);
  for (const use of [0, 4, 0xffffffff]) check('invalid use fails', e.test_call_SetSystemPaletteUse(a, use), 0);
  for (const invalid of [0, 0x12345678]) {
    check('invalid DC query fails', e.test_call_GetSystemPaletteUse(invalid), 0);
    check('invalid DC setter fails', e.test_call_SetSystemPaletteUse(invalid, 1), 0);
    check('invalid DC realization fails', e.test_call_RealizePalette(invalid) >>> 0, 0xffffffff);
  }
  check('invalid calls preserve the physical table', physical(c), beforeInvalid);
  assert.equal(e.test_call_ReleaseDC(0, a), 1);
  check('released DC fails', e.test_call_GetSystemPaletteUse(a), 0);
  a = e.test_call_GetDC(0);
  assert(a);
  check('new DC inherits device usage', e.test_call_GetSystemPaletteUse(a), 2);
  check('STATIC set through C returns previous device use', e.test_call_SetSystemPaletteUse(c, 1), 2);
  check('STATIC visible across all live DCs', usage(), [1, 1, 1]);
  reserved('STATIC restores all twenty literal colors', c);
  e.test_call_RealizePalette(b);
  reserved('old logical owner cannot overwrite restored static slots', c);
  check('NOSTATIC256 returns previous usage', e.test_call_SetSystemPaletteUse(c, 3), 1);
  check('NOSTATIC256 is device-wide', usage(), [3, 3, 3]);
  const allColors = Array.from({ length: 256 }, (_, i) => [(i * 37 + 19) & 255, (i * 13 + 71) & 255, i]);
  const all = logical(allColors, () => 5); // PC_RESERVED | PC_NOCOLLAPSE
  assert.equal(e.test_call_SelectPalette(b, all, 0), pal);
  check('NOSTATIC256 realizes all 256 literal entries', e.test_call_RealizePalette(b), 256);
  const allKeys = new Set(physical(c).map(v => v.join(',')));
  check('NOSTATIC256 has no reserved slots', allColors.every(v => allKeys.has(v.join(','))), true);
  check('return to NOSTATIC', e.test_call_SetSystemPaletteUse(a, 2), 3);
  const restored = physical(c);
  check('NOSTATIC restores black and white', [restored[0], restored[255]], [[0,0,0], [255,255,255]]);
  const animated = put(Buffer.from(allColors.flatMap(([r,g,blue]) => [r ^ 255,g ^ 255,blue ^ 255,1])));
  assert.equal(e.test_call_AnimatePalette(all, 0, 256, animated), 1);
  const afterAnimate = physical(c);
  check('old animated owner cannot change newly static black or white',
    [afterAnimate[0], afterAnimate[255]], [[0,0,0], [255,255,255]]);
  check('nonstatic reserved entries still animate',
    afterAnimate.slice(1, 255), restored.slice(1, 255).map(color => color.map(channel => channel ^ 255)));
  e.test_call_RealizePalette(b);
  const after = physical(c);
  check('realization cannot overwrite black or white', [after[0], after[255]], [[0,0,0], [255,255,255]]);
  e.test_call_SetSystemPaletteUse(b, 1);
  e.test_call_RealizePalette(b);
  reserved('restore STATIC after NOSTATIC256', c);
  assert.equal(e.test_call_AnimatePalette(all, 0, 256, animated), 1);
  reserved('AnimatePalette cannot reclaim any restored STATIC slot', c);
  e.set_desktop_color_depth(32);
  check('truecolor query rejects retained indexed palette use', usage(), [0, 0, 0]);
  check('truecolor set cannot mutate retained device usage', e.test_call_SetSystemPaletteUse(a, 3), 0);
  e.set_desktop_color_depth(8);
  check('indexed use survives rejected truecolor call', usage(), [1, 1, 1]);
  assert.equal(e.test_call_DeleteDC(source), 1);
  assert.equal(e.test_call_ReleaseDC(0, a), 1);
  assert.equal(e.test_call_ReleaseDC(0, c), 1);
  assert.equal(e.test_call_ReleaseDC(hwnd, b), 1);
  assert.equal(e.test_call_DeleteObject(pal), 1);
  assert.equal(e.test_call_DeleteObject(all), 1);
  console.log(JSON.stringify({ checks, failures: failures.length, firstFailures: failures.slice(0, 12) }));
  assert.equal(failures.length, 0, 'physical palette usage and indexed-window literal colors');
})().catch(error => { console.error(error); process.exitCode = 1; });
