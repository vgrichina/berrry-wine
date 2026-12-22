'use strict';
// A real native queued draw must release its readers and arena scope when
// constructing the first helper, or a later helper, throws synchronously.
const assert = require('node:assert/strict');
const workers = require('node:worker_threads');
const { compileSrcWasm } = require('./compile-src');
const { Device } = require('../lib/d3d9-software-backend');
const Tiles = require('../lib/d3d-raster-tiles');
const { scene } = require('./fixtures/raster-tiles-scene');
const regions = require('../lib/region-map.generated');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;

(async () => {
  const module = await WebAssembly.compile(compileSrcWasm());
  for (const failAt of [1, 2]) {
    const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
    const host = { memory };
    for (const [name, sig] of Object.entries(sigs)) host[name] = sig.results?.length ? () => 0 : () => {};
    host.math_pow = Math.pow; host.math_log2 = Math.log2;
    const e = (await WebAssembly.instantiate(module, { host })).exports;
    e.init_thread(0, 0x400000, 0, 0, 0, 0, 0);
    e.heap_init(regions.BASE.GUEST_HEAP_BASE - regions.GUEST_BASE + 0x400000);
    globalThis.__waRasterTilesHost = { module, memory };
    Tiles.configure({ size: 64, helpers: 2 });
    const d = new Device({ width: 160, height: 120, getExports: () => e, getMemory: () => memory.buffer });
    Tiles.install(d);
    const stats = d.rasterTiles, Worker = workers.Worker, exits = [];
    const failure = new Error(`authored helper construction failure ${failAt}`);
    let attempts = 0, primary, job, retiredBeforeFree = 0, starting = false;
    const helperBlocks = new Set(), alloc = d.alloc.bind(d), free = d.free.bind(d);
    d.alloc = (...args) => {
      const block = alloc(...args);
      // Helpers allocate the shared job first, then their clone slabs.
      if (starting && attempts < failAt && args[1] && args[2]) {
        if (!job) job = block;
        helperBlocks.add(block);
      }
      return block;
    };
    d.free = block => {
      if (helperBlocks.has(block)) {
        assert.equal(Atomics.load(new Int32Array(memory.buffer, job.wa, 16), 15),
          exits.length, 'actual helpers acknowledged retirement before shared storage release');
        retiredBeforeFree++;
      }
      assert(!block?.pins, 'storage is never freed beneath a texture reader');
      return free(block);
    };
    workers.Worker = function (...args) {
      if (++attempts === failAt) throw failure;
      const worker = new Worker(...args);
      exits.push(new Promise(resolve => worker.once('exit', resolve)));
      return worker;
    };
    try {
      d.draw(scene(7, 1)[0]);
      assert.equal(stats.queued, 1, 'a real native draw is parked');
      assert([...d.residentTextures.values()].some(block => block.pins > 0), 'actual texture storage is pinned');
      starting = true;
      assert.throws(() => d.idle(), error => error === failure, 'preserve the actual startup error');
      assert.equal(attempts, failAt);
      assert.equal(exits.length, failAt - 1, 'the second failure follows a real started Worker');
      assert.equal(retiredBeforeFree, failAt + 1, 'job and every allocated clone were released after retirement');
      assert([...d.residentTextures.values()].every(block => !block.pins), 'failed flush released every queued reader');
      assert.equal(e.d3d_render_arena_stat(12), 0, 'failed flush closed its native scope');
      assert.equal(e.d3d_render_arena_stat(8), 0, 'failed flush left no transient allocation');
      assert(!stats.helperLeak, 'every successfully started helper left the job');
    } catch (error) { primary = error; }
    finally {
      workers.Worker = Worker;
      try {
        d.destroy();
        assert.equal(d.bytes, 0, 'destroy freed all device and partial helper allocations');
        assert.equal(e.d3d_render_arena_stat(5), 0, 'no persistent native allocation remains');
      } catch (error) {
        if (primary) primary = new AggregateError([primary, error], 'startup regression and cleanup failed');
        else primary = error;
      }
      await Promise.all(exits);
      delete globalThis.__waRasterTilesHost;
      Tiles.configure(null);
    }
    if (primary) throw primary;
    console.log(`PASS real queued draw and partial helper startup failure ${failAt}: readers/scopes/allocations/Workers retired`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
