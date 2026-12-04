'use strict';

// Inert WebGL contracts only: no device, pixels, browser, or guest execution.
const assert = require('assert');
const { PresentationFilter } = require('../lib/presentation-filter');

function fixture(plan = {}) {
  const shaders = new Set(), programs = new Set(), deletedShaders = [], deletedPrograms = [];
  let shaderCalls = 0, programCalls = 0, blits = 0, draws = 0, contexts = 0;
  const requireShader = shader => {
    // shaderSource's non-null WebGLShader argument rejects allocation failure.
    if (!shader) throw new TypeError('shaderSource requires a WebGLShader');
    assert(shaders.has(shader));
  };
  const gl = {
    VERTEX_SHADER: 0x8B31, FRAGMENT_SHADER: 0x8B30,
    COMPILE_STATUS: 0x8B81, LINK_STATUS: 0x8B82,
    createShader(type) {
      const id = ++shaderCalls;
      if (id === plan.nullShader) return null;
      const shader = { id, type }; shaders.add(shader); return shader;
    },
    shaderSource: requireShader, compileShader: requireShader,
    getShaderParameter(shader) { requireShader(shader); return shader.id !== plan.badShader; },
    getShaderInfoLog() { return plan.emptyLog ? '' : 'fixture compile failure'; },
    deleteShader(shader) {
      assert(shaders.delete(shader), 'delete only an owned live shader once');
      deletedShaders.push(shader);
    },
    createProgram() {
      const id = ++programCalls;
      if (id === plan.nullProgram) return null;
      const program = { id }; programs.add(program); return program;
    },
    attachShader(program, shader) {
      if (!program) throw new TypeError('attachShader requires a WebGLProgram');
      assert(programs.has(program)); requireShader(shader);
    },
    linkProgram(program) { assert(programs.has(program)); },
    getProgramParameter(program) { return program.id !== plan.badProgram; },
    getProgramInfoLog() { return plan.emptyLog ? '' : 'fixture link failure'; },
    deleteProgram(program) {
      assert(programs.delete(program), 'delete only an owned live program once');
      deletedPrograms.push(program);
    },
    getAttribLocation(program) { assert(programs.has(program)); return 0; },
    getUniformLocation() { return null; },
    createBuffer() { return {}; }, createTexture() { return {}; },
    bindBuffer() {}, bufferData() {}, bindTexture() {}, texParameteri() {},
    activeTexture() {}, pixelStorei() {}, texImage2D() {}, bindFramebuffer() {},
    viewport() {}, clearColor() {}, clear() {}, useProgram(program) { assert(programs.has(program)); },
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    drawArrays() { draws++; },
  };
  const ctx = {
    imageSmoothingEnabled: false, imageSmoothingQuality: 'low',
    clearRect() {}, drawImage() { blits++; },
  };
  const filter = new PresentationFilter({ width: 640, height: 400,
    getContext: type => type === '2d' ? ctx : null }, {
    createCanvas: () => ({ width: 0, height: 0, getContext(type) {
      assert.strictEqual(type, 'webgl'); contexts++; return gl;
    } }),
  });
  return { filter, shaders, programs, deletedShaders, deletedPrograms,
    counts: () => ({ shaderCalls, programCalls, blits, draws, contexts }),
    retire() {
      filter._stopCrtDecay();
      // Fixture teardown releases retained valid ownership after assertions.
      for (const program of [...programs]) gl.deleteProgram(program);
      for (const shader of [...shaders]) gl.deleteShader(shader);
      filter._gpu = null;
    } };
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error.stack}`); }
}
const source = { width: 320, height: 200 };
const failures = [
  ['vertex compile', { badShader: 1 }, /fixture compile failure/],
  ['fragment compile after vertex success', { badShader: 2 }, /fixture compile failure/],
  ['empty compile log', { badShader: 2, emptyLog: true }, /shader compilation failed/],
  ['null vertex allocation', { nullShader: 1 }, /shader|Shader/],
  ['null fragment allocation after vertex success', { nullShader: 2 }, /shader|Shader/],
  ['null program allocation', { nullProgram: 1 }, /program|Program/],
  ['link failure', { badProgram: 1 }, /fixture link failure/],
  ['empty link log', { badProgram: 1, emptyLog: true }, /shader link failed/],
];
for (const [name, plan, message] of failures) {
  test(name, () => {
    const f = fixture(plan);
    try {
      assert.strictEqual(f.filter.present(source, 'scale-auto'), true);
      assert.strictEqual(f.filter.lastBackend, 'canvas-hq');
      assert.match(f.filter.lastError.message, message);
      assert.strictEqual(f.filter._gpu.programs.scale2x, null);
      assert.strictEqual(f.shaders.size, 0, 'caught fallback must release all temporary shaders');
      assert.strictEqual(f.programs.size, 0, 'caught fallback must release failed program');
      const error = f.filter.lastError, before = f.counts();
      f.filter.present(source, 'scale-auto');
      assert.deepStrictEqual(f.counts(), { ...before, blits: before.blits + 1 });
      assert.strictEqual(f.filter.lastError, error, 'negative cache preserves error, no retry');
    } finally { f.retire(); }
  });
}
for (const [name, mode, effects, key, backend] of [
  ['FSR fallback', 'fsr1', {}, 'fsrEasu', 'canvas-hq'],
  ['CRT fallback', 'nearest', { preset: 'vga' }, 'crtBeam', 'canvas-nearest'],
]) test(name, () => {
  const f = fixture({ badShader: 2 });
  try {
    assert(f.filter.present(source, mode, effects));
    assert.strictEqual(f.filter.lastBackend, backend);
    assert.strictEqual(f.filter._gpu.programs[key], null);
    if (effects.preset) assert.strictEqual(f.filter.lastCrt.backend, 'unavailable');
    assert.strictEqual(f.shaders.size, 0);
    assert.strictEqual(f.programs.size, 0);
  } finally { f.retire(); }
});

test('gamma failure stays unavailable without displaying uncorrected pixels', () => {
  const f = fixture({ badShader: 2 });
  try {
    const gamma = { r: new Uint8Array(256), g: new Uint8Array(256), b: new Uint8Array(256) };
    assert.strictEqual(f.filter.present(source, 'nearest', {}, { gamma }), false);
    assert.strictEqual(f.filter.lastGammaBackend, 'unavailable');
    assert.match(f.filter.lastError.message, /fixture compile failure/);
    assert.strictEqual(f.counts().blits, 0);
    assert.strictEqual(f.shaders.size, 0);
    assert.strictEqual(f.programs.size, 0);
  } finally { f.retire(); }
});

test('valid reuse, failed sibling program, and foreign filter ownership', () => {
  const f = fixture({ badShader: 4 }), foreign = fixture();
  try {
    for (const item of [f, foreign]) {
      assert(item.filter.present(source, 'scale-auto'));
      assert.strictEqual(item.filter.lastBackend, 'webgl-scale2x');
      assert.strictEqual(item.shaders.size, 0);
      assert.strictEqual(item.programs.size, 1);
    }
    const entry = f.filter._gpu.programs.scale2x;
    const foreignEntry = foreign.filter._gpu.programs.scale2x;
    f.filter.present(source, 'fsr1');
    assert.strictEqual(f.filter.lastBackend, 'canvas-hq');
    assert.strictEqual(f.shaders.size, 0);
    assert.deepStrictEqual([...f.programs], [entry.program]);
    assert.strictEqual(f.deletedPrograms.length, 0);
    for (const [item, expected] of [[f, entry], [foreign, foreignEntry]]) {
      const before = item.counts();
      item.filter.present(source, 'scale-auto');
      assert.strictEqual(item.filter._gpu.programs.scale2x, expected);
      assert.strictEqual(item.counts().shaderCalls, before.shaderCalls);
      assert.strictEqual(item.counts().programCalls, before.programCalls);
      assert.strictEqual(item.counts().draws, before.draws + 1);
      assert.strictEqual(item.deletedPrograms.length, 0);
    }
  } finally { f.retire(); foreign.retire(); }
});
console.log(`${passed} passed; ${failed} failed`);
if (failed) process.exitCode = 1;
