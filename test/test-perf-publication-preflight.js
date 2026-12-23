'use strict';

// Authored compositor traffic, no original media or retained run dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Win98Renderer} = require('../lib/renderer.js');
const {createCanvas} = require('../lib/raster-canvas.js');
const {createHostImports} = require('../lib/host-imports.js');
const {registerHostParts} = require('../lib/snapshot/host-parts.js');
const {createSnapshotRegistry} = require('../lib/snapshot/registry.js');
const F = require('../lib/snapshot/format.js');
const D = require('../tools/perf-original-directdraw-adapter.cjs');
const {configure} = require('../tools/perf-publication-preflight.cjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'publication-preflight-'));
const moduleFile = path.join(tmp, 'authored.wasm');
const bytes = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
fs.writeFileSync(moduleFile, bytes);
const baseArgs = ['--no-build', '--live-present', '--wasm=' + moduleFile,
  '--max-batches=500', '--max-seconds=30'];
function config(name, extra = {}) {
  const c = {kind: 'diagnostic-directdraw-eligibility-v1', directory: path.join(tmp, name),
    startBatch: 10, endBatch: 210, ...extra};
  const file = path.join(tmp, name + '.json'); fs.writeFileSync(file, JSON.stringify(c));
  return {c, flag: '--perf-publication-preflight=' + file};
}
function snapshot(registry, file) {
  const encoded = registry.get('renderer').save();
  F.writeSnapshot(file, [{tag: 'HOST', id: 'renderer', data: Buffer.concat([
    Buffer.from('{"v":1}\0'), F.encodeHost(encoded.json, encoded.blobs)])}]);
}
function fixture(name, count, directDraw = true) {
  const {c, flag} = config(name), args = [...baseArgs, flag];
  const observer = configure(args);
  assert.deepEqual(observer.executionArgs, baseArgs);
  assert(args.includes('--snapshot-save-exit'));
  assert.equal(observer.instantiate, undefined, 'diagnostic must not wrap instances');
  assert.throws(() => observer.complete({terminationSignal: null}), /complete unsignaled/);
  const renderer = new Win98Renderer(createCanvas(8, 8));
  const {BASE} = require('../lib/region-map.generated.js');
  const memory = {buffer: new ArrayBuffer(BASE.DX_OBJECTS + 16384 * 32)};
  const ex = {get_present_frame_ends() {throw Error('preview counter is not eligibility');}, get_main_hwnd: () => 7};
  renderer.wasm = {exports: ex}; renderer.wasmMemory = memory;
  renderer.windows[7] = {hwnd: 7, x: 0, y: 0, w: 8, h: 8, visible: true,
    isChild: false, style: 0, zOrder: 7, wasm: renderer.wasm, wasmMemory: memory};
  const ctx = {getMemory: () => memory.buffer, exports: ex, renderer, sharedGdi: {}};
  const base = createHostImports(ctx), registry = createSnapshotRegistry();
  registerHostParts({registry, ctx, ...base, renderer});
  observer.attach({sourceBytes: bytes, memory, ctx, base, renderer, registry});
  const dv = new DataView(memory.buffer), entry = BASE.DX_OBJECTS + 3 * 32, bits = 0x20000;
  if (directDraw) {
    dv.setUint32(entry, 2, true);
    for (const [offset, value] of [[12, 8], [14, 8], [16, 32], [18, 32]]) dv.setUint16(entry + offset, value, true);
    dv.setUint32(entry + 20, bits, true); dv.setUint32(entry + 28, 1, true);
  } else {
    assert.equal(base.host.gdi_surface_create(7, 8, 8, 32, bits, 32, 1, 0, 0), 1);
    assert.equal(base.host.gdi_surface_attach(7, 7), 1);
  }
  function publish(value) {
    const data = new Uint8Array(memory.buffer, bits, 256);
    for (let p = 0; p < data.length; p += 4) data.set([value, 0, 0, 255], p);
    if (directDraw) assert.equal(base.gdi.presentBestDxOffscreen(true), 1);
    else assert.equal(base.host.gdi_surface_upload(7, 0, 0, 8, 8), 1);
    renderer.flushRepaint();
  }
  try {
    publish(1); // Establish the display outside the declared window.
    snapshot(registry, path.join(c.directory, 'start.wasnap')); observer.top(10);
    for (let i = 0; i < count; i++) publish(i + 2);
    snapshot(registry, path.join(c.directory, 'end.wasnap')); observer.top(210);
    observer.complete({terminationSignal: null});
    assert.throws(() => observer.top(211), /actual restore|execution after/);
    assert.throws(() => observer.complete({terminationSignal: null}), /complete unsignaled/);
    assert.equal(renderer.repaint, Win98Renderer.prototype.repaint, 'adapter released at END');
    const result = JSON.parse(fs.readFileSync(path.join(c.directory, 'eligibility.json')));
    const ledger = JSON.parse(fs.readFileSync(path.join(c.directory, 'directdraw-ledger.json')));
    const boundaries = ledger.endpoints.map(e => ({batch: e.batch, presentation: {directDraw: e.cursor}}));
    const report = D.validateChain(ledger, boundaries,
      ['start.wasnap', 'end.wasnap'].map(f => path.join(c.directory, f)));
    assert.equal(result.publications, count);
    assert.equal(result.presentedFrames, directDraw ? count : 0);
    assert.equal(result.presentedFrames, report.presentations);
    assert.equal(result.eligible, directDraw && count >= 100);
    assert.equal(result.diagnosticOnly, true);
    for (const key of ['original', 'record', 'entry']) assert.equal(result[key], false);
    assert.equal(result.physicalFPS, null);
    assert.equal(result.mandatoryIndependentProductionStateAndCrossingChecks, true);
    const damaged = structuredClone(ledger);
    if (damaged.events.length) {
      damaged.events[0].directDraw = [{hwnd: 7, kind: 'canonical-directdraw'}];
      damaged.events[0].pixelsSha256 = 'f'.repeat(64);
      assert.throws(() => D.validateChain(damaged, boundaries,
        ['start.wasnap', 'end.wasnap'].map(f => path.join(c.directory, f))), /publication chain/);
    }
  } finally {ctx.stopAudio();}
}
try {
  for (const bad of ['--perf-original=x', '--perf-record=x', '--threads', '--control-stdin',
    '--frozen', '--snapshot-save=x', '--replay-record=x', '--gdi-display-audit']) {
    const {flag} = config('reject-' + bad.replace(/\W/g, ''));
    assert.throws(() => configure([...baseArgs, bad, flag]), /exclusive cooperative/);
  }
  const {flag} = config('missing-recipe');
  assert.throws(() => configure([...baseArgs, '--snapshot-load=missing.wasnap', flag]), /exact earned recipe/);
  const invalid = config('invalid-window', {endBatch: 10});
  assert.throws(() => configure([...baseArgs, invalid.flag]), /exact window/);
  fixture('insufficient', 99);
  fixture('eligible', 100);
  fixture('gdi-only', 110, false);
  fixture('zero-publications', 0);
  console.log('PASS diagnostic publication preflight: exact99/100, GDI110 exclusion, zero, tamper, closure, conflicts; no preview/ORIGINAL authority');
} finally {fs.rmSync(tmp, {recursive: true, force: true});}
