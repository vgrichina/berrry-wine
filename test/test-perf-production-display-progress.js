'use strict';

// Exercise the actual CLI scheduling bodies with the production host,
// compositor and DirectDraw observer. Authored pixels only; no game or VM.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {Win98Renderer} = require('../lib/renderer.js');
const {createCanvas} = require('../lib/raster-canvas.js');
const {createHostImports} = require('../lib/host-imports.js');
const {registerHostParts} = require('../lib/snapshot/host-parts.js');
const {createSnapshotRegistry} = require('../lib/snapshot/registry.js');
const F = require('../lib/snapshot/format.js');
const D = require('../tools/perf-original-directdraw-adapter.cjs');
const source = fs.readFileSync(require.resolve('./run.js'), 'utf8');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-display-progress-'));

function body(from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert(start >= 0 && end > start, 'production CLI scheduling body exists');
  return source.slice(start, end);
}
const getArg = body('const getArg = (name, def) => {', '\nconst getArgs =');
const declarations = ['REPAINT_EVERY', 'DX_PRESENT_MIN_MS', 'LIVE_PRESENT'].map(name => {
  const match = source.match(new RegExp('const ' + name + ' = [\\s\\S]*?;'));
  assert(match, name + ' production declaration exists');
  return match[0];
}).join('\n');
const present = body('  const presentDxIfDirty = (minMs) => {', '\n  // ...but only if');
const schedule = body('    if (LIVE_PRESENT) presentDxIfDirty(DX_PRESENT_MIN_MS);', '\n    // Audio keeps playing');
const makeLoop = new Function('args', 'renderer', 'base', 'dxPresent', `
  const FRAME_STATS = false, LATENCY_STATS = false;
  const hasFlag = name => args.includes('--' + name);
  ${getArg}
  ${declarations}
  ${present}
  return batch => { ${schedule} };
`);

// Authored 32-bit DIB is B,G,R,A; the complete 8x8 scanout is RGBA.
// Compute expected pixels without querying the host's converted layer.
function pixelHash(value) {
  const expected = Buffer.alloc(8 * 8 * 4);
  for (let p = 0; p < expected.length; p += 4) {
    expected[p + 2] = value; expected[p + 3] = 255;
  }
  return createHash('sha256').update(expected).digest('hex');
}

function run(name, args, directDraw = true) {
  const dir = path.join(root, name); fs.mkdirSync(dir);
  const renderer = new Win98Renderer(createCanvas(8, 8));
  const {BASE} = require('../lib/region-map.generated.js');
  const memory = {buffer: new ArrayBuffer(BASE.DX_OBJECTS + 16384 * 32)};
  const ex = {get_present_frame_ends: () => 0, get_main_hwnd: () => 7};
  renderer.wasm = {exports: ex}; renderer.wasmMemory = memory;
  renderer.windows[7] = {hwnd: 7, x: 0, y: 0, w: 8, h: 8, visible: true,
    isChild: false, style: 0, zOrder: 7, wasm: renderer.wasm, wasmMemory: memory};
  const ctx = {getMemory: () => memory.buffer, exports: ex, renderer, sharedGdi: {}};
  const base = createHostImports(ctx), registry = createSnapshotRegistry();
  registerHostParts({registry, ctx, ...base, renderer});
  const adapter = D.attach({renderer, ctx, ...base, registry, identity: {authoredFixture: true}});
  const dv = new DataView(memory.buffer), entry = BASE.DX_OBJECTS + 3 * 32, bits = 0x20000;
  if (directDraw) {
    dv.setUint32(entry, 2, true);
    for (const [offset, value] of [[12, 8], [14, 8], [16, 32], [18, 32]]) dv.setUint16(entry + offset, value, true);
    dv.setUint32(entry + 20, bits, true); dv.setUint32(entry + 28, 1, true);
  } else {
    assert.equal(base.host.gdi_surface_create(7, 8, 8, 32, bits, 32, 1, 0, 0), 1);
    assert.equal(base.host.gdi_surface_attach(7, 7), 1);
  }
  const dxPresent = {dirty: false, lastAt: 0n, now: () => 1000000000n};
  const loop = makeLoop(args, renderer, base, dxPresent);
  function upload(value) {
    const bytes = new Uint8Array(memory.buffer, bits, 256);
    for (let p = 0; p < bytes.length; p += 4) bytes.set([value, 0, 0, 255], p);
    if (directDraw) dxPresent.dirty = true;
    else assert.equal(base.host.gdi_surface_upload(7, 0, 0, 8, 8), 1);
  }
  function endpoint(batch) {
    const enc = registry.get('renderer').save(), file = path.join(dir, batch + '.wasnap');
    F.writeSnapshot(file, [{tag: 'HOST', id: 'renderer', data: Buffer.concat([
      Buffer.from('{"v":1}\0'), F.encodeHost(enc.json, enc.blobs)])}]);
    return {file, boundary: {batch, presentation: {directDraw: adapter.endpoint(batch, file)}}};
  }
  try {
    // Establish a real initial display before the measured loop. No forced
    // repaint or capture hook is used to create in-window publications.
    upload(1);
    if (directDraw) {assert.equal(base.gdi.presentBestDxOffscreen(true), 1); dxPresent.dirty = false;}
    renderer.flushRepaint();
    const start = endpoint(4300), startSequence = renderer._immutablePublicationSequence;
    for (let batch = 4300; batch < 4500; batch++) { upload(batch % 251); loop(batch); }
    const end = endpoint(4500), ledger = adapter.finish();
    const report = D.validateChain(ledger, [start.boundary, end.boundary], [start.file, end.file]);
    assert.equal(report.publications, renderer._immutablePublicationSequence - startSequence);
    assert.equal(report.logicalGameFrames, null); assert.equal(report.physicalFPS, null);
    for (const [i, event] of ledger.events.entries()) {
      assert.equal(event.width, 8); assert.equal(event.height, 8);
      if (directDraw) {
        assert.equal(event.directDraw.length, 1);
        assert.equal(event.directDraw[0].kind, 'directdraw-frame-layer');
        assert.equal(event.directDraw[0].hwnd, 7);
        assert.equal(event.directDraw[0].slot, 3);
        if (i) assert(event.directDraw[0].copyGeneration > ledger.events[i - 1].directDraw[0].copyGeneration,
          'each completed display uses a fresh DirectDraw copy');
      } else assert.deepEqual(event.directDraw, []);
      assert.equal(event.pixelsSha256, pixelHash((4300 + i) % 251),
        'complete publication must contain the newly authored pixels');
      assert.notEqual(event.pixelsSha256, pixelHash(i ? (4299 + i) % 251 : 1),
        'stale source pixels cannot satisfy publication progress');
    }
    adapter.release();
    // Ordinary dirty-gated flushing must not publish the unchanged frame.
    const sequence = renderer._immutablePublicationSequence;
    dxPresent.dirty = false; loop(4500); loop(4501);
    assert.equal(renderer._immutablePublicationSequence, sequence);
    return {name, ...report};
  } finally {ctx.stopAudio();}
}

try {
  const sparse = run('suppressed', ['--live-present', '--repaint-every=1000000']);
  console.log(JSON.stringify(sparse));
  assert.equal(sparse.presentations, 0);
  assert.equal(sparse.publications, 0);
  if (process.argv.includes('--red')) assert(sparse.presentations >= 100, 'RED: suppressed production cadence cannot admit active100');
  const unthrottledSparse = run('unthrottled-suppressed',
    ['--live-present', '--repaint-every=1000000', '--dx-present-min-ms=0']);
  assert.equal(unthrottledSparse.presentations, 0);
  assert.equal(unthrottledSparse.publications, 0, 'removing upload throttle cannot repair suppressed composition');
  const disabled = run('disabled', []);
  assert.equal(disabled.presentations, 0); assert.equal(disabled.publications, 0);
  for (const [name, args] of [ ['default-repaint', ['--live-present', '--dx-present-min-ms=0']],
    ['explicit', ['--live-present', '--repaint-every=1', '--dx-present-min-ms=0']],
    ['implicit-live', ['--repaint-every=1', '--dx-present-min-ms=0']] ]) {
    const report = run(name, args);
    assert.equal(report.presentations, 200); assert.equal(report.publications, 200);
    console.log(JSON.stringify(report));
  }
  const gdi = run('gdi-only', ['--live-present', '--repaint-every=1', '--dx-present-min-ms=0'], false);
  assert.equal(gdi.publications, 200); assert.equal(gdi.presentations, 0);
  console.log('PASS production CLI scheduling: sparse RED, genuine DirectDraw GREEN, GDI exclusion and no idle duplicate compositions; no logical FPS claim');
} finally {fs.rmSync(root, {recursive: true, force: true});}
