#!/usr/bin/env node
'use strict';
// Actual renderer helpers; synthetic guest exports/geometry and recording dispatch.
// No DOM, guest execution, gameplay or FPS is exercised.
const assert = require('node:assert/strict');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);
const r = new Renderer(), events = [];
r.canvas = { style: { cursor: 'crosshair' } };
function guest(name, origins, children, edgeX) {
  return { exports: {
    get_capture_hwnd: () => 0,
    wnd_child_from_point_deep: (_top, x, y) =>
      children.find(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h)?.hwnd || 0,
    wnd_window_screen_x: hwnd => origins[hwnd][0],
    wnd_window_screen_y: hwnd => origins[hwnd][1],
    wnd_mouse_msg_origin_x: hwnd => origins[hwnd][0],
    wnd_mouse_msg_origin_y: hwnd => origins[hwnd][1],
    hittest_sync: (hwnd, x) => x === edgeX ? 11 : 1,
    post_message_q: (...args) => events.push([name, 'post', ...args]),
  } };
}
const a = guest('A', { 65537: [23, 61], 65539: [60, 100], 65540: [140, 100] }, [
  { hwnd: 65539, x: 60, y: 100, w: 50, h: 80 },
  { hwnd: 65540, x: 140, y: 100, w: 90, h: 80 },
], 319);
// A second process intentionally reuses A's child HWND; routing must retain its owner.
const b = guest('B', { 65538: [123, 101], 65539: [160, 120] }, [
  { hwnd: 65539, x: 160, y: 120, w: 80, h: 80 },
], 299);
r.wasm = a;
r.windows = {
  65537: { hwnd: 65537, wasm: a, visible: true, x: 20, y: 20, w: 300, h: 300, zOrder: 1 },
  65538: { hwnd: 65538, wasm: b, visible: true, x: 120, y: 80, w: 180, h: 180, zOrder: 2 },
};
// Presentation, device notification and layout boundaries only. Cursor sync,
// hit-test traversal, process selection and message construction remain real.
r._mapExclusiveInputPoint = (x, y) => ({ x, y, outside: false });
r._applyCursorClip = (x, y) => ({ x, y });
r._setMousePoint = () => {};
r._signalDirectInputDevice = () => {};
r._handleNativeScrollbarMove = () => false;
r._computeClientRect = () => {};
r._compareTopLevelZ = (a, b) => a.zOrder - b.zOrder;
r._dispatchMouseEvent = (win, e) => events.push([
  win.wasm === a ? 'A' : 'B', 'move', e.type, e.hwnd, e.msg, e.wParam, e.lParam,
]);
let checks = 0;
function move(x, y, cursor, expected) {
  events.length = 0;
  r.handleMouseMove(x, y);
  assert.equal(r.canvas.style.cursor, cursor, `cursor at ${x},${y}`);
  assert.deepEqual(events, expected, `ordered owner/target/messages at ${x},${y}`);
  checks++;
}
move(319, 150, 'ew-resize', [
  ['A', 'post', 65537, 0x84, 0, (150 << 16) | 319],
  ['A', 'post', 65537, 0x20, 65537, 0x0200000b],
  ['A', 'move', 'mouse', 65537, 0x200, 0, (89 << 16) | 296],
]);
move(80, 120, 'default', [
  ['A', 'post', 65539, 0x84, 0, (120 << 16) | 80],
  ['A', 'post', 65539, 0x20, 65539, 0x02000001],
  ['A', 'move', 'mouse', 65539, 0x200, 0, (20 << 16) | 20],
]);
r.canvas.style.cursor = 'crosshair'; // Synthetic guest SetCursor boundary.
move(115, 120, 'crosshair', [
  ['A', 'post', 65537, 0x84, 0, (120 << 16) | 115],
  ['A', 'post', 65537, 0x20, 65537, 0x02000001],
  ['A', 'move', 'mouse', 65537, 0x200, 0, (59 << 16) | 92],
]);
move(180, 140, 'crosshair', [
  ['B', 'post', 65539, 0x84, 0, (140 << 16) | 180],
  ['B', 'post', 65539, 0x20, 65539, 0x02000001],
  ['B', 'move', 'mouse', 65539, 0x200, 0, (20 << 16) | 20],
]);
move(299, 140, 'ew-resize', [
  ['B', 'post', 65538, 0x84, 0, (140 << 16) | 299],
  ['B', 'post', 65538, 0x20, 65538, 0x0200000b],
  ['B', 'move', 'mouse', 65538, 0x200, 0, (39 << 16) | 176],
]);
r.windows[65538].visible = false; // Reveal the overlapping A child.
move(180, 140, 'default', [
  ['A', 'post', 65540, 0x84, 0, (140 << 16) | 180],
  ['A', 'post', 65540, 0x20, 65540, 0x02000001],
  ['A', 'move', 'mouse', 65540, 0x200, 0, (40 << 16) | 40],
]);
r.canvas.style.cursor = 'crosshair';
move(80, 120, 'crosshair', [
  ['A', 'post', 65539, 0x84, 0, (120 << 16) | 80],
  ['A', 'post', 65539, 0x20, 65539, 0x02000001],
  ['A', 'move', 'mouse', 65539, 0x200, 0, (20 << 16) | 20],
]);
move(500, 500, 'default', []);
console.log(`PASS ${checks} cursor transitions (mock guest/dispatch; actual renderer helpers)`);
