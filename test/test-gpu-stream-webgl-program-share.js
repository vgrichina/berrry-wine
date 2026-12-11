'use strict';
// tl;dr: the WebGL GPU-stream executor links one GL program per distinct
// final (vertex, fragment) source, not one per SHADER id. A front end that
// evicts a compiled shader from its own cache and later re-emits it (a new
// id, the same IR) gets the program it had back, with no compile and no
// link: GTA III's D3D8 front end re-emitted 15-84 shaders a frame on
// Callahan Bridge, and each relink's synchronous status queries took 87% of
// the render worker (scratch/runs/20261211T0250Z-gta3-perf). A program no
// live shader uses is retired, kept for `retiredPrograms` more retirements,
// and only then deleted.
//
// Runs on a stub GL (a Proxy that accepts every call and counts links,
// program deletes and COMPILE_STATUS queries), so it needs no display.
//
//   node test/test-gpu-stream-webgl-program-share.js

const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const GS = require(path.join(ROOT, 'lib', 'gpu-stream'));
const { WebGLBackend } = require(path.join(ROOT, 'lib', 'gpu-backend'));
const { Executor } = require(path.join(ROOT, 'lib', 'gpu-stream-webgl'));
const { makeProducer } = require('./gpu-stream-fixture');
const { irShader } = require('./gpu-stream-webgl-scenario');

const { CONST } = GS;
const W = 16, H = 16;

function stubGL() {
  const enums = new Map([['NO_ERROR', 0], ['TEXTURE0', 0x84C0], ['COLOR_ATTACHMENT0', 0x8CE0],
    ['TEXTURE_CUBE_MAP_POSITIVE_X', 0x8515]]);
  let nextEnum = 0x10000, nextObj = 1;
  const count = { links: 0, deletes: 0, compileStatus: 0 };
  const methods = {
    getError: () => 0,
    isContextLost: () => false,
    getParameter: (p) => (p === gl.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00'
      : p === gl.VERSION ? 'WebGL 2.0 (stub)' : p === gl.RENDERER || p === gl.VENDOR ? 'stub' : 4096),
    getExtension: () => null,
    getSupportedExtensions: () => [],
    getContextAttributes: () => ({ stencil: true, depth: true, alpha: false, antialias: false }),
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getShaderParameter: () => { count.compileStatus++; return true; },
    getProgramParameter: (_p, pname) => (pname === gl.ACTIVE_UNIFORMS || pname === gl.ACTIVE_ATTRIBUTES ? 0 : true),
    linkProgram: () => { count.links++; },
    deleteProgram: () => { count.deletes++; },
    getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    getAttribLocation: () => 0,
    getUniformLocation: () => ({ id: nextObj++ }),
    getRenderbufferParameter: (_t, pname) => (pname === gl.RENDERBUFFER_STENCIL_SIZE ? 8 : 24),
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    fenceSync: () => ({ id: nextObj++ }),
    clientWaitSync: () => gl.ALREADY_SIGNALED,
    getQueryParameter: () => 0,
  };
  const gl = new Proxy({}, {
    get(target, key) {
      if (typeof key !== 'string') return undefined;
      if (key in methods) return methods[key];
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) {
        if (!enums.has(key)) enums.set(key, nextEnum++);
        return enums.get(key);
      }
      if (key === 'canvas' || key === 'drawingBufferWidth' || key === 'drawingBufferHeight') return undefined;
      if (key.startsWith('__')) return target[key];
      if (key.startsWith('create')) return () => ({ id: nextObj++ });
      return () => undefined;
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  return { gl, count };
}

// r0_sat = c<k>: one distinct fragment program per k.
const constIR = (k) => irShader([[1, 0x801F0000, 0xA0E40000 | k]]);

function session(retiredPrograms) {
  const { gl, count } = stubGL();
  const canvas = { width: W, height: H, getContext: (name) => (name === 'webgl2' ? gl : null) };
  const backend = new WebGLBackend(canvas, { apiVersion: 'auto' });
  const ex = new Executor({ canvas, backend, retiredPrograms });
  const p = makeProducer({ ringBytes: 1 << 16, arenaBytes: 1 << 20, buffer: new SharedArrayBuffer(1 << 22) });
  const ring = p.ring();
  const emit = (op, fields, tail) => p.emit(op, fields, tail);
  const drain = () => { GS.drain([ring], ex); p.store('arena_tail', p.load('arena_head')); };
  emit('CREATE', { id: 1, kind: CONST.KIND_RT, fmt: CONST.FMT_A8B8G8R8, levels: 1, width: W, height: H });
  const elems = new Uint8Array(8);
  const edv = new DataView(elems.buffer);
  edv.setUint8(1, CONST.VTYPE_FLOAT4); edv.setUint8(2, CONST.USAGE_POSITIONT); edv.setUint8(3, 0);
  emit('LAYOUT', { id: 2, count: 1, stride: 16 }, elems);
  emit('TARGETS', { color: 1, depth: 0 });
  emit('RASTER', { depth_mode: 0, zfunc: 8, zwrite: 0, cull: 1, blend: 0, src_rgb: 2, dst_rgb: 1, src_alpha: 2,
    dst_alpha: 1, alpha_func: 8, alpha_ref: 0, colormask: 15, fog_mode: 0, fog_flags: 0, fill: 3, fog_color: 0,
    fog_table: 0, depth_bias: 0, scissor_left: 0, scissor_top: 0, scissor_right: W, scissor_bottom: H,
    blend_op: 1, blend_op_alpha: 1, linear: 0 });
  drain();
  const draw = (ps) => {
    const f = new Float32Array([0, 0, 0.5, 1, W, 0, 0.5, 1, 0, H, 0.5, 1]);
    const voff = p.arenaAlloc(f.byteLength);
    p.arenaView(voff, f.byteLength).set(new Uint8Array(f.buffer));
    emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLELIST, vs: 0, ps, layout: 2, voff, stride: 16, count: 3, vcount: 3 });
  };
  const shader = (id, k) => { const ir = constIR(k); emit('SHADER', { id, stage: 1, ir_bytes: ir.length }, ir); };
  const release = (id) => emit('RELEASE', { id });
  return { ex, count, drain, draw, shader, release };
}

// 1. Re-emitted under a new id after a release: no second compile or link.
{
  const s = session(4);
  s.shader(10, 0); s.draw(10); s.drain();
  assert.strictEqual(s.count.links, 1, 'first draw links its program');
  assert.strictEqual(s.count.compileStatus, 0, 'a program that links asks no COMPILE_STATUS');
  s.release(10); s.drain();
  assert.strictEqual(s.count.deletes, 0, 'a released shader\'s program is retired, not deleted');
  s.shader(11, 0); s.draw(11); s.drain();
  assert.strictEqual(s.count.links, 1, 'the same IR under a new id reuses the retired program');
  assert.strictEqual(s.ex._stats.programReuses, 1);
  // Two live ids with the same IR share one program; releasing one keeps it.
  s.shader(12, 0); s.draw(12); s.release(11); s.draw(12); s.drain();
  assert.strictEqual(s.count.links, 1, 'live shaders with the same source share one program');
  assert.strictEqual(s.count.deletes, 0, 'a program a live shader uses is never deleted');
  console.log('PASS a re-emitted shader reuses its linked program (no compile, no link, no status query)');
}

// 2. Retirement is bounded: the oldest unused program goes past the bound.
{
  const s = session(2);
  for (let k = 0; k < 3; k++) { s.shader(20 + k, k); s.draw(20 + k); }
  s.drain();
  assert.strictEqual(s.count.links, 3);
  s.release(20); s.release(21); s.drain();
  assert.strictEqual(s.count.deletes, 0, 'two retired programs fit a bound of 2');
  s.release(22); s.drain();
  assert.strictEqual(s.count.deletes, 1, 'a third retirement deletes the oldest');
  // The oldest (k = 0) is gone and relinks; k = 2 is still retired and does not.
  s.shader(30, 2); s.draw(30); s.drain();
  assert.strictEqual(s.count.links, 3, 'a retired program is picked up again');
  s.shader(31, 0); s.draw(31); s.drain();
  assert.strictEqual(s.count.links, 4, 'a deleted program is linked again');
  console.log('PASS retired programs are bounded, oldest deleted first');
}
