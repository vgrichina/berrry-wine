#!/usr/bin/env node
'use strict';

// Actual takeInput and wake helpers, with only the clock, timer scheduler,
// window registry and process ownership predicates supplied by this fixture.
// Overlapping quick clicks must preserve each process's FIFO without starving
// another process; staggered releases share one wake timer, then re-arm it.
// Browser time is mocked through performance.now, without selecting the
// custom-clock policy. Custom clocks expose deadlines instead of host timers;
// run the same event/FIFO oracles under that policy too.
const assert = require('node:assert/strict');
const { installInputHandlers } = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);
const savedTimeout = global.setTimeout;
const savedNow = Object.getOwnPropertyDescriptor(performance, 'now');
const A = 0x10001, A2 = 0x10002, B = 0x20001;
let now, nextId, timers, scheduled, customClock;
Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
global.setTimeout = (fn, delay) => {
  const id = ++nextId;
  scheduled.push(delay);
  timers.set(id, { fn, due: now + delay });
  return id;
};
function fixture() {
  now = 1000; nextId = 0; timers = new Map(); scheduled = [];
  const r = new Renderer();
  r.inputQueue = [];
  r.windows = { [A]: { processId: 1 }, [A2]: { processId: 1 }, [B]: { processId: 2 } };
  if (customClock) r._inputNowMs = () => now;
  r._buttonHoldFloorMs = 30;
  r.wakes = 0;
  r._stepWakeHooks = new Set([() => r.wakes++]);
  const owner = pid => e => r.windows[e.hwnd]?.processId === pid;
  return { r, a: owner(1), b: owner(2) };
}
function advance(ms) {
  const end = now + ms;
  for (;;) {
    const ready = [...timers].filter(([, t]) => t.due <= end)
      .sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
    if (!ready) break;
    now = ready[1].due;
    timers.delete(ready[0]);
    ready[1].fn();
  }
  now = end;
}
const event = (hwnd, msg, wParam = 0) => ({ hwnd, msg, wParam, lParam: 0x0049001d });
const view = e => e && [e.hwnd, e.msg, e.wParam, e.lParam];
const queue = r => r.inputQueue.map(view);
function take(r, owner, expected) {
  assert.deepEqual(view(r.takeInput(owner)), expected);
  if (customClock) {
    assert.deepEqual(scheduled, [], 'custom clocks must never arm host timers');
    assert.equal(r.wakes, 0, 'custom-clock progress must not depend on host wakes');
  }
}
let scenarios = 0;
function runScenarios(useCustomClock) {
  customClock = useCustomClock;
  // Explicit message oracles: left, right and middle, including double-click
  // presses. No replica of the production button/hold classification.
  for (const [down, up, mask] of [
    [0x201, 0x202, 1], [0x204, 0x205, 2], [0x207, 0x208, 16],
    [0x203, 0x202, 1], [0x206, 0x205, 2], [0x209, 0x208, 16],
  ]) {
    const { r, a, b } = fixture();
    r.inputQueue.push(event(A, down, mask));
    take(r, a, [A, down, mask, 0x0049001d]);
    advance(10);
    r.inputQueue.push(event(A, up), event(A, 0x200), event(B, down, mask),
      event(B, up), event(B, 0x200));
    take(r, a, null);
    take(r, b, [B, down, mask, 0x0049001d]);
    take(r, b, null);
    // Both releases block only their own process, and repeated polls coalesce.
    take(r, a, null); take(r, b, null);
    assert.deepEqual(queue(r), [
      [A, up, 0, 0x0049001d], [A, 0x200, 0, 0x0049001d],
      [B, up, 0, 0x0049001d], [B, 0x200, 0, 0x0049001d],
    ]);
    assert.equal(r.inputHoldDeadlineMs(), 1030);
    assert.deepEqual(scheduled, customClock ? [] : [20]);
    advance(19);
    assert.equal(r.wakes, 0);
    take(r, a, null); take(r, b, null);
    advance(1);
    assert.equal(r.wakes, customClock ? 0 : 1);
    // At A's deadline B still waits 10ms (and re-arms the browser wake).
    take(r, b, null);
    assert.deepEqual(scheduled, customClock ? [] : [20, 10]);
    take(r, a, [A, up, 0, 0x0049001d]);
    take(r, a, [A, 0x200, 0, 0x0049001d]);
    assert.equal(r.inputHoldDeadlineMs(), 1040);
    advance(9); take(r, b, null);
    assert.equal(r.wakes, customClock ? 0 : 1);
    advance(1);
    assert.equal(r.wakes, customClock ? 0 : 2);
    take(r, b, [B, up, 0, 0x0049001d]);
    take(r, b, [B, 0x200, 0, 0x0049001d]);
    take(r, a, null); take(r, b, null);
    assert.deepEqual(queue(r), []);
    assert.equal(timers.size, 0);
    assert.equal(r.inputHoldDeadlineMs(), Infinity);
    advance(100); assert.equal(r.wakes, customClock ? 0 : 2);
    console.log(`PASS ${customClock ? 'custom-clock deadlines' : 'browser-clock wakes=2'} staggered process holds down=0x${down.toString(16)} up=0x${up.toString(16)}`);
    scenarios++;
  }
  {
    const { r, a, b } = fixture();
    r.inputQueue.push(event(A, 0x201, 1), event(A2, 0x204, 2));
    take(r, a, [A, 0x201, 1, 0x0049001d]);
    take(r, a, [A2, 0x204, 2, 0x0049001d]);
    // An unmatched button/window release is independent of both held presses.
    r.inputQueue.push(event(A2, 0x202), event(A, 0x205));
    take(r, a, [A2, 0x202, 0, 0x0049001d]);
    take(r, a, [A, 0x205, 0, 0x0049001d]);
    advance(30);
    take(r, b, null); // A foreign empty poll cannot finish A's pump.
    r.inputQueue.push(event(A, 0x202), event(A2, 0x205), event(A, 0x201, 1));
    take(r, a, null);
    assert.deepEqual(queue(r), [[A, 0x202, 0, 0x0049001d],
      [A2, 0x205, 0, 0x0049001d], [A, 0x201, 1, 0x0049001d]]);
    assert.equal(r.inputHoldDeadlineMs(), 1030);
    take(r, a, [A, 0x202, 0, 0x0049001d]);
    // A's held-release poll did not end the sibling window/button's pump.
    take(r, a, null);
    take(r, a, [A2, 0x205, 0, 0x0049001d]);
    take(r, a, [A, 0x201, 1, 0x0049001d]);
    assert.deepEqual(scheduled, customClock ? [] : [0]);
    advance(0); assert.equal(r.wakes, customClock ? 0 : 1);
    take(r, a, null); take(r, b, null);
    assert.deepEqual(queue(r), []);
    assert.equal(timers.size, 0);
    assert.equal(r.inputHoldDeadlineMs(), Infinity);
    console.log(`PASS ${customClock ? 'custom-clock deadlines' : 'browser-clock wakes=1'} sibling windows/buttons retain separate pumps and FIFO`);
    scenarios++;
  }
}
try {
  for (const useCustomClock of [false, true]) runScenarios(useCustomClock);
  console.log(`${scenarios} scenarios passed; mocked clock/timers/owners; no gameplay or FPS measurement`);
} finally {
  global.setTimeout = savedTimeout;
  if (savedNow) Object.defineProperty(performance, 'now', savedNow);
  else delete performance.now;
}
