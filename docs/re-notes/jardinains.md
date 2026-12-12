# Jardinains! v1.2

Jardinains! 1.2 is a Win32 Blitz/DirectDraw Breakout-style shareware game.
The original author still links the Windows 1.2 installer from the Jardinains
2 downloads page. Wine-Assembly runs that unchanged installer and launches the
files it writes. The original qualification used no host-side extraction;
the missing-only source recovery below is a separate, explicitly recorded case.

## Original package

- Downloads page: <https://jardinains2.com/otherDownloads.html>
- Original 1.2 installer: <https://jardinains2.com/download.php?download=1>
- Size: `4,647,761` bytes
- SHA-1: `805d7639f3ffbc0e771800c580c4799546d86bd7`
- SHA-256: `78c37d94d9bcf927343b56201ac6cdefed5b3233819c935650ce24260c49268c`
- Installed `jardinains.exe` SHA-256:
  `f1a8ba7040b190da398ced766940b6a853d747cb2dbbd6c46690a41a8368f117`

The installed manual describes the game as fully functional shareware and
free to play indefinitely. Its copyright notice separately prohibits
redistribution or reproduction without the author's written consent. The
installer and its output therefore remain local and gitignored. The Sources
page links to the original distribution instead of republishing either one.

## Installer result

The native installer writes 115 files, including 30 original levels, under
`C:\Program Files\Jardinains!`. The local playable fixture is copied only from
that guest-produced VFS tree into:

```text
test/binaries/candidates/jardinains/installed/
```

The ignored `.wine-assembly-browser.json` beside the installed executable maps
that exact tree to `C:\`. The `jardinains` app launches it; the separate
`jardinains_installer` app continues to launch the original setup program.

## DirectDraw failure

The first working installer run opened a black game window with only the
native player-name overlay visible. The application creates temporary
`DDSCAPS_SYSTEMMEMORY` surfaces with both `DDSD_LPSURFACE` and `DDSD_PITCH`.
Their pixel pointers refer directly to decoded FreeImage/Blitz ARGB rows.

Wine-Assembly previously discarded `lpSurface`, allocated a new DIB, and
zeroed it. Every image conversion therefore read black pixels. DirectDraw now
aliases caller-owned system-memory pixels, preserves their pitch, excludes
them from DIB/video-memory accounting, and does not clear or free them.

Blitz also probes a primary surface for an attached
`DDSCAPS_TEXTURE|DDSCAPS_MIPMAP` child. `GetAttachedSurface` used to return the
unrelated back buffer regardless of requested caps. It now returns an
attachment only when all requested capability bits match.

## Gameplay gate

Jardinains polls DirectInput mouse state. A synthetic down/up in one batch is
not enough, and setting an absolute click point does not create the relative
motion its menu cursor consumes. The gate therefore moves first, holds the
button over **New Game**, releases it, repeats for **Easy**, and advances into
Level 1. Once the field is live it moves the paddle and holds another click to
launch the ball, then compares two rendered frames.

```bash
bash tools/build.sh
node test/test-jardinains-candidate.js
```

The test uses `--control-stdin --frozen` and the CLI's own `--max-seconds`
guard. It does not wrap the emulator in an external signal timeout.

## Deterministic route and control response (2026-10-10)

The test holds its clicks for 1.5 s of wall clock, so its batch numbers vary
between runs. Holding a click across batches works just as well and repeats
exactly. With `--batch-size=200000 --tick-ms-per-batch=16`:

| batch | input | result |
|---|---|---|
| 1800 | mousemove 300,204; down 1805, up 1845 | menu -> New Game |
| 2150 | mousemove 306,207; down 2155, up 2195 | Easy -> Level 1 (b2900: ball on paddle, 3 lives) |
| 2900 | mousemove 120,450 | paddle and ball slide left |
| 2930 | mousemove 540,450 | paddle and ball reach the right wall |
| 2965 | down; up 3005 | ball launches up-left (in flight at b3018) |

Two runs give byte-identical captures. Evidence:
`scratch/runs/20261010T0345Z-jardinains-control-frames`.

## Frame counter

Each frame is about 246 `Blt`s onto the back buffer, then one `Flip` of the
primary. Over batches 2975-3334 (5.73 guest-s), these all count 298: the Flip
trace, `--present-distinct` (all on slot 22), and the flush series in
`--frame-stats-out`. **`dx_present` reads 597:** `--frame-stats` records both
the present and the flip event of each Flip, so it is not a frame count for
this game. The result is 51.9 frames per guest-second, rising to 60.1 in the
second half once the ball is moving; that looks like a 60 Hz cap. Of the 298
frames, 205 change the picture; the rest are the stretch before launch, with
the paddle at rest. Intervals are quantized to the 16 ms batch (55 batches hold
two frames), so read the rate, not the interval percentiles. Browser FPS is not
measured.

Two oddities, seen but not investigated:
- Twice, adding `--trace-api` to the `--control-stdin --frozen` driver stalled
  the session before the menu for 7 minutes. The same flag in a plain
  `--input` run costs nothing (300 batches in 13.6 s against 13.2 s).
- In an `--input` run with `--trace-api` windowed to batches 3100-3104,
  `--present-distinct=2975` counted only the 4 presents inside that trace
  window, while `--frame-stats` covered the whole window. With the trace window
  equal to the measurement window, the counts agree (the run above). Check
  that the present-distinct count looks plausible before quoting it.

## Frame pacing in the browser

The game paces itself with Blitz's `CreateTimer`/`WaitTimer`, not with vsync:

- `0x100191e1` (CreateTimer, `this` in ECX): `CreateEventA(0,0,0,0)` into
  `[this+4]`, then `timeSetEvent(1000/hz, 0, 0x1001923b, this,
  TIME_PERIODIC)`. That gives a 16 ms period for 60 Hz.
- `0x1001923b` (the TimeProc): `inc [this+0xc]`, then `SetEvent([this+4])`.
- `0x1001924e` (WaitTimer): `WaitForSingleObject([this+4], 1000)` until it
  returns 0, then returns the ticks since the last call (`[this+0xc]` minus
  `[this+0x10]`).

Each frame is about 44 Blts, Lock/Unlock, `timeGetTime` x2 and the timer wait.
After that it polls `GetVerticalBlankStatus` until TRUE, then
`Flip(..., DDFLIP_WAIT)`. Between frames the main thread makes 8 or more empty
`PeekMessage` calls with no other API in between, which trips the queue-spin
detector (yield 15).

The event is auto-reset. So a late timer thread that fires two or three
overdue periods back to back gives one wake, hence one frame. The visible rate
is the number of wakes, not the number of ticks.

Browser measurements (boat, menu, 15 s, `tools/profile-web-frames.js`,
directdraw:22 = Flips/s):

| route | before de80bb4c1 | after |
|---|---|---|
| Threads, headless | 30.3 | 62.5 |
| Threads, headful (llvmpipe) | 23.8 | 41.7 |
| cooperative, headless | 62.5 | 62.5 |
| cooperative, headful (llvmpipe) | 37-43 | (unchanged) |

- **The Threads loss (fixed in de80bb4c1).** The yield-15 park held the worker
  page step for the full 50 ms (`MAX_PARK_SLEEP_MS`), and the timer thread's
  SetEvent did not wake it. Spin parks now end on a sibling's signal.
- **Headful cooperative on the boat is not the game.** llvmpipe compositing
  stalls the page thread for 35-48 ms about every 75 ms (no rAF, timers late,
  while the page CPU is only ~20% busy). The timer thread then catches up in
  bursts, and the auto-reset event drops the extra wakes. Headless, the same
  build holds 62.5. Measure pacing headless, or on a machine with a GPU.

Ruled out: blit cost (putImageData ~0.1 ms per call), the vblank model
(GetVerticalBlankStatus has the ~8% duty cycle), Flip vsync (off by default),
the deadline clock (`?sched-arm` without g is no better), and the cooperative
wake-after-thread-phase ordering (a fix for it measured 62.51 against 62.51).
Evidence: `scratch/runs/20261011T0940Z-jardinains-threads-fps`.

## First default-browser paddle control (2026-12-12)

Already works on published main `2dfbc6697d12c965c4f781366ff8da79ea5fc06f`,
module SHA-256 `a25f1742ccd4cc326cc1e065f0940225271616ffba11d42745f4bd0fef53c29f`.
Fresh Chrome 151 used the registered app, real guest Workers, default deadline
clock, DirectDraw presentation and enabled audio (running 44100 Hz context).
No clock, batch, memory, renderer or audio override was applied. The existing
`de80bb4c1` timer callback/auto-reset-event/spin-park wake behavior is unchanged.

The original installer was downloaded from the pinned author URL and matched
the size, SHA-1 and SHA-256 above. The partial local fixture had 29 surviving
files. A run-local JavaScript recovery script read the Spoon Installer's
`Setup.dat` CopyFile records and decompressed their bzip2 payloads, writing only
109 missing files and a missing browser manifest. All 29 survivors remained
byte-identical; the recovered EXE matched the pinned installed EXE hash. This
is **source extraction, not native installer execution, EULA acceptance or a
new native-installation qualification**. The resulting source inventory has
138 files, including 50 level files; it must not be relabeled as the historical
115-file native-installation result. Assets/configuration were not replaced.

The recovered original manual was read in full. Its mouse instructions agree
with the tested route: ordinary title/menu, New Game, Easy, Level 1. No separate
in-game instructions screen was observed. An initial run reached Level 1 but
its prelaunch mouse gesture produced no paddle response. That negative result
is retained: the browser's existing relative-input gate holds absolute moves
until a trusted click acquires Pointer Lock for the guest's recentring loop.
The process was stopped and fully closed before the fresh run below.

In the fresh run, the permitted single 90 ms launch click acquired Pointer
Lock and released normally. Two neutral captures placed the paddle at screen
x262. One 46 ms horizontal gesture delivered four trusted, button-free DOM
motions totaling 90 relative counts; the paddle moved to x333 and remained
there in the subsequent no-input capture. RGB bytes of seven brick regions
were identical across both neutral, movement and persistence frames. Level 1,
score 0 and three lives remained visible. Stop followed immediately; runtime
closure was recorded at `2026-12-12T10:54:30.504Z`. Both runs released guest memory and closed the
browser with exit 0 and both output EOFs. No further gameplay was attempted.

No generic emulator defect was established and no production fix or causal
RED/GREEN claim is made. Node 24 with the build lock passed the full build,
multimedia timer-thread ownership, browser timer policy, park-sleep,
relative-mouse autodetection, terminal Stop and `check-load-pe-callers` checks.
The real original-game movement is the control evidence; the focused tests
do not independently qualify historical Windows behavior or audio quality.

Evidence: `scratch/runs/jardinains-browser-first-control-runtime-fix-20261212T3992/`
(`recovery.json`, `verified.json`, both closed browser scopes and selected PNGs).

## First-serve attempt stopped before input (2026-12-12)

[Bounded first-serve attempt](jardinains-browser-first-serve-20261212.md): one
current default browser reached Easy/Level 1, score 0, three lives and a stable
parked ball. Actual primary SIGTERM closed the scope before acquisition or serve;
ball/brick response and graceful retirement remain unknown. No retry or core fix.
