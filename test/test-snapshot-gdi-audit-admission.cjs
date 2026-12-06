'use strict';
const assert = require('node:assert/strict');
const { runFingerprint } = require('../lib/snapshot/session');
const { Win98Renderer } = require('../lib/renderer');
const { createCanvas } = require('../lib/raster-canvas');
const { createHostImports } = require('../lib/host-imports');
const { registerHostParts } = require('../lib/snapshot/host-parts');
const audit = require('../lib/gdi-display-audit');
const execution = ['--app=authored', '--batch-size=1000'];
assert.deepEqual(runFingerprint([...execution, '--gdi-display-audit']), runFingerprint(execution));
for (const flag of ['--gdi-display-audit-mode=other', '--gdi-display-auditing', '--batch-size=2000'])
  assert.notDeepEqual(runFingerprint([...execution, flag]), runFingerprint(execution));

const renderer = new Win98Renderer(createCanvas(8, 8));
const memory = new ArrayBuffer(require('../lib/region-map.generated').BASE.DX_OBJECTS + 16384 * 32);
renderer.wasm = { exports: {} }; renderer.wasmMemory = { buffer: memory };
const ctx = { getMemory: () => memory, exports: renderer.wasm.exports, renderer, sharedGdi: {} };
const base = createHostImports(ctx), parts = [];
registerHostParts({ registry: { register: p => parts.push(p), state() {} }, ctx,
  host: base.host, gdi: base.gdi, renderer });
const part = parts.find(p => p.id === 'renderer'), legacy = part.save();
const read = audit.install(renderer);
assert.deepEqual(part.save(), legacy, 'arming an empty observer preserves legacy renderer digest');
part.restore(legacy);
assert.deepEqual(part.save(), legacy, 'legacy restore remains exact before first publication');
assert.equal(read().publications, 0);
renderer.repaint();
assert.equal(read().publications, 1);
assert.equal(Object.keys(renderer).includes('_gdiDisplayAudit'), true);
const saved = part.save(), baseline = read();
renderer.repaint();
assert.equal(read().publications, 2);
part.restore(saved);
assert.deepEqual(read(), baseline, 'active observer restores its saved baseline and cursor');
assert.deepEqual(part.save(), saved);

function receiver(observe) {
  const renderer = new Win98Renderer(createCanvas(8, 8));
  renderer.wasm = { exports: {} }; renderer.wasmMemory = { buffer: memory };
  const ctx = { getMemory: () => memory, exports: renderer.wasm.exports, renderer, sharedGdi: {} };
  const base = createHostImports(ctx), parts = [];
  registerHostParts({ registry: { register: p => parts.push(p), state() {} }, ctx,
    host: base.host, gdi: base.gdi, renderer });
  return { renderer, part: parts.find(p => p.id === 'renderer'),
    read: observe ? audit.install(renderer) : null };
}

const fresh = receiver(true);
assert.equal(Object.getOwnPropertyDescriptor(fresh.renderer, '_gdiDisplayAudit').enumerable, false);
fresh.part.restore(saved);
assert.deepEqual(fresh.part.save(), saved, 'fresh armed receiver retains the complete canonical active state');
assert.deepEqual(fresh.read(), baseline);
assert.equal(Object.getOwnPropertyDescriptor(fresh.renderer, '_gdiDisplayAudit').enumerable, true);
assert.deepEqual(fresh.renderer._gdiDisplayAudit.pixels, renderer._gdiDisplayAudit.pixels);
// The first real publication must continue the saved chain and comparison
// baseline, rather than restart the observer or count adoption as a frame.
renderer.repaint(); fresh.renderer.repaint();
assert.deepEqual(fresh.read(), read());
assert.equal(fresh.read().changes, baseline.changes, 'identical restored display is not a new change');
assert.equal(fresh.read().publications, baseline.publications + 1);

const unauditedPublished = receiver(false);
unauditedPublished.renderer.repaint();
const inactivePublished = unauditedPublished.part.save();
for (const observed of [false, true]) {
  const target = receiver(observed);
  target.part.restore(legacy);
  assert.deepEqual(target.part.save(), legacy, 'inactive/unaudited fresh adoption keeps its digest');
  if (observed) {
    assert.equal(target.read().publications, 0);
    target.renderer.repaint();
    target.part.restore(inactivePublished);
    assert.deepEqual(target.part.save(), inactivePublished, 'unaudited adoption resets an active receiver');
    assert.equal(target.read().publications, 0);
    assert.equal(target.renderer._gdiDisplayAudit.pixels, null);
    assert.deepEqual(target.renderer._gdiDisplayAudit.transfers, []);
    target.renderer.repaint();
    assert.equal(target.read().publications, 1, 'observer remains connected after inactive adoption');
    assert.equal(target.read().changes, 1);
  } else {
    assert.equal(Object.hasOwn(target.renderer, '_gdiDisplayAudit'), false);
  }
  target.part.restore(saved);
  assert.deepEqual(target.part.save(), saved, 'active ledger is preserved with or without a receiver observer');
}
console.log('PASS audit flag admission; fresh active, inactive and unaudited renderer adoption; continued ledger');
