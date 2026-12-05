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
console.log('PASS exact audit flag admission, legacy renderer restore digest, active audit restoration');
