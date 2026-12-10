#!/usr/bin/env node
'use strict';
// Tiled software raster helpers in a real browser (lib/d3d-raster-tiles.js,
// lib/d3d-raster-tiles-worker.js; docs/software-raster-tiled-design.md).
// Actual Chromium, production wasm, crossOriginIsolated page.
//
//   W  a dedicated Worker (the render Worker's position) draws a random scene
//      untiled, then tiled with 2 helper Web Workers over the shared Memory:
//      byte-identical colour/depth/samples, helpers took part, and destroy
//      stops them, waits until each has left the job and frees the job and
//      clone slabs (Device bytes back to 0).
//   P  the page's main thread never blocks: helperRefusal refuses helpers
//      there, so tiles would run on one thread.
//   I  render-init plumbing: RenderWorker.Manager({rasterTiles}) reaches the
//      render Worker, which loads lib/d3d-raster-tiles.js and configures it;
//      render-stop then retires cleanly.
const assert = require('assert');
const path = require('path');
const puppeteer = require('puppeteer');
const { startStaticServer, closeServer } = require('./static-server');

const WORKER = `
importScripts('/lib/region-map.generated.js', '/lib/d3d-shader-ir.js', '/lib/render-clear.js',
  '/lib/d3d-geometry-batches.js', '/lib/d3d9-software-backend.js', '/lib/d3d-raster-tiles.js',
  '/test/fixtures/raster-tiles-scene.js');
self.onmessage = async () => {
  try {
    const module = await WebAssembly.compile(await (await fetch('/build/wine-assembly.wasm')).arrayBuffer());
    const sigs = (await (await fetch('/lib/host-import-sigs.generated.json')).json()).sigs;
    async function render(arm) {
      const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), host = { memory };
      for (const [name, sig] of Object.entries(sigs)) host[name] = sig.results && sig.results.length ? () => 0 : () => {};
      host.math_pow = Math.pow; host.math_log2 = Math.log2;
      const e = (await WebAssembly.instantiate(module, { host })).exports;
      e.init_thread(0, 0x400000, 0, 0, 0, 0, 0);
      e.heap_init(RegionMap.BASE.GUEST_HEAP_BASE - RegionMap.GUEST_BASE + 0x400000);
      D3DRasterTiles.configure({ size: arm.size || 0, helpers: arm.helpers || 0 });
      globalThis.__waRasterTilesHost = { module, memory, sigs, workerUrl: '/lib/d3d-raster-tiles-worker.js' };
      const d = new D3D9SoftwareBackend.Device({ width: 160, height: 120, getExports: () => e, getMemory: () => memory.buffer });
      if (arm.size) D3DRasterTiles.install(d);
      const draws = RasterTilesScene.scene(7, 60);
      let frames = 0;
      for (let i = 0; i < draws.length; i++) {
        d.draw(draws[i]);
        if (i % 12 === 11) { d.sampleCount(); if (arm.helpers && ++frames === 1) await new Promise(r => setTimeout(r, 500)); }
      }
      const samples = String(d.sampleCount());
      const digest = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(memory.buffer, b.wa, b.bytes).slice()))]
        .slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
      const out = { color: await digest(d.target), depth: await digest(d.depth), samples,
        stats: d.rasterTiles ? { ...d.rasterTiles } : null };
      d.destroy();
      out.bytesAfterDestroy = d.bytes;
      out.persistentAfterDestroy = e.d3d_render_arena_stat(5) >>> 0;
      out.scopesOpen = e.d3d_render_arena_stat(12) >>> 0;
      return out;
    }
    const ref = await render({});
    const tiled = await render({ size: 32, helpers: 2 });
    postMessage({ ok: true, ref, tiled, refusal: D3DRasterTiles.helperRefusal(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer) });
  } catch (error) { postMessage({ ok: false, error: String(error && error.stack || error) }); }
};`;

(async () => {
  const root = path.join(__dirname, '..');
  const server = await startStaticServer({ root, crossOriginIsolated: true, handleRequest(req, res) {
    const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
    if (req.url === '/raster-tiles-test') { res.writeHead(200, { ...headers, 'Content-Type': 'text/html' }); res.end('<!doctype html><title>raster tiles</title>'); return true; }
    if (req.url === '/raster-tiles-coordinator.js') { res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }); res.end(WORKER); return true; }
    return false;
  } });
  let browser;
  try {
    const args = ['--no-first-run', '--no-default-browser-check', '--mute-audio'];
    if (process.argv.includes('--no-sandbox')) args.push('--no-sandbox');
    browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME || undefined, args, protocolTimeout: 180000 });
    const page = await browser.newPage();
    page.on('pageerror', error => console.error('pageerror:', error.message));
    page.on('console', message => { if (message.type() === 'error') console.error('browser console:', message.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/raster-tiles-test`);
    for (const file of ['region-map.generated', 'render-worker', 'd3d-raster-tiles'])
      await page.addScriptTag({ url: `/lib/${file}.js` });
    const result = await page.evaluate(async () => {
      if (!crossOriginIsolated) throw new Error('requires an isolated document');
      // P: the page thread may not block, so no helpers here.
      const pageRefusal = D3DRasterTiles.helperRefusal(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer);
      // W: a dedicated coordinator Worker with helper Web Workers.
      const w = new Worker('/raster-tiles-coordinator.js');
      const worker = await new Promise((resolve, reject) => {
        w.onmessage = e => resolve(e.data); w.onerror = e => reject(new Error(e.message)); w.postMessage(0);
      });
      w.terminate();
      // I: render-init carries the config; the render Worker loads the library.
      const module = await WebAssembly.compile(await (await fetch('/build/wine-assembly.wasm')).arrayBuffer());
      const sigs = (await (await fetch('/lib/host-import-sigs.generated.json')).json()).sigs;
      const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }), host = { memory };
      for (const [name, sig] of Object.entries(sigs)) host[name] = sig.results?.length ? () => 0 : () => {};
      const e = (await WebAssembly.instantiate(module, { host })).exports;
      e.d3dim_worker_init(0x400000);
      const config = D3DRasterTiles.fromSearch('?raster-tiles=32&raster-helpers=2');
      let terminations = 0;
      const manager = new RenderWorker.Manager({ module, memory, sigs, imageBase: 0x400000, sourceVersion: 'raster-tiles-test',
        rasterTiles: config,
        workerFactory() { const worker = new Worker('/lib/d3d-render-worker.js'); const t = worker.terminate.bind(worker);
          worker.terminate = () => { terminations++; return t(); }; return worker; },
        reclaimHeap: head => e.d3d_render_adopt_free_list(head) });
      await manager.ready;
      const stopped = await manager.stop();
      return { pageRefusal, worker, config, initStopped: !!stopped, terminations };
    });
    assert(result.worker.ok, result.worker.error);
    const { ref, tiled } = result.worker;
    assert.strictEqual(tiled.color, ref.color, 'colour identical to untiled');
    assert.strictEqual(tiled.depth, ref.depth, 'depth identical to untiled');
    assert.strictEqual(tiled.samples, ref.samples, 'sample count identical');
    assert(tiled.stats.parallelFlushes > 0, `helper Web Workers took part: ${JSON.stringify(tiled.stats)}`);
    assert(!tiled.stats.helperLeak && !tiled.stats.helperError, `helpers left the job: ${JSON.stringify(tiled.stats)}`);
    assert.strictEqual(tiled.bytesAfterDestroy, 0, 'destroy freed the job and clone slabs');
    assert.strictEqual(tiled.persistentAfterDestroy, 0);
    assert.strictEqual(tiled.scopesOpen, 0);
    assert.strictEqual(result.worker.refusal, null, 'a dedicated Worker over shared memory may run helpers');
    assert.match(result.pageRefusal, /not in a dedicated Worker/, 'the page thread refuses helpers');
    assert.deepStrictEqual(result.config, { size: 32, helpers: 2 });
    assert(result.initStopped && result.terminations === 1, 'render Worker with rasterTiles config retired');
    console.log(`PASS raster tiles web: exact ${tiled.color}, ${tiled.stats.parallelFlushes}/${tiled.stats.flushes} parallel flushes,` +
      ` helpers retired, page refuses (${result.pageRefusal}), render-init config ok`);
  } finally { if (browser) await browser.close(); await closeServer(server); }
})().catch(error => { console.error(error); process.exitCode = 1; });
