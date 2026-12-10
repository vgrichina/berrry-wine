#!/usr/bin/env node
'use strict';
// Default resolution of the tiled software raster (lib/d3d-raster-tiles.js
// resolve(); docs/software-raster-tiled-design.md "Default"):
//   R  resolve(): software + cores + helpers runnable -> tiles with helpers;
//      WebGL -> off; a URL value wins; raster-tiles=0 / raster-helpers=0 opt
//      out; no helpers possible -> off, never tiles on one thread by default.
//   Q  request(): the page's URL -> the request the host sends.
//   S  configure({}) (the render Worker's path) resolves through resolve();
//      configure(null) in Node falls back to the env (CLI default off).
//   H  the perf HUD line.
const assert = require('assert');
const Tiles = require('../lib/d3d-raster-tiles');
const { rasterTilesLine } = require('../lib/perf-hud');

const sw = (cores, refusal = null) => ({ renderer: 'software', cores, refusal });
const NO_SAB = 'memory is not shared';

// --- R. resolve ---------------------------------------------------------------
assert.strictEqual(Tiles.recommendedHelpers(8), 3);
assert.strictEqual(Tiles.recommendedHelpers(6), 3);
assert.strictEqual(Tiles.recommendedHelpers(5), 1);
assert.strictEqual(Tiles.recommendedHelpers(4), 1);
assert.strictEqual(Tiles.recommendedHelpers(3), 0);
assert.strictEqual(Tiles.recommendedHelpers(undefined), 0);
// Software, no URL value: helpers by core count.
assert.deepStrictEqual(Tiles.resolve({}, sw(8)), { size: 64, helpers: 3, source: 'default' });
assert.deepStrictEqual(Tiles.resolve({}, sw(6)), { size: 64, helpers: 3, source: 'default' });
assert.deepStrictEqual(Tiles.resolve({}, sw(4)), { size: 64, helpers: 1, source: 'default' });
assert.deepStrictEqual(Tiles.resolve(null, sw(5)), { size: 64, helpers: 1, source: 'default' });
assert.strictEqual(Tiles.resolve({}, sw(3)), null, 'fewer than 4 cores: off');
assert.strictEqual(Tiles.resolve({}, sw(2)), null);
// Helpers cannot run (no SharedArrayBuffer, not isolated, no Worker): off.
assert.strictEqual(Tiles.resolve({}, sw(8, NO_SAB)), null, 'no shared memory: off');
assert.strictEqual(Tiles.resolve({}, sw(8, 'not crossOriginIsolated')), null);
assert.strictEqual(Tiles.resolve({}, sw(8, 'no module host')), null, 'no render Worker: off');
// WebGL (or no renderer named): off, whatever the URL says.
assert.strictEqual(Tiles.resolve({}, { renderer: 'webgl', cores: 8, refusal: null }), null, 'WebGL: off');
assert.strictEqual(Tiles.resolve({ size: 64, helpers: 3 }, { renderer: 'webgl', cores: 8, refusal: null }), null);
assert.strictEqual(Tiles.resolve({}, undefined), null);
// URL overrides win.
assert.strictEqual(Tiles.resolve({ size: 0 }, sw(8)), null, 'raster-tiles=0 opts out');
assert.strictEqual(Tiles.resolve({ size: 0, helpers: 3 }, sw(8)), null);
assert.strictEqual(Tiles.resolve({ helpers: 0 }, sw(8)), null, 'raster-helpers=0 opts out');
assert.deepStrictEqual(Tiles.resolve({ size: 32 }, sw(8)), { size: 32, helpers: 3, source: 'url' });
assert.deepStrictEqual(Tiles.resolve({ helpers: 2 }, sw(8)), { size: 64, helpers: 2, source: 'url' });
assert.deepStrictEqual(Tiles.resolve({ size: 64, helpers: 0 }, sw(8)), { size: 64, helpers: 0, source: 'url' },
  'explicit tiles with 0 helpers: one thread, as asked');
assert.deepStrictEqual(Tiles.resolve({ size: 64 }, sw(2)), { size: 64, helpers: 0, source: 'url' });
assert.deepStrictEqual(Tiles.resolve({ size: 64 }, sw(8, NO_SAB)), { size: 64, helpers: 0, source: 'url' });
console.log('PASS R resolve: software+cores+isolation -> helpers, WebGL off, URL wins, =0 opts out');

// --- Q. request ---------------------------------------------------------------
assert.deepStrictEqual(Tiles.request(''), {});
assert.deepStrictEqual(Tiles.request('?gl-gps=software'), {});
assert.deepStrictEqual(Tiles.request('?raster-tiles'), { size: 64 });
assert.deepStrictEqual(Tiles.request('?raster-tiles=0'), { size: 0 });
assert.deepStrictEqual(Tiles.request('?raster-tiles=32&raster-helpers=2'), { size: 32, helpers: 2 });
assert.deepStrictEqual(Tiles.request('?raster-helpers=0'), { helpers: 0 });
assert.throws(() => Tiles.request('?raster-tiles=33'), /even integer/);
assert.throws(() => Tiles.request('?raster-helpers=x'), /non-negative integer/);
console.log('PASS Q request: page URL -> explicit request ({} when absent)');

// --- S. configure + env ---------------------------------------------------------
const cores = require('os').cpus().length;
const sab = new SharedArrayBuffer(8);
globalThis.__waRasterTilesHost = { memory: sab };
Tiles.configure({});
const want = Tiles.resolve({}, sw(typeof navigator !== 'undefined' && navigator.hardwareConcurrency || cores));
assert.strictEqual(Tiles.configured(), want ? 64 : 0);
assert.strictEqual(Tiles.configuredHelpers(), want ? want.helpers : 0);
Tiles.configure({ helpers: 0 });
assert.strictEqual(Tiles.configured(), 0, 'configure({helpers:0}) opts out');
globalThis.__waRasterTilesHost = undefined;
Tiles.configure({});
assert.strictEqual(Tiles.configured(), 0, 'no module host: default off');
delete process.env.WA_RASTER_TILES; delete process.env.WA_RASTER_TILES_HELPERS;
Tiles.configure(null);
assert.strictEqual(Tiles.configured(), 0, 'Node/CLI default stays off');
process.env.WA_RASTER_TILES = '32'; process.env.WA_RASTER_TILES_HELPERS = '2';
Tiles.configure(null);
assert.strictEqual(Tiles.configured(), 32);
assert.strictEqual(Tiles.configuredHelpers(), 2);
delete process.env.WA_RASTER_TILES; delete process.env.WA_RASTER_TILES_HELPERS;
Tiles.configure(null);
console.log(`PASS S configure({}) resolves (this host: ${want ? want.helpers + ' helpers' : 'off'}); CLI default off`);

// --- H. HUD line ------------------------------------------------------------------
assert.strictEqual(rasterTilesLine(null), null);
assert.strictEqual(rasterTilesLine({ tileSize: 64, helpers: 3, source: 'default' }), 'raster: tiles×3');
assert.strictEqual(rasterTilesLine({ tileSize: 32, helpers: 1, source: 'url' }), 'raster: tiles×1 32px (url)');
assert.strictEqual(rasterTilesLine({ tileSize: 64, source: 'url' }), 'raster: tiles, 1 thread (url)');
assert.strictEqual(rasterTilesLine({ tileSize: 64, source: 'url', helperRefusal: 'not crossOriginIsolated' }),
  'raster: tiles, 1 thread (url; not crossOriginIsolated)');
console.log('PASS H HUD line');
console.log('PASS test-raster-tiles-default');
