'use strict';
// Host-side regression/call census. Real USER/x86 nested PeekMessage,
// PM_NOREMOVE and callback contracts are also exercised by the maintained
// disciples2-native-hover-pump/native-callback-readiness and aoe2 suites.
const assert = require('node:assert/strict');
const {installInputHandlers} = require('../lib/renderer-input');
class Renderer {}
installInputHandlers(Renderer);

function fixture() {
  const r = new Renderer(), buffer = new ArrayBuffer(8);
  const records = new Map(), calls = Object.create(null);
  let time = 0;
  const query = (name, read) => h => {
    calls[name] = (calls[name] || 0) + 1;
    return read(records.get(h));
  };
  const exports = {
    get_window_thread: query('thread', w => w?.tid || 0),
    wnd_lookup_live: query('live', w => w?.live ? 1 : 0),
    wnd_lookup_generation: query('generation', w => w?.generation || 0n),
    wnd_get_style_export: query('style', w => w?.style || 0),
    wnd_get_parent: query('parent', w => w?.parent || 0),
  };
  Object.assign(r, {windows: {}, inputQueue: [], wasm: {exports}, wasmMemory: {buffer},
    _inputNowMs: () => time, _buttonHoldFloorMs: 30, _coordinatePressHoverMs: 30,
    _publishInputQueueDepth() {}, _applyModifierSides() {}, _armHoldWake() {}});
  function add(hwnd, props = {}) {
    records.set(hwnd, {tid: 1, live: true, generation: 1n, style: 0, parent: 0});
    return r.windows[hwnd] = {hwnd, visible: true, ...props};
  }
  const pump = (...args) => r.nativeInputPumpIdle(buffer, 1, ...args);
  const move = (hwnd, x = 10) => {
    const event = {hwnd, msg: 0x200, mouseX: x, mouseY: 20, wParam: 0, lParam: 0};
    r.inputQueue.push(event);
    assert.equal(r.takeInput(), event);
    return r._pointerMoves[hwnd];
  };
  const count = () => Object.values(calls).reduce((a, b) => a + b, 0);
  return {r, buffer, records, exports, calls, add, pump, move, count,
    tick: n => { time += n; }};
}

const census = [];
{
  const f = fixture(), {r, add, pump, move, count} = f;
  for (let h = 1; h <= 42; h++) add(h);
  pump();
  assert(Object.values(r.windows).every(w => w._nativeInputPumpCompletion === true),
    'empty pump must initialize EVERY eligible window before any pointer move');
  const initialized = count(), windows = Object.values(r.windows);
  for (let n = 0; n < 100; n++) pump();
  assert.equal(count(), initialized, 'repeated initialized empty pumps must cross no native exports');
  assert.deepEqual(Object.values(r.windows), windows);
  assert.equal(r._pointerMoves, undefined);
  const arrival = move(17);
  assert.equal(arrival.nativePump, true, 'later real move inherits native pump history');
  assert.equal(arrival.polled, false);
  const before = count();
  pump();
  assert.equal(arrival.polled, true);
  assert.equal(count() - before, 3, 'only the real arrival needs thread/live/generation queries');
  const acknowledged = count();
  for (let n = 0; n < 100; n++) pump();
  assert.equal(count(), acknowledged, 'already acknowledged arrival has no native work');
  assert.equal(r._pointerMoves[17], arrival, 'acknowledgement never replaces arrival identity');
  const next = move(17, 30);
  assert.notEqual(next, arrival);
  assert.equal(next.polled, false);
  pump(); assert.equal(next.polled, true);
  census.push({windows: 42, initializationCalls: initialized, emptyPumps: 100,
    repeatedEmptyNativeCalls: 0, laterArrivalNativeCalls: 3, redundantPumps: 100,
    redundantNativeCalls: 0, nextArrivalAcknowledged: true});
}
{
  const f = fixture(), {r, records, add, pump, move} = f;
  const win = add(1);
  // Failed initialization is never cached, even if repeatedly ineligible.
  win.visible = false; pump(); assert.equal(win._nativeInputPumpCompletion, undefined);
  win.visible = true; records.get(1).tid = 2; pump();
  assert.equal(win._nativeInputPumpCompletion, undefined);
  records.get(1).tid = 1;
  r.nativeInputPumpIdle(new ArrayBuffer(8), 1); pump(0, 0x201, 0x209); pump(0xffffffff);
  assert.equal(win._nativeInputPumpCompletion, undefined);
  records.get(1).live = false; pump(); assert.equal(win._nativeInputPumpCompletion, undefined);
  records.get(1).live = true; win._lookupProcess = {exited: true}; pump();
  assert.equal(win._nativeInputPumpCompletion, undefined);
  win._lookupProcess.exited = false; pump(); assert.equal(win._nativeInputPumpCompletion, true);
  const arrival = move(1);
  const refuses = action => { action(); assert.equal(arrival.polled, false); };
  refuses(() => r.nativeInputPumpIdle(new ArrayBuffer(8), 1));
  refuses(() => r.nativeInputPumpIdle(f.buffer, 2));
  refuses(() => pump(0xffffffff));
  refuses(() => pump(0, 0x201, 0x209));
  win.visible = false; refuses(() => pump()); win.visible = true;
  win._lookupProcess.exited = true; refuses(() => pump()); win._lookupProcess.exited = false;
  records.get(1).live = false; refuses(() => pump()); records.get(1).live = true;
  records.get(1).generation = 2n; refuses(() => pump());
  records.get(1).tid = 2; refuses(() => pump());
  r.nativeInputPumpIdle(f.buffer, 2); assert.equal(arrival.polled, false, 'generation still checked for new owner');
  records.get(1).tid = 1; records.get(1).generation = 1n;
  pump(0, 0x200, 0x200); assert.equal(arrival.polled, true, 'exact inclusive move range admitted');
  // Numeric handle reuse with a replacement JS window must initialize anew.
  delete r.windows[1]; const replacement = add(1);
  pump(); assert.equal(replacement._nativeInputPumpCompletion, true);
  assert.equal(arrival.window, win, 'old record is not silently rebound');
  const fresh = move(1); assert.equal(fresh.window, replacement);
  assert.equal(fresh.nativePump, true); assert.equal(fresh.polled, false);
  pump(); assert.equal(fresh.polled, true);
  // A newly published window is noticed without any windows-version cache.
  const created = add(2); pump(); assert.equal(created._nativeInputPumpCompletion, true);
  assert.equal(move(2).nativePump, true); pump(); assert.equal(r._pointerMoves[2].polled, true);
  census.push({initializationRetry: true, liveOwnershipChecksOnArrival: true,
    rangeAndThreadOnlyRefused: true, generationReuse: true, replacedAndNewWindows: true});
}
{
  const {r, records, add, pump, move} = fixture();
  for (let h = 1; h <= 6; h++) add(h);
  for (const [h, parent] of [[2, 1], [3, 2], [4, 1], [5, 1], [6, 6]]) {
    Object.assign(records.get(h), {parent, style: h === 5 ? 0x90000000 : 0x40000000});
  }
  pump(); for (let h = 1; h <= 6; h++) move(h);
  pump(2);
  assert.deepEqual(Object.values(r._pointerMoves).map(m => m.polled), [false, true, true, false, false, false]);
  pump(1);
  assert.deepEqual(Object.values(r._pointerMoves).map(m => m.polled), [true, true, true, true, false, false]);
  assert.equal(r._pointerMoves[5].polled, false, 'owned popup is not a child');
  census.push({childAndGrandchild: true, siblingFilter: true, ownedPopupExcluded: true, cyclicParentBounded: true});
}
{
  const {r, add, pump, move, tick} = fixture();
  add(1); pump(); const arrival = move(1);
  const down = {hwnd: 1, msg: 0x201, wParam: 1}, up = {hwnd: 1, msg: 0x202, wParam: 0};
  r.inputQueue.push(down, up); tick(40);
  assert.equal(r.takeInput(), null, 'host empty result cannot acknowledge native hover');
  assert.equal(arrival.polled, false);
  pump(); assert.equal(r.takeInput(), down);
  assert.equal(arrival.pending, false);
  assert.equal(r.takeInput(), null, 'release remains balanced and held for a later poll');
  tick(30); assert.equal(r.takeInput(), up); assert.equal(r.inputQueue.length, 0);
  // A nested query for another scope must not complete the outer arrival.
  const second = move(1, 50); pump(0, 0x400, 0x400);
  assert.equal(second.polled, false); pump(); assert.equal(second.polled, true);
  census.push({nativeHoverThenBalancedDownUp: true, nestedExcludedQuery: true});
}
console.log(JSON.stringify({pass: true, census}, null, 2));
