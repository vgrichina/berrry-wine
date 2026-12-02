'use strict';
// test-snapshot-gps-browser-routes.js -- the browser-only GPU states that used
// to refuse a snapshot are saved, driven through the parts with fakes (the
// browser host has no snapshot entry point yet).
//
//   tl;dr
//   1. render-Worker route (stage D): a GPU stream Bridge whose
//      createRenderEndpoint runs lib/gpu-stream-render-worker.js in-process
//      (software executor over a fresh instance of the module, doorbell on).
//      The session opens it with {journal:true}; settle waits for the kicks
//      and fetches the endpoint's journal; restore opens a fresh endpoint and
//      replays it (no frames posted) and re-arms the doorbell. The restored
//      endpoint reads back and presents what the original does; digests
//      match; an endpoint opened without the journal throws an invariant.
//   2. dump tee to a sink function: saved bytes/records; the restored bridge
//      re-tees to its own sink and counts on: sink(save) ++ sink(after load)
//      == a straight run's sink.
//   3. renderer: a GPU frame layer no bridge owns (a WebGL-like canvas with
//      no 2D context) is saved as pixels and restored as a pixel layer, one
//      object on both window slots; gdi invariants throw.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const GS = require('../lib/gpu-stream');
const GpuStreamHost = require('../lib/gpu-stream-host');
const RenderEndpoint = require('../lib/gpu-stream-render-worker');
const { makeProducer, packLayout } = require('./gpu-stream-fixture');
const { bootRenderHarness } = require('./render-helper');
const { irShader } = require('./gpu-stream-webgl-scenario');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerGpsPart } = require('../lib/snapshot/gps-part');
const { registerHostParts } = require('../lib/snapshot/host-parts');
const codec = require('../lib/snapshot/codec');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const ASYNC = 0, SYNC = 1;
const tick = () => new Promise(resolve => setTimeout(resolve, 5));

// A 2D canvas good enough for the Presenter and the renderer part.
function canvas2d(width = 0, height = 0) {
  const cv = { width, height, pixels: null };
  const ensure = () => {
    if (!cv.pixels || cv.pixels.length !== cv.width * cv.height * 4) cv.pixels = new Uint8ClampedArray(cv.width * cv.height * 4);
    return cv.pixels;
  };
  const ctx = {
    canvas: cv,
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(img, x = 0, y = 0) {
      const px = ensure();
      for (let r = 0; r < img.height; r++) px.set(img.data.subarray(r * img.width * 4, (r + 1) * img.width * 4), ((y + r) * cv.width + x) * 4);
    },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: ensure().slice() }),
    drawImage(src) { ensure().set(src.pixels.subarray(0, ensure().length)); },
    clearRect() { ensure().fill(0); }, save() {}, restore() {},
  };
  cv.getContext = kind => kind === '2d' ? ctx : null;
  return cv;
}

function scene(p) {
  p.emit('CREATE', { id: 1, kind: GS.KIND.RT, fmt: GS.FMT.A8B8G8R8, levels: 1, width: 64, height: 64 });
  p.emit('CREATE', { id: 2, kind: GS.KIND.DS, fmt: GS.FMT.D16, levels: 1, width: 64, height: 64 });
  p.emit('TARGETS', { color: 1, depth: 2 });
  const elems = [[9, 0, 0], [10, 0, 16], [5, 0, 32], [5, 1, 48]].map(([usage, index, offset]) =>
    packLayout('GpsLayoutElem', { slot: 0, type: 3, usage, index, offset }));
  p.emit('LAYOUT', { id: 3, count: 4, stride: 64 }, Buffer.concat(elems));
  const ps = irShader([[1, 0x800f0000, 0x90e40000]]);
  p.emit('SHADER', { id: 4, stage: 1, ir_bytes: ps.length }, ps);
  p.emit('RASTER', { zfunc: 8, cull: 1, blend: 1, src_rgb: 2, dst_rgb: 1,
    src_alpha: 2, dst_alpha: 1, blend_op: 1, blend_op_alpha: 1, linear: 1,
    alpha_func: 8, colormask: 15, fill: 3, scissor_right: 64, scissor_bottom: 64 });
}
function tri(p, pts, rgba) {
  const verts = new Float32Array(pts.flatMap(([x, y]) => [x - .5, y - .5, .5, 1, ...rgba, 0, 0, 1, 1, 0, 0, 0, 1]));
  const pos = p.arenaAlloc(verts.byteLength);
  p.arenaView(pos, verts.byteLength).set(new Uint8Array(verts.buffer));
  p.emit('DRAW_UP', { prim: 4, ps: 4, layout: 3, voff: pos, stride: 64, count: 3, vcount: 3 });
}

let endpointIds = 0;
// createRenderEndpoint: the render Worker's GPU stream endpoint, in-process.
function endpointFactory({ memory, instance, opened }) {
  return async open => {
    opened.push(open);
    const listeners = [];
    const post = data => listeners.forEach(fn => fn({ data }));
    const adapter = RenderEndpoint.create({ instance, memory, endpointId: ++endpointIds, backend: open.backend,
      options: open, sendFrame: frame => post({ t: 'frame', frame }), send: post,
      schedule: fn => Promise.resolve().then(fn) });
    const endpoint = { ready: Promise.resolve(), closed: false, adapter,
      addEventListener(type, fn) { if (type === 'message') listeners.push(fn); },
      // A Worker hop: the reply is asynchronous.
      request: async message => { await null; return adapter.execute(message); },
      terminate: async () => { endpoint.closed = true; adapter.destroy(); } };
    return endpoint;
  };
}

async function renderWorkerRoute(module) {
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = {};
  for (const e of WebAssembly.Module.imports(module)) {
    const ns = imports[e.module] ||= {};
    ns[e.name] = e.kind === 'memory' ? memory : () => { throw new Error('unexpected import ' + e.name); };
  }
  const instance = new WebAssembly.Instance(module, imports);
  // The ring and arena sit in guest-image space no fresh instance touches.
  const REGION = 0x01000000, REGION_BYTES = 0x40000;
  const p = makeProducer({ buffer: memory.buffer, headerAddr: REGION, ringData: REGION + 0x1000,
    ringBytes: 65536, arenaData: REGION + 0x20000, arenaBytes: 65536 });
  // One run: a renderer with the present window (PRESENT surface 1), the
  // gdi + renderer parts and the gps part, as a host wires them.
  const mkRun = (frames, opened, journal = true) => {
    const renderer = { windows: { 1: { hwnd: 1, title: 'gl' } }, _createOffscreen: (w, h) => canvas2d(w, h) };
    const b = new GpuStreamHost.Bridge({ api: 'gl-gps', backend: 'software', getMemory: () => memory,
      createCanvas: (w, h) => canvas2d(w, h), renderer,
      createRenderEndpoint: endpointFactory({ memory, instance, opened }),
      journalRenderEndpoint: () => journal,
      onPresent: (layer, frame) => frames.push(hash(frame.pixels)) });
    const ctx = { getGlGpsBridge: () => b, renderer, getMemory: () => memory.buffer };
    const reg = createSnapshotRegistry();
    registerHostParts({ registry: reg, ctx, host: { gdi_surface_delete() {} },
      gdi: { surfacePresentations: new Map(), regionPresentations: {} }, renderer });
    registerGpsPart(reg, ctx, { journal: true });
    return { b, reg, renderer };
  };
  const probe = async (b, frames) => {
    tri(p, [[16, 16], [48, 16], [16, 48]], [0, 0, 1, 1]);
    const doorbells = b.stats.doorbells;
    assert.equal(b.kick(p.header, ASYNC), 1);
    assert.equal(b.stats.doorbells, doorbells + 1, 'an ASYNC kick rings the armed doorbell');
    for (let i = 0; i < 200 && p.load('read_pos') !== p.load('write_pos'); i++) await tick();
    assert.equal(p.load('read_pos'), p.load('write_pos'), 'the endpoint drained the doorbell kick');
    const dst = p.arenaAlloc(16), dst2 = p.arenaAlloc(16), dst3 = p.arenaAlloc(16);
    p.emit('READBACK', { rt: 1, fmt: GS.FMT.A8B8G8R8, x: 2, y: 2, w: 1, h: 1, pitch: 4, dst, slot: 0 });
    p.emit('READBACK', { rt: 1, fmt: GS.FMT.A8B8G8R8, x: 60, y: 60, w: 1, h: 1, pitch: 4, dst: dst2, slot: 0 });
    p.emit('READBACK', { rt: 1, fmt: GS.FMT.A8B8G8R8, x: 20, y: 20, w: 1, h: 1, pitch: 4, dst: dst3, slot: 0 });
    p.emit('PRESENT', { rt: 1, w: 64, h: 64, surface: 1 });
    assert.equal(await b.kick(p.header, SYNC), 1);
    return { a: Array.from(p.arenaView(dst, 4)), b: Array.from(p.arenaView(dst2, 4)),
      c: Array.from(p.arenaView(dst3, 4)), frame: frames.at(-1) };
  };

  // The saving run.
  const framesA = [], openedA = [];
  const { b: a, reg: regA } = mkRun(framesA, openedA);
  scene(p);
  tri(p, [[0, 0], [64, 0], [0, 64]], [0, 1, 0, 1]);
  p.emit('PRESENT', { rt: 1, w: 64, h: 64, surface: 1 });
  assert.equal(a.kick(p.header, ASYNC), 1, 'the first kick opens the endpoint');
  tri(p, [[64, 0], [64, 64], [0, 64]], [1, 0, 0, 1]);   // after the PRESENT: the tail
  assert.equal(a.kick(p.header, ASYNC), 1);
  assert.deepEqual(openedA, [{ api: 'gl-gps', backend: 'software', journal: true }], 'a session opens the endpoint journaled');
  await regA.settle({});
  assert.equal(regA.quiesce({}), null);
  assert.equal(p.load('read_pos'), p.load('write_pos'), 'settle saw every published record');
  assert.equal(framesA.length, 1);
  const chunks = regA.save({});
  const digest = regA.digests({}).gps;
  const region = new Uint8Array(memory.buffer, REGION, REGION_BYTES).slice();
  const want = await probe(a, framesA);
  assert.deepEqual(want.a, [0, 255, 0, 255]);
  assert.deepEqual(want.b, [255, 0, 0, 255]);
  assert.deepEqual(want.c, [0, 0, 255, 255]);
  await a.close();

  // The restored run: the memory comes back first (here: the ring region).
  new Uint8Array(memory.buffer, REGION, REGION_BYTES).set(region);
  const framesB = [], openedB = [];
  const { b, reg: regB, renderer: rB } = mkRun(framesB, openedB);
  await regB.restore(chunks, {});
  assert.deepEqual(openedB, [{ api: 'gl-gps', backend: 'software', journal: true }]);
  assert.equal(framesB.length, 0, 'replayed PRESENTs post no frames');
  const layer = rB.windows[1]._gpuFrameLayer;
  assert.ok(layer && b.presenter.layer === layer && b.presenter.win === rB.windows[1], 'the presenter is back on the restored window layer');
  assert.equal(hash(layer.canvas.getContext('2d').getImageData(0, 0, 64, 64).data), framesA[0], 'the layer shows the saved frame');
  assert.equal(regB.digests({}).gps, digest, 'same gps digest after restore');
  const got = await probe(b, framesB);
  assert.deepEqual(got, want, 'the restored endpoint reads back and presents what the original does');
  // Saved again after restore: still journaled.
  await regB.settle({});
  assert.ok(regB.save({}).find(c => c.id === 'gps').json);
  await b.close();

  // Opened without the journal: an invariant, not a refusal.
  const { b: c, reg: regC } = mkRun([], [], false);
  new Uint8Array(memory.buffer, REGION, REGION_BYTES).set(region);
  c.kick(p.header, SYNC);
  await assert.rejects(regC.settle({}), /snapshot invariant: gl: GPU stream render Worker opened without the snapshot journal/);
  await c.close();
  // A failed endpoint is a pending executor error: thrown.
  const { b: d, reg: regD } = mkRun([], []);
  d.kick(p.header, SYNC);
  await d.workerTail;
  d.workerAsyncError = new Error('device lost');
  await assert.rejects(regD.settle({}), /snapshot invariant: gl: pending executor error: device lost/);
}

async function sinkDump() {
  const fakeExecutor = () => ({ ops: [], execute(rec) { this.ops.push(rec.op); } });
  const run = (sink, p, journal = true) => {
    const ctx = { renderer: null };
    const b = new GpuStreamHost.Bridge({ api: 'glide', getMemory: () => p.buffer, dumpSink: sink,
      createExecutor: () => fakeExecutor(), wrapExecutor: (e, br) => ctx.gpsWrapExecutor ? ctx.gpsWrapExecutor(e, br) : e });
    ctx.glideBridge = b;
    const reg = createSnapshotRegistry();
    registerGpsPart(reg, ctx, { journal });
    return { b, reg };
  };
  const more = p => { tri(p, [[0, 0], [8, 0], [0, 8]], [1, 1, 1, 1]); p.emit('PRESENT', { rt: 1, w: 64, h: 64, surface: 1 }); };
  const first = p => { scene(p); tri(p, [[0, 0], [64, 0], [0, 64]], [0, 1, 0, 1]); p.emit('PRESENT', { rt: 1, w: 64, h: 64, surface: 1 }); };
  const mk = () => makeProducer({ ringBytes: 65536, arenaBytes: 65536, memBytes: 1 << 20 });

  const straight = [], ps = mk(), s = run(x => straight.push(x.slice()), ps);
  first(ps); s.b.kick(ps.header, SYNC); more(ps); s.b.kick(ps.header, SYNC);

  const sunkA = [], p = mk(), A = run(x => sunkA.push(x.slice()), p);
  first(p); A.b.kick(p.header, SYNC);
  await A.reg.settle({});
  assert.equal(A.reg.quiesce({}), null, 'a sink-teed dump no longer refuses');
  const chunks = A.reg.save({});
  const saved = { bytes: A.b.dump.bytes, records: A.b.dump.records };

  const sunkB = [], B = run(x => sunkB.push(x.slice()), p);
  await B.reg.restore(chunks, {});
  assert.deepEqual([B.b.dump.bytes, B.b.dump.records], [saved.bytes, saved.records], 'the counts go on from the save');
  assert.equal(sunkB.length, 0, 'no second header');
  more(p); B.b.kick(p.header, SYNC);
  assert.deepEqual(Buffer.concat([...sunkA, ...sunkB]), Buffer.concat(straight), 'sink(save) ++ sink(after load) == straight');
  assert.equal(B.b.dump.records, s.b.dump.records);
  // A run without a sink cannot continue a sink dump.
  const C = run(undefined, p);
  await assert.rejects(C.reg.restore(chunks, {}), /dump went to a sink function; this run has no sink/);
}

function rendererLayer() {
  const webgl = { width: 2, height: 2, pixels: new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 255, 10, 11, 12, 255]),
    getContext: kind => kind === 'webgl' ? {} : null };
  const layer = { kind: 'gpu', api: 'd3dim-gps', canvas: webgl, writeSeq: 9, mergedIntoWindow: false, d3dimRT: 3, stale: () => false };
  const mkRenderer = () => ({ windows: {}, _createOffscreen: (w, h) => canvas2d(w, h) });
  const renderer = mkRenderer();
  renderer.windows[5] = { hwnd: 5, title: 'w', _dxFrameLayer: layer, _gpuFrameLayer: layer };
  const gdi = () => ({ surfacePresentations: new Map(), regionPresentations: {} });
  const mem = new ArrayBuffer(1 << 16);
  const parts = (r, g) => {
    const reg = createSnapshotRegistry();
    registerHostParts({ registry: reg, ctx: { getMemory: () => mem, snapshotGpsLayerOwned: () => false },
      host: { gdi_surface_delete() {} }, gdi: g, renderer: r });
    return reg;
  };
  const regA = parts(renderer, gdi());
  assert.equal(regA.quiesce({}), null, 'an unowned GPU frame layer no longer refuses');
  const chunks = regA.save({});
  const r2 = mkRenderer();
  const regB = parts(r2, gdi());
  return regB.restore(chunks, {}).then(() => {
    const w = r2.windows[5];
    assert.ok(w._dxFrameLayer && w._dxFrameLayer === w._gpuFrameLayer, 'one layer object on both slots');
    const l = w._dxFrameLayer;
    assert.deepEqual([l.kind, l.api, l.writeSeq, l.mergedIntoWindow, l.d3dimRT], ['gpu', 'd3dim-gps', 9, false, 3]);
    assert.deepEqual(Array.from(l.canvas.getContext('2d').getImageData(0, 0, 2, 2).data), Array.from(webgl.pixels), 'the pixels came back');
    assert.equal(codec.digestEncoded(regB.save({}).find(c => c.id === 'renderer')),
      codec.digestEncoded(chunks.find(c => c.id === 'renderer')), 'save(load(S)) == S');
    // gdi invariants throw.
    const bad = gdi();
    bad.surfacePresentations.set(7, { id: 7, surface: null });
    const regC = parts(mkRenderer(), bad);
    assert.throws(() => regC.save({}), /snapshot invariant: gdi: presentation 7 has no surface/);
    const bad2 = gdi();
    bad2.regionPresentations[9] = { type: 'rect' };
    assert.throws(() => parts(mkRenderer(), bad2).save({}), /snapshot invariant: gdi: region presentation 9 is a rect/);
  });
}

(async () => {
  const h = await bootRenderHarness({ fonts: 'none' });
  await renderWorkerRoute(h.module);
  await sinkDump();
  await rendererLayer();
  console.log('test-snapshot-gps-browser-routes: ok');
})().catch(error => { console.error(error); process.exit(1); });
