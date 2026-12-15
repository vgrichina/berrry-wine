#!/usr/bin/env node
// A button release is never handed to the guest in the same message pump as
// its press (lib/renderer-input.js takeInput).
//
// A tap, or a click whose two messages queued while the guest was busy, puts
// WM_LBUTTONDOWN and WM_LBUTTONUP back to back. A game that polls button
// STATE once a frame (SDL_GetMouseState -- Dungeons of Dredmor's GUI, whose
// buttons "did nothing" on a quick click) drains both in one PeekMessage loop
// and never sees the button down. The release therefore waits for one empty
// poll (the end of that pump) and a 30ms floor. This checks both conditions,
// that later events keep their order behind it, that a wake is scheduled so a
// parked GetMessage re-polls, that a slow click is untouched, and the A/B
// override.

const { installInputHandlers } = require('../lib/renderer-input');

class FakeRenderer {}
installInputHandlers(FakeRenderer);

const checks = [];
function check(name, ok, detail) {
  checks.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`);
}

const realNow = performance.now.bind(performance);
let fakeNow = 1000;
performance.now = () => fakeNow;
const timers = [];
const realSetTimeout = global.setTimeout;
global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
global.window = { addEventListener() {}, removeEventListener() {} };

function renderer() {
  const r = new FakeRenderer();
  r.inputQueue = [];
  r.wakes = 0;
  r._stepWakeHooks = new Set([() => { r.wakes++; }]);
  return r;
}
const down = () => ({ msg: 0x0201, wParam: 1, lParam: 0, hwnd: 0x10001 });
const up = () => ({ msg: 0x0202, wParam: 0, lParam: 0, hwnd: 0x10001 });
const move = () => ({ msg: 0x0200, wParam: 0, lParam: 0, hwnd: 0x10001 });
const drainTimer = () => { const t = timers.shift(); if (t) t.fn(); return t; };

{
  // A tap: press and release queued together, then a move.
  const r = renderer();
  r.inputQueue.push(down(), up(), move());
  const a = r.takeInput(null);
  check('the press is delivered at once', a && a.msg === 0x0201);
  check('the release is withheld: the pump that took the press ends', r.takeInput(null) === null);
  check('nothing behind the release jumps ahead of it', r.inputQueue.length === 2 && r.inputQueue[0].msg === 0x0202);
  const t = drainTimer();
  check('a wake is scheduled so a parked GetMessage polls again', !!t && t.ms > 0 && t.ms <= 30, t ? `${t.ms}ms` : 'none');
  check('the wake reaches the host step hooks', r.wakes === 1);
  check('still withheld before the 30ms floor', r.takeInput(null) === null);
  drainTimer();
  fakeNow += 30;
  const b = r.takeInput(null);
  check('after an empty poll and the floor the release is delivered', b && b.msg === 0x0202);
  const c = r.takeInput(null);
  check('then the move', c && c.msg === 0x0200);
}

{
  // Time alone is not enough: a release that arrives long after the press
  // but in the same pump (no empty poll between) still waits one poll.
  const r = renderer();
  r.inputQueue.push(down());
  r.takeInput(null);
  fakeNow += 500;
  r.inputQueue.push(up());
  check('a late release with no poll in between waits one poll', r.takeInput(null) === null);
  drainTimer();
  const b = r.takeInput(null);
  check('and is delivered on the next one', b && b.msg === 0x0202);
}

{
  // A slow click: the guest polled empty while the button was held.
  const r = renderer();
  r.inputQueue.push(down());
  r.takeInput(null);
  fakeNow += 120;
  check('an empty queue poll while held', r.takeInput(null) === null);
  r.inputQueue.push(up());
  const b = r.takeInput(null);
  check('a slow click (an empty poll while held) is not delayed at all', b && b.msg === 0x0202);
  check('and schedules nothing', timers.length === 0);
}

{
  // Independent buttons, an unmatched release, and the A/B override.
  const r = renderer();
  r.inputQueue.push(up());
  const a = r.takeInput(null);
  check('an unmatched release passes straight through', a && a.msg === 0x0202);
  r.inputQueue.push({ msg: 0x0204, wParam: 2, lParam: 0, hwnd: 0x10001 }, up());
  const b = r.takeInput(null);
  const c = r.takeInput(null);
  check('a left release is not held by a right press', b && b.msg === 0x0204 && c && c.msg === 0x0202);
  timers.length = 0;
  window.__waMinButtonHoldMs = -1;
  const r2 = renderer();
  r2.inputQueue.push(down(), up());
  r2.takeInput(null);
  const d = r2.takeInput(null);
  check('__waMinButtonHoldMs < 0 turns the hold off (A/B)', d && d.msg === 0x0202);
  delete window.__waMinButtonHoldMs;
}

{
  // A headless host runs the guest on its own clock (test/run.js: 200ms of
  // guest time per batch, in microseconds of wall time while the guest is
  // parked). With _inputNowMs set the hold is measured there: a frozen wall
  // clock must not keep a click's release -- and every drag event queued
  // behind it -- from ever being delivered (Bricks' block drag).
  const r = renderer();
  let guestMs = 5000;
  r._inputNowMs = () => guestMs;
  r.inputQueue.push(down(), up(), move());
  r.takeInput(null);
  check('host clock: release withheld in the press pump', r.takeInput(null) === null);
  r.takeInput(null);  // the pump's empty-ish poll leaves it polled
  guestMs += 200;     // one headless batch of guest time; the wall clock does not move
  const rel = r.takeInput(null);
  check('host clock: release delivered once guest time passes the floor, wall clock frozen',
    rel && rel.msg === 0x0202);
  const mv = r.takeInput(null);
  check('host clock: the queued move follows it', mv && mv.msg === 0x0200);
}

{
  // test/run.js also sets _buttonHoldFloorMs = 0: its clock moves a whole
  // batch at a time, so a 30ms floor pushed every release into the next
  // batch, behind the next scripted press (Paint's tool clicks and drags).
  // The empty-poll rule must still hold within the frozen batch.
  const r = renderer();
  const guestMs = 7000;
  r._inputNowMs = () => guestMs;
  r._buttonHoldFloorMs = 0;
  r.inputQueue.push(down(), up(), down());
  r.takeInput(null);
  check('floor 0: release still withheld in the press pump', r.takeInput(null) === null);
  const rel = r.takeInput(null);
  check('floor 0: delivered on the next poll with the batch clock frozen', rel && rel.msg === 0x0202);
  const next = r.takeInput(null);
  check('floor 0: the next press keeps its place behind the release', next && next.msg === 0x0201);
}

{
  // test/run.js sets _buttonHoldFloorMs = -1: its --input script is the
  // press timing, so the release is handed over at once, as before 37ff2f8df.
  const r = renderer();
  r._buttonHoldFloorMs = -1;
  r.inputQueue.push(down(), up());
  r.takeInput(null);
  const rel = r.takeInput(null);
  check('negative host floor: the hold is off for that host', rel && rel.msg === 0x0202);
}

{
  // A press that arrives with the move that brought the pointer onto a new
  // spot waits for the guest to have had a frame with the move. Disciples II
  // arms a menu button from hover, worked out once a frame from where the
  // pointer is; a tap (move + press + release together) drew the button
  // pressed and did nothing, so every phone menu needed two taps.
  const at = (msg, x, y) => ({ msg, wParam: msg === 0x0201 ? 1 : 0, lParam: (y << 16) | x, hwnd: 0x10001, mouseX: x, mouseY: y });
  const r = renderer();
  timers.length = 0;
  r.inputQueue.push(at(0x0200, 630, 36), at(0x0201, 630, 36), at(0x0202, 630, 36));
  const m = r.takeInput(null);
  check('tap: the move onto the button is delivered first', m && m.msg === 0x0200);
  check('tap: the press waits: the pump that took the move ends', r.takeInput(null) === null);
  check('tap: press and release keep their order behind it', r.inputQueue.length === 2 && r.inputQueue[0].msg === 0x0201);
  const t = drainTimer();
  check('tap: a wake is scheduled for the held press', !!t && t.ms > 0 && t.ms <= 30, t ? `${t.ms}ms` : 'none');
  check('tap: still held before the floor', r.takeInput(null) === null);
  drainTimer();
  fakeNow += 30;
  const p = r.takeInput(null);
  check('tap: after an empty poll and the floor the press is delivered', p && p.msg === 0x0201);
  check('tap: and the release is then held as before', r.takeInput(null) === null);
  drainTimer();
  fakeNow += 30;
  const u = r.takeInput(null);
  check('tap: then the release', u && u.msg === 0x0202);

  // The pointer already resting on the button: no delay.
  const r2 = renderer();
  timers.length = 0;
  r2.inputQueue.push(at(0x0200, 100, 100));
  r2.takeInput(null);
  check('rest: an empty poll after the move', r2.takeInput(null) === null);
  fakeNow += 30;
  r2.inputQueue.push(at(0x0201, 100, 100));
  const p2 = r2.takeInput(null);
  check('rest: a press on a spot the guest has seen is not delayed', p2 && p2.msg === 0x0201);

  // A move that does not change the spot does not re-arm the hold.
  const r3 = renderer();
  timers.length = 0;
  r3.inputQueue.push(at(0x0200, 50, 50));
  r3.takeInput(null);
  r3.takeInput(null);
  fakeNow += 30;
  r3.inputQueue.push(at(0x0200, 50, 50), at(0x0201, 50, 50));
  r3.takeInput(null);
  const p3 = r3.takeInput(null);
  check('same spot: a repeated move does not hold the press', p3 && p3.msg === 0x0201);

  // A host that turns the hold off turns this off too.
  const r4 = renderer();
  r4._buttonHoldFloorMs = -1;
  r4.inputQueue.push(at(0x0200, 10, 10), at(0x0201, 10, 10));
  r4.takeInput(null);
  const p4 = r4.takeInput(null);
  check('negative host floor: no press hold either', p4 && p4.msg === 0x0201);
}

{
  // One renderer serves independent guest pumps. Another window's click or
  // empty poll cannot stand in for this window processing its hover.
  const a = 0x10001, b = 0x20001;
  const at = (hwnd, msg) => ({ hwnd, msg, wParam: msg === 0x201 ? 1 : 0,
    lParam: (40 << 16) | 30, mouseX: 30, mouseY: 40 });
  const ownsA = e => e.hwnd === a;
  const ownsB = e => e.hwnd === b;
  for (const interference of ['same-point', 'other-press', 'other-empty-poll']) {
    const r = renderer();
    r._buttonHoldFloorMs = 0;
    timers.length = 0;
    if (interference === 'same-point') {
      r.inputQueue.push(at(b, 0x200));
      r.takeInput(ownsB);
      r.takeInput(ownsB);
    }
    r.inputQueue.push(at(a, 0x200), at(a, 0x201), at(a, 0x202));
    r.takeInput(ownsA);
    if (interference === 'other-press') {
      r.inputQueue.push(at(b, 0x201));
      r.takeInput(ownsB);
    } else if (interference === 'other-empty-poll') {
      r.takeInput(ownsB);
    }
    check(`${interference}: target press waits for its own hover pump`, r.takeInput(ownsA) === null);
    check(`${interference}: target queue preserves press then release`,
      r.inputQueue.filter(ownsA).map(e => e.msg).join(',') === '513,514');
    check(`${interference}: next target poll delivers press`, r.takeInput(ownsA)?.msg === 0x201);
    check(`${interference}: release still ends the press pump`, r.takeInput(ownsA) === null);
    check(`${interference}: release follows on the next target poll`, r.takeInput(ownsA)?.msg === 0x202);
  }
}

{
  // A window whose thread has completed a native pump waits for the next
  // native completion after a move, not for a host empty poll. A thread that
  // always has a due timer (Disciples II's adventure map: a 50 ms callback
  // timer due again before each frame ends) never completes one, and every
  // click there waited forever. The press is held at most 250 ms.
  const at = (msg, x, y) => ({ msg, wParam: msg === 0x0201 ? 1 : 0, lParam: (y << 16) | x, hwnd: 0x10001, mouseX: x, mouseY: y });
  const r = renderer();
  r.windows = { 0x10001: { hwnd: 0x10001, _nativeInputPumpCompletion: true } };
  timers.length = 0;
  r.inputQueue.push(at(0x0200, 490, 401), at(0x0201, 490, 401), at(0x0202, 490, 401));
  const m = r.takeInput(null);
  check('native pump: the move is delivered', m && m.msg === 0x0200 && r._pointerMoves[0x10001].nativePump);
  fakeNow += 100;
  check('native pump: no native completion yet, the press waits', r.takeInput(null) === null);
  const t = drainTimer();
  check('native pump: the wake is armed for the wait bound', !!t && t.ms === 150, t ? `${t.ms}ms` : 'none');
  fakeNow += 149;
  check('native pump: still held just before the bound', r.takeInput(null) === null);
  drainTimer();
  fakeNow += 1;
  const p = r.takeInput(null);
  check('native pump: a pump that never completes gets the press after 250 ms', p && p.msg === 0x0201);
  check('native pump: the release is then held as before', r.takeInput(null) === null);
  drainTimer();
  fakeNow += 30;
  check('native pump: then the release', r.takeInput(null)?.msg === 0x0202);

  // A completed native pump still releases the press as soon as the floor allows.
  const r2 = renderer();
  r2.windows = { 0x10001: { hwnd: 0x10001, _nativeInputPumpCompletion: true } };
  timers.length = 0;
  r2.inputQueue.push(at(0x0200, 20, 20), at(0x0201, 20, 20));
  r2.takeInput(null);
  r2._pointerMoves[0x10001].polled = true;  // nativeInputPumpIdle on the window's thread
  fakeNow += 30;
  check('native pump: a completed pump does not wait for the bound', r2.takeInput(null)?.msg === 0x0201);
  check('native pump: deadline for a pending native move is the bound', (() => {
    const r3 = renderer();
    r3.windows = { 0x10001: { hwnd: 0x10001, _nativeInputPumpCompletion: true } };
    r3.inputQueue.push(at(0x0200, 5, 5), at(0x0201, 5, 5));
    r3.takeInput(null);
    return r3.inputHoldDeadlineMs() === fakeNow + 250;
  })());
  timers.length = 0;
}

// Use the real renderer and unchanged browser host import closures: each
// process polls one shared queue with its own HWND ownership predicate.
{
  const fs = require('fs');
  const vm = require('vm');
  const { Win98Renderer } = require('../lib/renderer');
  const { createHostImports } = require('../lib/host-imports');
  const { inputEventHwnd } = require('../lib/host-window');
  const context = { console, createHostImports, inputEventHwnd,
    require: require('node:module').createRequire(require.resolve('../host.js')) };
  vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') +
    '\n;globalThis.WineAssembly = WineAssembly;', context);
  const a = 0x10001, b = 0x20001;
  const edge = (hwnd, msg) => ({ hwnd, msg, wParam: msg === 0x201 ? 1 : 0,
    lParam: (73 << 16) | 29, mouseX: 29, mouseY: 73 });
  function fixture(multiApp) {
    const canvas = { width: 640, height: 480, style: {}, getContext: () => ({}) };
    const r = new Win98Renderer(canvas);
    r._inputNowMs = () => fakeNow;
    const hosts = [a, b].map((hwnd, i) => {
      const wine = new context.WineAssembly();
      wine.memory = { buffer: new ArrayBuffer(65536) };
      wine.instance = { exports: {} };
      wine.processId = i + 1;
      wine._multiApp = multiApp;
      wine._hwndBase = hwnd & 0xffff0000;
      wine.logToUI = () => {};
      wine.renderer = r;
      r.windows[hwnd] = { hwnd, processId: wine.processId, wasm: wine.instance };
      return wine.getImports().host;
    });
    timers.length = 0;
    return { r, A: hosts[0], B: hosts[1] };
  }
  for (const multiApp of [false, true]) {
    for (const interference of ['empty', 'press', 'release', 'press-release']) {
      const { r, A, B } = fixture(multiApp);
      r.inputQueue.push(edge(a, 0x201));
      A.check_input();
      fakeNow += 120; // Normal floor has elapsed; target pump has NOT ended.
      r.inputQueue.push(edge(a, 0x202));
      if (interference.includes('press')) r.inputQueue.push(edge(b, 0x201));
      if (interference.includes('release')) r.inputQueue.push(edge(b, 0x202));
      if (interference === 'empty') B.check_input();
      if (interference.includes('press')) B.check_input();
      if (interference.includes('release')) {
        // End B's own pump if its release is held, without polling A.
        if (!B.check_input()) B.check_input();
      }
      const label = `host multiApp=${multiApp} other=${interference}`;
      check(`${label}: target release ends target press pump`, A.check_input() === 0);
      check(`${label}: target release stays queued`, r.inputQueue.some(e => e.hwnd === a && e.msg === 0x202));
      check(`${label}: target release follows on next poll`, (A.check_input() & 0xffff) === 0x202);
      check(`${label}: native target and coordinates survive`,
        A.check_input_hwnd(a) === a && A.check_input_lparam() === ((73 << 16) | 29));
    }
    // A new press on B must not impose B's fresh floor on A's mature release.
    const { r, A, B } = fixture(multiApp);
    r.inputQueue.push(edge(a, 0x201));
    A.check_input();
    A.check_input();
    fakeNow += 120;
    r.inputQueue.push(edge(b, 0x201), edge(a, 0x202));
    B.check_input();
    check(`host multiApp=${multiApp}: another press cannot suppress mature target release`,
      (A.check_input() & 0xffff) === 0x202);
    // An unmatched UP has no hold even while a different window holds DOWN.
    const f = fixture(multiApp);
    f.r.inputQueue.push(edge(b, 0x201), edge(a, 0x202));
    f.B.check_input();
    check(`host multiApp=${multiApp}: independent UP passes immediately`,
      (f.A.check_input() & 0xffff) === 0x202);
  }
  const { r, A } = fixture(true);
  r.inputQueue.push(edge(a, 0x201));
  A.check_input();
  const fault = new Error('ownership predicate fault');
  let caught;
  try { r.takeInput(() => { throw fault; }); } catch (error) { caught = error; }
  check('empty ownership poll preserves predicate exception', caught === fault);
  fakeNow += 120;
  r.inputQueue.push(edge(a, 0x202));
  check('faulting poll cannot observe target press', A.check_input() === 0);
  check('target release recovers after fault without consuming queue', (A.check_input() & 0xffff) === 0x202);
}

performance.now = realNow;
global.setTimeout = realSetTimeout;
delete global.window;
const failed = checks.filter(ok => !ok).length;
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
