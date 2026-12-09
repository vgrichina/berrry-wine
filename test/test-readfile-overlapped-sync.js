#!/usr/bin/env node

'use strict';

// ReadFile with an OVERLAPPED on a handle bound to no completion port, and
// GetOverlappedResult on what it left behind.
//
// GTA III's CdStream thread reads models\gta3.img this way: ReadFile(h, buf,
// n, NULL, &ovl) with ovl.Offset at the sector it wants and ovl.hEvent set,
// then GetOverlappedResult(h, &ovl, &bytes, TRUE) at 0x00406084. Our ReadFile
// used to ignore the OVERLAPPED here and read from the file pointer, so every
// streamed model came from the wrong place, and GetOverlappedResult did not
// exist. What a guest can observe, and what this pins:
//
//   * the bytes come from OVERLAPPED.Offset
//   * the call completes synchronously: TRUE, *lpNumberOfBytesRead, and
//     OVERLAPPED.Internal = STATUS_SUCCESS / InternalHigh = the byte count
//   * hEvent is signalled
//   * GetOverlappedResult reports that same completion, with or without bWait
//   * a read that starts at EOF is FALSE + ERROR_HANDLE_EOF, Internal =
//     STATUS_END_OF_FILE, and GetOverlappedResult reports the same error
//   * a still-pending OVERLAPPED with bWait=FALSE is ERROR_IO_INCOMPLETE

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const CONTENT = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'ascii');
const OVERLAPPED = 0x00420000;
const BUFFER = 0x00420100;
const OUT_READ = 0x00420200;
const OUT_XFER = 0x00420204;

const EXTRA_WAT = String.raw`
  (func (export "t_last_error") (result i32) (global.get $last_error))
  (func (export "t_esp_used") (result i32)
    (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 0x00300000)))
  (func (export "t_read") (param $h i32) (param $buf i32) (param $n i32)
      (param $lr i32) (param $ovl i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (global.set $last_error (i32.const 0))
    (call $handle_ReadFile (local.get $h) (local.get $buf) (local.get $n)
      (local.get $lr) (local.get $ovl) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_result") (param $h i32) (param $ovl i32) (param $lb i32)
      (param $wait i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (global.set $last_error (i32.const 0))
    (call $handle_GetOverlappedResult (local.get $h) (local.get $ovl)
      (local.get $lb) (local.get $wait) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_event") (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (call $handle_CreateEventA (i32.const 0) (i32.const 1) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_wait0") (param $h i32) (result i32)
    (i32.store offset=16 (global.get $reg_base) (i32.const 0x00300000))
    (global.set $yield_reason (i32.const 0))
    (call $handle_WaitForSingleObject (local.get $h) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
`;

(async () => {
  const harness = await bootRenderHarness({ extraWat: EXTRA_WAT,
    // The render helper stubs events; hEvent signalling needs the real table.
    beforeInstantiate(ctx, host) {
      const real = require('../lib/host-imports').createHostImports(ctx).host;
      for (const name of ['create_event', 'set_event', 'reset_event', 'wait_single', 'close_event'])
        host[name] = real[name];
    } });
  const wat = harness.exports;
  const ctx = harness.hostCtx;
  assert(ctx && ctx.vfs, 'the harness exposes its VFS');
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

  ctx.vfs.files.set('c:\\stream.img', { data: new Uint8Array(CONTENT), attrs: 0x20 });
  const h = ctx.vfs.createFile('C:\\stream.img', 0x80000000, 3) >>> 0;
  assert(h && h !== 0xFFFFFFFF, 'the fixture file opens');
  const event = wat.t_event() >>> 0;
  assert(event, 'a manual-reset event');
  assert.strictEqual(wat.t_wait0(event) >>> 0, 0x102, 'the event starts unsignalled');

  // ---- a positioned read completes synchronously --------------------------
  setOverlapped(20, event);
  w32(OUT_READ, 0xDEAD);
  assert.strictEqual(wat.t_read(h, BUFFER, 6, OUT_READ, OVERLAPPED) >>> 0, 1, 'ReadFile is TRUE');
  assert.strictEqual(wat.t_esp_used(), 24, 'ReadFile pops five arguments');
  assert.strictEqual(ascii(BUFFER, 6), 'KLMNOP', 'the bytes come from OVERLAPPED.Offset');
  assert.strictEqual(r32(OUT_READ), 6, '*lpNumberOfBytesRead');
  assert.strictEqual(r32(OVERLAPPED), 0, 'Internal is STATUS_SUCCESS');
  assert.strictEqual(r32(OVERLAPPED + 4), 6, 'InternalHigh is the byte count');
  assert.strictEqual(wat.t_wait0(event) >>> 0, 0, 'hEvent is signalled');

  // A NULL lpNumberOfBytesRead is legal with an OVERLAPPED.
  setOverlapped(2, 0);
  assert.strictEqual(wat.t_read(h, BUFFER, 3, 0, OVERLAPPED) >>> 0, 1, 'NULL byte-count pointer');
  assert.strictEqual(ascii(BUFFER, 3), '234');

  // ---- GetOverlappedResult on the completed request -----------------------
  for (const wait of [0, 1]) {
    w32(OUT_XFER, 0xDEAD);
    assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, wait) >>> 0, 1,
      `GetOverlappedResult(bWait=${wait}) is TRUE`);
    assert.strictEqual(wat.t_esp_used(), 20, 'GetOverlappedResult pops four arguments');
    assert.strictEqual(r32(OUT_XFER), 3, 'and reports InternalHigh');
  }

  // ---- a read past EOF ----------------------------------------------------
  setOverlapped(CONTENT.length, 0);
  w32(OUT_READ, 0xDEAD);
  assert.strictEqual(wat.t_read(h, BUFFER, 4, OUT_READ, OVERLAPPED) >>> 0, 0, 'ReadFile at EOF is FALSE');
  assert.strictEqual(wat.t_last_error() >>> 0, 38, 'ERROR_HANDLE_EOF');
  assert.strictEqual(r32(OUT_READ), 0, 'zero bytes');
  assert.strictEqual(r32(OVERLAPPED), 0xC0000011, 'Internal is STATUS_END_OF_FILE');
  w32(OUT_XFER, 0xDEAD);
  assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, 1) >>> 0, 0, 'GetOverlappedResult is FALSE');
  assert.strictEqual(wat.t_last_error() >>> 0, 38, 'with ERROR_HANDLE_EOF');
  assert.strictEqual(r32(OUT_XFER), 0, 'and zero bytes');

  // ---- a request still in flight -----------------------------------------
  setOverlapped(0, 0);
  w32(OVERLAPPED, 0x103); // STATUS_PENDING
  assert.strictEqual(wat.t_result(h, OVERLAPPED, OUT_XFER, 0) >>> 0, 0, 'pending, no wait: FALSE');
  assert.strictEqual(wat.t_last_error() >>> 0, 996, 'ERROR_IO_INCOMPLETE');

  console.log('PASS  unbound overlapped ReadFile completes at OVERLAPPED.Offset; GetOverlappedResult reports it');
})().catch(err => { console.error(err); process.exit(1); });
