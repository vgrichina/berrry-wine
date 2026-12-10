#!/usr/bin/env node
'use strict';

// IDirectDrawSurface::Flip takes effect at the next vertical blank
// ($dx_flip_vsync, $flip_gate in src/09a8-handlers-directx.wat).
//
// WHY THIS EXISTS
// Flip used to complete instantly, so a flip loop with no limiter of its own
// ran as fast as the interpreter: Re-Volt's loader thread presented its
// loading screen ~715 times a second in the browser and reached Demo Mode
// seconds late. On Win98 a flip is pending until the CRTC latches it at the
// blank, and the driver (DDK updateFlipStatus) answers DDERR_WASSTILLDRAWING
// to a second Flip, and to Lock/Blt on the memory still being scanned out,
// until then. The WAIT flags (the Surface7 default) make DirectDraw retry;
// here that retry is a park on yield 13, never a host block.
//
// What is checked, through the real handlers on a real CreateSurface chain,
// against a guest clock this file owns (so nothing depends on wall time):
//   1. a Flip while one is pending: DDFLIP_WAIT parks with its frame intact;
//      no WAIT answers DDERR_WASSTILLDRAWING once, then parks a retry spin;
//   2. the pending flip ends exactly on the vblank grid, at the end of the
//      blank that GetScanLine and GetVerticalBlankStatus report;
//   3. Surface7 waits by default, DDFLIP_DONOTWAIT opts out;
//   4. DDFLIP_NOVSYNC / DDFLIP_INTERVALn act only when GetCaps reports
//      DDCAPS2_FLIPNOVSYNC / DDCAPS2_FLIPINTERVAL (off by default);
//   5. Lock/Blt/BltFast are held only on the old front: in a triple buffer
//      the new back buffer is free, in a double buffer it is not;
//   6. GetFlipStatus(DDGFS_ISFLIPDONE / DDGFS_CANFLIP) follows the same flip;
//   7. the host-driven (browser) display tick also completes it;
//   8. set_flip_vsync(0) restores the unpaced Flip.

const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');

const ESP0 = 0x418000;           // a scratch guest stack inside the image
const extraWat = String.raw`
  (func (export "fv_seed")
    (global.set $DX_VTBL_DDRAW (i32.const 0x51000000))
    (global.set $DX_VTBL_DDSURF2 (i32.const 0x52000000))
    (global.set $DX_VTBL_DDSURF7 (i32.const 0x57000000)))
  (func (export "fv_ddraw") (result i32)
    (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
  (func (export "fv_esp") (param $esp i32) (i32.store offset=16 (global.get $reg_base) (local.get $esp)))
  (func (export "fv_get_esp") (result i32) (i32.load offset=16 (global.get $reg_base)))
  (func (export "fv_eax") (result i32) (i32.load offset=0 (global.get $reg_base)))
  (func (export "fv_create") (param $ddraw i32) (param $desc i32) (param $out i32) (result i32)
    (call $handle_IDirectDraw_CreateSurface (local.get $ddraw) (local.get $desc) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  (func (export "fv_attached") (param $surface i32) (param $caps i32) (param $out i32) (result i32)
    (call $handle_IDirectDrawSurface_GetAttachedSurface (local.get $surface) (local.get $caps)
      (local.get $out) (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  ;; GetCaps validates its this pointer (DDERR_INVALIDOBJECT otherwise), so
  ;; the fixture passes the live IDirectDraw and returns EAX.
  (func (export "fv_caps") (param $ddraw i32) (param $driver i32) (result i32)
    (call $handle_IDirectDraw_GetCaps (local.get $ddraw) (local.get $driver) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 0))
    (i32.load offset=0 (global.get $reg_base)))
  ;; Every guest-call fixture passes a non-zero name_ptr: the Lock/Blt gates
  ;; only apply to guest calls (internal callers pass 0).
  (func (export "fv_flip") (param $surface i32) (param $flags i32)
    (call $handle_IDirectDrawSurface_Flip (local.get $surface) (i32.const 0) (local.get $flags)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_lock") (param $surface i32) (param $desc i32) (param $flags i32)
    (call $handle_IDirectDrawSurface_Lock (local.get $surface) (i32.const 0) (local.get $desc)
      (local.get $flags) (i32.const 0) (i32.const 1)))
  (func (export "fv_unlock") (param $surface i32)
    (call $handle_IDirectDrawSurface_Unlock (local.get $surface) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_getdc") (param $surface i32) (param $out i32)
    (call $handle_IDirectDrawSurface_GetDC (local.get $surface) (local.get $out) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_releasedc") (param $surface i32) (param $hdc i32)
    (call $handle_IDirectDrawSurface_ReleaseDC (local.get $surface) (local.get $hdc) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_blt") (param $dst i32) (param $src i32) (param $flags i32)
    (call $handle_IDirectDrawSurface_Blt (local.get $dst) (i32.const 0) (local.get $src)
      (i32.const 0) (local.get $flags) (i32.const 1)))
  ;; BltFast's fifth argument (dwTrans) is read off the guest stack at ESP+24.
  (func (export "fv_bltfast") (param $dst i32) (param $src i32) (param $trans i32)
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)) (local.get $trans))
    (call $handle_IDirectDrawSurface_BltFast (local.get $dst) (i32.const 0) (i32.const 0)
      (local.get $src) (i32.const 0) (i32.const 1)))
  (func (export "fv_flip_status") (param $surface i32) (param $flags i32)
    (call $handle_IDirectDrawSurface_GetFlipStatus (local.get $surface) (local.get $flags)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_scanline") (param $out i32)
    (call $handle_IDirectDraw_GetScanLine (i32.const 0) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_in_vb") (param $out i32)
    (call $handle_IDirectDraw_GetVerticalBlankStatus (i32.const 0) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_set_eip_flag") (result i32) (global.get $handler_set_eip))
  (func (export "fv_clear_eip_flag") (global.set $handler_set_eip (i32.const 0)))
  (func (export "fv_as7") (param $surface i32) (call $gs32 (local.get $surface) (global.get $DX_VTBL_DDSURF7)))
  (func (export "fv_bits") (param $surface i32) (result i32)
    (load.field DxObject misc1 (call $dx_from_this (local.get $surface))))
  (func (export "fv_lock_rect") (param $surface i32) (param $rect i32) (param $desc i32)
    (call $handle_IDirectDrawSurface_Lock (local.get $surface) (local.get $rect) (local.get $desc)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_unlock_arg") (param $surface i32) (param $arg i32)
    (call $handle_IDirectDrawSurface_Unlock (local.get $surface) (local.get $arg) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_flip_target") (param $surface i32) (param $target i32) (param $flags i32)
    (call $handle_IDirectDrawSurface_Flip (local.get $surface) (local.get $target) (local.get $flags)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_next") (param $surface i32) (result i32)
    (load.field DxObject misc0 (call $dx_from_this (local.get $surface))))
  (func (export "fv_release") (param $surface i32)
    (call $handle_IDirectDrawSurface_Release (local.get $surface) (i32.const 0) (i32.const 0)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_qi") (param $surface i32) (param $iid i32) (param $out i32)
    (call $handle_IDirectDrawSurface_QueryInterface (local.get $surface) (local.get $iid) (local.get $out)
      (i32.const 0) (i32.const 0) (i32.const 1)))
  (func (export "fv_copy") (param $dst i32) (param $src i32) (param $rect i32)
      (param $fast i32) (param $flags i32) (param $guest i32)
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)) (local.get $flags))
    (if (local.get $fast)
      (then (call $handle_IDirectDrawSurface_BltFast (local.get $dst) (i32.const 0) (i32.const 0)
        (local.get $src) (local.get $rect) (local.get $guest)))
      (else (call $handle_IDirectDrawSurface_Blt (local.get $dst) (i32.const 0) (local.get $src)
        (local.get $rect) (local.get $flags) (local.get $guest)))))
  ;; Test-only inspection of backing bytes, without taking another guest lock.
  (func (export "fv_pixel") (param $surface i32) (param $x i32) (param $y i32) (result i32)
    (local $entry i32)
    (local.set $entry (call $dx_from_this (local.get $surface)))
    (i32.load (i32.add (load.field DxObject misc1 (local.get $entry))
      (i32.add (i32.mul (local.get $y) (load.field DxObject pitch (local.get $entry)))
        (i32.mul (local.get $x) (i32.const 4))))))
  ;; Consume never-used slots with ordinary COM allocations so the next real
  ;; CreateSurface exercises the allocator's recycle tier, without forging slots.
  (func (export "fv_fill_slots")
    (block $done (loop $allocate
      (br_if $done (i32.eqz (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW))))
      (br $allocate))))
`;

const S_OK = 0, STILLDRAWING = 0x8876021C, INVALIDPARAMS = 0x80070057;
const WAIT = 0x1, NOVSYNC = 0x8, DONOTWAIT = 0x20, INTERVAL2 = 2 << 24;

let pass = 0;
const ok = (name, cond, detail = '') => { assert(cond, `${name} ${detail}`); pass++; console.log(`  ok   ${name}`); };

(async () => {
  const clock = { now: 1000 };
  let hostCalls = 0;
  const { exports: wat } = await bootRenderHarness({ fonts: 'none', extraWat,
    extraHostOverrides: { get_ticks: () => clock.now & 0x7FFFFFFF },
    beforeInstantiate: (_ctx, host) => {
      for (const name of ['dx_trace', 'gpu_gl_call', 'gpu_stream_kick', 'flush', 'blit',
        'gdi_surface_create', 'gdi_surface_upload', 'gdi_surface_delete', 'gdi_surface_attach']) {
        if (typeof host[name] !== 'function') continue;
        const original = host[name];
        host[name] = (...args) => { hostCalls++; return original(...args); };
      }
    } });
  wat.fv_seed();
  const ddraw = wat.fv_ddraw();
  const desc = 0x410000, out = 0x410100, caps = 0x410200, got = 0x410300, lockDesc = 0x410400, word = 0x410600;
  const r32 = a => wat.guest_read32(a) >>> 0;

  // A call: fresh stack, run, report EAX / bytes popped / parked.
  // [ESP] is the caller's return address: the call site the spin park keys
  // on. A plain call() comes from a fresh site; callAt() names one.
  let nextSite = 0x401000;
  const callAt = (site, fn, ...args) => {
    wat.clear_yield(); wat.fv_clear_eip_flag(); wat.fv_esp(ESP0);
    wat.guest_write32(ESP0, site);
    fn(...args);
    const parked = wat.get_yield_reason() === 13;
    return { eax: wat.fv_eax() >>> 0, popped: (wat.fv_get_esp() >>> 0) - ESP0, parked,
      setEip: wat.fv_set_eip_flag() };
  };
  const call = (fn, ...args) => callAt(nextSite += 16, fn, ...args);
  const chain = (backCount) => {
    for (let i = 0; i < 108; i += 4) wat.guest_write32(desc + i, 0);
    wat.guest_write32(desc, 108);
    wat.guest_write32(desc + 4, 0x21);                  // DDSD_CAPS | DDSD_BACKBUFFERCOUNT
    wat.guest_write32(desc + 20, backCount);
    wat.guest_write32(desc + 104, 0x200 | 0x10 | 0x8);  // PRIMARY | FLIP | COMPLEX
    wat.fv_esp(ESP0);
    assert.strictEqual(wat.fv_create(ddraw, desc, out) >>> 0, 0, 'CreateSurface flip chain');
    const front = r32(out);
    wat.guest_write32(caps, 0x4); wat.fv_esp(ESP0);     // DDSCAPS_BACKBUFFER
    assert.strictEqual(wat.fv_attached(front, caps, got) >>> 0, 0);
    return { front, back: r32(got) };
  };
  const flipDone = () => { clock.now = (wat.test_flip_pending_due_ms() >>> 0); };

  ok('vsync is on by default', wat.get_flip_vsync() === 1);
  const { front, back } = chain(1);

  // ---- 1. a Flip with one pending ----------------------------------------
  let r = call(wat.fv_flip, front, WAIT);
  ok('the first Flip completes at once', r.eax === S_OK && r.popped === 16 && !r.parked);
  ok('and leaves a flip pending on the vblank grid', wat.test_flip_pending() === 1 &&
    (wat.test_flip_pending_due_ms() >>> 0) === (wat.test_vblank_next_boundary(clock.now) >>> 0));
  const due = wat.test_flip_pending_due_ms() >>> 0;
  r = call(wat.fv_flip, front, WAIT);
  ok('DDFLIP_WAIT on a pending flip parks on yield 13', r.parked && r.popped === 0 && r.setEip === 1,
    JSON.stringify(r));
  ok('the park names the flip\'s vblank as its deadline', (wat.get_vblank_deadline_ms() >>> 0) === due);
  clock.now = due - 1;
  r = call(wat.fv_flip, front, WAIT);
  ok('it stays parked one ms short of the blank', r.parked);
  const spin = 0x424468;               // Re-Volt's Flip return address
  r = callAt(spin, wat.fv_flip, front, 0);
  ok('no WAIT: DDERR_WASSTILLDRAWING with the frame popped', r.eax === STILLDRAWING && r.popped === 16 && !r.parked);
  r = callAt(spin, wat.fv_flip, front, 0);
  ok('the same call site straight back for the same flip is a spin: parked', r.parked && r.popped === 0);
  r = call(wat.fv_flip, front, 0);
  ok('another call site is still answered', r.eax === STILLDRAWING && !r.parked);

  // ---- 2. the blank ends it, and the beam agrees ---------------------------
  clock.now = due - 1;
  call(wat.fv_scanline, word);
  const line = r32(word);
  call(wat.fv_in_vb, word);
  ok('the ms before the flip\'s boundary the beam is in the blank', line >= 480 && r32(word) === 1, `line=${line}`);
  clock.now = due;
  call(wat.fv_scanline, word);
  ok('at the boundary the new frame starts at the top', r32(word) < 32, `line=${r32(word)}`);
  r = call(wat.fv_flip, front, WAIT);
  ok('the parked Flip, re-run at the blank, completes', r.eax === S_OK && r.popped === 16 && !r.parked);
  ok('and queues the next one', wat.test_flip_pending() === 1 && (wat.test_flip_pending_due_ms() >>> 0) > due);
  let grid = true;
  for (let ms = 0; ms < 3000; ms++) {
    const b = wat.test_vblank_next_boundary(ms) >>> 0;
    if (!(wat.test_vblank_in_blank(b - 1) && !wat.test_vblank_in_blank(b))) { grid = false; break; }
  }
  ok('every vblank boundary ends a blanking interval (wait, flip, scanline: one grid)', grid);

  // A flip loop, every Flip with DDFLIP_WAIT, the guest clock 1 ms per call:
  // it runs at the refresh rate, not the call rate.
  flipDone();
  const start = clock.now; let flips = 0;
  while (clock.now < start + 1000) {
    r = call(wat.fv_flip, front, WAIT);
    if (!r.parked) flips++;
    clock.now++;
  }
  ok('a WAIT flip loop runs at 60 flips per guest second', flips >= 59 && flips <= 61, `flips=${flips}`);

  // ---- 3. Surface7 waits by default ----------------------------------------
  wat.fv_as7(front);
  flipDone(); call(wat.fv_flip, front, 0);
  r = call(wat.fv_flip, front, 0);
  ok('Surface7 without flags waits (parks)', r.parked);
  r = call(wat.fv_flip, front, DONOTWAIT);
  ok('Surface7 DDFLIP_DONOTWAIT answers WASSTILLDRAWING', r.eax === STILLDRAWING && r.popped === 16);
  wat.guest_write32(front, 0x52000000);

  // ---- 4. NOVSYNC / INTERVALn need the driver caps ---------------------------
  for (let i = 0; i < 380; i += 4) wat.guest_write32(caps + i, 0);
  wat.guest_write32(caps, 380); wat.fv_esp(ESP0);
  ok('GetCaps on the live IDirectDraw succeeds', wat.fv_caps(ddraw, caps) === S_OK);
  ok('GetCaps reports neither DDCAPS2_FLIPNOVSYNC nor DDCAPS2_FLIPINTERVAL by default',
    (r32(caps + 8) & 0x00600000) === 0 && (r32(caps + 8) & 0xA0001) === 0xA0001);
  flipDone(); call(wat.fv_flip, front, WAIT);
  flipDone();
  r = call(wat.fv_flip, front, NOVSYNC);
  ok('without the cap NOVSYNC is ignored: the flip is still pending', r.eax === S_OK && wat.test_flip_pending() === 1);
  flipDone();
  const t0 = clock.now;
  call(wat.fv_flip, front, WAIT | INTERVAL2);
  ok('without the cap INTERVAL2 flips at the next blank',
    (wat.test_flip_pending_due_ms() >>> 0) === (wat.test_vblank_next_boundary(t0) >>> 0));
  wat.set_flip_caps(0x00600000);
  wat.fv_esp(ESP0); wat.fv_caps(ddraw, caps);
  ok('with them, GetCaps reports both', (r32(caps + 8) & 0x00600000) === 0x00600000 && (r32(caps + 8) & 0xA0001) === 0xA0001);
  flipDone();
  const t1 = clock.now;
  call(wat.fv_flip, front, WAIT | INTERVAL2);
  ok('INTERVAL2 then waits for the second blank',
    (wat.test_flip_pending_due_ms() >>> 0) === (wat.test_vblank_next_boundary(wat.test_vblank_next_boundary(t1)) >>> 0));
  flipDone();
  r = call(wat.fv_flip, front, NOVSYNC);
  ok('NOVSYNC then leaves nothing pending', r.eax === S_OK && wat.test_flip_pending() === 0);
  wat.set_flip_caps(0);

  // ---- 5. Lock/Blt/BltFast: only the old front is busy ---------------------
  const lock = (s, flags, site = nextSite += 16) => {
    for (let i = 0; i < 108; i += 4) wat.guest_write32(lockDesc + i, 0);
    wat.guest_write32(lockDesc, 108);
    const res = callAt(site, wat.fv_lock, s, lockDesc, flags);
    if (res.eax === S_OK && !res.parked) call(wat.fv_unlock, s);
    return res;
  };
  // Double buffer: the back buffer IS the memory just flipped off screen.
  flipDone(); call(wat.fv_flip, front, WAIT);
  ok('double buffer: the new back buffer is the old front', (wat.fv_bits(back) >>> 0) === (wat.test_flip_pending_from() >>> 0));
  r = lock(back, 0, 0x402000);
  ok('Lock without DDLOCK_WAIT on it: WASSTILLDRAWING, 24 bytes popped', r.eax === STILLDRAWING && r.popped === 24);
  r = lock(back, 0, 0x402000);
  ok('the same Lock site straight back is a spin: parked', r.parked && r.popped === 0);
  r = callAt(0x00adfccb, wat.fv_blt, back, 0, 0x400);
  r = callAt(0x00adfccb, wat.fv_blt, back, 0, 0x400);
  ok('gta2\'s COLORFILL Blt retry (same site, no WAIT) parks on its second refusal', r.parked);
  r = lock(back, WAIT);
  ok('DDLOCK_WAIT parks', r.parked && r.popped === 0);
  r = lock(front, 0);
  ok('the new front (not scanned out yet) locks at once', r.eax === S_OK && !r.parked);
  r = call(wat.fv_blt, back, front, 0);
  ok('Blt to the old front without DDBLT_WAIT: WASSTILLDRAWING, 28 bytes popped (6 args + ret, as the handler\'s own returns)', r.eax === STILLDRAWING && r.popped === 28);
  r = call(wat.fv_blt, back, front, 0x01000000);
  ok('DDBLT_WAIT parks', r.parked);
  r = call(wat.fv_bltfast, back, front, 0);
  ok('BltFast without DDBLTFAST_WAIT: WASSTILLDRAWING, 28 bytes popped', r.eax === STILLDRAWING && r.popped === 28);
  r = call(wat.fv_bltfast, back, front, 0x10);
  ok('DDBLTFAST_WAIT parks', r.parked);
  wat.fv_as7(back);
  r = call(wat.fv_bltfast, back, front, 0);
  ok('Surface7 BltFast waits by default', r.parked);
  r = call(wat.fv_bltfast, back, front, 0x20);
  ok('Surface7 DDBLTFAST_DONOTWAIT answers', r.eax === STILLDRAWING);
  r = call(wat.fv_blt, back, front, 1 << 27);
  ok('Surface7 DDBLT_DONOTWAIT answers', r.eax === STILLDRAWING);
  wat.guest_write32(back, 0x52000000);
  flipDone();
  r = lock(back, 0);
  ok('after the blank the old front locks', r.eax === S_OK && !r.parked);

  // Triple buffer: the new back buffer was not on screen, so it is free.
  const tri = chain(2);
  wat.guest_write32(caps, 0x4); wat.fv_esp(ESP0);
  flipDone(); call(wat.fv_flip, tri.front, WAIT);
  ok('triple buffer: the new back buffer is not the old front',
    (wat.fv_bits(tri.back) >>> 0) !== (wat.test_flip_pending_from() >>> 0));
  r = lock(tri.back, 0);
  ok('so it locks while the flip is pending', r.eax === S_OK && !r.parked);
  r = call(wat.fv_blt, tri.back, tri.front, 0);
  ok('and Blt to it is not held', r.eax !== STILLDRAWING && !r.parked);
  ok('a completed Blt pops the same 28 bytes its refusal does', r.popped === 28, `popped=${r.popped}`);
  r = call(wat.fv_bltfast, tri.back, tri.front, 0);
  ok('a completed BltFast pops the same 28 bytes its refusal does', !r.parked && r.popped === 28, `popped=${r.popped}`);
  r = lock(tri.back, 0);
  ok('a completed Lock pops the same 24 bytes its refusal does', r.popped === 24, `popped=${r.popped}`);

  // ---- 6. GetFlipStatus ----------------------------------------------------
  r = call(wat.fv_flip_status, tri.front, 2);
  ok('ISFLIPDONE while pending: WASSTILLDRAWING', r.eax === STILLDRAWING && r.popped === 12);
  r = call(wat.fv_flip_status, tri.front, 1);
  ok('CANFLIP while pending: WASSTILLDRAWING', r.eax === STILLDRAWING);
  r = call(wat.fv_flip_status, tri.front, 3);
  ok('both flags: DDERR_INVALIDPARAMS', r.eax === INVALIDPARAMS);
  flipDone();
  r = call(wat.fv_flip_status, tri.front, 2);
  ok('ISFLIPDONE at the blank: DD_OK', r.eax === S_OK);

  // ---- 7. host-driven: the display tick completes it --------------------
  // vblank_tick latches host-driven mode (the browser's rAF beat); the
  // guest clock is held still, so only the tick can end the flip.
  call(wat.fv_flip, tri.front, WAIT);
  r = call(wat.fv_flip, tri.front, WAIT);
  ok('parked before the display tick', r.parked);
  wat.vblank_tick();
  r = call(wat.fv_flip, tri.front, WAIT);
  ok('a display tick ends it with the guest clock unmoved', r.eax === S_OK && !r.parked);
  wat.test_vblank_reset();

  // ---- 8. the A/B arm ------------------------------------------------------
  wat.set_flip_vsync(0);
  ok('set_flip_vsync(0) drops the pending flip', wat.test_flip_pending() === 0);
  r = call(wat.fv_flip, tri.front, 0); const r2 = call(wat.fv_flip, tri.front, 0);
  ok('and Flip completes back to back again', r.eax === S_OK && r2.eax === S_OK && wat.test_flip_pending() === 0);
  wat.set_flip_vsync(1);

  const st = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => wat.get_flip_vsync_stat(i) >>> 0);
  ok('the census counted queued flips, parks of each kind and spin parks',
    st[0] > 60 && st[4] > 0 && st[5] > 0 && st[6] > 0 && st[9] === 3 && st[8] === 1, JSON.stringify(st));

  // Held application locks are separate from pending scanout. Microsoft:
  // https://learn.microsoft.com/en-us/previous-versions/ms785076(v=vs.85)
  // https://learn.microsoft.com/en-us/previous-versions/ms785098(v=vs.85)
  // https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-unlock
  wat.set_flip_vsync(0);
  const held = chain(2), tail = wat.fv_next(held.back) >>> 0;
  const members = [held.front, held.back, tail];
  const BUSY = 0x887601AE;
  const rect = 0x411000, rect2 = rect + 16;
  [0, 0, 4, 4, 8, 8, 12, 12].forEach((v, i) => wat.guest_write32(rect + i * 4, v));
  const heldLock = (s, area = 0, size = 108) => {
    wat.guest_write32(lockDesc, size);
    const r = call(wat.fv_lock_rect, s, area, lockDesc);
    assert.deepStrictEqual([r.eax, r.popped, r.parked], [S_OK, 24, false]);
    return r32(lockDesc + 36);
  };
  const unlockArg = (s, arg = 0) => call(wat.fv_unlock_arg, s, arg);
  const pair = (s, arg = 0) => {
    const r = unlockArg(s, arg);
    assert.deepStrictEqual([r.eax, r.popped, r.parked], [S_OK, 12, false]);
  };
  const identities = () => members.map(s => wat.fv_bits(s) >>> 0);
  const pixels = () => members.map(s => {
    const p = heldLock(s); const value = r32(p); pair(s); return value;
  });
  members.forEach((s, i) => { const p = heldLock(s); wat.guest_write32(p, 0x11223300 + i); pair(s); });
  for (const s of members) {
    const p = heldLock(s), before = identities(), values = members.map((_, i) => 0x11223300 + i);
    for (const target of [0, tail]) for (const flags of [0, WAIT, DONOTWAIT]) {
      const census = Array.from({ length: 10 }, (_, i) => wat.get_flip_vsync_stat(i));
      const callsBefore = hostCalls;
      const r = call(wat.fv_flip_target, held.front, target, flags);
      ok('held chain member refuses Flip with normal return/stack',
        r.eax === BUSY && r.popped === 16 && !r.parked && !r.setEip, JSON.stringify(r));
      assert.deepStrictEqual(identities(), before, 'busy Flip preserves every backing identity');
      assert.equal(hostCalls, callsBefore, 'busy Flip performs no fence, GPU, trace or presentation import');
      assert.deepStrictEqual(Array.from({ length: 10 }, (_, i) => wat.get_flip_vsync_stat(i)), census,
        'busy Flip does not touch vblank bookkeeping');
      assert.equal(r32(p), values[members.indexOf(s)], 'held pointer still reads its own pixels');
    }
    pair(s);
    assert.deepStrictEqual(pixels(), values, 'busy Flip preserves all pixels');
  }
  let rHeld = call(wat.fv_flip_target, held.front, tail, 0);
  ok('unlocked target Flip succeeds', rHeld.eax === S_OK && rHeld.popped === 16 && !rHeld.parked);
  assert.deepStrictEqual(pixels(), [0x11223302, 0x11223300, 0x11223301], 'target rotates identities and pixels twice');

  // Multiple disjoint locks: neither a mismatched Unlock nor releasing just
  // one lock permits a Flip. Legacy Unlock pairs by pixel pointer.
  const p1 = heldLock(held.back, rect), p2 = heldLock(held.back, rect2);
  rHeld = unlockArg(held.back, p1 + 1);
  ok('unmatched Unlock fails with its normal stack return', rHeld.eax === INVALIDPARAMS && rHeld.popped === 12);
  pair(held.back, p1);
  ok('one rectangle remains held', call(wat.fv_flip, held.front, WAIT).eax === BUSY);
  pair(held.back, p2);
  assert.equal(unlockArg(held.back, p2).eax, 0x88760248, 'duplicate Unlock reports NOTLOCKED');
  ok('all rectangle pairs released allow Flip', call(wat.fv_flip, held.front, WAIT).eax === S_OK);
  // Surface7's RECT argument and default WAIT must preserve the same exclusion.
  wat.fv_as7(held.back); heldLock(held.back, rect, 124); heldLock(held.back, rect2, 124);
  assert.equal(unlockArg(held.back).eax, INVALIDPARAMS, 'NULL does not release a rectangle lock');
  pair(held.back, rect2);
  wat.fv_as7(held.front);
  ok('Surface7 default WAIT still returns SURFACEBUSY for a held lock', call(wat.fv_flip, held.front, 0).eax === BUSY);
  pair(held.back, rect);
  ok('Surface7 succeeds after its final valid Unlock', call(wat.fv_flip, held.front, 0).eax === S_OK);
  wat.guest_write32(held.back, 0x52000000); wat.guest_write32(held.front, 0x52000000);

  // A held front can coexist with pending scanout. Refusal must leave the
  // pending flip untouched; unlocking restores the existing WAIT gate.
  wat.set_flip_vsync(1); call(wat.fv_flip, held.front, WAIT);
  heldLock(held.front);
  const pendingDue = wat.test_flip_pending_due_ms(), pendingFrom = wat.test_flip_pending_from();
  rHeld = call(wat.fv_flip, held.front, WAIT);
  ok('held lock refusal precedes pending WAIT parking', rHeld.eax === BUSY && rHeld.popped === 16 && !rHeld.parked);
  assert.equal(wat.test_flip_pending_due_ms(), pendingDue); assert.equal(wat.test_flip_pending_from(), pendingFrom);
  pair(held.front);
  ok('after Unlock the pending-vblank gate still parks', call(wat.fv_flip, held.front, WAIT).parked);
  flipDone(); ok('after vblank unlocked Flip succeeds', call(wat.fv_flip, held.front, WAIT).eax === S_OK);
  wat.set_flip_vsync(0);

  const unrelated = chain(1);
  heldLock(unrelated.back);
  ok('a lock in another chain does not exclude this Flip', call(wat.fv_flip, held.front, 0).eax === S_OK);
  pair(unrelated.back);
  wat.guest_write32(lockDesc, 0);
  const failedLock = call(wat.fv_lock_rect, held.back, 0, lockDesc);
  assert.equal(failedLock.eax, INVALIDPARAMS); assert.equal(failedLock.popped, 24);
  ok('a rejected Lock creates no exclusion', call(wat.fv_flip, held.front, 0).eax === S_OK);

  // Lock's documented exclusion is regional, shared across interface views:
  // https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-lock
  // Use ordinary offscreen surfaces, not forged entries or flip side effects.
  const surface = () => {
    for (let i = 0; i < 124; i += 4) wat.guest_write32(desc + i, 0);
    for (const [offset, value] of [[0, 108], [4, 0x1007], [8, 16], [12, 16],
      [72, 32], [76, 0x40], [84, 32], [88, 0xff0000], [92, 0xff00], [96, 0xff], [104, 0x40]])
      wat.guest_write32(desc + offset, value);
    wat.fv_esp(ESP0);
    assert.equal(wat.fv_create(ddraw, desc, out) >>> 0, S_OK);
    return r32(out);
  };
  const source = surface(), destination = surface();
  const sourceValue = 0x12345678, sentinel = 0x23456789;
  const paint = (s, value) => {
    const p = heldLock(s), pitch = r32(lockDesc + 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) wat.guest_write32(p + y * pitch + x * 4, value);
    pair(s);
  };
  const allPixels = s => Array.from({ length: 256 }, (_, i) => wat.fv_pixel(s, i % 16, i >> 4) >>> 0);
  paint(source, sourceValue);
  const area = 0x411100, area2 = area + 16, copyRect = area + 32, iid = area + 48;
  const setRect = (p, values) => values.forEach((v, i) => wat.guest_write32(p + i * 4, v));
  setRect(area, [2, 2, 6, 6]); setRect(area2, [10, 10, 14, 14]);
  [0x06675a80, 0x11d23b9b, 0x60002fb9, 0x5bea9797].forEach((v, i) => wat.guest_write32(iid + i * 4, v));
  assert.equal(call(wat.fv_qi, source, iid, out).eax, S_OK);
  const source7 = r32(out);
  assert.notEqual(source7, source, 'QueryInterface supplies a distinct Surface7 view');
  assert.equal(wat.fv_bits(source7), wat.fv_bits(source), 'views share backing');
  const failures = [];
  const verifyCopy = (fast, label, src, region, blocked, flags = 0, guest = 1) => {
    paint(destination, sentinel);
    const before = allPixels(destination), sourceBefore = allPixels(source), callsBefore = hostCalls;
    const r = call(wat.fv_copy, destination, src, region, fast, flags, guest);
    const after = allPixels(destination);
    const expected = blocked ? BUSY : S_OK;
    const valid = r.eax === expected && r.popped === 28 && !r.parked && !r.setEip &&
      (blocked ? after.every((v, i) => v === before[i]) && hostCalls === callsBefore
        : after[0] === sourceValue) && allPixels(source).every((v, i) => v === sourceBefore[i]);
    const name = `${fast ? 'BltFast' : 'Blt'} ${label}`;
    console.log(`  ${valid ? 'ok  ' : 'FAIL'} ${name} ${JSON.stringify({ ...r, pixel: after[0], hostEffects: hostCalls - callsBefore })}`);
    if (valid) pass++; else failures.push(name);
  };
  for (const fast of [0, 1]) {
    verifyCopy(fast, 'unlocked control copies pixels', source, 0, false);
    heldLock(source);
    verifyCopy(fast, 'whole source Lock rejects without effects', source, 0, true);
    verifyCopy(fast, 'whole source Lock also excludes a subrectangle', source7, area, true);
    // Internal callers retain their established behavior and cannot park.
    verifyCopy(fast, 'internal copy bypasses guest exclusion', source, 0, false, 0, 0);
    pair(source);
    verifyCopy(fast, 'matching whole Unlock restores copy', source, 0, false);
    const p = heldLock(source, area);
    verifyCopy(fast, 'rectangle lock excludes whole-source copy through Surface7', source7, 0, true);
    for (const coords of [[2, 2, 6, 6], [5, 5, 8, 8], [0, 0, 3, 3], [3, 3, 4, 4], [0, 0, 8, 8]]) {
      setRect(copyRect, coords);
      verifyCopy(fast, `rectangle intersection ${coords}`, source, copyRect, true);
    }
    for (const coords of [[6, 2, 8, 6], [0, 2, 2, 6], [2, 6, 6, 8], [2, 0, 6, 2], [10, 10, 14, 14]]) {
      setRect(copyRect, coords);
      verifyCopy(fast, `disjoint or touching rectangle ${coords}`, source, copyRect, false);
    }
    heldLock(source7, area2, 124);
    assert.equal(unlockArg(source, p + 1).eax, INVALIDPARAMS);
    verifyCopy(fast, 'unmatched Unlock keeps first lock', source, area, true);
    pair(source, p);
    verifyCopy(fast, 'released region copies while other lock remains', source, area, false);
    verifyCopy(fast, 'second lock still rejects through legacy interface', source, area2, true);
    pair(source7, area2);
    verifyCopy(fast, 'final matching rectangle Unlock restores copy', source, area2, false);
    assert.equal(unlockArg(source7, area2).eax, 0x88760248);
    setRect(copyRect, [4, 4, 4, 8]);
    const emptyPointer = heldLock(source, copyRect);
    verifyCopy(fast, 'empty rectangle lock excludes no pixels', source, 0, false);
    pair(source, emptyPointer);
  }
  assert.deepStrictEqual(failures, [], 'locked-source handler regressions');

  heldLock(source);
  // Blt fills do not read their supplied source. The sixth argument is FX,
  // independent of BltFast's transfer flags at the same stack offset.
  wat.guest_write32(lockDesc + 80, sentinel);
  wat.guest_write32(ESP0 + 24, lockDesc);
  r = call(wat.fv_blt, destination, source, 0x400);
  ok('Blt COLORFILL ignores locked source', r.eax === S_OK && r.popped === 28 &&
    allPixels(destination).every(v => v === sentinel));
  wat.set_flip_vsync(1);
  assert.equal(call(wat.fv_flip, unrelated.front, WAIT).eax, S_OK);
  for (const fast of [0, 1]) {
    const before = wat.test_flip_pending_due_ms();
    r = call(wat.fv_copy, unrelated.back, source, 0, fast, fast ? 0x10 : 0x01000000, 1);
    ok(`${fast ? 'BltFast' : 'Blt'} pending flip WAIT precedes source-lock refusal`,
      r.parked && r.popped === 0 && r.setEip === 1);
    r = call(wat.fv_copy, unrelated.back, source, 0, fast, 0, 1);
    ok(`${fast ? 'BltFast' : 'Blt'} pending flip no-WAIT keeps WASSTILLDRAWING priority`,
      r.eax === STILLDRAWING && r.popped === 28 && !r.parked);
    assert.equal(wat.test_flip_pending_due_ms(), before);
  }
  const callsBeforeInvalid = hostCalls;
  r = call(wat.fv_copy, unrelated.back, source, 0, 1, 0x40, 1);
  ok('BltFast invalid flags precede both flip WAIT and source-lock refusal',
    r.eax === INVALIDPARAMS && r.popped === 28 && !r.parked && hostCalls === callsBeforeInvalid);
  flipDone();
  r = call(wat.fv_copy, destination, source, 0, 0, 0, 1);
  ok('after vblank a held source still rejects Blt', r.eax === BUSY && r.popped === 28 && !r.parked);
  pair(source);
  wat.set_flip_vsync(0);

  // GetDC is an internal whole-surface lock until matching ReleaseDC:
  // https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getdc
  // Keep the DC record distinct from public Lock pairs: Unlock cannot release it.
  const dcFailures = [];
  const dcCheck = (name, valid, detail = {}) => {
    console.log(`  ${valid ? 'ok  ' : 'FAIL'} GetDC ${name} ${JSON.stringify(detail)}`);
    if (valid) pass++; else dcFailures.push(name);
  };
  const acquireDC = s => {
    const r = call(wat.fv_getdc, s, word);
    assert.deepStrictEqual([r.eax, r.popped, r.parked], [S_OK, 12, false]);
    return r32(word);
  };
  const pendingState = () => [wat.test_flip_pending(), wat.test_flip_pending_due_ms(), wat.test_flip_pending_from(),
    ...Array.from({ length: 10 }, (_, i) => wat.get_flip_vsync_stat(i))];
  for (const member of [0, 1, 2]) {
    const dcChain = chain(2), ss = [dcChain.front, dcChain.back, wat.fv_next(dcChain.back) >>> 0];
    const s = ss[member];
    assert.equal(call(wat.fv_qi, s, iid, out).eax, S_OK);
    const view = r32(out), hdc = acquireDC(s);
    dcCheck('held DC permits GDI SetPixel', wat.test_call_SetPixel(hdc, 1, 1, 0xff) === 0xff &&
      (wat.fv_pixel(s, 1, 1) & 0xffffff) === 0xff0000);
    for (const target of [0, ss[2]]) for (const flags of [0, WAIT, DONOTWAIT]) {
      const before = ss.map(x => [wat.fv_bits(x), wat.fv_pixel(x, 1, 1)]);
      const pending = pendingState(), effects = hostCalls;
      const r = call(wat.fv_flip_target, dcChain.front, target, flags);
      dcCheck(`member ${member} Flip target ${target} flags ${flags} refuses without effects`,
        r.eax === BUSY && r.popped === 16 && !r.parked && !r.setEip && effects === hostCalls &&
        JSON.stringify(before) === JSON.stringify(ss.map(x => [wat.fv_bits(x), wat.fv_pixel(x, 1, 1)])) &&
        JSON.stringify(pending) === JSON.stringify(pendingState()), { ...r, before,
          after: ss.map(x => [wat.fv_bits(x), wat.fv_pixel(x, 1, 1)]), hostEffects: hostCalls - effects });
    }
    const effects = hostCalls;
    wat.guest_write32(word, sentinel);
    const repeat = call(wat.fv_getdc, view, word);
    dcCheck('repeat across interface view is DCALREADYCREATED without effects',
      repeat.eax === 0x8876026c && repeat.popped === 12 && !repeat.parked && hostCalls === effects && r32(word) === sentinel, repeat);
    call(wat.fv_unlock, view); // Do not assume a native error priority for this misuse.
    dcCheck('unrelated Unlock cannot release DC exclusion', call(wat.fv_flip, dcChain.front, 0).eax === BUSY);
    const released = call(wat.fv_releasedc, view, hdc);
    dcCheck('matching ReleaseDC via another view succeeds', released.eax === S_OK && released.popped === 12);
    dcCheck('matching ReleaseDC restores Flip', call(wat.fv_flip, dcChain.front, 0).eax === S_OK);
  }
  for (const fast of [0, 1]) {
    paint(source, sourceValue);
    const hdc = acquireDC(source7);
    for (const region of [0, area, area2]) {
      paint(destination, sentinel);
      const before = allPixels(destination), srcBefore = allPixels(source), bits = wat.fv_bits(source);
      const pending = pendingState(), effects = hostCalls;
      const r = call(wat.fv_copy, destination, source, region, fast, 0, 1);
      dcCheck(`${fast ? 'BltFast' : 'Blt'} source region ${region} refuses without effects`,
        r.eax === BUSY && r.popped === 28 && !r.parked && !r.setEip && hostCalls === effects &&
        JSON.stringify(before) === JSON.stringify(allPixels(destination)) &&
        JSON.stringify(srcBefore) === JSON.stringify(allPixels(source)) && bits === wat.fv_bits(source) &&
        JSON.stringify(pending) === JSON.stringify(pendingState()), { ...r, beforePixel: before[0],
          afterPixel: allPixels(destination)[0], hostEffects: hostCalls - effects });
    }
    const otherDC = acquireDC(destination), effects = hostCalls;
    const wrong = call(wat.fv_releasedc, source, otherDC);
    dcCheck('unrelated HDC rejected before host effects', wrong.eax === INVALIDPARAMS && wrong.popped === 12 && hostCalls === effects, wrong);
    call(wat.fv_unlock, source);
    call(wat.fv_unlock_arg, source, hdc);
    dcCheck('unmatched ReleaseDC/Unlock leave source excluded', call(wat.fv_copy, destination, source7, 0, fast, 0, 1).eax === BUSY);
    dcCheck('unrelated DC remains usable', wat.test_call_SetPixel(otherDC, 1, 1, 0xff) === 0xff);
    assert.equal(call(wat.fv_releasedc, destination, otherDC).eax, S_OK);
    assert.equal(call(wat.fv_releasedc, source, hdc).eax, S_OK);
    dcCheck('matching ReleaseDC restores source copies', call(wat.fv_copy, destination, source7, 0, fast, 0, 1).eax === S_OK);
  }
  // Preserve the existing permissive Lock/GetDC coexistence policy; this is
  // pairing isolation, not a claim about native overlapping-lock admission.
  const publicPointer = heldLock(source, area), coexistDC = acquireDC(source);
  pair(source, publicPointer);
  dcCheck('public Unlock leaves coexisting DC held', call(wat.fv_copy, destination, source, 0, 0, 0, 1).eax === BUSY);
  const remainingPointer = heldLock(source, area);
  assert.equal(call(wat.fv_releasedc, source, coexistDC).eax, S_OK);
  dcCheck('ReleaseDC leaves coexisting public region held', call(wat.fv_copy, destination, source, area, 0, 0, 1).eax === BUSY);
  pair(source, remainingPointer);
  dcCheck('all pairs released restore normal copies', call(wat.fv_copy, destination, source, 0, 0, 0, 1).eax === S_OK);
  const noDCeffects = hostCalls;
  const noDC = call(wat.fv_releasedc, source, 0);
  dcCheck('no-DC ReleaseDC rejected without effects', noDC.eax === INVALIDPARAMS && noDC.popped === 12 && hostCalls === noDCeffects, noDC);
  dcCheck('no-DC operation creates no exclusion', call(wat.fv_copy, destination, source, 0, 0, 0, 1).eax === S_OK);
  // Keep the established priorities: Flip's held-lock check precedes its
  // pending gate, while Blt/BltFast's pending gate precedes source exclusion.
  const pendingDCChain = chain(1);
  wat.set_flip_vsync(1);
  assert.equal(call(wat.fv_flip, pendingDCChain.front, WAIT).eax, S_OK);
  const pendingDC = acquireDC(pendingDCChain.front), pendingBefore = pendingState(), pendingEffects = hostCalls;
  const pendingFlip = call(wat.fv_flip, pendingDCChain.front, WAIT);
  dcCheck('held Flip preserves pending ownership without parking', pendingFlip.eax === BUSY &&
    pendingFlip.popped === 16 && !pendingFlip.parked && hostCalls === pendingEffects &&
    JSON.stringify(pendingBefore) === JSON.stringify(pendingState()), pendingFlip);
  for (const fast of [0, 1]) {
    const r = call(wat.fv_copy, pendingDCChain.back, pendingDCChain.front, 0, fast, fast ? 0x10 : 0x01000000, 1);
    dcCheck(`${fast ? 'BltFast' : 'Blt'} pending WAIT still parks before DC source exclusion`,
      r.parked && r.popped === 0 && r.setEip === 1, r);
    const noWait = call(wat.fv_copy, pendingDCChain.back, pendingDCChain.front, 0, fast, 0, 1);
    dcCheck(`${fast ? 'BltFast' : 'Blt'} pending no-WAIT keeps WASSTILLDRAWING`,
      noWait.eax === STILLDRAWING && noWait.popped === 28 && !noWait.parked, noWait);
  }
  assert.equal(call(wat.fv_releasedc, pendingDCChain.front, pendingDC).eax, S_OK);
  dcCheck('matching ReleaseDC leaves pending Flip WAIT active', call(wat.fv_flip, pendingDCChain.front, WAIT).parked);
  flipDone();
  dcCheck('matching ReleaseDC and vblank restore Flip', call(wat.fv_flip, pendingDCChain.front, WAIT).eax === S_OK);
  wat.set_flip_vsync(0);
  assert.deepStrictEqual(dcFailures, [], 'held-GetDC public handler regressions');

  // Retirement frees all pairing records. Exhaust fresh slots, retire a
  // locked chain, then create another chain through the real public handler.
  heldLock(held.back, rect); heldLock(tail); acquireDC(held.front);
  wat.fv_fill_slots();
  call(wat.fv_release, held.back); call(wat.fv_release, held.front);
  const reused = chain(1);
  ok('CreateSurface recycles the retired root slot', reused.front === held.front);
  ok('recycled surface has no stale lock exclusion', call(wat.fv_flip, reused.front, 0).eax === S_OK);
  const reusedDC = acquireDC(reused.front);
  ok('recycled surface supports a fresh GetDC/ReleaseDC pair', call(wat.fv_releasedc, reused.front, reusedDC).eax === S_OK);
  heldLock(reused.back); pair(reused.back);
  ok('recycled surface supports a new valid Lock/Unlock/Flip', call(wat.fv_flip, reused.front, 0).eax === S_OK);
  console.log(`PASS  ${pass} flip-vsync checks`);
})().catch(e => { console.error(e); process.exit(1); });
