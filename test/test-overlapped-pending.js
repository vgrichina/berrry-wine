#!/usr/bin/env node

'use strict';

// Overlapped ReadFile on a FILE_FLAG_OVERLAPPED handle stays pending for a
// modelled transfer time (src/09a7d-handlers-shell-file.wat, $ovl_*).
//
// GTA III's CdStream sync is racy against an instant completion: its stream
// thread finished ReadFile, cleared the channel's sector count and skipped the
// semaphore release between the main thread's "still reading?" test and its
// "I am waiting" store, and main waited forever. Win32 leaves the request
// pending instead, and the stream thread blocks in GetOverlappedResult. What
// this pins, with the guest clock under the test's control:
//
//   * ReadFile is FALSE/ERROR_IO_PENDING, Internal = STATUS_PENDING,
//     *lpNumberOfBytesRead = 0, hEvent reset
//   * GetOverlappedResult(bWait=FALSE) is ERROR_IO_INCOMPLETE until the
//     deadline; bWait=TRUE parks the thread in a Sleep of the remaining time
//     with its stdcall frame intact, and re-run after it returns the result
//   * waits on the hEvent or the file handle park the same way, a finite
//     timeout loses the time slept, a zero-timeout wait on the file is
//     WAIT_TIMEOUT, and after completion both are signalled
//   * the transfer time is 1 ms + 16 KB/ms
//   * the per-call poll publishes Internal/InternalHigh for guests that poll
//     HasOverlappedIoCompleted
//   * CancelIo and CloseHandle cancel a request in flight (STATUS_CANCELLED)
//   * a handle opened without FILE_FLAG_OVERLAPPED still completes in ReadFile

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const CONTENT = Buffer.alloc(40000);
for (let i = 0; i < CONTENT.length; i++) CONTENT[i] = 0x30 + (i % 36);
const OVERLAPPED = 0x00420000;
const BUFFER = 0x00430000;
const OUT_READ = 0x00420200;
const OUT_XFER = 0x00420204;
const PATH = 0x00420300;
const ESP = 0x00300000;

const EXTRA_WAT = String.raw`
  (func (export "t_last_error") (result i32) (global.get $last_error))
  (func (export "t_esp_used") (result i32)
    (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 0x00300000)))
  (func (export "t_sleep") (result i32)
    (select (global.get $sleep_timeout) (i32.const -1) (global.get $sleep_yielded)))
  (func (export "t_parked") (result i32)
    (i32.and (i32.ne (global.get $handler_set_eip) (i32.const 0))
             (i32.eq (global.get $eip) (global.get $current_thunk_eip))))
  (func $t_enter
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (global.set $last_error (i32.const 0))
    (global.set $sleep_yielded (i32.const 0))
    (global.set $sleep_timeout (i32.const 0))
    (global.set $handler_set_eip (i32.const 0))
    (global.set $current_thunk_eip (i32.const 0x00555550))
    (global.set $eip (i32.const 0x00123456))
    (global.set $yield_reason (i32.const 0)))
  (func (export "t_open") (param $flags i32) (result i32)
    (call $t_enter)
    (call $gs32 (i32.const 0x00300018) (local.get $flags))
    (call $handle_CreateFileA (i32.const 0x00420300) (i32.const 0x80000000)
      (i32.const 1) (i32.const 0) (i32.const 3) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_read") (param $h i32) (param $buf i32) (param $n i32)
      (param $lr i32) (param $ovl i32) (result i32)
    (call $t_enter)
    (call $handle_ReadFile (local.get $h) (local.get $buf) (local.get $n)
      (local.get $lr) (local.get $ovl) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_result") (param $h i32) (param $ovl i32) (param $lb i32)
      (param $wait i32) (result i32)
    (call $t_enter)
    (i32.store offset=0 (global.get $reg_base) (i32.const 0xBAD))
    (call $handle_GetOverlappedResult (local.get $h) (local.get $ovl)
      (local.get $lb) (local.get $wait) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_event") (param $initial i32) (result i32)
    (call $t_enter)
    (call $handle_CreateEventA (i32.const 0) (i32.const 1) (local.get $initial)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_wait") (param $h i32) (param $ms i32) (result i32)
    (call $t_enter)
    (call $gs32 (i32.const 0x00300004) (local.get $h))
    (call $gs32 (i32.const 0x00300008) (local.get $ms))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0xBAD))
    (call $handle_WaitForSingleObject (local.get $h) (local.get $ms)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_cancel") (param $h i32) (result i32)
    (call $t_enter)
    (call $handle_CancelIo (local.get $h) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_close") (param $h i32) (result i32)
    (call $t_enter)
    (call $handle_CloseHandle (local.get $h) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_poll") (call $ovl_poll))
  (func (export "t_inflight") (result i32) (i32.load offset=8 (global.get $OVL_TABLE)))
`;

(async () => {
  let now = 1000;
  const harness = await bootRenderHarness({ extraWat: EXTRA_WAT,
    beforeInstantiate(ctx, host) {
      const real = require('../lib/host-imports').createHostImports(ctx).host;
      for (const name of ['create_event', 'set_event', 'reset_event', 'wait_single', 'close_event'])
        host[name] = real[name];
      host.get_ticks = () => now;
    } });
  const wat = harness.exports;
  const ctx = harness.hostCtx;
  const w32 = (ga, v) => wat.guest_write32(ga >>> 0, v | 0);
  const r32 = (ga) => wat.guest_read32(ga >>> 0) >>> 0;
  const ascii = (ga, n) => {
    const out = Buffer.alloc(n);
    for (let i = 0; i < n; i++) out[i] = wat.guest_read8(ga + i) & 0xff;
    return out.toString('ascii');
  };
  const setOverlapped = (offset, event) => {
    for (let i = 0; i < 20; i += 4) w32(OVERLAPPED + i, 0);
    w32(OVERLAPPED + 8, offset);
    w32(OVERLAPPED + 16, event);
  };
  const name = 'C:\\stream.img\0';
  for (let i = 0; i < name.length; i++) wat.guest_write8(PATH + i, name.charCodeAt(i));
  ctx.vfs.files.set('c:\\stream.img', { data: new Uint8Array(CONTENT), attrs: 0x20 });

  const h = wat.t_open(0x40000000) >>> 0; // FILE_FLAG_OVERLAPPED
  assert(h && h !== 0xFFFFFFFF, 'the fixture file opens');
  assert.strictEqual(wat.t_esp_used(), 32, 'CreateFileA pops seven arguments');
  const event = wat.t_event(1) >>> 0;
  assert.strictEqual(wat.t_wait(event, 0) >>> 0, 0, 'the event starts signalled');

  // ---- issue -------------------------------------------------------------
  setOverlapped(20, event);
  w32(OUT_READ, 0xDEAD);
  assert.strictEqual(wat.t_read(h, BUFFER, 6, OUT_READ, OVERLAPPED) >>> 0, 0, 'ReadFile is FALSE');
  assert.strictEqual(wat.t_last_error() >>> 0, 997, 'ERROR_IO_PENDING');
  assert.strictEqual(wat.t_esp_used(), 24, 'ReadFile pops five arguments');
  assert.strictEqual(r32(OVERLAPPED), 0x103, 'Internal is STATUS_PENDING');
  assert.strictEqual(r32(OUT_READ), 0, '*lpNumberOfBytesRead is 0');
  assert.strictEqual(wat.t_inflight(), 1, 'one request in flight');
  assert.strictEqual(wat.t_wait(event, 0) >>> 0, 0x102, 'hEvent was reset');
  assert.strictEqual(wat.t_esp_used(), 12, 'a zero-timeout wait returns');

  // ---- in flight ---------------------------------------------------------
  assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, 0) >>> 0, 0, 'bWait=FALSE: FALSE');
  assert.strictEqual(wat.t_last_error() >>> 0, 996, 'ERROR_IO_INCOMPLETE');
  assert.strictEqual(wat.t_esp_used(), 20);

  assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, 1) >>> 0, 0xBAD, 'bWait=TRUE does not return');
  assert.strictEqual(wat.t_esp_used(), 0, 'the frame is kept for the re-run');
  assert.strictEqual(wat.t_parked(), 1, 'EIP goes back to the thunk');
  assert.strictEqual(wat.t_sleep(), 1, 'sleeping the 1 ms transfer time');

  assert.strictEqual(wat.t_wait(h, 0xFFFFFFFF) >>> 0, 0xBAD, 'an INFINITE wait on the file parks');
  assert.strictEqual(wat.t_esp_used(), 0);
  assert.strictEqual(wat.t_sleep(), 1);
  assert.strictEqual(wat.t_wait(h, 0) >>> 0, 0x102, 'a zero-timeout wait on the file times out');
  assert.strictEqual(wat.t_esp_used(), 12);
  assert.strictEqual(wat.t_wait(event, 10) >>> 0, 0xBAD, 'a finite wait on hEvent parks');
  assert.strictEqual(wat.t_sleep(), 1);
  assert.strictEqual(r32(ESP + 8), 9, 'and loses the time slept from its timeout');
  assert.strictEqual(r32(OVERLAPPED), 0x103, 'still pending at the same tick');

  // ---- completion --------------------------------------------------------
  now += 1;
  w32(OUT_XFER, 0xDEAD);
  assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, 1) >>> 0, 1, 'the re-run is TRUE');
  assert.strictEqual(wat.t_esp_used(), 20, 'and pops four arguments');
  assert.strictEqual(r32(OUT_XFER), 6, 'six bytes transferred');
  assert.strictEqual(ascii(BUFFER, 6), CONTENT.subarray(20, 26).toString('ascii'), 'from OVERLAPPED.Offset');
  assert.strictEqual(r32(OVERLAPPED), 0, 'Internal is STATUS_SUCCESS');
  assert.strictEqual(r32(OVERLAPPED + 4), 6, 'InternalHigh is the byte count');
  assert.strictEqual(wat.t_inflight(), 0);
  assert.strictEqual(wat.t_wait(event, 0) >>> 0, 0, 'hEvent is signalled');
  assert.strictEqual(wat.t_wait(h, 0xFFFFFFFF) >>> 0, 0, 'the file is signalled');
  assert.strictEqual(wat.t_esp_used(), 12);

  // ---- transfer time, and the per-call poll -------------------------------
  setOverlapped(0, 0);
  assert.strictEqual(wat.t_read(h, BUFFER, 40000, 0, OVERLAPPED) >>> 0, 0);
  wat.t_result(h, OVERLAPPED, OUT_XFER, 1);
  assert.strictEqual(wat.t_sleep(), 3, '40000 bytes: 1 ms + 2 ms at 16 KB/ms');
  now += 2;
  wat.t_poll();
  assert.strictEqual(r32(OVERLAPPED), 0x103, 'not before the deadline');
  now += 1;
  wat.t_poll();
  assert.strictEqual(r32(OVERLAPPED), 0, 'the poll publishes it (HasOverlappedIoCompleted)');
  assert.strictEqual(r32(OVERLAPPED + 4), 40000);

  // ---- CancelIo and CloseHandle -------------------------------------------
  setOverlapped(0, event);
  assert.strictEqual(wat.t_read(h, BUFFER, 8, 0, OVERLAPPED) >>> 0, 0);
  assert.strictEqual(wat.t_cancel(h) >>> 0, 1, 'CancelIo is TRUE');
  assert.strictEqual(wat.t_esp_used(), 8);
  assert.strictEqual(r32(OVERLAPPED), 0xC0000120, 'Internal is STATUS_CANCELLED');
  assert.strictEqual(wat.t_wait(event, 0) >>> 0, 0, 'hEvent is signalled');
  assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, 1) >>> 0, 0, 'GetOverlappedResult is FALSE');
  assert.strictEqual(wat.t_last_error() >>> 0, 995, 'ERROR_OPERATION_ABORTED');
  assert.strictEqual(r32(OUT_XFER), 0);

  setOverlapped(0, 0);
  assert.strictEqual(wat.t_read(h, BUFFER, 8, 0, OVERLAPPED) >>> 0, 0);
  assert.strictEqual(wat.t_close(h) >>> 0, 1, 'CloseHandle with a read in flight');
  assert.strictEqual(r32(OVERLAPPED), 0xC0000120, 'cancels it');
  assert.strictEqual(wat.t_inflight(), 0);

  // ---- a handle without FILE_FLAG_OVERLAPPED -------------------------------
  const hs = wat.t_open(0x80) >>> 0;
  assert(hs && hs !== 0xFFFFFFFF);
  setOverlapped(2, 0);
  assert.strictEqual(wat.t_read(hs, BUFFER, 3, OUT_READ, OVERLAPPED) >>> 0, 1, 'synchronous ReadFile is TRUE');
  assert.strictEqual(r32(OUT_READ), 3);
  assert.strictEqual(r32(OVERLAPPED), 0, 'and complete on return');
  assert.strictEqual(wat.t_inflight(), 0);

  console.log('PASS  overlapped ReadFile on a FILE_FLAG_OVERLAPPED handle stays pending for its modelled transfer time');
})().catch(err => { console.error(err); process.exit(1); });
