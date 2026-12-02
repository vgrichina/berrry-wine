'use strict';

// JS runtime only: synthetic USER exports/window records, no guest or DOM.
// Drive the renderer entry point used by a dpad, not the touch event bridge.
const assert = require('assert/strict');
const { installInputHandlers } = require('../lib/renderer-input');
const { inputEventHwnd } = require('../lib/host-window');
const MAIN = 0x10001, BOARD = 0x10005, OTHER = 0x10009;

function guest() {
  const state = { focus: 0, child: BOARD, selected: null };
  const calls = [], hits = [];
  const wasm = { exports: {
    get_focus_hwnd: () => state.focus,
    set_focus(hwnd) {
      calls.push(hwnd);
      state.focus = state.selected === null ? hwnd : state.selected;
    },
    set_focus_hwnd() { assert.fail('cooperative focus must not be overwritten'); },
    wnd_window_screen_x: () => 0,
    wnd_window_screen_y: () => 0,
    wnd_client_screen_x: () => 4,
    wnd_client_screen_y: () => 30,
    wnd_screen_w: hwnd => hwnd === MAIN ? 292 : 276,
    wnd_screen_h: hwnd => hwnd === MAIN ? 350 : 276,
    wnd_child_from_point_deep(hwnd, x, y) {
      hits.push([hwnd, x, y]);
      return state.child;
    },
    wnd_get_style_export: () => 0,
  } };
  return { wasm, state, calls, hits };
}

class Probe {
  constructor(g) {
    this.inputQueue = [];
    this.wasm = this.mainWasm = g.wasm;
    this.windows = { [MAIN]: { hwnd: MAIN, visible: true, isChild: false,
      wasm: g.wasm, processId: 7, zOrder: 1 } };
  }
  _compareTopLevelZ(a, b) { return a.zOrder - b.zOrder; }
  scheduleRepaint() {}
  repaint() {}
  invalidate() {}
}
installInputHandlers(Probe);

function press(r, g, target) {
  r.handleKeyDown(0x26, { code: 'ArrowUp' });
  r.handleKeyUp(0x26, { code: 'ArrowUp' });
  const events = [r.takeInput(), r.takeInput()];
  // Literal scan code 0x48, extended arrow flag, repeat 1 and UP bits.
  assert.deepEqual(events.map(e => [e.type, e.hwnd, e.msg, e.wParam, e.lParam]), [
    ['key', 0, 0x100, 0x26, 0x01480001],
    ['key', 0, 0x101, 0x26, 0xc1480001],
  ]);
  for (const e of events) {
    assert.equal(e.keyboardOwner, g.wasm);
    assert.equal(e.keyboardProcessId, 7);
    assert.equal(inputEventHwnd(e, g.wasm.exports), target);
  }
  assert.equal(r.takeInput(), null);
}

// An existing focus survives a competing center child. Once USER clears it,
// the next key seeds the current child, rather than caching the first board.
{
  const g = guest(), r = new Probe(g);
  press(r, g, BOARD);
  assert.equal(g.state.focus, BOARD);
  assert.deepEqual(g.calls, [BOARD]);
  g.state.child = OTHER;
  press(r, g, BOARD);
  assert.deepEqual(g.hits, [[MAIN, 146, 188]]);
  assert.deepEqual(g.calls, [BOARD]);
  g.state.focus = 0;
  press(r, g, OTHER);
  assert.equal(g.state.focus, OTHER);
  assert.deepEqual(g.calls, [BOARD, OTHER]);
  assert.deepEqual(g.hits, [[MAIN, 146, 188], [MAIN, 146, 188]]);
}

// Model child destruction with USER clearing focus and removing the hit.
// A later replacement can seed again. This does not test DestroyWindow.
{
  const g = guest(), r = new Probe(g);
  press(r, g, BOARD);
  g.state.focus = 0;
  g.state.child = 0;
  press(r, g, 0);
  assert.equal(g.state.focus, 0);
  assert.deepEqual(g.calls, [BOARD]);
  g.state.child = OTHER;
  press(r, g, OTHER);
  assert.equal(g.state.focus, OTHER);
  assert.deepEqual(g.calls, [BOARD, OTHER]);
}

// Callback-selected focus (including rejection) decides BOTH arrow messages.
for (const selected of [MAIN, 0]) {
  const g = guest(), r = new Probe(g);
  g.state.selected = selected;
  press(r, g, selected);
  assert.equal(g.state.focus, selected);
  assert.deepEqual(g.calls, [BOARD]);
}

// An established owner beats a higher foreign surface and a stale run slice.
{
  const g = guest(), foreign = guest(), r = new Probe(g);
  r.windows[0x20001] = { hwnd: 0x20001, visible: true, isChild: false,
    wasm: foreign.wasm, processId: 8, zOrder: 100 };
  r._setKeyboardInputOwner(r.windows[MAIN]);
  r.wasm = foreign.wasm;
  press(r, g, BOARD);
  assert.equal(r.wasm, g.wasm);
  assert.equal(g.state.focus, BOARD);
  assert.equal(foreign.state.focus, 0);
  assert.deepEqual(foreign.calls, []);
  assert.deepEqual(foreign.hits, []);
  assert.deepEqual(g.hits, [[MAIN, 146, 188]]);
}

console.log('PASS focus seed transitions: retained/cleared focus, removed/replacement child, callback selection/rejection, process owner (5 groups)');
