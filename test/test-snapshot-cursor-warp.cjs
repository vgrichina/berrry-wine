'use strict';
// SetCursorPos supersedes an older queued mouse message across snapshot restore.
const assert = require('node:assert/strict');
const { registerHostParts } = require('../lib/snapshot/host-parts');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);
function make() {
  const renderer = new Renderer();
  Object.assign(renderer, { windows: {}, inputQueue: [], _buttonHoldTimer: null,
    _isNode: true, _mouseX: 90, _mouseY: 100 });
  const parts = new Map();
  registerHostParts({ registry: { register: p => parts.set(p.id, p) },
    ctx: { getMemory: () => new ArrayBuffer(0) }, host: {},
    gdi: { surfacePresentations: new Map(), regionPresentations: {} }, renderer });
  return { renderer, part: parts.get('renderer') };
}
for (const superseded of [false, true]) {
  const a = make(), b = make();
  a.renderer._cursorWarpSerial = 7;
  a.renderer._activeInputEvent = { type: 'mouse', mouseX: 12, mouseY: 34,
    cursorWarpSerial: superseded ? 6 : 7 };
  a.renderer._pointerMoves = { 1: { event: a.renderer._activeInputEvent } };
  const saved = a.part.save();
  b.part.restore(saved);
  assert.equal(b.renderer.getMousePosition(), a.renderer.getMousePosition(),
    superseded ? 'warp still supersedes queued position' : 'queued position stays authoritative');
  assert.equal(b.renderer._cursorWarpSerial, 7, 'restore warp serial used by future input');
  assert.deepEqual(b.part.save(), saved, 'renderer state round trip');
}
console.log('PASS snapshot cursor warp authority and state round trip');
