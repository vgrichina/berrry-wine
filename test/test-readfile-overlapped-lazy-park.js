#!/usr/bin/env node

'use strict';

// ReadFile with an OVERLAPPED on a streamed (lazy) file parks on IO_WAIT with
// its stdcall frame exactly where the guest left it.
//
// GTA III's first CdStream read of models\gta3.img (ReadFile at 0x00405f31,
// OVERLAPPED, handle opened FILE_FLAG_OVERLAPPED) trapped in the browser with
// EIP = the read buffer (0x00afcd24) and ESP = the caller's ESP at the call.
// The two OVERLAPPED branches of $handle_ReadFile parked with $io_block(24),
// "put 24 bytes back", but they park before popping anything, so ESP moved 24
// below the real frame. The retry read stale stack as ret + five arguments,
// "completed", and returned to the stale slot holding the buffer pointer. Only
// a provider-backed file parks, so the CLI (eager mounts) never saw it until
// run with --lazy-ranges, where it traps at batch 470 with the same registers.
//
// For each of the three ReadFile shapes on a provider-backed file with tiny
// chunks (no OVERLAPPED; OVERLAPPED on a FILE_FLAG_OVERLAPPED handle;
// OVERLAPPED on a handle bound to a completion port): a park leaves ESP at the
// return address and EIP on the thunk, the retry re-reads its arguments from
// that frame, and the completed call pops ret + 5 args exactly once and
// delivers the bytes from the right offset.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const bp = require('../lib/byte-provider');
const { bootRenderHarness } = require('./render-helper');

const STACK = 0x00300000;
const THUNK = 0x0013579b;
const PATH = 0x00420300;
const OVERLAPPED = 0x00420000;
const BUFFER = 0x00430000;
const OUT_READ = 0x00420200;
const GUEST = 'c:\\models\\stream.img';

const CONTENT = Buffer.alloc(256);
for (let i = 0; i < CONTENT.length; i++) CONTENT[i] = 0x30 + (i % 41);

const EXTRA_WAT = String.raw`
  (func (export "t_init")
    (global.set $image_base (i32.const 0))
    (global.set $thunk_guest_base (i32.sub (global.get $THUNK_BASE) (global.get $GUEST_BASE))))
  (func $t_enter
    (i32.store offset=16 (global.get $reg_base) (i32.const ${STACK}))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0x7e7e7e7e))
    (global.set $last_error (i32.const 0))
    (global.set $current_thunk_eip (i32.const ${THUNK}))
    (global.set $eip (i32.const 0))
    (global.set $handler_set_eip (i32.const 0))
    (global.set $yield_reason (i32.const 0))
    (global.set $yield_flag (i32.const 0)))
  (func (export "t_open") (param $flags i32) (result i32)
    (call $t_enter)
    (call $gs32 (i32.const ${STACK + 0x18}) (local.get $flags))
    (call $handle_CreateFileA (i32.const ${PATH}) (i32.const 0x80000000)
      (i32.const 1) (i32.const 0) (i32.const 3) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_port") (param $h i32) (result i32)
    (call $t_enter)
    (call $handle_CreateIoCompletionPort (local.get $h) (i32.const 0)
      (i32.const 0x77) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  ;; A guest-shaped call: the frame is on the stack, the handler is entered
  ;; with ESP at the return address. The retry (r_read) runs the same thunk
  ;; again on whatever frame the park left, reading the arguments from it.
  (func (export "t_read") (param $h i32) (param $buf i32) (param $n i32)
      (param $lr i32) (param $ovl i32) (result i32)
    (call $t_enter)
    (call $gs32 (i32.const ${STACK}) (i32.const 0x00405f37))
    (call $gs32 (i32.const ${STACK + 4}) (local.get $h))
    (call $gs32 (i32.const ${STACK + 8}) (local.get $buf))
    (call $gs32 (i32.const ${STACK + 12}) (local.get $n))
    (call $gs32 (i32.const ${STACK + 16}) (local.get $lr))
    (call $gs32 (i32.const ${STACK + 20}) (local.get $ovl))
    ;; What sits below the frame: a stale buffer pointer, as in GTA III.
    (call $gs32 (i32.const ${STACK - 24}) (local.get $buf))
    (call $handle_ReadFile (local.get $h) (local.get $buf) (local.get $n)
      (local.get $lr) (local.get $ovl) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "r_read") (result i32)
    (local $esp i32)
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0x7e7e7e7e))
    (global.set $eip (i32.const 0))
    (global.set $handler_set_eip (i32.const 0))
    (global.set $yield_reason (i32.const 0))
    (global.set $yield_flag (i32.const 0))
    (call $handle_ReadFile
      (call $gl32 (i32.add (local.get $esp) (i32.const 4)))
      (call $gl32 (i32.add (local.get $esp) (i32.const 8)))
      (call $gl32 (i32.add (local.get $esp) (i32.const 12)))
      (call $gl32 (i32.add (local.get $esp) (i32.const 16)))
      (call $gl32 (i32.add (local.get $esp) (i32.const 20)))
      (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "t_last_error") (result i32) (global.get $last_error))
`;

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-readfile-ovl-lazy-'));
  const hostFile = path.join(tmp, 'stream.img');
  fs.writeFileSync(hostFile, CONTENT);

  const harness = await bootRenderHarness({ extraWat: EXTRA_WAT, fonts: 'none',
    beforeInstantiate(ctx, host) {
      const real = require('../lib/host-imports').createHostImports(ctx).host;
      for (const name of ['create_event', 'set_event', 'reset_event', 'wait_single', 'close_event'])
        host[name] = real[name];
    } });
  const e = harness.exports;
  const vfs = harness.hostCtx.vfs;
  e.t_init();
  const w32 = (ga, v) => e.guest_write32(ga >>> 0, v | 0);
  const r32 = ga => e.guest_read32(ga >>> 0) >>> 0;
  const bytes = (ga, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(ga + i) & 0xff));
  [...GUEST, '\0'].forEach((c, i) => e.guest_write8(PATH + i, c.charCodeAt(0)));

  const mount = () => {
    const provider = bp.cached(new bp.NodeFileProvider(hostFile, { sync: false }),
      { chunkSize: 16, maxChunks: 64, readAhead: 0, prefetch: 0 });
    vfs.ensureParentDirs(GUEST);
    vfs.setProviderFile(GUEST, { provider });
  };
  const setOverlapped = offset => {
    for (let i = 0; i < 20; i += 4) w32(OVERLAPPED + i, 0);
    w32(OVERLAPPED + 8, offset);
  };

  // Run one ReadFile the way the host loop does: park, fill, retry the thunk.
  const read = async (label, h, n, ovl) => {
    let r = e.t_read(h, BUFFER, n, OUT_READ, ovl);
    let parks = 0;
    while (e.get_yield_reason() === 12) {
      assert(++parks < 32, `${label}: keeps parking`);
      assert.strictEqual(e.get_esp() >>> 0, STACK,
        `${label}: a parked ReadFile leaves ESP at its return address (frame unpopped)`);
      assert.strictEqual(e.get_eip() >>> 0, THUNK, `${label}: a parked ReadFile retries through its thunk`);
      assert(vfs.pendingRead, `${label}: the park has a pending read for the host to fill`);
      assert.strictEqual(await vfs.fillPendingRead(vfs.pendingRead), true, `${label}: host fill`);
      r = e.r_read();
    }
    assert(parks >= 1, `${label}: the nonresident chunk parked at least once`);
    assert.strictEqual(e.get_esp() >>> 0, STACK + 24, `${label}: the completed ReadFile pops ret + 5 args once`);
    assert.notStrictEqual(e.get_eip() >>> 0, BUFFER, `${label}: never returns into the buffer`);
    return r >>> 0;
  };

  // ---- no OVERLAPPED (control: this branch already popped before parking)
  mount();
  let h = e.t_open(0x80) >>> 0;
  assert(h && h !== 0xFFFFFFFF, 'plain open');
  assert.strictEqual(await read('plain', h, 20, 0), 1, 'plain ReadFile is TRUE');
  assert.strictEqual(r32(OUT_READ), 20);
  assert.deepStrictEqual(bytes(BUFFER, 20), CONTENT.subarray(0, 20));

  // ---- OVERLAPPED on a handle without FILE_FLAG_OVERLAPPED: synchronous
  mount();
  h = e.t_open(0x80) >>> 0;
  setOverlapped(100);
  assert.strictEqual(await read('positioned', h, 24, OVERLAPPED), 1, 'positioned ReadFile is TRUE');
  assert.strictEqual(r32(OVERLAPPED + 4), 24, 'InternalHigh');
  assert.deepStrictEqual(bytes(BUFFER, 24), CONTENT.subarray(100, 124), 'bytes from OVERLAPPED.Offset');

  // ---- FILE_FLAG_OVERLAPPED handle (GTA III's gta3.img): pending after the park
  mount();
  h = e.t_open(0x40000080) >>> 0;
  setOverlapped(48);
  assert.strictEqual(await read('flag-overlapped', h, 32, OVERLAPPED), 0, 'pending ReadFile is FALSE');
  assert.strictEqual(e.t_last_error() >>> 0, 997, 'ERROR_IO_PENDING');
  assert.strictEqual(r32(OVERLAPPED), 0x103, 'Internal is STATUS_PENDING');
  assert.deepStrictEqual(bytes(BUFFER, 32), CONTENT.subarray(48, 80), 'bytes copied at issue');

  // ---- handle bound to a completion port
  mount();
  h = e.t_open(0x40000080) >>> 0;
  assert(e.t_port(h) >>> 0, 'completion port created and bound');
  setOverlapped(200);
  assert.strictEqual(await read('iocp', h, 40, OVERLAPPED), 0, 'port-bound ReadFile is FALSE');
  assert.strictEqual(e.t_last_error() >>> 0, 997, 'ERROR_IO_PENDING');
  assert.deepStrictEqual(bytes(BUFFER, 40), CONTENT.subarray(200, 240), 'bytes from OVERLAPPED.Offset');

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('PASS  OVERLAPPED ReadFile on a streamed file parks with its stdcall frame intact (plain, positioned, FILE_FLAG_OVERLAPPED, IOCP)');
})().catch(err => { console.error(err); process.exit(1); });
