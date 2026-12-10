#!/usr/bin/env node
'use strict';
// Tiled software raster replay (lib/d3d-raster-tiles.js +
// src/09ah2-d3d-tiles.wat; docs/software-raster-tiled-design.md).
//
//   E  exact: random depth-tested, partly blended, overlapping triangles drawn
//      untiled and then tiled -- binned and unbinned, 16/32/64 px tiles, with 0
//      and 2 helper threads -- leave byte-identical colour and depth and the
//      same sample count.
//   A  arena: parked draws close their draw scope (no scope open between
//      draws), every flush unwinds the transient stack to its mark, no scope
//      ends with leaked transients, and nothing touches the guest heap.
//   R  retirement: destroy stops every helper, waits until each has left the
//      job, and frees the job and clone slabs (mapped blocks: d.bytes back).
//   Q  quiesce (snapshot save): parked draws are rasterized, helpers stopped,
//      the Device is a plain Device again, and the next draw reinstalls.
//   C  config: ?raster-tiles / ?raster-helpers parsing and defaults.
const assert = require('assert');
const crypto = require('crypto');
const { compileSrcWasm } = require('./compile-src');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;
const regions = require('../lib/region-map.generated');
const { Device } = require('../lib/d3d9-software-backend');
const Tiles = require('../lib/d3d-raster-tiles');

const imageBase = 0x400000, W = 160, H = 120;
let compiled;
async function instance() {
  compiled ||= await WebAssembly.compile(compileSrcWasm());
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const host = { memory };
  for (const [name, signature] of Object.entries(sigs))
    host[name] = signature.results?.length ? () => 0 : () => {};
  host.math_pow = Math.pow; host.math_log2 = Math.log2;
  const e = (await WebAssembly.instantiate(compiled, { host })).exports;
  e.init_thread(0, imageBase, 0, 0, 0, 0, 0);
  e.heap_init(regions.BASE.GUEST_HEAP_BASE - regions.GUEST_BASE + imageBase);
  return { e, memory };
}
const st = (e, i) => e.d3d_render_arena_stat(i) >>> 0;
const heap = e => ({ allocs: Number(e.heap_stat(0)), frees: Number(e.heap_stat(1)) });

const { scene } = require('./fixtures/raster-tiles-scene');
const hash = (memory, block) => crypto.createHash('sha256').update(new Uint8Array(memory.buffer, block.wa, block.bytes)).digest('hex').slice(0, 16);

// Draw the scene in "frames" (idle between them = a flush point).
async function render(arm) {
  const { e, memory } = await instance();
  Tiles.configure({ size: arm.size || 0, helpers: arm.helpers || 0 });
  if (arm.nobin) process.env.WA_RASTER_TILES_BIN = '0'; else delete process.env.WA_RASTER_TILES_BIN;
  globalThis.__waRasterTilesHost = arm.helpers ? { module: compiled, memory } : undefined;
  const d = new Device({ width: W, height: H, getExports: () => e, getMemory: () => memory.buffer });
  if (arm.size) Tiles.install(d);
  const h0 = heap(e), bytes0 = d.bytes, draws = scene(7, 60);
  let frames = 0;
  for (let i = 0; i < draws.length; i++) {
    assert.strictEqual(d.draw(draws[i]), 1);
    assert.strictEqual(st(e, 12), 0, `${arm.name}: no arena scope open between draws`);
    if (i % 12 === 11) {
      // A frame boundary; with helpers, wait for them to come up so later
      // frames run in parallel (only readiness is timing-dependent).
      d.sampleCount(); frames++;
      if (arm.helpers && frames === 1) await new Promise(r => setTimeout(r, 300));
    }
  }
  const samples = d.sampleCount();
  const result = { color: hash(memory, d.target), depth: hash(memory, d.depth), samples, stats: d.rasterTiles && { ...d.rasterTiles } };
  assert.deepStrictEqual(heap(e), h0, `${arm.name}: no guest-heap allocation`);
  assert.strictEqual(st(e, 8), 0, `${arm.name}: no scope ended with leaked transients`);
  if (arm.quiesce) {
    d.quiesceTiles();
    assert(!d.rasterTiles && !Object.prototype.hasOwnProperty.call(d, 'draw'), 'quiesce leaves a plain Device');
    assert.strictEqual(d.bytes, bytes0 + [...d.residentTextures.values()].reduce((n, b) => n + b.bytes, 0), 'quiesce freed the job and clone slabs');
    assert(!Object.keys(d).includes('rasterTiles'), 'no tiles state in the saved fields');
    Tiles.install(d);
    assert(d.rasterTiles, 'the next install works on a quiesced Device');
  }
  d.destroy();
  assert.strictEqual(st(e, 5), 0, `${arm.name}: destroy returned every persistent block`);
  assert.strictEqual(d.bytes, 0, `${arm.name}: destroy freed the job and clone slabs (${d.bytes} bytes left)`);
  if (result.stats && arm.helpers) assert(!result.stats.helperLeak, `${arm.name}: every helper left the job`);
  return result;
}

(async () => {
  // --- C. configuration -----------------------------------------------------
  // Default resolution itself: test-raster-tiles-default.js.
  assert.deepStrictEqual(Tiles.request('?foo=1'), {});
  assert.deepStrictEqual(Tiles.request('?raster-tiles&raster-helpers=2'), { size: 64, helpers: 2 });
  assert.deepStrictEqual(Tiles.request('?raster-tiles=32&raster-helpers=0'), { size: 32, helpers: 0 });
  assert.deepStrictEqual(Tiles.request('?raster-tiles=0'), { size: 0 });
  assert.throws(() => Tiles.request('?raster-tiles=33'), /even integer/);
  assert(Tiles.recommendedHelpers(8) === 3 && Tiles.recommendedHelpers(2) === 0);
  assert.strictEqual(Tiles.helperRefusal(new ArrayBuffer(8)), 'memory is not shared');
  console.log('PASS C ?raster-tiles / ?raster-helpers parsing; unshared memory refuses helpers');

  // --- E/A/R/Q -----------------------------------------------------------------
  const ref = await render({ name: 'untiled' });
  assert(ref.samples > 0n);
  const arms = [
    { name: 't16-bin', size: 16 },
    { name: 't16-nobin', size: 16, nobin: true },
    { name: 't64-bin', size: 64 },
    { name: 't32-bin-h2', size: 32, helpers: 2 },
    { name: 't16-bin-h2-quiesce', size: 16, helpers: 2, quiesce: true },
  ];
  for (const arm of arms) {
    const got = await render(arm);
    assert.strictEqual(got.color, ref.color, `${arm.name}: colour identical to untiled`);
    assert.strictEqual(got.depth, ref.depth, `${arm.name}: depth identical to untiled`);
    assert.strictEqual(got.samples, ref.samples, `${arm.name}: sample count identical`);
    const s = got.stats;
    assert(s.queued > 0 && s.flushes > 0, `${arm.name}: draws were parked and flushed`);
    if (!arm.nobin) assert(s.binned > 0 && s.runs > 0, `${arm.name}: flushes were binned`);
    if (arm.helpers) assert(s.parallelFlushes > 0, `${arm.name}: helpers took part (${JSON.stringify(s)})`);
    console.log(`PASS E/A/R ${arm.name}: exact (colour ${got.color}), ${s.flushes} flushes, ${s.runs} runs` +
      (arm.helpers ? `, ${s.parallelFlushes} parallel` : '') + (arm.quiesce ? ', quiesce ok' : ''));
  }
  Tiles.configure(null);
  console.log('PASS test-d3d-raster-tiles');
})().catch(e => { console.error(e); process.exit(1); });
