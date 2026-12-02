#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);

function fixture(hit) {
  const commits = [], paints = [];
  const wasm = { exports: {
    host_resize_commit: (...args) => commits.push(args),
    hittest_sync: () => hit,
  } };
  // No guest or DOM: record exports and stub only renderer/device plumbing.
  // As in the original regression, seed an already-started edge drag.
  const backing = {}, context = {};
  const win = { hwnd: 65537, x: 100, y: 120, w: 200, h: 100, wasm,
    _backCanvas: backing, _backCtx: context, _backW: 200, _backH: 100 };
  const r = new Renderer();
  Object.assign(r, {
    canvas: { style: { cursor: '' } }, wasm, windows: { 65537: win },
    _resizingWin: { hwnd: win.hwnd, win, wasm, hit, startX: 300, startY: 220,
      origX: 100, origY: 120, origW: 200, origH: 100 },
    _mapExclusiveInputPoint: (x, y) => ({ x, y, outside: false }),
    _applyCursorClip: (x, y) => ({ x, y }),
    _setMousePoint() {}, _signalDirectInputDevice() {},
    _mouseMaskForButton: () => 1, _inputWasmAtPoint: () => wasm,
    queuePaint: (...args) => paints.push(args), repaint() {},
  });
  return { r, win, commits, paints, backing, context };
}
const geometry = win => [win.x, win.y, win.w, win.h];

// Literal proposals: cross the opposite edge to clamp, then reverse direction.
// The unaffected/opposite edges must stay anchored, even after clamping.
const cases = [
  ['left', 10, [800, 900], [220, 120, 80, 100], [280, 190], [80, 120, 220, 100]],
  ['right', 11, [-200, 900], [100, 120, 80, 100], [320, 190], [100, 120, 220, 100]],
  ['top', 12, [900, 720], [100, 180, 200, 40], [270, 200], [100, 100, 200, 120]],
  ['bottom', 15, [900, -280], [100, 120, 200, 40], [270, 240], [100, 120, 200, 120]],
  ['top-left', 13, [800, 720], [220, 180, 80, 40], [280, 200], [80, 100, 220, 120]],
  ['top-right', 14, [-200, 720], [100, 180, 80, 40], [320, 200], [100, 100, 220, 120]],
  ['bottom-left', 16, [800, -280], [220, 120, 80, 40], [280, 240], [80, 120, 220, 120]],
  ['bottom-right', 17, [-200, -280], [100, 120, 80, 40], [320, 240], [100, 120, 220, 120]],
];

function release(f, expected) {
  // Release elsewhere: the last outline proposal is what gets committed.
  f.r.handleMouseUp(999, 888, 1);
  assert.deepEqual(geometry(f.win), expected);
  assert.deepEqual(f.commits, [[65537, ...expected]]);
  assert.equal(f.r._resizingWin, null);
  assert.equal(f.r._resizeOutline, null);
  assert.deepEqual([f.win._backCanvas, f.win._backCtx, f.win._backW, f.win._backH],
    [null, null, 0, 0]);
  assert.deepEqual(f.paints, [], 'resize must not enqueue premature WM_PAINT');
  const replacement = {};
  f.win._backCanvas = replacement;
  f.r.handleMouseUp(999, 888, 1);
  f.r.handleMouseUp(999, 888, 1);
  assert.deepEqual(f.commits, [[65537, ...expected]], 'releases must not recommit');
  assert.deepEqual(geometry(f.win), expected);
  assert.equal(f.win._backCanvas, replacement, 'later release must not discard new backing');
  assert.deepEqual(f.paints, []);
}

for (const [name, hit, clampPoint, clamped, reversePoint, reversed] of cases) {
  const f = fixture(hit);
  for (const [point, expected] of [[clampPoint, clamped], [reversePoint, reversed]]) {
    f.r.handleMouseMove(...point);
    assert.deepEqual(f.r._resizeOutline,
      { x: expected[0], y: expected[1], w: expected[2], h: expected[3] }, name);
    assert.deepEqual(geometry(f.win), [100, 120, 200, 100], name);
    assert.equal(f.win._backCanvas, f.backing);
    assert.equal(f.win._backCtx, f.context);
    assert.deepEqual([f.win._backW, f.win._backH], [200, 100]);
    assert.deepEqual(f.commits, [], 'moves must not commit');
    assert.deepEqual(f.paints, []);
  }
  release(f, reversed);
  const atMinimum = fixture(hit);
  atMinimum.r.handleMouseMove(...clampPoint);
  release(atMinimum, clamped);
  console.log(`PASS ${name}: clamp commit, reverse commit, repeated releases`);
}
release(fixture(13), [100, 120, 200, 100]);
console.log('PASS release without move: original geometry, one commit, repeated release');
