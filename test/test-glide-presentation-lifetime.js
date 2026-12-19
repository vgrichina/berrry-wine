'use strict';
// Production bridge, manager, dispatcher, endpoint, executor and backend.
// Authored GL model checks uniform-color pixels and handle generations only;
// native initialization is inert. No emulator, browser or physical GPU run.
const assert = require('node:assert/strict');
const { Worker, isMainThread } = require('node:worker_threads');
const { webgl } = require('./helpers/glide-webgl-model.cjs');

function installCanvas() {
  const models = [];
  global.OffscreenCanvas = class {
    constructor(width, height) { this.width = width; this.height = height; this.model = webgl(); models.push(this.model); }
    getContext(name) { return name.startsWith('webgl') ? this.model.gl : null; }
  };
  global.WINE_GPS_PRESENT = 'pixels';
  return models;
}

if (!isMainThread) {
  installCanvas();
  // The JS WebGL endpoint never invokes native draw exports in these controls.
  WebAssembly.instantiate = async () => ({ exports: {
    d3dim_worker_init() {}, d3d_render_reset_transients() {}, d3d_render_retire_heap() { return 0; },
  } });
  require('../lib/d3d-render-worker');
} else {
  const GS = require('../lib/gpu-stream');
  const { Bridge, Presenter } = require('../lib/gpu-stream-host');
  const { Manager } = require('../lib/render-worker');
  const Endpoint = require('../lib/gpu-stream-render-worker');
  const { makeProducer } = require('./gpu-stream-fixture');
  const C = GS.CONST;
  function display() {
    const win = {}, copies = [];
    return { win, copies, renderer: { windows: { 7: win }, scheduleRepaint() {} },
      createCanvas(width, height) { return { width, height, getContext() { return {
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData(image) { copies.push([...image.data]); },
      }; } }; } };
  }
  function initialize(p) {
    p.emit('CREATE', { id: 1, kind: C.KIND_RT, fmt: C.FMT_A8B8G8R8, width: 2, height: 2, levels: 1 });
    p.emit('TARGETS', { color: 1 });
    paint(p, 0xff332211);
  }
  function paint(p, rgba) {
    p.emit('CLEAR', { mask: C.CLEAR_COLOR, colormask: 15, rgba, z: 1, left: 0, top: 0, right: 2, bottom: 2 });
  }
  function present(p, stamp) { return p.emit('PRESENT', { rt: 1, surface: 7, w: 2, h: 2, stamp }); }
  const rgba = (...color) => Array.from({ length: 4 }, () => color).flat();

  async function route(worker, acceptFrame, journal) {
    const p = makeProducer({ ringBytes: 4096 }), d = display(), frames = [], opens = [];
    let manager;
    if (worker) manager = new Manager({ workerFactory: () => new Worker(__filename),
      module: {}, memory: { buffer: p.buffer }, sigs: {}, imageBase: 1, reclaimHeap: () => 1 });
    else installCanvas();
    const bridge = new Bridge({ api: 'glide', backend: 'webgl', ...d,
      getMemory: () => p.buffer, acceptFrame,
      journalRenderEndpoint: () => journal,
      createRenderEndpoint(options) {
        opens.push(options);
        if (manager) {
          const port = manager.createEndpoint(options);
          port.addEventListener('message', e => { if (e.data.t === 'frame') frames.push(e.data.frame); });
          return port;
        }
        const listeners = [];
        const adapter = Endpoint.create({ options, backend: options.backend, memory: { buffer: p.buffer },
          instance: { exports: {} }, endpointId: 1,
          sendFrame(frame, transfer) {
            const copy = structuredClone(frame, { transfer }); frames.push(copy);
            listeners.forEach(fn => fn({ data: { t: 'frame', frame: copy } }));
          } });
        return { ready: Promise.resolve(), closed: false,
          addEventListener(_type, fn) { listeners.push(fn); },
          request(message) { return Promise.resolve(adapter.execute(message)); },
          terminate() { this.closed = true; adapter.destroy(); return Promise.resolve(); } };
      } });
    try {
      initialize(p); const first = present(p, 10);
      await bridge.kick(p.header, C.KICK_SYNC);
      present(p, 11); await bridge.kick(p.header, C.KICK_SYNC);
      assert.deepEqual(d.copies[0], rgba(17, 34, 51, 255), 'literal clear reaches the consumer pixels');
      const eligible = !acceptFrame && !journal;
      assert.equal(opens[0].reusePresentation, eligible ? true : undefined);
      assert.equal(frames[1].reusedFrom, eligible ? first : undefined);
      assert.equal(d.copies.length, eligible ? 1 : 2, 'duplicate reuse does no pixel copy');
      assert.equal(bridge.presenter.presents, 2);
      const shown = bridge.layer.writeSeq;
      present(p, 9); await bridge.kick(p.header, C.KICK_SYNC);
      assert.equal(frames.at(-1).reusedFrom, undefined, 'stale frame cannot reuse the newest transferred base');
      assert.equal(bridge.layer.writeSeq, shown, 'stale stamp cannot overwrite the display');
      paint(p, 0xff665544); present(p, 12); await bridge.kick(p.header, C.KICK_SYNC);
      assert.deepEqual(d.copies.at(-1), rgba(68, 85, 102, 255), 'RT mutation transfers fresh pixels');
      assert.equal(frames.at(-1).reusedFrom, undefined);
      const oldEpoch = bridge.workerEpoch, oldFrame = frames.at(-1), oldPort = bridge.endpoint;
      const closing = bridge.close();
      assert.strictEqual(bridge.close(), closing, 'duplicate close joins one retirement');
      await closing;
      assert.equal(d.win._gpuFrameLayer, null);
      let disposed = 0;
      bridge._workerFrame({ ...oldFrame, bitmap: { close() { disposed++; } } }, oldEpoch);
      assert.equal(disposed, 1, 'late bitmap released without presenting');
      assert.equal(d.win._gpuFrameLayer, null);
      await assert.rejects(async () => oldPort.request({ t: 'gps-kick', ring: p.header, mode: C.KICK_SYNC }), /closed/);
      // The producer reopens the same ring with fresh resource records.
      initialize(p); present(p, 13); await bridge.kick(p.header, C.KICK_SYNC);
      assert.equal(frames.at(-1).reusedFrom, undefined, 'new endpoint must transfer its own base');
      assert.deepEqual(d.copies.at(-1), rgba(17, 34, 51, 255));
      const current = bridge.layer;
      bridge._workerFrame({ ...oldFrame, pixels: undefined, reusedFrom: oldFrame.presentSeq }, oldEpoch);
      assert.strictEqual(bridge.layer, current, 'old endpoint cannot overwrite its replacement');
    } finally { await bridge.close(); if (manager) await manager.stop(); }
  }

  (async () => {
    // Repeat the independent handle-generation/refusal controls on a real
    // Worker thread as well as their ordinary main-thread test entry.
    await new Promise((resolve, reject) => {
      const owner = new Worker(require.resolve('./test-gpu-stream-context-retirement.js'));
      owner.on('error', reject);
      owner.on('exit', code => code === 0 ? resolve() : reject(new Error('Worker context controls exited ' + code)));
    });
    for (const worker of [false, true]) {
      await route(worker, undefined, false);
      await route(worker, () => true, false);
      await route(worker, undefined, true);
    }
    const d = display(), presenter = new Presenter(d);
    const base = { hwnd: 7, width: 2, height: 2, stamp: 1, presentSeq: 2, pixels: Uint8Array.from(rgba(1, 2, 3, 255)) };
    presenter.present(base); base.pixels.fill(99);
    presenter.present({ ...base, pixels: undefined, reusedFrom: 2, stamp: 2 });
    assert.deepEqual(d.copies[0], rgba(1, 2, 3, 255), 'consumer owns copied pixels');
    assert.equal(d.copies.length, 1);
    assert.throws(() => presenter.present({ ...base, stamp: 3, pixels: undefined, reusedFrom: 99 }), /missing transferred picture/);
    presenter.reset();
    assert.throws(() => presenter.present({ ...base, pixels: undefined, reusedFrom: 2 }), /missing transferred picture/);
    console.log('PASS Glide presentation lifetime: six local/actual Worker eligibility routes, literal pixels, duplicate/no-copy, stale/close/reopen and refusal');
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
