# DX-Ball (`dxball.exe`)

Current default browser first serve and first brick response:
[2026-12-12 bounded original run](dxball-browser-first-serve-20261212.md).

Native pause/resume control remains **UNKNOWN** after one fresh default
browser UI review; no serve or guessed pause input was sent:
[2026-12-14 bounded pause investigation 5568](dxball-native-pause-resume-5568-20261214.md).

App id `dxball`. `test/binaries/candidates/dxball/installed/dxball.exe`,
`imageBase=0x400000`, loads at `0x400000` (delta 0, so original VAs are runtime
VAs). Sections: `.text 0x401000`, `.rdata 0x415000`, `.data 0x416000` (BSS from
`0x437290`), `.rsrc 0x438000`.

## Headline: it is a ~59 Hz clock-limited game, not a frame-locked one

This file exists because the frame-pacing census first classified DX-Ball as
FRAME_LOCKED and that verdict was **wrong**. It has a software frame limiter —
a real `while (timeGetTime() - last < 17)` busy-wait — that the headless batch
clock defeats completely. See "The limiter" below for the disassembly and
"Proving it" for the numbers.

## The time source

`0x0040db20` is `GetTimeMs()`, the app's only clock. It has two backends chosen
by the flag at `[0x435cf8]`:

```
0040db20  mov eax, [0x435cf8]        ; use-QPC flag
0040db28  test eax, eax
0040db2a  jz   0x40db71              ; -> timeGetTime fallback
0040db2c  mov eax, [0x435d00]        ; cached (freq/1000)
0040db33  jnz  0x40db56
0040db3a  call [0x415074]            ; QueryPerformanceFrequency
0040db42  jz   0x40db71              ; no QPF -> timeGetTime fallback
0040db44  mov eax, 0x10624dd3
0040db49  mul  [esp+0x0]
0040db4d  shr  edx, 0x6              ; freq / 1000  (ticks per ms)
0040db50  mov  [0x435d00], edx
0040db5b  call [0x415070]            ; QueryPerformanceCounter
0040db67  div  [0x435d00]            ; -> milliseconds
0040db70  ret
0040db71  call [0x415174]            ; timeGetTime   <-- the path we take
0040db7a  ret
```

Under this emulator `[0x435cf8]` is 0, so **QPC is never called** and every
clock read is `timeGetTime`. Measured: 609 `timeGetTime` calls in a 3000-batch
run, 0 `QueryPerformanceCounter`.

There are exactly **two** `timeGetTime` import call sites in the binary and they
are both wrappers, reached through the IAT slot at `0x415174`:

| site | what it feeds |
|---|---|
| `0x0040ae30` | `srand`-style seed: `timeGetTime() % 300` pushed to `0x40ea60`. Called once, from `0x0040ad96`. |
| `0x0040db71` | the `GetTimeMs()` fallback above — **every** runtime clock read |

`0x0040db80` is `deadline_check(deadline, slack)`: returns 1 when
`now < deadline` **or** `now >= deadline + slack`, and 0 only inside the
`[deadline, deadline+slack)` window.

`GetTimeMs()` has 15 static callers. A `caller_census.js` run (3000 batches)
shows only five ever fire, and 606 of the 609 hits are one pair:

```
callsite_va   hits
0x402270      303     <- frame limiter, loop head
0x402295      303     <- frame limiter, commit
0x40adb0        1     <- startup vblank benchmark, t0
0x40adce        1     <- startup vblank benchmark, t1
0x40ae0f        1     <- startup, seeds [0x4349c4]
```

## The limiter

`0x00402240` is `WaitFrame(n)`. It has a hardware arm and a software arm:

```
00402240  mov eax, [0x4349c0]        ; "vblank really blocks" flag
00402248  jz   0x402266              ; not set -> software limiter
                                     ; set -> n x IDirectDraw::WaitForVerticalBlank
0040225c  call [ecx+0x58]            ; slot 22 = WaitForVerticalBlank(1, 0)
```

The software arm at `0x00402266` is the frame limiter:

```
00402270  call 0x40db20              ; now = GetTimeMs()
00402275  mov  ecx, [0x4349c4]       ; last frame time
0040227d  jb   0x402295              ; now < last (wrap) -> don't wait
0040227f  add  ecx, 0x11             ; last + 17 ms
00402284  jbe  0x402295              ; 17 ms already elapsed -> don't wait
00402286  call 0x40db20              ; SPIN: now = GetTimeMs()
00402293  jnb  0x40227f              ;   ...until last + 17 <= now
00402295  call 0x40db20
0040229b  mov  [0x4349c4], eax       ; last = now
004022a0  jnz  0x402270              ; repeat n times
```

`0x11` = 17 ms = **58.8 frames per second**. This is a textbook
`while (timeGetTime() - last < N)` limiter, and `0x402286` is its spin body.

## Why the hardware arm is never used

`0x0040adb0` is a startup calibration:

```
0040adb0  call 0x40db20              ; t0
0040adb7  mov  esi, 0x20             ; 32 iterations
0040adc8  call [ecx+0x58]            ;   WaitForVerticalBlank(1, 0)
0040adce  call 0x40db20              ; t1
0040add9  sub  eax, ebx              ; delta
0040addb  mov  edx, 0x190            ; 400
0040ade0  cmp  edx, eax
0040ade2  sbb  eax, eax
0040ade4  neg  eax                   ; eax = (delta > 400) ? 1 : 0
0040ade9  mov  [0x4349c0], eax       ; "vblank really blocks"
0040ae05  mov  dword [0x4349c8], 1   ; ...and if not: "slow machine"
```

32 vertical blanks on real hardware at 60 Hz take ~533 ms, so `[0x4349c0]`
becomes 1 and the game syncs to the display. **Headless, this calibration comes
in under its 400 ms threshold and the game falls back to its software limiter.**
Confirmed in the trace: exactly 32 `IDirectDraw_WaitForVerticalBlank` calls in a
whole run, all with `ret=0x0040adcb` — all from this benchmark, none from the
frame loop — and **zero `Flip` calls**.

That holds at *both* headless clock rates: 32 waits and 0 `Flip` at
`--tick-ms-per-batch=200` and again at `=1`. **Why is unresolved.** Our
`WaitForVerticalBlank` is not a stub: it parks on `yield_reason=13`
(`$vblank_block`, `src/09a8-handlers-directx.wat:3039`) and `test/run.js:7999`
charges the owed guest milliseconds through the same `pausedMs` seam as
`--dx-lock-pause-ms`. The likely explanation is that several parks landing
inside one batch collapse to one charge, so 32 back-to-back waits cost far less
than 32 vblank intervals — but that has not been measured. The browser wakes the
park on a real `rAF` callback instead (`host.js _awaitVblank`), so DX-Ball may
take the **hardware** path there and behave differently from every headless
capture of it. That is worth a browser measurement before anyone treats a
headless DX-Ball frame rate as the app's.

`[0x4349c8]` (slow machine) also disables `0x00401650`, the `Flip`-based
present path (vtable `+0x2c` = `IDirectDrawSurface::Flip`, with a retry loop on
`DDERR_WASSTILLDRAWING 0x8876021c` and a surface-lost check for
`0x887601c2`). That is why DX-Ball emits **zero `Flip` calls** here and presents
entirely through `BltFast`.

## Proving it: the limiter engages the moment the clock is slow enough

Three runs, same app, same 3000 batches, `--count` on the limiter addresses.

| arm | `0x402286` (spin body) | `0x402295` (frames) | guest seconds | frames/guest-s |
|---|---|---|---|---|
| default (`--tick-ms-per-batch=200`) | **0** | 303 | 600 | 0.51 |
| `--tick-ms-per-batch=1` | 88,658 | 36 | 3 | 12.0 |
| `--tick-ms-per-batch=1 --batch-size=100000` | 47,347,690 | **176** | 3 | **58.67** |

- At the default headless clock the spin body **never executes once**: guest
  time advances 200 ms per batch, so `now - last >= 17` is already true on the
  first read and the limiter is bypassed at `0x402284`. This is exactly the trap
  CLAUDE.md documents for `--tick-ms-per-batch`, in its other direction.
- At 1 ms per batch the limiter engages: the guest burns 88,658 spin iterations
  and frame production falls 303 → 36.
- With 100x the op budget it saturates at **58.67 frames per guest second**
  against a design cap of 1000/17 = 58.82 — within 0.3%, and it does not go
  higher no matter how many ops it is given.

The 47.3M spin iterations in the last arm are the limiter working as intended:
that is the CPU a real machine would also burn, because DX-Ball busy-waits
rather than sleeping.

## What this means for a frame cap

- **In the browser this is already self-limiting.** `host.js:223 _guestTickMs`
  derives the guest clock from real elapsed wall time, so `timeGetTime` deltas
  are real and the 17 ms limiter engages. DX-Ball should be sitting at ~59 fps
  in the browser on its own.
- A **display-refresh (60 Hz) cap is what the game already asks for** and cannot
  change its speed. A cap *below* refresh would slow it, because the simulation
  advances once per limited frame.
- The remaining cost is not frames: it is ~113 `$dx_present` calls per frame
  (every sprite `BltFast` to the primary reaches `$dx_present`,
  `src/09a8-handlers-directx.wat:3779,3924`).

## Reproducing

```bash
node tools/find_bytes.js <exe> --imm32=0x15934        # timeGetTime IAT thunk array
node tools/disasm_fn.js  <exe> 0x40db20 40            # GetTimeMs
node tools/disasm_fn.js  <exe> 0x402240 30            # WaitFrame + software limiter
node tools/disasm_fn.js  <exe> 0x40adb0 30            # vblank calibration
node tools/caller_census.js --exe=<exe> --module=exe --callee=0x40db20 \
     --app=dxball --quiet-api --max-batches=3000 --no-close

node test/run.js --app=dxball --quiet-api --max-batches=3000 --no-close \
     --tick-ms-per-batch=1 --batch-size=100000 \
     --count=0x402270,0x402286,0x402295
```

## iPhone allocation failure / DirectDraw DC cache lifetime (2026-09-10)

The iOS 17.6.1 report on LAN8088 failed in `_dxPresentImage`'s
`createImageData`, guest EIP `0x0040d910`. That stack identifies the allocation
that failed, not necessarily the source of memory pressure. The phone session
disconnected before its surface dimensions could be inspected.

A real Chrome touch/gameplay probe instrumenting `createImageData` measured
865 allocations of 640x480 in `gdi_surface_create` from `$gdi_dx_dc_bind`, plus
859 full-size flush images, versus **one** `_dxPresentImage` allocation. Those
two GDI sites alone requested about 2.12 GB of pixel arrays during the probe;
this is cumulative allocation, not retained heap. Creation also allocated a
canvas and a temporary RGBA conversion array on every cycle.

Two invalidation paths: `$gdi_dx_dc_release` deleted the presentation on every
ReleaseDC, and the same-storage reuse predicate rejected every Flip pointer
swap. Fixing ReleaseDC alone did **not** reduce gameplay churn. Instrumenting
Map replacement then confirmed two alternating native DIB pointers, with
unchanged 640x480/8bpp/640-byte-stride geometry. This browser path does use Flip,
unlike the earlier headless software-limiter census above.

Release now drops only transient native DC/clip state. The cache is owned by
the DDSurface and deleted on its kind-22 retirement notification. Matching
DirectDraw geometry reuses the cache across pointer swaps; rebinding updates
its storage and marks canonical pixels dirty so intervening Lock writes
cannot leave stale pixels. The native regression covers 100 alternating-DIB
bind/release cycles, upload-buffer reuse, canonical pixel refresh and actual
surface retirement.

The same Chrome touch/gameplay probe after both fixes measured **one** DX DC
cache allocation and **one** full-size flush image (versus 865 and 859), plus
one window cache and one DX presenter image. Steering, simultaneous launch,
portrait/landscape layout and release cleanup passed with no page errors.
Canonical/compat builds and focused GDI/DirectDraw regression suites passed.
The browser probe also passed using the actual compatibility artifact with
tail-call detection forced false and the SharedArrayBuffer global hidden:
the same one-plus-one allocation counts and no page errors. This tests the
compat dispatch path in Chrome, not Safari's memory limits.

This is a confirmed allocation-pressure bug, not yet proof that it was the
only cause of the particular iPhone OOM. Device retest remains required.

## Ruled out

- **"It ignores the clock."** It does not. It reads the clock twice per frame
  and gates the frame on the delta; the default headless clock just makes the
  gate always pass.
- **"It uses QPC."** `QueryPerformanceCounter` is imported and never called —
  `[0x435cf8]` is 0 on this path.
- **"It presents with `Flip`."** Zero `Flip` calls in either headless clock arm.
  The `Flip` path (`0x401650`) is disabled by the slow-machine flag the vblank
  calibration sets. Unverified in the browser.
- **"Our `WaitForVerticalBlank` is a stub that returns instantly."** It is not —
  it parks and is charged guest time. The calibration still comes in under
  400 ms; the mechanism is open (see above).

## Browser exit on the first click under Threads (fixed 2026-11-11, ecf066f38)

Symptom: in the browser the game shows the title, and the first click (which
starts the soundtrack) ends the app instead of reaching a level. The CLI never
showed it because the CLI runs the guest cooperatively.

Cause: `midiStreamOpen(..., callback=0x004020c0, flags=0x30000)` is a
CALLBACK_FUNCTION open (API call at `ret=0x00401f18`). With Threads on, the
guest main thread is in a Worker, and `lib/host-audio.js` refused a Worker
owner at open with "MIDI callback requires cooperative owning VM; worker
delivery unsupported". The throw escaped the host import and ended the app.

Fix: MIDI function callbacks now take the same Worker offer path as waveOut
callbacks. Browser probe (Threads on, `crossOriginIsolated`): title,
instructions, level, ball launched, bricks broken, score 116, app alive.

`test/test-dxball-candidate.js` fails separately ("ball did not animate",
0/191 changed pixels), on 422eba5a4 too: its fixed batch schedule now clicks
during the level fade-in, which the game ignores. A later click launches the
ball headless. The test's schedule needs re-timing; it is not this bug.

## High-score screen had no text (fixed 2026-11-11)

Game state `[0x431fd0]` 3 is the high-score screen (`0x409410` init, `0x409510`
draw; enter it headless by poking `[0x431fc4]=3`, `[0x431fc8]=1` mid-level).
Its text uses `mainmenu.sbk` and `sysfont.sbk`, loaded by `0x40c080(slot, video,
name)`, which makes one DirectDraw surface per glyph with `dwFlags=0xF`
(CAPS|HEIGHT|WIDTH|**PITCH**) and never writes `lPitch`. CreateSurface honored that
stack garbage (bdf496fb4) and failed with DDERR_OUTOFVIDEOMEMORY. On failure the
loader returns at `0x40c505` without fclose, so the slot has 0 glyphs and
`0x40c720` draws nothing. CreateSurface now honors lPitch only with
DDSD_LPSURFACE. Covered in test-directdraw-surface-caps.

## Fresh default browser first paddle control (2026-12-12)

Published main `b38bff54a4a4d75c1e56e045181914864649a297`, Chrome
151, original registered `dxball` package: ordinary title click → instructions
click → first level. No installation, configuration changes, guest writes,
launch click or deeper route was needed. All 48 tracked original files were
present and remained byte-identical to Git, including `score.dat`.

The actual browser module was SHA-256
`6472e43860d8b9d655c3ba351521ddfc4b65b6d954808d81deb39b3af52a4a99`,
compiled from the published source with Node 24.18.1; 157 compiler inputs and
217 served source/media responses were verified. Foreign shared-tree WIP was
excluded through committed-file reads, without another checkout. Threads stayed
on: the guest main endpoint was a Worker, deadline clock enabled, AudioContext
running at 22050 Hz. The registered DirectDraw renderer and normal browser
clock/audio settings were retained. This is input compatibility evidence, not
an audio-quality or performance measurement.

After the level was visibly ready, two stationary captures put the paddle's
cyan edge center at screen x=349.5. One ordinary trusted mouse move, four
intermediate events from x=350 to x=440 at y=450, moved that edge center to
439.5; it remained there in the next capture. Every move event had buttons=0,
and the renderer ended at guest x=402 versus 318 before input. The brick
occupancy mask at fixed screen coordinates was identical in all four captures;
brick highlights and paddle animation continued. Thus the displacement is
caused by mouse input rather than the fade or animation. Preparation clicks
completed their down/up pairs; the game consumes their DOM mouseups before the
document observer, while the ordinary guest input log records both
WM_LBUTTONUP messages. The scope stopped immediately after the short movement
and persistence check: browser exit 0, both output streams ended, guest memory
released without pins, native supervisor exit 0 with no tracked leaks.

No emulator blocker reproduced and no production fix was invented. The
historical candidate installer test was not run: it installs a separate fixture,
which this task expressly forbade. Its fixed fade-time schedule was not used
as the browser's readiness oracle, and no assertion or batch constant was
changed. Evidence: `scratch/runs/dxball-browser-first-control-runtime-fix-20261212T3988/`
(selected screenshots, input/source/module pins, checks and closure receipts).

Validation: Node 24 PATH, locked `tools/build.sh` passed after the active
Win16 worker completed its callback-census review; the earlier shared-tree
build failure is retained. `test-midi-worker-callback.js` passed actual Worker
callback delivery/x86 return on its existing TIDs 1 and 4;
`test-host-stop-terminal.js` and `tools/check-load-pe-callers.js` passed.
An earlier MIDI test admission was refused below the RAM floor before any
emulator started; its later admitted scope passed. These supplemental checks
used the current shared tree; the original browser used the pinned published
module above. No tracked test or runtime code changed.

## First player-controlled paddle return attempt (5580, 2026-12-14)

[One bounded fresh run](dxball-browser-first-paddle-return-5580-20261214.md)
reached normal play but stopped on a run-helper canvas-size assertion before
the serve. Paddle return is UNKNOWN/unqualified; actual serve and paddle-move
counts are zero. Native/browser closure is verified; explicit Stop memory
release was not collected. No emulator fault, retry or production change.

## First CLI paddle-return attempt (5632, 2026-12-14)

[One bounded fresh CLI scope](dxball-cli-first-paddle-return-5632-20261214.md)
reached first play and sent one native serve. Its first post-serve frame showed
score 10, one removed brick and one fewer reserve-paddle icon, with the ball
resting again. The scope stopped on life-loss indication/ambiguity, before any
paddle-placement input. Descent/contact/ascent were not captured; the requested
player-controlled return is UNKNOWN. CLI defaults and all 48 original payload
pins were preserved; native exit/EOF and both Worker joins were verified.

## After the late vblank wait change (2027-01-01, run 20270101-loco-playthrough)

`WaitForVerticalBlank` now returns at once when a whole refresh has already
passed (`e96879174`). DX-Ball times 32 of those waits at startup, so it was
rechecked in Chrome: 59.5 fps median, 56.2 p10 over 30 s, sound audible, a game
played to the high-score prompt and a clean exit. It does not race.

High scores are kept since 2027-01-01: `score.dat` (660 bytes, rewritten when a
name is entered) is in `persistFiles`. Checked in Chrome: a new score entered,
saved, and the file restored after a reload (run 20270101-loco-release).
