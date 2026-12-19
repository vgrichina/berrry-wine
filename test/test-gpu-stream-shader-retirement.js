'use strict';
// CPU-only lifetime test: real ring decoder, executor, shader compiler and
// WebGLBackend; GL allocations/calls are instrumented, no GPU or pixels.
const assert = require('node:assert/strict');
const GS = require('../lib/gpu-stream');
const { WebGLBackend } = require('../lib/gpu-backend');
const { Executor } = require('../lib/gpu-stream-webgl');
const { makeProducer } = require('./gpu-stream-fixture');
const C = GS.CONST;

function instrumentedGL() {
  const enums = new Map([['NO_ERROR', 0], ['TEXTURE0', 0x84c0]]);
  let nextEnum = 0x10000, nextObject = 0;
  const programs = new Set(), deleted = new Map(), shaders = new Set();
  const free = [], generations = new Map();
  const state = { current: null, draws: 0, programs, deleted, shaders, created: 0, links: [],
    deferDraws: false, queued: [] };
  function collect(p) {
    if (!p.deleteRequested || state.current === p || state.queued.includes(p)) return;
    assert(programs.delete(p), 'physical program retirement occurs once');
    free.push(p.id);
    for (const s of p.attached) {
      s.owners.delete(p);
      if (s.deleteRequested && !s.owners.size) shaders.delete(s);
    }
  }
  state.finish = () => {
    const pending = new Set(state.queued); state.queued.length = 0;
    for (const p of pending) collect(p);
  };
  function draw() {
    assert(programs.has(state.current) && !state.current.deleteRequested);
    state.draws++;
    if (state.deferDraws) state.queued.push(state.current);
  }
  const methods = {
    getError: () => 0, isContextLost: () => false,
    getParameter: p => p === gl.SHADING_LANGUAGE_VERSION ? 'WebGL GLSL ES 3.00' : 4096,
    getExtension: () => null, getSupportedExtensions: () => [],
    getContextAttributes: () => ({ stencil: true, depth: true }),
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getShaderParameter: () => true,
    getProgramParameter: (_p, name) => name === gl.ACTIVE_ATTRIBUTES || name === gl.ACTIVE_UNIFORMS ? 0 : true,
    getAttribLocation: () => 0, getUniformLocation: () => null,
    getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    createShader(type) { const s = { type, owners: new Set() }; shaders.add(s); return s; },
    shaderSource(s, source) { assert(shaders.has(s)); s.source = source; },
    compileShader(s) { assert(shaders.has(s)); assert(s.source); },
    deleteShader(s) {
      assert(shaders.has(s) && !s.deleteRequested, 'shader deletion requested once');
      s.deleteRequested = true;
      if (!s.owners.size) shaders.delete(s);
    },
    createProgram() {
      const id = free.length ? free.pop() : ++nextObject;
      const generation = (generations.get(id) || 0) + 1; generations.set(id, generation);
      const p = { id, generation, attached: [] }; programs.add(p); state.created++; return p;
    },
    attachShader(p, s) { assert(programs.has(p) && shaders.has(s)); p.attached.push(s); s.owners.add(p); },
    linkProgram(p) {
      assert.equal(p.attached.length, 2);
      p.sources = p.attached.map(s => s.source);
      state.links.push(p);
    },
    deleteProgram(p) {
      assert(programs.has(p) && !p.deleteRequested, 'delete must name a live unflagged GL program');
      p.deleteRequested = true;
      deleted.set(p, (deleted.get(p) || 0) + 1);
      collect(p); // WebGL keeps a delete-flagged current program until unbound.
    },
    useProgram(p) {
      assert(p === null || (programs.has(p) && !p.deleteRequested), 'no use after retirement');
      const previous = state.current; state.current = p;
      if (previous) collect(previous);
    },
    drawArrays: draw, drawElements: draw, finish: state.finish,
  };
  const gl = new Proxy({}, {
    get(target, key) {
      if (key in methods) return methods[key];
      if (key.startsWith('__')) return target[key];
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) {
        if (!enums.has(key)) enums.set(key, nextEnum++);
        return enums.get(key);
      }
      if (key.startsWith('create')) return () => ({ id: ++nextObject });
      return () => undefined;
    },
  });
  return { gl, state };
}

// Authored native IR: dcl_position v0; mov oPos,v0, and a constant PS.
function ir(stage, instructions) {
  const bytes = new Uint8Array(32 + instructions.length * 128);
  const dv = new DataView(bytes.buffer);
  const word = (offset, value) => dv.setUint32(offset, value >>> 0, true);
  [0x44534952, 1, stage, stage ? 0xffff0104 : 0xfffe0200,
    instructions.length, instructions.length * 3 + 2, bytes.length, stage ? 1 : 8]
    .forEach((value, i) => word(i * 4, value));
  instructions.forEach(([op, ...operands], i) => {
    const at = 32 + i * 128;
    [op, i + 1, operands.length, 0].forEach((value, k) => word(at + k * 4, value));
    operands.forEach((operand, j) => operand.forEach((value, k) => word(at + 16 + j * 16 + k * 4, value)));
  });
  return bytes;
}
const vsIR = ir(0, [[31, [254, 0, 0, 0], [1, 0, 15, 0]], [1, [4, 0, 15, 0], [1, 0, 0xe4, 0]]]);
const psIR = ir(1, [[1, [0, 0, 15, 1], [2, 0, 0xe4, 0]]]);
const psOtherIR = ir(1, [[1, [0, 0, 15, 1], [2, 1, 0xe4, 0]]]);
const vsOtherIR = ir(0, [[31, [254, 0, 0, 0], [1, 0, 15, 0]], [1, [4, 0, 15, 0], [2, 0, 0xe4, 0]]]);
const { gl, state } = instrumentedGL();
const canvas = { width: 4, height: 4, getContext: name => name === 'webgl2' ? gl : null };
const backend = new WebGLBackend(canvas, { apiVersion: 'auto' });
// Zero retention isolates dependent-variant retirement from the separately
// tested bounded source cache. The production default intentionally retains it.
const ex = new Executor({ canvas, backend, retiredPrograms: 0 });
const p = makeProducer({ ringBytes: 4096, arenaBytes: 4096 });
const ring = p.ring();
function emit(name, fields, extra) {
  p.emit(name, fields, extra);
  GS.drain([ring], ex);
  assert.equal(p.load('error_code'), 0, `${name} must execute`);
  assert.equal(p.load('read_pos'), p.load('write_pos'));
  p.store('arena_tail', p.load('arena_head'));
}
const shader = (id, stage) => {
  const bytes = stage ? (id === 4 ? psOtherIR : psIR) : (id === 6 ? vsOtherIR : vsIR);
  emit('SHADER', { id, stage, ir_bytes: bytes.length }, bytes);
};
const release = id => emit('RELEASE', { id });
function draw(vs, ps, triangles = false) {
  const vertices = new Float32Array(triangles ? [-1,-1,0,1, 1,-1,0,1, 0,1,0,1] : [0,0,0,1]);
  const voff = p.arenaAlloc(vertices.byteLength);
  p.arenaView(voff, vertices.byteLength).set(new Uint8Array(vertices.buffer));
  emit('DRAW_UP', { vs, ps, layout: 2, stride: 16, prim: triangles ? C.PRIM_TRIANGLELIST : C.PRIM_POINTLIST,
    count: vertices.length / 4, vcount: vertices.length / 4, voff });
}
function counts(expected) {
  const cached = [...ex.res.values()].reduce((n, r) => n + (r.variants ? r.variants.size : 0), 0);
  assert.equal(cached, expected, 'executor retained variant count');
  assert.equal(backend._programs.size, expected, 'backend retained handle count');
  assert.equal(state.programs.size, expected, 'GL live handle count');
  assert.equal(backend._currentProgram, state.current, 'backend/GL binding agree');
}
emit('CREATE', { id: 1, kind: C.KIND_RT, fmt: C.FMT_A8B8G8R8, width: 4, height: 4, levels: 1 });
const elements = new Uint8Array(8);
elements[1] = C.VTYPE_FLOAT4; elements[2] = C.USAGE_POSITION;
emit('LAYOUT', { id: 2, stride: 16, count: 1 }, elements);
emit('TARGETS', { color: 1 });
emit('RASTER', { cull: 1, zfunc: 8, alpha_func: 8, fill: 3, colormask: 15, scissor_right: 4, scissor_bottom: 4 });
shader(3, 1); shader(4, 1); shader(5, 0);
draw(5, 3); const liveProgram = state.current;
draw(5, 4); counts(2);
for (let cycle = 0; cycle < 64; cycle++) {
  const before = state.created;
  shader(6, 0); // Same released wire ID must represent a fresh VS identity.
  for (const ps of [3, 4]) for (const triangles of [false, true]) draw(6, ps, triangles);
  assert.equal(state.created, before + 4, 'fresh VS compiles four dependent variants');
  assert.equal(new Set(state.links.slice(-4).map(p => p.sources.join('\0'))).size, 4,
    'four real source pairs, independently of logical variant counts');
  counts(6);
  const retiring = state.current;
  draw(6, 4, true);
  assert.equal(state.created, before + 4, 'same live pair reuses its program');
  if (cycle % 2) draw(5, 3);
  release(6);
  counts(2);
  assert.equal(state.deleted.get(retiring), 1, 'VS release deletes dependent program');
  assert.equal(state.current, cycle % 2 ? liveProgram : null, 'only a retired current program is unbound');
  draw(5, 3);
  assert.equal(state.current, liveProgram, 'unrelated VS program remains cached and drawable');
  assert.equal(state.created, before + 4);
}
// PS-first retirement, then VS retirement, must leave no double deletion.
shader(6, 0); draw(6, 4); counts(3);
release(4); counts(1);
assert.equal(state.current, null);
release(6); counts(1);
draw(5, 3); assert.equal(state.current, liveProgram);
ex.close(); ex.close(); counts(0);
assert.equal(state.current, null);
assert.equal(state.deleted.size, state.created);
assert([...state.deleted.values()].every(n => n === 1), 'each linked program deleted once');
backend.destroy(); backend.destroy();
assert.equal(state.deleted.size, state.created);
console.log(`PASS shader retirement: 64 cycles, ${state.created} programs deleted once, ${state.draws} instrumented draws; no GPU/game claim`);

// One consumer per ring (docs/gpu-stream-v2.md). Simultaneous executors use
// separate backends/contexts: a backend's GL state cache has no executor-switch
// protocol. Reusing an executor after close is likewise outside open/close;
// replacement below constructs a fresh executor and ring.
function owner(instrumentation = instrumentedGL(), ownsBackend = false, retiredPrograms = 0) {
  const { gl, state } = instrumentation;
  const canvas = { width: 4, height: 4, getContext: name => name === 'webgl2' ? gl : null };
  // null selects the production default; zero asks for immediate retirement.
  const options = { canvas, retiredPrograms: retiredPrograms === null ? undefined : retiredPrograms };
  if (!ownsBackend) options.backend = new WebGLBackend(canvas, { apiVersion: 'auto' });
  const ex = new Executor(options);
  const backend = ex.backend;
  assert.equal(ex.ownsBackend, ownsBackend);
  const p = makeProducer({ ringBytes: 4096, arenaBytes: 4096 }), ring = p.ring();
  function emit(name, fields, extra) {
    p.emit(name, fields, extra);
    GS.drain([ring], ex);
    assert.equal(p.load('error_code'), 0, `${name} must execute in its owner`);
    assert.equal(p.load('read_pos'), p.load('write_pos'));
    p.store('arena_tail', p.load('arena_head'));
  }
  function shader(id, stage, bytes = stage ? psIR : vsIR) {
    emit('SHADER', { id, stage, ir_bytes: bytes.length }, bytes);
  }
  function draw(vs = 5, ps = 3) {
    const vertices = new Float32Array([0, 0, 0, 1]);
    const voff = p.arenaAlloc(vertices.byteLength);
    p.arenaView(voff, vertices.byteLength).set(new Uint8Array(vertices.buffer));
    emit('DRAW_UP', { vs, ps, layout: 2, stride: 16,
      prim: C.PRIM_POINTLIST, count: 1, vcount: 1, voff });
    return state.current;
  }
  function check(program) {
    const variants = [...ex.res.values()].flatMap(r => r.variants ? [...r.variants.values()] : []);
    assert.deepEqual(variants.map(v => v.program.handle), program ? [program] : []);
    assert.deepEqual([...backend._programs], program ? [program] : []);
    assert.deepEqual([...state.programs], program ? [program] : []);
    assert.equal(backend._currentProgram, state.current);
    assert.equal(state.current, program);
  }
  emit('CREATE', { id: 1, kind: C.KIND_RT, fmt: C.FMT_A8B8G8R8, width: 4, height: 4, levels: 1 });
  emit('LAYOUT', { id: 2, stride: 16, count: 1 }, elements);
  emit('TARGETS', { color: 1 });
  emit('RASTER', { cull: 1, zfunc: 8, alpha_func: 8, fill: 3,
    colormask: 15, scissor_right: 4, scissor_bottom: 4 });
  shader(3, 1); shader(5, 0);
  return { ex, backend, state, shader, draw, check, emit, release: id => emit('RELEASE', { id }) };
}
function deletedOnce(o) {
  assert.equal(o.state.programs.size, 0);
  assert.equal(o.backend._programs.size, 0);
  assert.equal(o.state.deleted.size, o.state.created);
  assert([...o.state.deleted.values()].every(n => n === 1));
  assert.equal(o.state.shaders.size, 0, 'attached delete-flagged shaders physically retired too');
}

const logical = o => [...o.ex.res.values()].reduce((n, r) => n + (r.variants?.size || 0), 0);
function retained(o, variants, handles, retired = 0) {
  assert.equal(logical(o), variants, 'logical dependencies');
  assert.equal(o.backend._programs.size, handles, 'backend physical program ownership');
  assert.equal(o.state.programs.size, handles, 'actual GL-model objects, including pending deletes');
  assert.equal(o.ex._retired.size, retired, 'unused source-cache entries');
  assert.equal(o.backend._currentProgram, o.state.current);
}

// Duplicate IR is intentionally shared even across distinct live VS identities.
// Release may remove logical dependencies without retiring the shared GL object.
{
  const s = owner();
  s.shader(4, 1); s.shader(6, 0);
  const shared = s.draw();
  assert.equal(s.draw(5, 4), shared);
  assert.equal(s.draw(6, 4), shared);
  retained(s, 3, 1);
  assert.equal(s.state.created, 1, 'three logical pairs link one physical program');
  s.release(5); retained(s, 1, 1);
  assert.equal(s.ex.res.get(3).memo, null, 'released VS cannot remain in the draw memo');
  assert.equal(s.state.deleted.size, 0, 'remaining VS owner keeps the shared program');
  assert.equal(s.draw(6, 4), shared, 'remaining logical owner stays drawable');
  s.release(3); retained(s, 1, 1);
  s.release(6); retained(s, 0, 0);
  assert.equal(s.state.current, null, 'last current owner is unbound before physical reclamation');
  s.ex.close(); s.backend.destroy(); deletedOnce(s);
}

// Different constant registers independently produce distinct linked GLSL.
// Unbound PS retirement must leave the other program cached and drawable.
{
  const s = owner();
  const first = s.draw(); s.shader(4, 1, psOtherIR);
  const second = s.draw(5, 4);
  assert.notDeepEqual(first.sources, second.sources, 'distinct authored IR yields distinct final GLSL');
  assert.notEqual(first, second); retained(s, 2, 2);
  assert.equal(s.draw(), first);
  s.release(4); retained(s, 1, 1);
  assert.equal(s.state.current, first);
  assert.equal(s.draw(), first);
  assert.equal(s.state.deleted.get(second), 1);
  s.ex.close(); s.backend.destroy(); deletedOnce(s);
}

// The ordinary cache retains unused programs and reclaims them on close.
// Reusing the wire ID creates a new logical VS but can reuse the linked source.
{
  const s = owner(instrumentedGL(), false, null);
  assert.equal(s.ex.retiredPrograms, 256, 'production cache default');
  const first = s.draw(); s.release(5); retained(s, 0, 1, 1);
  assert.equal(s.state.deleted.size, 0, 'logical VS release retains eligible source program');
  s.shader(5, 0); assert.equal(s.draw(), first);
  retained(s, 1, 1); assert.equal(s.state.created, 1);
  s.release(5); s.release(3); retained(s, 0, 1, 1);
  s.ex.close(); s.backend.destroy(); deletedOnce(s);
}

// Bounded retirement evicts the oldest unused source while a live shared owner
// remains drawable. Reactivating a retired entry removes it from the FIFO.
{
  const s = owner(instrumentedGL(), false, 2);
  const first = s.draw(); s.release(3); retained(s, 0, 1, 1);
  const constant = k => ir(1, [[1, [0, 0, 15, 1], [2, k, 0xe4, 0]]]);
  s.shader(3, 1, constant(1)); const second = s.draw(); s.release(3);
  retained(s, 0, 2, 2);
  s.shader(3, 1, psIR); assert.equal(s.draw(), first); retained(s, 1, 2, 1);
  s.shader(4, 1, constant(2)); const third = s.draw(5, 4); s.release(4);
  retained(s, 1, 3, 2);
  s.shader(4, 1, constant(3)); const fourth = s.draw(5, 4); s.release(4);
  retained(s, 1, 3, 2);
  assert.equal(s.state.deleted.get(second), 1, 'oldest unused program evicted');
  assert(!s.state.deleted.has(first), 'live owner cannot be evicted');
  assert.equal(s.draw(), first);
  assert.equal(s.state.created, 4);
  assert.notDeepEqual(third.sources, fourth.sources);
  s.release(5); retained(s, 0, 2, 2);
  assert.equal(s.state.deleted.get(third), 1, 'VS retirement participates in the same bound');
  s.ex.close(); s.backend.destroy(); deletedOnce(s);
}
console.log('PASS distinct logical/physical ownership: duplicate GLSL sharing, distinct sources, current/unbound release, bounded retirement and reactivation');

// Count-pass variants have a separate memo, but the same VS lifetime.
{
  const s = owner();
  s.emit('FENCE', { kind: C.FENCEK_OCCLUSION_BEGIN });
  s.draw(); retained(s, 2, 2);
  const ps = s.ex.res.get(3), oldVS = s.ex.res.get(5);
  assert.equal(ps.memo.vs, oldVS); assert.equal(ps.memoCount.vs, oldVS);
  s.release(5); retained(s, 0, 0);
  assert.equal(ps.memo, null); assert.equal(ps.memoCount, null);
  s.shader(5, 0); s.draw(); retained(s, 2, 2);
  assert.notEqual(ps.memo.vs, oldVS); assert.notEqual(ps.memoCount.vs, oldVS);
  s.ex.close(); s.backend.destroy(); deletedOnce(s);
}
console.log('PASS VS retirement clears ordinary and occlusion-count dependencies and memos');

// Submitted draws may retain delete-flagged objects after logical and backend
// retirement. Only completion releases the final program and attached shaders.
{
  const s = owner(); s.state.deferDraws = true;
  const first = s.draw(); s.shader(4, 1, psOtherIR); const second = s.draw(5, 4);
  s.release(5);
  assert.equal(logical(s), 0); assert.equal(s.backend._programs.size, 0);
  assert.equal(s.state.current, null);
  assert.deepEqual(s.state.queued, [first, second]);
  assert.equal(s.state.programs.size, 2, 'submitted draws retain physical program objects');
  assert.equal(s.state.shaders.size, 4, 'attached shaders follow retained programs');
  assert.equal(s.state.deleted.get(first), 1); assert.equal(s.state.deleted.get(second), 1);
  s.ex.close(); s.ex.close(); s.backend.destroy();
  assert.equal(s.state.programs.size, 2, 'close cannot prematurely reclaim submitted work');
  s.state.finish(); deletedOnce(s);
}
console.log('PASS queued draw completion physically retires delete-flagged programs and attached shaders once');

const a = owner(), b = owner();
const aFirst = a.draw(), bLive = b.draw();
assert.equal(aFirst.id, bLive.id, 'context-local numeric GL names deliberately coincide');
assert.notEqual(aFirst, bLive, 'GL object identities belong to their contexts');
assert.deepEqual([...a.ex.res.keys()], [...b.ex.res.keys()], 'wire IDs deliberately coincide');
assert.notEqual(a.ex.res.get(5), b.ex.res.get(5), 'VS identities belong to their executors');
for (let cycle = 0; cycle < 4; cycle++) {
  const retired = a.draw(), bCreated = b.state.created;
  a.release(5); a.check(null);
  assert.equal(a.state.deleted.get(retired), 1);
  b.check(bLive);
  assert.equal(b.draw(), bLive, 'other owner remains drawable without recompilation');
  assert.equal(b.state.created, bCreated);
  // RELEASE is not idempotent for an undefined resource. Retire the still-live
  // PS after its dependent program is gone, then reuse both wire IDs legally.
  a.release(3); a.check(null);
  a.shader(3, 1); a.shader(5, 0);
  const replacement = a.draw();
  assert.notEqual(replacement, retired);
  assert.equal(replacement.id, retired.id, 'numeric GL handle is deliberately recycled');
  assert(replacement.generation > retired.generation, 'recycled name has a fresh generation');
  assert.equal(a.state.deleted.has(replacement), false);
  b.check(bLive);
}
a.ex.close(); a.ex.close(); a.backend.destroy(); a.backend.destroy(); deletedOnce(a);
b.check(bLive); assert.equal(b.draw(), bLive);
b.ex.close(); b.ex.close(); b.backend.destroy(); b.backend.destroy(); deletedOnce(b);
console.log('PASS cross-owner isolation: coincident wire/GL names, 4 legal retire/redefine cycles, unrelated live program survives close/destroy');

// Both supported backend ownership modes: borrowed backend is explicitly
// destroyed by its caller; executor-created backend is destroyed by close.
// Keep the same canvas GL context across replacement backend lifetimes so a
// late repeated teardown of the old owner can encounter a live new program.
for (const ownsBackend of [false, true]) {
  const instrumentation = instrumentedGL();
  const old = owner(instrumentation, ownsBackend), retired = old.draw();
  old.ex.close(); old.ex.close();
  assert.equal(old.state.deleted.get(retired), 1);
  if (!ownsBackend) old.backend.destroy();
  deletedOnce(old);
  const fresh = owner(instrumentation, ownsBackend), live = fresh.draw();
  assert.notEqual(fresh.ex, old.ex); assert.notEqual(fresh.backend, old.backend);
  assert.notEqual(live, retired);
  old.ex.close(); old.backend.destroy(); old.backend.destroy();
  fresh.check(live);
  assert.equal(fresh.draw(), live, 'fresh lifecycle retains its cached live program');
  fresh.release(5); fresh.check(null);
  fresh.release(3); // No dependent program remains to delete a second time.
  fresh.shader(5, 0); fresh.shader(3, 1);
  const reused = fresh.draw();
  assert.notEqual(reused, live);
  old.ex.close(); old.backend.destroy();
  fresh.check(reused);
  fresh.ex.close(); fresh.ex.close();
  fresh.backend.destroy(); fresh.backend.destroy(); deletedOnce(fresh);
}
console.log('PASS fresh lifecycle: borrowed and owned backends, same GL context, reused wire IDs survive repeated old close/destroy; no GPU/pixel/game/perf claim');

// Repeat these public-record cases on a real Node Worker. GL remains an authored
// interface model: neither route claims physical GPU execution or pixel parity.
const { isMainThread, Worker } = require('node:worker_threads');
if (isMainThread) {
  const worker = new Worker(__filename);
  const deadline = setTimeout(() => { worker.terminate(); throw Error('shader lifetime Worker timed out'); }, 20000);
  worker.on('error', error => { clearTimeout(deadline); throw error; });
  worker.on('exit', code => {
    clearTimeout(deadline); assert.equal(code, 0, 'real Worker lifetime cases pass');
    console.log('PASS shader retirement on main thread and actual Node Worker; GL object lifetime model only');
  });
}
