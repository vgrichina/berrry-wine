#!/usr/bin/env node
'use strict';

// Exercise the real input mapper with an emulated 640x480 window, not a game.
const assert = require('node:assert/strict');
const {createCanvas} = require('../lib/canvas-compat');
const {Win98Renderer} = require('../lib/renderer');
const {BASE} = require('../lib/region-map.generated');

function fixture(clip = false) {
  const renderer = new Win98Renderer(createCanvas(1280, 960));
  const memory = {buffer: new ArrayBuffer(BASE.DI_MOUSE_INPUT_STATE + 288)};
  const words = new Int32Array(memory.buffer);
  const index = BASE.DI_MOUSE_INPUT_STATE >>> 2;
  const wasm = {exports: {
    get_dx_exclusive_hwnd: () => 7,
    clip_cursor_active: () => Number(clip),
    clip_cursor_left: () => 100,
    clip_cursor_top: () => 50,
    clip_cursor_right: () => 421,
    clip_cursor_bottom: () => 291,
    wnd_mouse_msg_origin_x: () => 100,
    wnd_mouse_msg_origin_y: () => 50,
    post_message_q: () => 1,
  }};
  renderer.wasm = wasm;
  renderer.wasmMemory = memory;
  renderer.lazyPresentation = true;
  renderer.windows[7] = {hwnd: 7, visible: true, isChild: false,
    x: 100, y: 50, w: 640, h: 480, zOrder: 1,
    clientRect: {x: 100, y: 50, w: 640, h: 480}, wasm, wasmMemory: memory};
  renderer.refreshInputPresentation();
  renderer.setMousePosition(420, 290);
  function expect(point, counts, remainder) {
    assert.deepEqual([renderer._mouseX, renderer._mouseY], point, 'Win32 cursor');
    assert.deepEqual([words[index], words[index + 1]], counts, 'DirectInput axes');
    const message = renderer.inputQueue.filter(event => event.msg === 0x200).at(-1);
    assert.ok(message, 'real WM_MOUSEMOVE queued');
    assert.equal(message.hwnd, 7);
    assert.equal(message.lParam >>> 0,
      (((point[1] - 50) & 0xffff) << 16 | ((point[0] - 100) & 0xffff)) >>> 0);
    assert.deepEqual([renderer._relativeMouseRemainderX, renderer._relativeMouseRemainderY],
      remainder, 'remaining signed guest pixels');
  }
  return {renderer, expect};
}

// One canvas pixel is half a guest pixel. Both signs wait for a whole step.
{
  const {renderer: r, expect} = fixture();
  r.handleRelativeMouseMove(1, -1);
  expect([420, 290], [0, 0], [0.5, -0.5]);
  r.handleRelativeMouseMove(1, -1);
  expect([421, 289], [1, -1], [0, 0]);
  r.handleRelativeMouseMove(-1, 1);
  expect([421, 289], [1, -1], [-0.5, 0.5]);
  r.handleRelativeMouseMove(-1, 1);
  expect([420, 290], [0, 0], [0, 0]);
}

// Changing units does not discard or rescale the pending guest fraction.
{
  const {renderer: r, expect} = fixture();
  r.handleRelativeMouseMove(1, -1);
  r.handleRelativeMouseMove(2, -2, {guestCounts: true});
  expect([422, 288], [2, -2], [0.5, -0.5]);
  r.handleRelativeMouseMove(1, -1);
  expect([423, 287], [3, -3], [0, 0]);
}

// Refresh the lazy physical viewport before converting this event's units.
{
  const {renderer: r, expect} = fixture();
  r.handleRelativeMouseMove(1, -1);
  r.presentationCanvas = {width: 1920, height: 1080};
  r.handleRelativeMouseMove(0.75, -1);
  expect([421, 289], [1, -1], [0, 0]);
  r.handleRelativeMouseMove(-0.75, 1);
  expect([421, 289], [1, -1], [-0.5, 0.5]);
  r.presentationCanvas = null;
  r.handleRelativeMouseMove(-1, 1);
  expect([420, 290], [0, 0], [0, 0]);
}

// A logical canvas resize also changes the conversion before the next event.
{
  const {renderer: r, expect} = fixture();
  r.handleRelativeMouseMove(-1, 1);
  r.canvas.width = 640;
  r.canvas.height = 480;
  r.handleRelativeMouseMove(-0.5, 0.5);
  expect([419, 291], [-1, 1], [0, 0]);
}

// Physical DirectInput motion survives Win32 confinement at the cursor edge.
{
  const {renderer: r, expect} = fixture(true);
  r.handleRelativeMouseMove(3, 4, {guestCounts: true});
  expect([420, 290], [3, 4], [0, 0]);
  r.handleRelativeMouseMove(-2, -2, {guestCounts: true});
  expect([418, 288], [1, 2], [0, 0]);
}

console.log('PASS relative guest steps: signed fractions, unit transitions, physical/logical resize, confinement and actual WM/DI agreement');
