'use strict';
// tl;dr: a 2D game draws thousands of small indexed quads a frame. The WebGL
// executor keeps one static index buffer per small index list instead of
// uploading the list again on every draw, and rechecks a program's pixel
// constants only when the constant bank changed since that program last drew.
// Both must stay exact: every draw sees its own indices and the latest
// constants, whichever program it uses.
//
// Runs on a stub GL that records buffer uploads and draws; needs no display.
//
//   node test/test-gpu-stream-webgl-quad-draws.js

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

const enums = new Map([['NO_ERROR', 0], ['TEXTURE0', 0x84C0], ['COLOR_ATTACHMENT0', 0x8CE0], ['TEXTURE_CUBE_MAP_POSITIVE_X', 0x8515]]);
let nextEnum = 0x10000, nextObj = 1, bound = null;
const contents = new Map(), draws = [], deleted = new Set();
let indexUploads = 0;
const methods = {
  getError: () => 0, isContextLost: () => false, getExtension: () => null, getSupportedExtensions: () => [],
  getParameter: (p) => (p === gl.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00'
    : p === gl.VERSION ? 'WebGL 2.0 (stub)' : p === gl.RENDERER || p === gl.VENDOR ? 'stub' : 4096),
  getContextAttributes: () => ({ stencil: true, depth: true, alpha: false, antialias: false }),
  checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
  getShaderParameter: () => true,
  getProgramParameter: (_p, n) => (n === gl.ACTIVE_UNIFORMS || n === gl.ACTIVE_ATTRIBUTES ? 0 : true),
  getShaderInfoLog: () => '', getProgramInfoLog: () => '', getAttribLocation: () => 0,
  getUniformLocation: () => ({ id: nextObj++ }),
  getRenderbufferParameter: (_t, n) => (n === gl.RENDERBUFFER_STENCIL_SIZE ? 8 : 24),
  getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
  fenceSync: () => ({ id: nextObj++ }), clientWaitSync: () => gl.ALREADY_SIGNALED, getQueryParameter: () => 0,
  bindBuffer: (t, b) => { if (t === gl.ELEMENT_ARRAY_BUFFER) bound = b; },
  bufferData: (t, d) => { if (t === gl.ELEMENT_ARRAY_BUFFER) { indexUploads++; contents.set(bound, Array.from(d)); } },
  deleteBuffer: (b) => { deleted.add(b); },
  drawElements: (_m, n) => { draws.push(contents.get(bound).slice(0, n)); },
};
const gl = new Proxy({}, {
  get(target, key) {
    if (typeof key !== 'string') return undefined;
    if (key in methods) return methods[key];
    if (/^[A-Z][A-Z0-9_]*$/.test(key)) { if (!enums.has(key)) enums.set(key, nextEnum++); return enums.get(key); }
    if (key === 'canvas' || key.startsWith('drawingBuffer')) return undefined;
    if (key.startsWith('__')) return target[key];
    if (key.startsWith('create')) return () => ({ id: nextObj++ });
    return () => undefined;
  },
  set(target, key, value) { target[key] = value; return true; },
});

const canvas = { width: W, height: H, getContext: (n) => (n === 'webgl2' ? gl : null) };
const backend = new WebGLBackend(canvas, { apiVersion: 'auto' });
const constSets = [];
const setUniform = backend.setUniform.bind(backend);
backend.setUniform = (p, name, kind, v) => {
  if (/^d3d_ps_c\d+$/.test(name)) constSets.push([p, name, Array.from(v)]);
  return setUniform(p, name, kind, v);
};
const ex = new Executor({ canvas, backend });
const p = makeProducer({ ringBytes: 1 << 16, arenaBytes: 1 << 20, buffer: new SharedArrayBuffer(1 << 22) });
const ring = p.ring();
const drain = () => { GS.drain([ring], ex); p.store('arena_tail', p.load('arena_head')); };
p.emit('CREATE', { id: 1, kind: CONST.KIND_RT, fmt: CONST.FMT_A8B8G8R8, levels: 1, width: W, height: H });
const elems = new Uint8Array(8);
elems[1] = CONST.VTYPE_FLOAT4; elems[2] = CONST.USAGE_POSITIONT;
p.emit('LAYOUT', { id: 2, count: 1, stride: 16 }, elems);
p.emit('TARGETS', { color: 1, depth: 0 });
p.emit('RASTER', { depth_mode: 0, zfunc: 8, zwrite: 0, cull: 1, blend: 0, src_rgb: 2, dst_rgb: 1, src_alpha: 2,
  dst_alpha: 1, alpha_func: 8, alpha_ref: 0, colormask: 15, fog_mode: 0, fog_flags: 0, fill: 3, fog_color: 0,
  fog_table: 0, depth_bias: 0, scissor_left: 0, scissor_top: 0, scissor_right: W, scissor_bottom: H,
  blend_op: 1, blend_op_alpha: 1, linear: 0 });
for (const k of [0, 1]) { const ir = irShader([[1, 0x801F0000, 0xA0E40000 | k]]); p.emit('SHADER', { id: 10 + k, stage: 1, ir_bytes: ir.length }, ir); }

const put = (view) => { const off = p.arenaAlloc(view.byteLength); p.arenaView(off, view.byteLength).set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength)); return off; };
const draw = (ps, list, vcount = 8) => {
  const voff = put(new Float32Array(vcount * 4).fill(0.5)), ioff = put(new Uint16Array(list));
  p.emit('DRAW_UP', { prim: CONST.PRIM_TRIANGLELIST, vs: 0, ps, layout: 2, voff, ioff, index_size: 2, stride: 16, count: list.length, vcount });
};
const consts = (first, ...v) => p.emit('CONSTS', { stage: CONST.STAGE_PS, first, count: v.length / 4 }, new Uint8Array(new Float32Array(v).buffer));

// 1. Indices.
const quad = [0, 1, 2, 0, 2, 3], other = [0, 2, 1, 0, 3, 2], tri = [0, 1, 2], big = [0, 1, 2, 0, 2, 3, 0, 3, 4], high = [32, 33, 34];
const lists = [quad, quad, other, quad, tri, big, quad, other, high, tri, big];
for (const l of lists) draw(10, l, l === high ? 40 : 8);
drain();
assert.deepStrictEqual(draws, lists, 'every draw reads its own index list');
assert.strictEqual(indexUploads, 3 + 3, 'three small lists upload once; the long and high ones on every draw');
console.log('PASS small index lists upload once and every draw reads its own');

// 2. Constants.
const last = (name) => { const s = constSets.filter(e => e[1] === name); return s.length ? s[s.length - 1][2] : null; };
consts(0, 1, 2, 3, 4); draw(10, quad); drain();
assert.deepStrictEqual(last('d3d_ps_c0'), [1, 2, 3, 4]);
constSets.length = 0;
draw(10, quad); consts(0, 1, 2, 3, 4); draw(10, quad); drain();
assert.strictEqual(constSets.length, 0, 'unchanged constants set nothing');
draw(11, quad); drain();
assert.deepStrictEqual(last('d3d_ps_c0'), [1, 2, 3, 4], 'another program gets the current bank');
constSets.length = 0;
consts(0, 5, 6, 7, 8, 9, 9, 9, 9); draw(11, quad); consts(1, 4, 4, 4, 4); draw(10, quad); drain();
const value = (prog) => Object.fromEntries(constSets.filter(e => e[0] === prog).map(e => [e[1], e[2]]));
const progs = [...new Set(constSets.map(e => e[0]))];
assert.strictEqual(progs.length, 2);
assert.deepStrictEqual(value(progs[0]), { d3d_ps_c0: [5, 6, 7, 8], d3d_ps_c1: [9, 9, 9, 9] });
assert.deepStrictEqual(value(progs[1]), { d3d_ps_c0: [5, 6, 7, 8], d3d_ps_c1: [4, 4, 4, 4] }, 'a program that sat out a change catches up');
console.log('PASS constants are rechecked only after a change, and never missed');
