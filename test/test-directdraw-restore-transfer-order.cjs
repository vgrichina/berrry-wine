'use strict';
// Restoring a derived, unused shared-GDI cache must not age the window's
// actual DirectDraw upload. Exercise the real imports, restore and compositor.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Win98Renderer } = require('../lib/renderer.js');
const { createCanvas } = require('../lib/raster-canvas.js');
const { createHostImports } = require('../lib/host-imports.js');
const { registerHostParts } = require('../lib/snapshot/host-parts.js');
const { createSnapshotRegistry } = require('../lib/snapshot/registry.js');
const D = require('../tools/perf-original-directdraw-adapter.cjs');
const F = require('../lib/snapshot/format.js');
const { BASE } = require('../lib/region-map.generated.js');

async function exercise(uploadShared) {
  const hwnd = 9, slot = 3, id = 0x200000 + slot, sharedId = 0x610009;
  const memory = { buffer: new ArrayBuffer(BASE.DX_OBJECTS + 16384 * 32) };
  const renderer = new Win98Renderer(createCanvas(8, 8));
  const ex = { get_present_frame_ends: () => 0, get_main_hwnd: () => hwnd,
    get_dx_exclusive_hwnd: () => hwnd };
  renderer.wasm = { exports: ex }; renderer.wasmMemory = memory;
  renderer.windows[hwnd] = { hwnd, x: 0, y: 0, w: 8, h: 8,
    visible: true, isChild: false, style: 0, zOrder: 1,
    wasm: renderer.wasm, wasmMemory: memory };
  const ctx = { getMemory: () => memory.buffer, exports: ex, renderer, sharedGdi: {} };
  const base = createHostImports(ctx), registry = createSnapshotRegistry();
  registerHostParts({ registry, ctx, ...base, renderer });
  // An unrelated saved input queue must survive, including a held button.
  registry.state('unrelated-input', { buttons: 1, queue: [{ x: 682, y: 86 }] });
  const { host, gdi } = base, bits = 0x20000;
  const dv = new DataView(memory.buffer), entry = BASE.DX_OBJECTS + slot * 32;
  dv.setUint32(entry, 2, true);
  dv.setUint16(entry + 12, 8, true); dv.setUint16(entry + 14, 8, true);
  dv.setUint16(entry + 16, 32, true); dv.setUint16(entry + 18, 32, true);
  dv.setUint32(entry + 20, bits, true); dv.setUint32(entry + 28, 1, true);
  new Uint8Array(memory.buffer).fill(99, bits, bits + 256);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ddraw-restore-order-'));
  try {
    assert.equal(host.gdi_surface_create(id, 8, 8, 32, bits, 32, 1, 0, 0), 1);
    assert.equal(host.gdi_surface_attach(id, hwnd), 1);
    assert.equal(host.gdi_surface_create(sharedId, 8, 8, 32, 0x30000, 32, 1, 0, 0), 1);
    assert.equal(host.gdi_surface_attach(sharedId, hwnd), 1);
    if (uploadShared) assert.equal(host.gdi_surface_upload(sharedId, 0, 0, 8, 8), 1);
    // The guest present boundary precedes its canonical upload. The real
    // fallback consumes that boundary, so its covering order is older.
    host.dx_trace(5, slot, 0, 0, 0);
    assert.equal(host.gdi_surface_upload(id, 0, 0, 8, 8), 1);
    assert.equal(gdi.presentBestDxOffscreen(true), 1);
    renderer.flushRepaint();
    // An ordinary upload schedules composition; an idle publication after
    // it has no new copy or guest write. Keep both windows identical.
    const saved = registry.save(), digests = registry.digests();
    const guest = Buffer.from(memory.buffer).slice();
    const order = renderer.windows[hwnd]._gdiWriteSeq;
    const copies = gdi.dxPresentState.save().fallbackCopySequence;
    assert(order > renderer.windows[hwnd]._dxFrameLayer.coverSeq);
    function observe() {
      const adapter = D.attach({ renderer, ctx, ...base, registry, identity: { authoredFixture: true } });
      function endpoint(batch) {
        const enc = registry.get('renderer').save(), file = path.join(root, batch + '.wasnap');
        F.writeSnapshot(file, [{ tag: 'HOST', id: 'renderer', data: Buffer.concat([
          Buffer.from('{"v":1}\0'), F.encodeHost(enc.json, enc.blobs)]) }]);
        return { file, boundary: { batch, presentation: { directDraw: adapter.endpoint(batch, file) } } };
      }
      const start = endpoint(1);
      renderer.repaint(); renderer.repaint();
      const end = endpoint(2), ledger = adapter.finish();
      assert.equal(D.validateChain(ledger, [start.boundary, end.boundary], [start.file, end.file]).presentations, 2);
      adapter.release();
      return ledger.events.map(e => ({ directDraw: e.directDraw, pixelsSha256: e.pixelsSha256 }));
    }
    const ordinary = observe();
    const ordinaryDigests = registry.digests();
    for (const event of ordinary) assert.deepEqual(event.directDraw.map(s => s.kind),
      ['canonical-directdraw', 'directdraw-frame-layer'], 'ordinary canonical transfers');
    // Undo only the compositor publications by restoring its saved state.
    await registry.restore(saved);
    assert.deepEqual(registry.digests(), digests, 'all saved host parts before stepping');
    const restored = observe();
    assert.deepEqual(restored, ordinary, 'restored publications retain exact transfer identity and pixels');
    assert.deepEqual(registry.digests(), ordinaryDigests, 'complete host state matches ordinary continuation');
    assert.equal(renderer.windows[hwnd]._gdiWriteSeq, order, 'cache reads preserve actual upload order');
    assert.deepEqual(Buffer.from(memory.buffer), guest, 'all guest bytes unchanged');
    assert.equal(gdi.dxPresentState.save().fallbackCopySequence, copies, 'no forced fallback copy');
    const after = registry.digests();
    for (const id of registry.ids().filter(id => id !== 'renderer'))
      assert.equal(after[id], digests[id], 'non-renderer host state: ' + id);
  } finally { ctx.stopAudio(); fs.rmSync(root, { recursive: true, force: true }); }
}
(async () => {
  await exercise(false);
  await exercise(true);
  console.log('PASS production restore preserves DirectDraw transfer identity/order/pixels, guest memory and non-target host state');
})().catch(e => { console.error(e); process.exitCode = 1; });
