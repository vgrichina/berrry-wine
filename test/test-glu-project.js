'use strict';
const assert = require('assert');
const { bootGlGps } = require('./helpers/gl-gps-context');

(async () => {
  const g = await bootGlGps();
  const d = () => new DataView(g.memory.buffer);
  const doubles = values => {
    const p = g.e.guest_alloc(values.length * 8) >>> 0;
    values.forEach((v, i) => d().setFloat64(g.wa(p) + i * 8, v, true));
    return p;
  };
  const words = values => {
    const p = g.e.guest_alloc(values.length * 4) >>> 0;
    values.forEach((v, i) => d().setInt32(g.wa(p) + i * 4, v, true));
    return p;
  };
  const bits = values => {
    const b = new DataView(new ArrayBuffer(values.length * 8));
    values.forEach((v, i) => b.setFloat64(i * 8, v, true));
    return Array.from({ length: values.length * 2 }, (_, i) => b.getUint32(i * 4, true));
  };
  const identity = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  const viewport = words([-20, 30, 800, 600]);
  const out = doubles([99, 99, 99]);
  const project = (obj, model, projection) => g.call('gluProject',
    [...bits(obj), doubles(model), doubles(projection), viewport, out, out + 8, out + 16]);
  const result = () => [0, 8, 16].map(i => d().getFloat64(g.wa(out) + i, true));
  // No current context is required by GLU.
  assert.strictEqual(g.call('wglMakeCurrent', [0, 0]), 1);
  assert.strictEqual(project([0.5, -0.5, 0], identity, identity), 1);
  assert.deepStrictEqual(result(), [580, 180, 0.5]);
  // Translate first, then perspective divide by homogeneous w=2.
  const model = [...identity];
  model[12] = 1; model[13] = -1; model[14] = 1;
  const projection = [...identity];
  projection[11] = 1; projection[15] = 0;
  assert.strictEqual(project([0, 0, 1], model, projection), 1);
  assert.deepStrictEqual(result(), [580, 180, 1]);
  assert.strictEqual(project([0, 0, -1], model, projection), 0);
  assert.deepStrictEqual(result(), [580, 180, 1]);
  console.log('PASS gluProject identity, model/projection order, viewport, zero w and no context');
})().catch(error => { console.error(error); process.exit(1); });
