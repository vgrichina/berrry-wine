'use strict';
// tl;dr: the live GPU renderer switch (lib/gpu-stream-switch.js) on a
// synthetic D3D9-shaped scene. A producer (test/gpu-stream-fixture.js) emits
// eight frames: static VBUF/IBUF geometry, a 2-level texture, an offscreen
// RT filled once and sampled every frame, pixel constants, a D24S8 depth
// test, a CLEAR per frame. Run 1 starts on executor A, asks for B after
// frame 3 and for A again after frame 6; run 2 is a fresh launch on B and
// run 3 a fresh launch on A. Frames 5-6 must match the fresh B frames and
// frames 8 the fresh A frames: what the guest sees after a switch is what a
// launch on that executor would have shown. With headless GL, A is WebGL and
// B software (both ways); without it, both are software and the test still
// proves the rebuild. Also: a quality change lands at the next PRESENT,
// a capability the new executor lacks refuses the switch and restores the
// caps block, and the depth target drawn since its clear is reported lost.
const assert = require('assert');
const path = require('path');
const GS = require('../lib/gpu-stream');
const Switch = require('../lib/gpu-stream-switch');
const { makeProducer } = require('./gpu-stream-fixture');
const { bootRenderHarness } = require('./render-helper');
const SoftwareExec = require('../lib/gpu-stream-software');
const scenario = require('./gpu-stream-webgl-scenario');

const { CONST, OP } = GS;
const W = 64, H = 64;
const ID = { RT: 1, DS: 2, OFF: 3, LAYOUT: 10, FLAT: 11, TEX: 12, SAMP: 13, TEX4: 14, VB: 15, IB: 16 };
const S = 28;   // POSITIONT f4 @0, COLOR0 D3DCOLOR @16, TEXCOORD0 f2 @20
const FLAT_IR = scenario.irShader([[1, 0x801F0000, 0x90E40000]]);   // mov r0_sat, v0
const TEX_IR = scenario.TEX_IR;                                      // texld r0, t0; mul r0_sat, r0, v0

function scene(p) {
  const arenaPut = (bytes) => {
    const pos = p.arenaAlloc(bytes.length);
    p.arenaView(pos, bytes.length).set(bytes);
    return pos;
  };
  const elems = (list) => {
    const out = new Uint8Array(list.length * 8), dv = new DataView(out.buffer);
    list.forEach(([usage, index, type, offset], i) => {
      dv.setUint8(i * 8 + 1, type); dv.setUint8(i * 8 + 2, usage); dv.setUint8(i * 8 + 3, index); dv.setUint16(i * 8 + 4, offset, true);
    });
    return out;
  };
  const pack = (verts) => {
    const out = new Uint8Array(verts.length * S), dv = new DataView(out.buffer);
    verts.forEach(([x, y, z, argb, s = 0, t = 0], i) => {
      const o = i * S;
      dv.setFloat32(o, x, true); dv.setFloat32(o + 4, y, true); dv.setFloat32(o + 8, z, true); dv.setFloat32(o + 12, 1, true);
      dv.setUint32(o + 16, argb >>> 0, true); dv.setFloat32(o + 20, s, true); dv.setFloat32(o + 24, t, true);
    });
    return out;
  };
  const quad = (x0, y0, x1, y1, z, argb) => [[x0, y0, z, argb, 0, 0], [x1, y0, z, argb, 1, 0], [x0, y1, z, argb, 0, 1], [x1, y1, z, argb, 1, 1]];
  const upload = (id, w, h, bytes, level = 0) =>
    p.emit('UPLOAD', { id, level, w, h, pitch: w * 4, src: arenaPut(bytes), bytes: bytes.length });
  const raster = (o = {}) => p.emit('RASTER', Object.assign({
    depth_mode: CONST.DEPTH_Z, zfunc: 4, zwrite: 1, cull: 1, blend: 0, src_rgb: 2, dst_rgb: 1, src_alpha: 2, dst_alpha: 1,
    blend_op: 1, blend_op_alpha: 1, alpha_func: 8, colormask: 15, fill: 3,
    scissor_left: 0, scissor_top: 0, scissor_right: W, scissor_bottom: H }, o));
  const bindTex = (slot, texture) => {
    const t = new Uint8Array(12), dv = new DataView(t.buffer);
    dv.setUint32(0, slot, true); dv.setUint32(4, texture, true); dv.setUint32(8, texture ? ID.SAMP : 0, true);
    p.emit('BIND', { count: 1 }, t);
  };

  function setup() {
    p.emit('CREATE', { id: ID.RT, kind: CONST.KIND_RT, fmt: CONST.FMT_A8B8G8R8, levels: 1, width: W, height: H });
    p.emit('CREATE', { id: ID.DS, kind: CONST.KIND_DS, fmt: CONST.FMT_D24S8, levels: 1, width: W, height: H });
    p.emit('CREATE', { id: ID.OFF, kind: CONST.KIND_RT, fmt: CONST.FMT_A8B8G8R8, levels: 1, width: 4, height: 4 });
    p.emit('LAYOUT', { id: ID.LAYOUT, count: 3, stride: S }, elems([[CONST.USAGE_POSITIONT, 0, CONST.VTYPE_FLOAT4, 0],
      [CONST.USAGE_COLOR, 0, CONST.VTYPE_D3DCOLOR, 16], [CONST.USAGE_TEXCOORD, 0, CONST.VTYPE_FLOAT2, 20]]));
    p.emit('SHADER', { id: ID.FLAT, stage: 1, ir_bytes: FLAT_IR.length }, FLAT_IR);
    p.emit('SHADER', { id: ID.TEX, stage: 1, ir_bytes: TEX_IR.length }, TEX_IR);
    p.emit('SAMPLER', { id: ID.SAMP, address_u: 3, address_v: 3, min: 1, mag: 1 });
    // A 4x4 checker, two levels.
    p.emit('CREATE', { id: ID.TEX4, kind: CONST.KIND_TEX2D, fmt: CONST.FMT_A8B8G8R8, levels: 2, width: 4, height: 4 });
    const checker = new Uint8Array(64);
    for (let i = 0; i < 16; i++) checker.set(((i ^ (i >> 2)) & 1) ? [255, 255, 0, 255] : [0, 128, 255, 255], i * 4);
    upload(ID.TEX4, 4, 4, checker);
    upload(ID.TEX4, 2, 2, new Uint8Array([9, 9, 9, 255, 90, 90, 90, 255, 180, 180, 180, 255, 255, 0, 255, 255]), 1);
    // Static geometry, uploaded once: a textured quad on the left half.
    const vb = pack(quad(4, 8, 30, 56, 0.5, 0xffffffff));
    p.emit('CREATE', { id: ID.VB, kind: CONST.KIND_VBUF, fmt: 0, levels: 1, width: vb.length, height: 1, size: vb.length });
    p.emit('UPLOAD', { id: ID.VB, w: vb.length, h: 1, pitch: vb.length, src: arenaPut(vb), bytes: vb.length });
    const ib = new Uint8Array(new Uint16Array([0, 1, 2, 1, 3, 2]).buffer);
    p.emit('CREATE', { id: ID.IB, kind: CONST.KIND_IBUF, fmt: 0, levels: 1, width: ib.length, height: 1, size: ib.length });
    p.emit('UPLOAD', { id: ID.IB, w: ib.length, h: 1, pitch: ib.length, src: arenaPut(ib), bytes: ib.length });
    // The offscreen RT is filled once (an UPLOAD, then a flat quad over its
    // top half) and sampled every frame: only the executor holds it.
    const off = new Uint8Array(64);
    for (let i = 0; i < 16; i++) off.set([i * 16, 255 - i * 16, 77, 255], i * 4);
    upload(ID.OFF, 4, 4, off);
    p.emit('TARGETS', { color: ID.OFF, depth: 0 });
    raster({ depth_mode: CONST.DEPTH_OFF, zwrite: 0, scissor_right: 4, scissor_bottom: 4 });
    p.emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLESTRIP, ps: ID.FLAT, layout: ID.LAYOUT, voff: arenaPut(pack(quad(0, 0, 4, 2, 0, 0xff20c040))),
      stride: S, count: 4, vcount: 4 });
    // Sticky state the frames never re-send: pixel constants, the main targets.
    p.emit('CONSTS', { stage: CONST.STAGE_PS, first: 0, count: 2 }, new Uint8Array(new Float32Array([0.25, 0.5, 0.75, 1, 1, 0, 0, 1]).buffer));
    p.emit('TARGETS', { color: ID.RT, depth: ID.DS });
  }
  let stamp = 0;
  function frame(k) {
    p.emit('CLEAR', { mask: CONST.CLEAR_COLOR | CONST.CLEAR_DEPTH | CONST.CLEAR_STENCIL, colormask: 15,
      rgba: 0xff000000 | (k * 20), z: 1, stencil: 0, right: W, bottom: H });
    raster();
    bindTex(0, ID.TEX4);
    p.emit('DRAW', { prim: CONST.PRIM_TRIANGLELIST, ps: ID.TEX, layout: ID.LAYOUT, vbuf: ID.VB, voff: 0, stride: S,
      ibuf: ID.IB, ioff: 0, index_size: 2, count: 6, vcount: 4 });
    // The offscreen RT as a texture on the right half, behind a depth-tested
    // flat bar that moves with k.
    bindTex(0, ID.OFF);
    p.emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLESTRIP, ps: ID.TEX, layout: ID.LAYOUT,
      voff: arenaPut(pack(quad(34, 8, 60, 56, 0.6, 0xffffffff))), stride: S, count: 4, vcount: 4 });
    p.emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLESTRIP, ps: ID.FLAT, layout: ID.LAYOUT,
      voff: arenaPut(pack(quad(0, 20 + k * 3, W, 28 + k * 3, k % 2 ? 0.4 : 0.7, 0xff8040c0))), stride: S, count: 4, vcount: 4 });
    p.emit('PRESENT', { rt: ID.RT, x: 0, y: 0, w: W, h: H, surface: 0x77, stamp: ++stamp });
  }
  return { setup, frame };
}

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none' });
  const hgl = require(path.join(__dirname, '..', 'lib', 'headless-gl'));
  // available() says the module loads; a context can still fail (a sleeping
  // display: no GLFW window). Either way the test runs software <-> software.
  let gl = hgl.available();
  if (gl) {
    try {
      const { createCanvas } = require(path.join(__dirname, '..', 'lib', 'canvas-compat'));
      const { WebGLBackend } = require(path.join(__dirname, '..', 'lib', 'gpu-backend'));
      new WebGLBackend(createCanvas(4, 4)).destroy();
    } catch (error) { gl = false; console.log(`note: headless GL context failed (${error.message})`); }
  }
  let WebGL = null;
  if (gl) {
    const { createCanvas } = require(path.join(__dirname, '..', 'lib', 'canvas-compat'));
    const { WebGLBackend } = require(path.join(__dirname, '..', 'lib', 'gpu-backend'));
    const { Executor } = require(path.join(__dirname, '..', 'lib', 'gpu-stream-webgl'));
    WebGL = (onPresent) => { const canvas = createCanvas(W, H); return new Executor({ canvas, backend: new WebGLBackend(canvas), onPresent }); };
  } else console.log(`note: no headless GL context (${hgl.available() ? 'context creation failed' : hgl.unavailableReason()}): switching software <-> software`);
  const Software = (onPresent, quality) => new SoftwareExec.Executor({ getExports: () => e, getMemory: () => memory.buffer,
    softwareQuality: quality, onPresent });
  const A = { name: gl ? 'webgl' : 'software', make: WebGL || Software };
  const B = { name: 'software', make: Software };

  // One run: frames 1..8; switches[k] = executor to switch to after frame k
  // (it lands at frame k+1's PRESENT).
  function run(first, switches = {}) {
    const frames = [], verdicts = [];
    const sink = (k) => (f) => { frames[k] = { w: f.width, h: f.height, px: Uint8Array.from(f.pixels) }; };
    let k = 0;
    const onPresent = (f) => sink(k)(f);
    const p = makeProducer({ ringBytes: 1 << 16, arenaBytes: 1 << 20, buffer: new SharedArrayBuffer(1 << 22) });
    const ring = p.ring();
    let executor = first.make(onPresent);
    ring.writeCaps(executor.caps());
    const sw = new Switch.Switcher({ onSwitch: (r) => verdicts.push(r) });
    const drain = () => {
      GS.drain([ring], executor, { observe: (rec, ex) => {
        const next = sw.observe(rec, ex);
        if (next) { ex.close(); executor = next; }
        return next;
      } });
      p.store('arena_tail', p.load('arena_head'));
    };
    const s = scene(p);
    s.setup(); drain();
    for (k = 1; k <= 8; k++) {
      s.frame(k); drain();
      if (switches[k]) {
        const to = switches[k];
        const r = sw.request(ring, executor, () => {
          const ex = to.make(onPresent);
          return { executor: ex, role: to.name, dispose: () => ex.close() };
        });
        assert.strictEqual(r.status, 'pending', `request after frame ${k}: ${JSON.stringify(r)}`);
      }
    }
    executor.close();
    return { frames, verdicts, ring };
  }
  const same = (a, b, tol) => {
    let bad = 0, worst = 0;
    for (let i = 0; i < a.px.length; i++) { const d = Math.abs(a.px[i] - b.px[i]); worst = Math.max(worst, d); if (d > tol) bad++; }
    return { bad, worst };
  };

  const freshA = run(A), freshB = run(B);
  const live = run(A, { 3: B, 6: A });
  assert.strictEqual(live.verdicts.length, 2, `two switches: ${JSON.stringify(live.verdicts.map(v => v.reason || v.ok))}`);
  assert.deepStrictEqual(live.verdicts.map(v => v.entry && v.entry.role), [B.name, A.name], 'switched to B, then back to A');
  for (const v of live.verdicts) {
    assert.ok(v.ok, `switch failed: ${v.reason}`);
    assert.deepStrictEqual(v.lost, [ID.DS], 'the depth target drawn since its clear is reported lost');
  }
  // Frame 4 is the boundary (still A); 5-6 run on B, 7-8 on A again.
  const want = { 5: freshB, 6: freshB, 7: freshA, 8: freshA };
  // The scene is not trivially equal everywhere: the texture, the offscreen
  // RT and the bar each show, so a lost resource cannot match by accident.
  for (const k of [5, 7]) {
    const colours = new Set();
    const f = live.frames[k];
    for (let i = 0; i < f.px.length; i += 4) colours.add(f.px[i] | f.px[i + 1] << 8 | f.px[i + 2] << 16);
    assert.ok(colours.size >= 8, `frame ${k} shows ${colours.size} colours`);
  }
  for (const [k, fresh] of Object.entries(want)) {
    const d = same(live.frames[k], fresh.frames[k], 0);
    assert.strictEqual(d.bad, 0, `frame ${k} after a live switch differs from a fresh launch: ${d.bad} bytes, worst ${d.worst}`);
  }
  for (const k of [1, 2, 3, 4]) assert.strictEqual(same(live.frames[k], freshA.frames[k], 0).bad, 0, `frame ${k} before the switch`);
  assert.deepStrictEqual(live.ring.caps(), freshA.ring.caps(), 'the caps block is the running executor\'s after switching back');
  console.log(`ok: ${A.name} -> ${B.name} -> ${A.name}, frames 5-8 match fresh launches (${live.verdicts.map(v => `${v.records} records`).join(', ')})`);

  // Software quality: lands on the next PRESENT, not before.
  {
    const p = makeProducer({ ringBytes: 1 << 16, arenaBytes: 1 << 20, buffer: new SharedArrayBuffer(1 << 22) });
    const ring = p.ring();
    const ex = Software(() => {}, 'exact');
    const sw = new Switch.Switcher();
    const s = scene(p);
    s.setup(); GS.drain([ring], ex, { observe: (r, x) => sw.observe(r, x) });
    sw.requestQuality('fastest');
    assert.strictEqual(ex.native.quality, 0, 'quality unchanged until a PRESENT');
    s.frame(1); GS.drain([ring], ex, { observe: (r, x) => sw.observe(r, x) });
    assert.strictEqual(ex.native.quality, 7, 'fastest after the PRESENT');
    ex.close();
    console.log('ok: software quality applies at the next PRESENT');
  }

  // A capability the running executor stated and the new one lacks: refused,
  // caps block untouched, the candidate disposed.
  {
    const p = makeProducer({ ringBytes: 1 << 16, arenaBytes: 1 << 20, buffer: new SharedArrayBuffer(1 << 22) });
    const ring = p.ring();
    const ex = Software(() => {});
    ring.writeCaps(ex.caps());
    const before = ring.caps();
    const sw = new Switch.Switcher();
    let disposed = false;
    const lacking = { caps: () => Object.assign({}, ex.caps(), { flags: ex.caps().flags & ~CONST.CAP_STENCIL }), close() {} };
    const r = sw.request(ring, ex, () => ({ executor: lacking, dispose: () => { disposed = true; } }));
    assert.strictEqual(r.status, 'refused');
    assert.ok(/capability/.test(r.reason), r.reason);
    assert.ok(disposed, 'refused candidate disposed');
    assert.deepStrictEqual(ring.caps(), before, 'caps block untouched');
    // Depth-readback bits alone (GL's, asked live) do not refuse.
    const noReadback = { caps: () => Object.assign({}, ex.caps(), { flags: ex.caps().flags & ~(CONST.CAP_DS_READBACK | CONST.CAP_DEPTH_READBACK) }), close() {} };
    assert.strictEqual(Switch.capsRefusal(ex.caps(), noReadback.caps()), null);
    ex.close();
    console.log('ok: a missing capability refuses the switch');
  }

  // The keyframe carries the sticky constants exactly.
  {
    const ledger = new Switch.Ledger();
    const p = makeProducer({ ringBytes: 1 << 16, arenaBytes: 1 << 20, buffer: new SharedArrayBuffer(1 << 22) });
    const ex = Software(() => {});
    scene(p).setup();
    GS.drain([p.ring()], ex, { observe: (r) => { ledger.observe(r); } });
    const { chunks } = Switch.keyframe(ledger, ex);
    const recs = [...new GS.DumpReader(Switch.framed(chunks)).records()];
    const consts = recs.filter(r => r.op === OP.CONSTS).map(r => Array.from(GS.decodeConsts(r)));
    assert.deepStrictEqual(consts, [[0.25, 0.5, 0.75, 1, 1, 0, 0, 1]]);
    ex.close();
    console.log('ok: keyframe carries the pixel constants');
  }
  console.log('PASS test-gpu-stream-live-switch');
})().catch((error) => { console.error(error); process.exit(1); });
