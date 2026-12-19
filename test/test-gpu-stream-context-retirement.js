'use strict';
// Authored WebGL interface model, real decoder/compiler/backend/executor.
// Models context generations and deferred deletion, not pixels or GPU work.
const assert = require('node:assert/strict');
const GS = require('../lib/gpu-stream');
const { WebGLBackend } = require('../lib/gpu-backend');
const { Executor } = require('../lib/gpu-stream-webgl');
const { makeProducer } = require('./gpu-stream-fixture');
const C = GS.CONST;

const { webgl } = require('./helpers/glide-webgl-model.cjs');

// mov r0, c0, with no vertex shader: this exercises a different lifetime
// boundary from the maintained vertex-shader RELEASE controls.
const ps = new Uint8Array(160), dv = new DataView(ps.buffer);
[0x44534952, 1, 1, 0xffff0104, 1, 5, 160, 1,
  1, 1, 2, 0, 0, 0, 15, 1, 2, 0, 0xe4, 0].forEach((v, i) => dv.setUint32(i * 4, v, true));
function owner(instrumentation, ownsBackend) {
  const { gl, s } = instrumentation;
  const listeners = new Map();
  const canvas = { width: 4, height: 4, getContext: name => name === 'webgl2' ? gl : null,
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); } };
  const backend = ownsBackend ? undefined : new WebGLBackend(canvas, { apiVersion: 'auto' });
  const ex = new Executor({ canvas, backend });
  const p = makeProducer({ ringBytes: 4096, arenaBytes: 4096 }), ring = p.ring();
  const drain = () => GS.drain([ring], ex);
  function emit(name, fields, extra) { p.emit(name, fields, extra); drain(); }
  emit('CREATE', { id: 1, kind: C.KIND_RT, fmt: C.FMT_A8B8G8R8, width: 4, height: 4, levels: 1 });
  const elements = new Uint8Array(8);
  elements[1] = C.VTYPE_FLOAT4; elements[2] = C.USAGE_POSITIONT;
  emit('LAYOUT', { id: 2, stride: 16, count: 1 }, elements);
  emit('SHADER', { id: 3, stage: 1, ir_bytes: ps.length }, ps);
  emit('TARGETS', { color: 1 });
  emit('RASTER', { cull: 1, zfunc: 8, alpha_func: 8, fill: 3, colormask: 15,
    scissor_right: 4, scissor_bottom: 4 });
  function queue(triangles = false) {
    const bytes = new Float32Array(triangles ? [0,0,0,1, 4,0,0,1, 0,4,0,1] : [1,1,0,1]);
    const voff = p.arenaAlloc(bytes.byteLength);
    p.arenaView(voff, bytes.byteLength).set(new Uint8Array(bytes.buffer));
    return p.emit('DRAW_UP', { ps: 3, layout: 2, stride: 16, voff,
      prim: triangles ? C.PRIM_TRIANGLELIST : C.PRIM_POINTLIST,
      count: bytes.length / 4, vcount: bytes.length / 4 });
  }
  function draw(triangles) { queue(triangles); drain(); return s.current; }
  return { ex, backend: ex.backend, p, drain, queue, draw, emit, s, listeners };
}
function empty(o) {
  assert.equal(o.ex.res.size, 0);
  assert.equal(o.ex.target, null);
  assert.equal(o.backend._programs.size, 0);
  assert.equal(o.backend._buffers.size, 0);
  assert.equal(o.backend._textures.size, 0);
  assert.equal(o.backend._currentProgram, null);
}

// Ordinary link failure must not publish a half-program or consume the next
// queued draw. Previously submitted work keeps its program until completion.
{
  const w = webgl(), o = owner(w, false), other = owner(webgl(), true);
  const live = o.draw(), otherLive = other.draw();
  w.s.failLink = true;
  const read = o.p.load('read_pos'), done = o.p.load('done_seq');
  const failing = o.queue(true); o.queue();
  assert.throws(o.drain, /program link failed/);
  assert.equal(o.p.load('error_seq'), failing);
  assert.equal(o.p.load('error_code'), GS.ERR.EXECUTOR);
  assert.equal(o.p.load('read_pos'), read); assert.equal(o.p.load('done_seq'), done);
  assert.equal(o.ex.res.get(3).variants.size, 1);
  assert.deepEqual([...o.backend._programs], [live]);
  assert.equal(w.s.current, live); assert.deepEqual(w.s.queued, [live]);
  assert.equal(w.s.shaderDeletes, 4); assert.equal(w.s.programDeletes, 1);
  o.ex.close(); o.ex.close(); o.backend.destroy(); empty(o);
  assert.equal(w.s.current, null);
  assert(w.s.objects.has(live), 'submitted draw retains its deleted program');
  w.s.finish(); assert.equal(w.s.objects.size, 0);
  assert.equal(w.s.programDeletes, 2); assert.deepEqual(w.s.errors, []);
  assert.equal(other.draw(), otherLive, 'failed owner cannot retire another context');
  other.ex.close(); other.s.finish(); empty(other);
}
console.log('PASS link failure: unpublished half-program, stopped queue, deferred draw lifetime, independent owner');

for (const ownsBackend of [false, true]) for (const detection of ['entry', 'link', 'frame-error', 'close', 'event']) {
  const w = webgl(), old = owner(w, ownsBackend), peer = owner(webgl(), true);
  const retired = old.draw(), peerLive = peer.draw();
  if (detection === 'event') {
    old.queue(); w.s.lose(); old.listeners.get('webglcontextlost')();
  } else if (detection === 'close') {
    old.queue();
    w.s.lose(); old.ex.close();
  } else {
    const read = old.p.load('read_pos'), done = old.p.load('done_seq');
    if (detection === 'link') w.s.loseOnLink = true;
    else if (detection === 'entry') w.s.lose();
    const seq = detection === 'frame-error'
      ? old.p.emit('PRESENT', { rt: 1, w: 4, h: 4 }) : old.queue(detection === 'link');
    old.queue();
    if (detection === 'frame-error') {
      // Some implementations surface loss through getError first.
      w.s.error = w.gl.CONTEXT_LOST_WEBGL;
      assert.throws(old.drain, /context lost/);
      w.s.lose();
    } else assert.throws(old.drain, /context lost|program link failed/);
    assert.equal(old.p.load('error_seq'), seq);
    assert.equal(old.p.load('read_pos'), read); assert.equal(old.p.load('done_seq'), done);
  }
  w.s.restore(); w.s.loseOnLink = false;
  const restoredCalls = w.s.calls.length;
  assert.throws(() => old.ex.execute({ op: GS.OP.MARK, name: 'MARK', seq: 99, fields: {} }), /closed|context lost/,
    'a valid no-op is refused before decoding or context access after retirement');
  assert.throws(() => old.ex.execute({ op: GS.OP.DRAW_UP, name: 'DRAW_UP', seq: 100 }), /closed|context lost/);
  assert.equal(w.s.calls.length, restoredCalls, 'observed loss stays terminal before delayed close');
  const fresh = owner(w, ownsBackend), live = fresh.draw();
  assert.equal(live.id, retired.id, 'restored context deliberately reuses numeric names');
  const framebuffer = w.s.framebuffer, calls = w.s.calls.length;
  old.ex.close(); old.ex.close(); old.backend.destroy(); old.backend.destroy(); empty(old);
  assert.equal(old.listeners.size, 0, 'close detaches the retired canvas listener');
  assert.equal(w.s.calls.length, calls, `${detection}: old teardown makes no restored-context calls`);
  assert.equal(w.s.current, live); assert.equal(w.s.framebuffer, framebuffer);
  assert.deepEqual(w.s.errors, [], `${detection}: no invalid old-generation handles`);
  assert.throws(old.drain, /already failed|closed|context lost/, 'old queued work cannot resume after restoration');
  assert.throws(() => old.ex.execute({ op: GS.OP.DRAW_UP, name: 'DRAW_UP', seq: 100 }), /closed|context lost/);
  assert.equal(w.s.calls.length, calls, 'retired queue cannot touch the new owner');
  assert.equal(fresh.draw(), live); assert.equal(peer.draw(), peerLive);
  fresh.ex.close(); fresh.backend.destroy(); w.s.finish(); empty(fresh);
  peer.ex.close(); peer.s.finish(); empty(peer);
  assert.equal(w.s.objects.size, 0);
}
console.log('PASS context loss: 10 owned/borrowed entry/link/frame-error/close/event controls; delayed teardown, restored owner and queued-draw isolation; no GPU/game/perf claim');
