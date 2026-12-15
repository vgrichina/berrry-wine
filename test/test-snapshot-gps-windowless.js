'use strict';
// CPU canvas/registry coverage: no guest, Wasm compiler, or external endpoint.
const assert = require('node:assert/strict');
const { createCanvas } = require('../lib/canvas-compat');
const Host = require('../lib/gpu-stream-host');
const Software = require('../lib/gpu-stream-software');
const codec = require('../lib/snapshot/codec');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerGpsPart } = require('../lib/snapshot/gps-part');
const { registerHostParts } = require('../lib/snapshot/host-parts');
function make({ window = false, fail = false, dump = false } = {}) {
  const renderer = { windows: window ? { 1: { hwnd: 1 } } : {}, _createOffscreen: createCanvas };
  const memory = new ArrayBuffer(0x3000); // host GDI restore's scratch page
  const registry = createSnapshotRegistry(), ctx = { renderer, getMemory: () => memory };
  const bridge = new Host.Bridge({ api: 'gl-gps', renderer, createCanvas,
    ...(dump ? { dumpSink() {} } : {}),
    getExports: () => ({}), getMemory: () => memory,
    createExecutor: ({ onPresent }) => new Software.Executor({
      getExports: () => ({}), getMemory: () => memory, canvas: createCanvas(2, 2), onPresent }) });
  ctx.getGlGpsBridge = () => bridge;
  registerHostParts({ registry, ctx, host: { gdi_surface_delete() {} },
    gdi: { surfacePresentations: new Map(), regionPresentations: {} }, renderer });
  registerGpsPart(registry, ctx);
  const late = { value: 7, fail: false };
  if (fail) registry.register({ id: 'later', version: 1, after: ['gps'],
    save: () => ({ json: { value: late.value }, blobs: [] }),
    restore: ({ json }) => { late.value = json.value; if (late.fail) { late.fail = false; throw Error('later-part failure'); } } });
  bridge.executor = bridge._openLocal();
  return { bridge, registry, renderer, late };
}
function pixels(canvas) {
  return Array.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data);
}
const executor = run => run.bridge.executor.inner || run.bridge.executor;
function fill(canvas, width, height, seed) {
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d'), image = context.createImageData(width, height);
  for (let i = 0; i < image.data.length; i++)
    image.data[i] = i % 4 === 3 ? [0, 1, 127, 255][((i >> 2) + seed) & 3] : (i * 13 + seed) & 255;
  context.putImageData(image, 0, 0);
  return image.data;
}
function present(run, role, seed, width = 3, height = 2, hwnd = 0) {
  const b = run.bridge, frame = { width, height, hwnd, stamp: seed };
  if (role === 'own') {
    const canvas = createCanvas(width, height); frame.pixels = fill(canvas, width, height, seed);
  } else {
    const canvas = role === 'executor' ? executor(run).canvas : createCanvas(width, height);
    fill(canvas, width, height, seed); frame.surface = canvas;
  }
  b.presenter.present(frame);
}
function mutateGps(chunks, fn) {
  return chunks.map(chunk => {
    if (chunk.id !== 'gps') return chunk;
    const state = codec.decode(chunk.json, chunk.blobs); fn(state[0][1]);
    return { ...chunk, ...codec.encode(state) };
  });
}
(async () => {
  for (const dump of [false, true]) for (const role of ['own', 'executor', 'surface']) {
    const a = make({ dump }); present(a, role, 10);
    const chunks = a.registry.save({}), wanted = pixels(a.bridge.presenter.layer.canvas), digest = a.registry.digests({}).gps;
    const b = make({ dump }); await b.registry.restore(chunks, {});
    assert(b.bridge.presenter.layer.canvas, 'old-code RED: restore keeps a windowless presenter canvas');
    assert.deepEqual(pixels(b.bridge.presenter.layer.canvas), wanted, role + ' complete saved pixels');
    assert.equal(b.registry.digests({}).gps, digest, role + ' exact GPS digest');
    if (role === 'own') assert.equal(b.bridge.presenter.layer.canvas, b.bridge.presenter.canvas);
    else if (role === 'executor') assert.equal(b.bridge.presenter.layer.canvas, executor(b).canvas);
    else assert.notEqual(b.bridge.presenter.layer.canvas, executor(b).canvas);
    // Resized, subsequent presentation and another save/restore preserve data.
    present(a, role, 11, 4, 3); present(b, role, 11, 4, 3);
    assert.deepEqual(pixels(b.bridge.presenter.layer.canvas), pixels(a.bridge.presenter.layer.canvas));
    assert.equal(b.registry.digests({}).gps, a.registry.digests({}).gps);
    const c = make({ dump }); await c.registry.restore(b.registry.save({}), {});
    assert.deepEqual(pixels(c.bridge.presenter.layer.canvas), pixels(b.bridge.presenter.layer.canvas));
    assert.equal(c.registry.digests({}).gps, b.registry.digests({}).gps);
    const before = b.registry.digests({}), identity = b.bridge.executor;
    for (const change of [r => r.presenterSurface.width++, r => r.presenterSurface.role = 'wrong',
      r => r.presenterSurface.pixels = r.presenterSurface.pixels.subarray(1), r => delete r.presenterSurface]) {
      await assert.rejects(b.registry.restore(mutateGps(chunks, change), {}), /software presenter surface/);
      assert.equal(b.bridge.executor, identity, 'admission precedes executor replacement');
      assert.deepEqual(b.registry.digests({}), before, 'bad metadata does not mutate host state');
    }
  }
  // A stale window no longer belongs to renderer.windows: save the orphan.
  const stale = make({ window: true }); present(stale, 'executor', 12, 3, 2, 1);
  delete stale.renderer.windows[1];
  const restored = make(); await restored.registry.restore(stale.registry.save({}), {});
  assert.deepEqual(pixels(restored.bridge.presenter.layer.canvas), pixels(stale.bridge.presenter.layer.canvas));
  assert.equal(restored.registry.digests({}).gps, stale.registry.digests({}).gps);
  // Existing window-owned version-2 payloads retain their original encoding.
  const win = make({ window: true }); present(win, 'executor', 13, 3, 2, 1);
  const saved = win.registry.save({}), gps = saved.find(x => x.id === 'gps');
  assert.equal(codec.decode(gps.json, gps.blobs)[0][1].presenterSurface, undefined);
  const winRestored = make({ window: true }); await winRestored.registry.restore(saved, {});
  assert.deepEqual(pixels(winRestored.bridge.presenter.layer.canvas), pixels(win.bridge.presenter.layer.canvas));
  assert.equal(winRestored.registry.digests({}).gps, win.registry.digests({}).gps);
  // A later restore failure must roll the entire GPS frame back exactly.
  const target = make({ fail: true }); present(target, 'executor', 20);
  const prior = target.registry.digests({}), priorPixels = pixels(target.bridge.presenter.layer.canvas);
  const other = make({ fail: true }); present(other, 'own', 30); other.late.value = 9;
  const rollback = target.registry.checkpoint({}); target.late.fail = true;
  await assert.rejects(target.registry.restore(other.registry.save({}), {}), /later-part failure/);
  await rollback();
  assert.deepEqual(target.registry.digests({}), prior, 'later-part failure rolls back every part digest');
  assert.deepEqual(pixels(target.bridge.presenter.layer.canvas), priorPixels);
  assert.equal(target.bridge.presenter.layer.canvas, target.bridge.executor.canvas, 'rollback restores executor alias');
  console.log('PASS windowless software GPS pixels, aliases, continuation, legacy window state, admission and rollback');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
