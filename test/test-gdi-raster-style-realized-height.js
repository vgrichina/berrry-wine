#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const RegionMap = require('../lib/region-map.generated');

async function run({ prebuiltModule = null } = {}) {
  const { exports: wat, memory } = await bootRenderHarness({ prebuiltModule });
  const bytes = new Uint8Array(memory.buffer), view = new DataView(memory.buffer);
  const wa = guest => RegionMap.g2w(guest, wat.get_image_base() >>> 0);
  const alloc = size => {
    const p = wat.guest_alloc(size) >>> 0;
    assert(p); bytes.fill(0, wa(p), wa(p) + size); return p;
  };
  const wide = text => {
    const p = alloc((text.length + 1) * 2);
    for (let i = 0; i < text.length; i++) wat.guest_write16(p + 2 * i, text.charCodeAt(i));
    return p;
  };
  const font = (face, height, weight = 400, italic = 0) =>
    wat.test_call_CreateFontW(height, 0, 0, 0, weight, italic, 0, 0,
      0, 0, 0, 0, 0x22, wide(face)) >>> 0;
  const hdc = wat.test_call_CreateCompatibleDC(0) >>> 0;
  assert(hdc);
  const tm = alloc(64), lf = alloc(92), size = alloc(8), text = alloc(9);
  bytes.set(Buffer.from('Jan 1900\0'), wa(text));
  const height = () => {
    assert.equal(wat.test_call_GetTextMetricsA(hdc, tm), 1);
    return wat.guest_read32(tm) | 0;
  };
  const rows = [];
  const cases = [
    ['Helv', 700, 0], ['MS Sans Serif', 700, 0],
    ['MS Sans Serif', 400, 1], ['MS Sans Serif', 700, 1],
    ['Courier', 700, 0], ['System', 400, 0],
  ];
  for (const [face, weight, italic] of cases) {
    const handle = font(face, 2, weight, italic);
    assert(handle);
    const bound = wat.test_gdi_bitmap_font_bound(handle) >>> 0;
    assert(bound, `${face} must bind to its installed raster family`);
    assert.equal(view.getUint32(bound, true), 1);
    const cell = view.getUint32(bound + 20, true);
    assert(cell > 2, 'the installed strike supplies the cell minimum');
    wat.test_call_SelectObject(hdc, handle);
    const realized = height();
    assert.equal(realized, cell, `${face} ${weight}/${italic}: retain installed cell`);
    const selected = wat.test_gdi_bitmap_font_selected(hdc) >>> 0;
    assert(selected);
    if (face === 'Helv') {
      assert.equal(view.getUint32(selected, true), 2,
        'the bold outline fallback is exercised with scalable fonts mounted');
      const cellRequest = font(face, cell, weight, italic);
      wat.test_call_SelectObject(hdc, cellRequest);
      assert.equal(wat.test_gdi_bitmap_font_selected(hdc) >>> 0, selected,
        'below-minimum and full-cell requests use the same hinted outline strike');
      wat.test_call_SelectObject(hdc, handle);
    }
    assert.equal(wat.test_call_GetObjectW(handle, 92, lf), 92);
    assert.equal(wat.guest_read32(lf), 2, 'GetObject preserves requested height');
    assert.equal(wat.guest_read32(lf + 16), weight);
    assert.equal(bytes[wa(lf) + 20], italic);
    assert.equal(wat.test_call_GetTextExtentExPointA(hdc, text, 8, 0x7fffffff, 0, 0, size), 1);
    assert.equal(wat.guest_read32(size + 4), realized, 'extent and metrics agree');
    assert(wat.guest_read32(size) > 8, 'date string has usable advances');
    // Realization occurs before device mapping. A small preview still shrinks.
    wat.test_call_SetMapMode(hdc, 8);
    wat.test_gdi_dc_set_field(hdc, 52, 4, 1);
    wat.test_gdi_dc_set_field(hdc, 68, 1, 1);
    const mapped = height();
    assert(mapped > 0 && mapped < cell, `${face} device mapping remains effective`);
    assert(mapped <= Math.ceil(cell / 4));
    wat.test_call_SetMapMode(hdc, 1);
    wat.test_gdi_dc_set_field(hdc, 52, 1, 1);
    wat.test_gdi_dc_set_field(hdc, 68, 1, 1);
    rows.push({ face, weight, italic, requested: 2, cell, realized, mapped });
  }
  assert(new Set(rows.map(x => x.cell)).size > 1, 'minimum comes from each family, not a global value');
  for (const face of ['Arial', 'Times New Roman']) {
    const handle = font(face, 2, 700);
    assert(handle);
    assert.equal(wat.test_gdi_bitmap_font_bound(handle), 0,
      `${face} has no installed raster-family minimum`);
    wat.test_call_SelectObject(hdc, handle);
    assert.equal(height(), 2, `${face}: a tiny scalable request stays valid`);
    assert.equal(wat.test_call_GetObjectW(handle, 92, lf), 92);
    assert.equal(wat.guest_read32(lf), 2);
  }
  const missing = font('No Such Installed Raster Family', 2, 700);
  assert.equal(wat.test_gdi_bitmap_font_bound(missing), 0);
  wat.test_call_SelectObject(hdc, missing);
  const missingHeight = height();
  assert(missingHeight > 0, 'missing family retains a usable mapper fallback');
  assert.equal(wat.test_call_GetObjectW(missing, 92, lf), 92);
  assert.equal(wat.guest_read32(lf), 2);
  assert.equal(Buffer.from(bytes.subarray(wa(lf + 28), wa(lf + 92)))
    .toString('utf16le').split('\0')[0], 'No Such Installed Raster Family');
  wat.test_call_SelectObject(hdc, font('Arial', 2));
  wat.test_call_SelectObject(hdc, missing);
  assert.equal(height(), missingHeight, 'missing-family realization is stable after reselect');
  console.log('PASS raster style realization: ' + JSON.stringify({ rows, tinyScalableCases: 2, missingHeight }));
}

module.exports = { run };
if (require.main === module) run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
