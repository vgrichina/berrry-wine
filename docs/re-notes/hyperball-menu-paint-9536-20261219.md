# HyperBall: paint is delivered before the menu resets its gate (9536)

2026-12-19. **First board remains blocked. No emulator repair is justified by
the available evidence.** The installed original receives and handles its
initial client paint; the phase-1 menu then clears the paint gate and never
receives another paint. This narrows the [9528 observation](hyperball-installed-first-board-9528-20261219.md)
to an observed ordering, rather than a failure to create, show, retrieve or
dispatch the original paint.

Evidence: `scratch/runs/hyperball-menu-paint-9536-20261219/`. Guest disassembly,
read-only probes and ordinary keyboard input served emulated Windows 98 game
compatibility. No real-system monitoring or security work was involved.

## Observed path

The original `RegisterClassA` registers `HyperBallWinClass`, WndProc
`0x408699`, class style `0x2b`. `CreateWindowExA` creates the visible popup
`0x10001` at `(0,0)`, 640x480. Creation/show continuation source invalidates
the client; existing host tracing records two invalidations. DirectDraw takes
exclusive cooperative mode and the original's helper `0x45dd4c` selects
640x480x8 and creates a primary surface.

The message loop at `0x408db6` calls `PeekMessageA(PM_REMOVE)`, then translates
and dispatches a returned message before running its phase update. The trace
records retrieval and dispatch of `WM_DISPLAYCHANGE`, `WM_MOVE`, `WM_SIZE`,
`WM_NCCALCSIZE`, `WM_NCPAINT`, and **one `WM_PAINT`**. Phase-0 initialization
at `0x41244f` runs after the first queued display-change message and before
that client paint. It resets the gates and makes another unchanged mode call.

The client paint reaches the original WndProc's branch `0x4086fc`:
`BeginPaint` (API 1043), store `0x47fd54=1` at `0x40870d`, and `EndPaint`
(API 1045). The watchpoint observes the resulting 0-to-1 transition at batch
24. Thus this paint is not lost in retrieval, dispatch, or its callback.

Phase selection `0x411042` subsequently selects phase 1 while the paint gate
is **still 1**. The phase-1 entry probe `0x414cc5` independently observes
`phase=1, paint=1`. At batch 617, the watchpoint identifies the guest's own
store `0x414d34` clearing `0x47fd54`; the adjacent store clears `0x47fd58`.
It then calls `0x45dd4c` for the third 640x480x8 request. That helper releases
the old primary surface, selects the mode and creates the replacement primary;
the mode and creation APIs both return success. There is no subsequent host
client invalidation or second client paint in this scope.

At batch 11,000, after ordinary balanced Enter input, phase is 1, both gates
are 0 and `paint_work_count()` is 0. The WndProc has received the key-down and
key-up, but the menu update at `0x412cf0` still returns before its drawing and
input path. `black-menu.png` shows the unchanged black 640x480 client. No first
board, player control, or ordinary guest Quit is claimed.

## Contract boundary

Source inspection covered CreateWindow/show continuations, `$invalidate_hwnd`,
PeekMessage paint selection, DispatchMessage, BeginPaint/EndPaint,
SetDisplayMode, primary-surface creation and release. Existing creation
damage is handled. The repeated SetDisplayMode sees unchanged dimensions and
depth and does not enqueue another display-change notification; its target
window also remains the same size. No guest InvalidateRect/RedrawWindow or
UpdateWindow call was observed in the traced path.

The unresolved obligation is **which operation should produce fresh client
damage after phase-1 initialization**. A repeat-mode or primary-surface
lifetime repaint is a hypothesis, not a proved Windows contract. Microsoft's
[SetDisplayMode reference](https://learn.microsoft.com/en-us/previous-versions/ms785064(v=vs.85))
describes mode selection and lost surfaces, but does not establish a repaint
guarantee for this unchanged-mode sequence. The
[WM_PAINT reference](https://learn.microsoft.com/en-us/windows/win32/gdi/wm-paint)
explains damage-driven delivery; it does not supply that missing producer.
No unconditional repaint or repeated WM_DISPLAYCHANGE was added. The latter
would also contradict the existing same-mode livelock protection.

A real Windows 98 VM observation of the original phase-0-to-phase-1 transition
is needed before assigning an API repair: retain the mode/surface calls and
the source/timing of any second WM_PAINT or invalidation. Wine was not used as
a reference. Without that contract evidence, a public-API RED/GREEN assertion
would encode a guess, so no production patch or new regression test was made.
No guest-memory writes, synthetic WM_PAINT, null guard, observer framework,
input-family change or assertion weakening was used. Input family `67e728`
and the existing actual 18/9 unpublished failures remain unchanged; held
resource5216/GDI5248/Moto8552 work was not touched.

## Reproduction and closure

Reused the 9528 installation **in place**: 84 files / 9,532,911 bytes, every
size and SHA-256 verified against its retained manifest. No reinstall,
download, asset/module copy or raw snapshot was created. Original `hyper.exe`
SHA-256 is `c0c21e77a3ecb22566512f9c6997fa376380641860c49a7f20aae7c071b9c9cd`.
`launch.cjs` retains the bounded original invocation and existing API/host,
watchpoint, count and value-probe options. Ordered probe recording capped at
128 records before the phase-1 transition; later probe histograms and the
separate write watchpoint retain that transition. The first state eval used
address resolution without guest-to-Wasm translation and read irrelevant
zeros; `diagnostic-state-corrected.json` and the final state use `g2w`.

The run began only after 9520's explicit publication/build handoff. All 163
compiler-input hashes matched Git `966e10185a478c1e61c68dc36c78f9cbc043d7d9`.
The canonical Git source reader excluded foreign WIP. Loaded module SHA-256:
`4d58408f4694842b60b55902c9205e1e080a117b14059e409190cafc3c47903f`.
The locked full build belongs to 9520; this documentation-only task makes no
new build or repair claim. Its runtime made 86,482 API calls in 11,000 batches.

Headless/frozen Node 24.18.1, batch size 10,000, explicit limits 20,000,000
batches / 600 seconds, build read lock and emulator slot 2 bounded the scope.
Maintained native supervision imposed finite 610/630-second deadlines and
bounded compressed logs. The complete-operation reserve was 8 MiB; supervised
minimum free disk was 1,509,847,040 bytes, above the 1.5 GB floor.

The run closed by **harness Quit**, native code 0, no signal, no leaks, both
streams at EOF, all four tracked processes absent. This is not guest Quit.
Endpoint 19536 is permanently closed and was not contacted afterward. Build
and emulator locks were released. No worker, deployment, remote box or cleanup
of foreign files was used; box ID/state/expiry/stop receipt are all null.
Only this note is published. Exact source/module/asset audits, native receipt,
publication and Telegram evidence remain in the run; `result.json` is written
last.
