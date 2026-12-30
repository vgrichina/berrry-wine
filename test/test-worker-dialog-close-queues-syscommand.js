#!/usr/bin/env node
'use strict';

// The title-bar X on a dialog frame used to call the page instance's
// send_message(hwnd, WM_SYSCOMMAND, SC_CLOSE) synchronously. In the browser
// Threads route the guest -- MAIN thread included -- runs in a Worker and the
// page's instance is a shadow without its registers, so a dialog whose
// procedure is guest code (every Win16 DialogBox) trapped there: JezzBall's
// game-over dialogs, user report #42 (USER-JEZZBALL-SYSCOMMAND-TRAP-20261011).
// A Worker-owned dialog's close now goes through the guest's own pump.

const assert = require('assert');
const { installInputHandlers } = require('../lib/renderer-input');

const P = {};
installInputHandlers({ prototype: P });

function renderer(workerOwned, modalHwnd = 0) {
  const sent = [];
  const wasm = { exports: {
    send_message: (...args) => { sent.push(args); return 0; },
    get_quit_flag: () => 0,
    dialogbox_hwnd: () => modalHwnd,
    modal_cancel_if_hwnd: () => {},
  } };
  const r = Object.create(P);
  r.windows = { 0x10007: { hwnd: 0x10007, isDialog: true } };
  r.inputQueue = [];
  r._guestWorkerWasms = new Set(workerOwned ? [wasm] : []);
  r.wakes = 0;
  r._wakeMessageWait = () => { r.wakes++; };
  r.scheduleRepaint = () => {};
  r.repaint = () => {};
  return { r, wasm, sent };
}

// Threads route: never enter the shadow instance; queue SC_CLOSE for the pump.
{
  const { r, wasm, sent } = renderer(true);
  r._closeWatDialogFrame(0x10007, wasm);
  assert.deepStrictEqual(sent, [], 'no synchronous send into a Worker-owned guest');
  assert.deepStrictEqual(r.inputQueue, [{ type: 'command', hwnd: 0x10007,
    msg: 0x0112, wParam: 0xF060, lParam: 0 }], 'SC_CLOSE is queued for the guest pump');
  assert.strictEqual(r.wakes, 1, 'a parked message wait is woken for it');
}

// Cooperative route: the page instance IS the guest; keep the direct send
// (Calculator posts its quit only from the SC_CLOSE arm).
{
  const { r, wasm, sent } = renderer(false);
  r._closeWatDialogFrame(0x10007, wasm);
  assert.deepStrictEqual(sent[0], [0x10007, 0x0112, 0xF060, 0],
    'cooperative close still sends WM_SYSCOMMAND/SC_CLOSE directly');
  assert.strictEqual(r.inputQueue.length, 0);
}

// A cooperative guest DialogBox owns a parked API invocation too. It must
// process SC_CLOSE on that pump; forced frame removal leaves the call alive
// even after its application destroys its main window and posts WM_QUIT.
{
  const { r, wasm, sent } = renderer(false, 0x10007);
  const before = r.windows[0x10007];
  let forced = 0;
  wasm.exports.wnd_destroy_tree = () => { forced++; };
  wasm.exports.destroy_dialog_frame = () => { forced++; };
  wasm.exports.modal_cancel_if_hwnd = () => { forced++; };
  r._closeWatDialogFrame(0x10007, wasm);
  assert.deepStrictEqual(sent, [], 'a live guest DialogBox receives no recursive host send');
  assert.deepStrictEqual(r.inputQueue, [{ type: 'command', hwnd: 0x10007,
    msg: 0x0112, wParam: 0xF060, lParam: 0 }]);
  assert.strictEqual(forced, 0, 'only the guest pump may complete and remove this modal frame');
  assert.strictEqual(r.windows[0x10007], before, 'a deferred or refused close keeps its frame');
  assert.strictEqual(r.wakes, 1);
}
{
  const { r, wasm, sent } = renderer(false, 0x10008);
  r._closeWatDialogFrame(0x10007, wasm);
  assert.deepStrictEqual(sent[0], [0x10007, 0x0112, 0xF060, 0],
    'an unrelated modeless window retains its direct cooperative close path');
  assert.strictEqual(r.inputQueue.length, 0);
}
console.log('PASS dialog title-bar close queues Worker and active guest DialogBox owners without forced teardown');
