'use strict';
const assert = require('node:assert/strict');
const { Win98Renderer } = require('../lib/renderer');
const { createCanvas } = require('../lib/raster-canvas');
const { createHostImports } = require('../lib/host-imports');
const { registerHostParts } = require('../lib/snapshot/host-parts');
const audit = require('../lib/gdi-display-audit');

const r = new Win98Renderer(createCanvas(8, 8));
const memory = new ArrayBuffer(require('../lib/region-map.generated').BASE.DX_OBJECTS + 16384 * 32), bytes = new Uint8Array(memory);
const e0 = { get_present_frame_ends: () => 0 }, e1 = { get_present_frame_ends: () => 0 };
r.wasm = { exports: e0 }; r.wasmMemory = { buffer: memory };
// No menus/caret/chrome; the production compositor and canonical GDI route
// still decide visibility, occlusion, flush/coalescing and final pixel values.
r._paintCaretOverlay = () => {}; r.updateTaskbar = () => {};
const ctx = { getMemory: () => memory, exports: e0, renderer: r, sharedGdi: {} };
const base = createHostImports(ctx);
const secondary = createHostImports({ getMemory: ctx.getMemory, exports: e1,
  renderer: r, sharedGdi: ctx.sharedGdi });
function make(id, hwnd, bits, x = 0, visible = true) {
  r.windows[hwnd] = { hwnd, x, y: 0, w: 8, h: 8, visible,
    isChild: false, style: 0, zOrder: hwnd, wasm: r.wasm, wasmMemory: r.wasmMemory };
  assert.equal(base.host.gdi_surface_create(id, 8, 8, 32, bits, 32, 1, 0, 0), 1);
  assert.equal(base.host.gdi_surface_attach(id, hwnd), 1);
}
function upload(id, bits, color, host = base.host) {
  for (let i = bits; i < bits + 256; i += 4) {
    bytes[i] = color[2]; bytes[i + 1] = color[1]; bytes[i + 2] = color[0];
  }
  assert.equal(host.gdi_surface_upload(id, 0, 0, 8, 8), 1);
}
const events = [], read = audit.install(r, { instances: () => [e0, e1], emit: e => events.push(e) });
const initial = read();
make(7, 7, 0x1000);
upload(7, 0x1000, [255, 0, 0]);
upload(7, 0x1000, [0, 255, 0], secondary.host);
assert.equal(read().gdiChanges, 0, 'multiple uploads are not display events');
r.flushRepaint();
assert.equal(read().gdiChanges, 1, 'two host instances share one completed display boundary');
assert.deepEqual([...r.ctx.getImageData(0, 0, 1, 1).data], [0, 255, 0, 255]);
upload(7, 0x1000, [0, 255, 0]); r.flushRepaint(); r.repaint();
assert.equal(read().gdiChanges, 1, 'identical upload and forced no-op repaint');
make(8, 8, 0x2000, 0, false);
upload(8, 0x2000, [255, 0, 0]); r.flushRepaint();
assert.equal(read().gdiChanges, 1, 'hidden upload does not display');
r.windows[8].visible = true; r.windows[8].x = 20;
upload(8, 0x2000, [0, 0, 255]); r.flushRepaint();
assert.equal(read().gdiChanges, 1, 'offscreen upload does not display');
r.windows[8].x = 0; r.repaint();
assert.equal(read().gdiChanges, 2);
upload(7, 0x1000, [255, 0, 0]); r.flushRepaint();
assert.equal(read().gdiChanges, 2, 'fully occluded upload does not display');

// Real renderer snapshot part saves both counters and last actual output;
// GDI restore seeds caches without manufacturing a display event.
const parts = [];
registerHostParts({ registry: { register: p => parts.push(p), state() {} }, ctx,
  host: base.host, gdi: base.gdi, renderer: r });
const saved = parts.map(p => [p, p.save()]);
const atSave = read();
upload(8, 0x2000, [255, 255, 0]); r.flushRepaint();
const straight = read();
assert.equal(straight.gdiChanges, 3);
// Restore canonical guest bits as the session would, then its host parts.
bytes.fill(0, 0x2000, 0x2100);
for (let i = 0x2000; i < 0x2100; i += 4) bytes[i] = 255;
for (const [part, data] of saved) part.restore(data);
assert.deepEqual(read(), atSave);
upload(8, 0x2000, [255, 255, 0]); r.flushRepaint();
assert.deepEqual(read(), straight, 'snapshot continuation exact display baseline and chain');
// Discard the deliberately duplicated continuation observation in this log.
events.pop();
const report = audit.audit(events, initial, read());
assert.equal(report.gdiDisplayChanges, 3);
assert.throws(() => audit.audit(events.slice(1), initial, read()));
assert.throws(() => audit.audit(events.map((e, i) => i ? e : { ...e, changed: false }), initial, read()));

// Any instance's explicit DX boundary excludes the whole display. Never add
// a mixed publication to both this counter and DirectX frameEnds.
e1.get_present_frame_ends = () => 1;
upload(8, 0x2000, [255, 0, 255]); r.flushRepaint();
assert.equal(read().gdiChanges, 3); assert.equal(events.at(-1).kind, 'mixed');
e1.get_present_frame_ends = () => 0;
r.windows[8]._gpuFrameLayer = {};
upload(8, 0x2000, [0, 255, 255]); r.flushRepaint();
assert.equal(read().gdiChanges, 3); assert.equal(events.at(-1).kind, 'mixed');
delete r.windows[8]._gpuFrameLayer;
make(0x200001, 9, 0x3000);
upload(0x200001, 0x3000, [128, 128, 128]);
base.host.dx_trace(5, 1);
r.flushRepaint();
assert.equal(read().gdiChanges, 3); assert.equal(events.at(-1).kind, 'mixed');
assert.equal(audit.audit(events, initial, read()).mixed, 3);
assert.equal(events.at(-1).sources.some(s => s.id === 0x200001 && s.directDraw), true);
// Failure/held publication cannot increment the observation count.
const beforeFailure = read();
r.presentationCanvas = createCanvas(8, 8);
r.presentationFilter = { present() { return false; } };
r._canPresentDirectly = () => false;
assert.throws(() => r.repaint(), /PresentationFilter.present/);
assert.deepEqual(read(), beforeFailure);
r.presentationCanvas = null; r.presentationFilter = null;
r._workerGuestSliceDepth = 1;
r.repaint();
assert.deepEqual(read(), beforeFailure);
r._workerGuestSliceDepth = 0;
console.log('PASS actual GDI compositor: coalescing/identical/hidden/offscreen/occluded, snapshot exact, mixed multi-instance, ledger negatives');
