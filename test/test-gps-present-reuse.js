'use strict';

const assert = require('node:assert/strict');
const { Executor } = require('../lib/gpu-stream-webgl');
const { Presenter } = require('../lib/gpu-stream-host');
const { CONST, OP } = require('../lib/gpu-stream');

const recorded = [], glCalls = [], copies = [];
const canvas = { width: 4, height: 4 };
const gl = { COLOR_BUFFER_BIT: 1, isContextLost: () => false };
const backend = new Proxy({}, { get: (_, name) => (...args) => { glCalls.push(name); return name === 'present' ? canvas : null; } });
const executor = Object.assign(Object.create(Executor.prototype), {
  gl, backend, canvas, present: {},
  _stats: { presents: 0, counts: {} },
  _frameErrors: () => glCalls.push('errors'),
  _bindFbo: () => {},
  _copyDraw: (...args) => copies.push(args),
  onPresent: frame => recorded.push(['full', frame.presentSeq]),
  onReusePresent: frame => { recorded.push(['reused', frame.presentSeq, frame.reusedFrom]); return true; },
  res: new Map([
    [1, { kind: CONST.KIND_RT, w: 2, h: 2, fbo: 1 }],
    [2, { kind: CONST.KIND_RT, w: 4, h: 4, fbo: 2 }],
    [3, { kind: CONST.KIND_TEX2D, w: 256, h: 1, fmt: CONST.FMT_A8B8G8R8, levels: 1 }],
  ]),
});
const fullCopy = { src: 1, dst: 2, sx: 0, sy: 0, sw: 2, sh: 2, dx: 0, dy: 0, dw: 4, dh: 4, filter: 2 };
let seq = 0;
const record = (name, fields) => executor.execute({ op: OP[name], name, seq: ++seq, fields, arena: () => new Uint8Array(16) });
const present = (fields = {}) => record('PRESENT', { rt: 2, gamma: 0, x: 0, y: 0, w: 4, h: 4, surface: 7, stamp: seq, ...fields });
const copy = fields => record('COPY', { ...fullCopy, ...fields });
copy(); present(); copy(); present();
assert.deepEqual(recorded, [['full', 2], ['reused', 4, 2]]);
assert.equal(copies.length, 2, 'the repeated copy keeps its execution and ordering');
assert.equal(glCalls.filter(name => name === 'present').length, 1, 'duplicate avoids the final draw/transfer');
assert.equal(glCalls.filter(name => name === 'flush').length, 1, 'duplicate still flushes preceding GPU work');
assert.equal(glCalls.filter(name => name === 'errors').length, 2);
assert.equal(executor.stats().presents, 2);

executor.reuseFullCopies = true;
copy(); present();
assert.equal(copies.length, 2);
assert.equal(executor.res.get(2).writes, 3);
assert.equal(executor.stats().copies, 3);
assert.equal(executor.stats().reusedCopies, 1);
assert.equal(recorded.at(-1)[0], 'reused');
copy({ filter: 1 });
copy();
assert.equal(copies.length, 4, 'filter changes require a fresh stretch');
assert.throws(() => copy({ sx: 1 }), /src rect/);

const rt = executor.res.get(1);
executor.target = { rt, ds: null };
executor._scissor = () => {};
record('CLEAR', { mask: CONST.CLEAR_COLOR, colormask: 15, rgba: 0, z: 1, left: 0, top: 0, right: 2, bottom: 2 });
copy(); present();
assert.equal(copies.length, 5, 'source writes invalidate the stretch');
assert.equal(recorded.at(-1)[0], 'full', 'source writes require transfer');
copy({ dw: 3 }); present();
assert.equal(recorded.at(-1)[0], 'full', 'partial copy cannot inherit full-copy provenance');
copy();
assert.equal(copies.length, 7, 'partial destination writes invalidate the stretch');
record('UPLOAD', { id: 2, level: 0, face: 0, x: 0, y: 0, w: 1, h: 1, pitch: 4, src: 0, bytes: 4 });
present(); present();
assert.deepEqual(recorded.slice(-2).map(x => x[0]), ['full', 'reused']);
present({ gamma: 3 }); present({ gamma: 3 });
assert.deepEqual(recorded.slice(-2).map(x => x[0]), ['full', 'reused']);
record('UPLOAD', { id: 3, level: 0, face: 0, x: 0, y: 0, w: 1, h: 1, pitch: 4, src: 0, bytes: 4 });
present({ gamma: 3 });
assert.equal(recorded.at(-1)[0], 'full', 'palette upload requires transfer');
canvas.width = 8;
present({ gamma: 3 });
assert.equal(recorded.at(-1)[0], 'full', 'resize requires transfer');
gl.isContextLost = () => true;
assert.throws(() => present({ gamma: 3 }), /context lost/);
gl.isContextLost = () => false;
const afterLoss = recorded.length;
assert.throws(() => present({ gamma: 3 }), /context lost/);
assert.equal(recorded.length, afterLoss, 'restoration cannot publish the old executor picture');
assert.equal(executor._lastPicture, null);

let puts = 0;
const context = { createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }), putImageData() { puts++; } };
const presenter = new Presenter({ createCanvas: (width, height) => ({width, height, getContext: () => context}) });
const frame = { hwnd: 7, width: 4, height: 4, stamp: 1, presentSeq: 2, pixels: new Uint8Array(64) };
presenter.present(frame);
presenter.present({ ...frame, stamp: 2, presentSeq: 4, pixels: undefined, reusedFrom: 2 });
assert.equal(puts, 1);
assert.equal(presenter.presents, 2);
assert.equal(presenter.stamp, 2);
assert.equal(presenter.layer.writeSeq, 2);
presenter.reset();
assert.throws(() => presenter.present({ ...frame, pixels: undefined, reusedFrom: 2 }), /reuse/);

console.log('test-gps-present-reuse: ok');
