'use strict';

// A bitmap WGL drawable borrows a DIB. It must never become a DirectDraw
// fallback frame over the window that the application composed using GDI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const fixture = require('./helpers/gl-bitmap-fallback-fixture.cjs');

async function main() {
  const bytes = process.env.GL_BITMAP_MODULE
    ? fs.readFileSync(process.env.GL_BITMAP_MODULE) : compileSrcWasm();
  const h = await bootRenderHarness({ fonts: 'none', width: 800, height: 600,
    prebuiltModule: new WebAssembly.Module(bytes) });
  const e = h.exports, f = fixture();
  new Uint8Array(h.memory.buffer).set(f.bytes, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(f.bytes.length)));
  assert.equal(e.get_current_thread_id(), 1);
  e.set_api_log(0);
  for (let batch = 0; batch < 100 && !e.guest_read32(f.data.done); batch++) {
    e.clear_yield();
    e.run(10000);
  }
  assert.equal(e.guest_read32(f.data.done), 1, 'bounded public PE completed');
  assert.equal(e.guest_read32(f.data.bind0), 1);
  assert.equal(e.guest_read32(f.data.error0), 0);
  const points = [[100, 500], [200, 450], [400, 500], [50, 300]];
  for (let dib = 0; dib < 3; dib++) {
    const bits = e.guest_read32(f.data['bits' + dib]);
    for (const [x, y] of points)
      assert.equal(e.guest_read32(bits + y * 1600 + x * 2) & 65535, 0x03e0,
        'literal green survives GL array draw and three StretchBlt copies');
  }
  const hwnd = e.guest_read32(f.data.hwnd), view = new DataView(h.memory.buffer);
  const record = e.test_gdi_window_surface_record(hwnd);
  const bits = view.getUint32(record + 16, true), stride = view.getUint32(record + 20, true);
  assert.equal(view.getUint32(record + 24, true), 32);
  for (const [x, y] of points)
    assert.equal(view.getUint32(bits + y * stride + x * 4, true) & 0xffffff, 0x00ff00);
  assert.equal(view.getUint32(bits + 50 * stride + 600 * 4, true) & 0xffffff, 0x0000ff,
    'GDI-only blue cell is present outside the owned triangle');
  // Exercise the same selector the normal browser invokes after dirty slices.
  const fallback = h.gdi.presentBestDxOffscreen(true);
  h.renderer.repaint();
  const ctx = h.canvas.getContext('2d');
  const actual = [...points, [600, 50]].map(([x, y]) =>
    Array.from(ctx.getImageData(x, y, 1, 1).data));
  console.log(JSON.stringify({ fallback, actual }));
  assert.deepEqual(actual, [...points.map(() => [0, 255, 0, 255]), [0, 0, 255, 255]],
    'normal composition retains RGB555 green and GDI-only blue, without a private overlay');
  assert.equal(fallback, 0, 'borrowed raster descriptors are not display candidates');
  console.log('PASS public bitmap GL array -> StretchBlt cache -> GDI -> fallback composition');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
