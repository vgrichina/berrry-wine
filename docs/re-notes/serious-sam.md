# Serious Sam: The First Encounter — demo (`serious_sam_demo`)

Croteam, 2001, OpenGL. Registered as `serious_sam_demo` (4cbde5326); candidate
`serious-sam-demo` in `test/candidate-corpus/manifest.json` (archive.org
`SeriousSamDemo.exe`, Disk1 mounted at `C:\`). Reaches player-controlled
gameplay on main with the winmm timer thread on.

An untracked, migration-era `docs/re-notes/serious-sam.md` in the main checkout
recorded private-build experiments (some superseded, some wrong). This file is
the current state; the claims it corrects are listed under "Ruled out / stale".

## Running it

Boat only: the ops box's memory reaper killed local runs, and OpenGL needs
`--headless-gl` (`@node-3d/webgl` + `@node-3d/glfw`, Xorg `:0`).

```sh
DISPLAY=:0 node test/run.js --app=serious_sam_demo --no-build --quiet-api --quiet-blocks \
  --no-close --stuck-after=0 --batch-size=10000 --tick-ms-per-batch=1 --headless-gl \
  --max-batches=73000 --input=...
```

Route (1 ms of guest time per batch; ~60 batches/s while rendering, ~1800 while
loading):

| batch | input | effect |
|---|---|---|
| ~2000 | — | first-run "Information" MessageBox |
| 4000 | Enter (keydown 13) | dismisses it |
| ~20000 | — | intro (Godgames logo, `Levels\Intro.wld`) |
| 21000 / 23000 / 25000 / 27000 | Enter | skip intro, SINGLE PLAYER, NEW GAME, NORMAL |
| ~60000 | — | NETRICSA briefing "Thebes - Karnak" |
| 62000 | mousedown/up at (585,19) | NETRICSA **Exit** button — Escape keydown does *not* close it (keyboard focus is window 0x10008) |
| 64000 | — | Karnak temple room, revolver, health 100 |
| hold W | — | walks through the door into the courtyard; an enemy runs in |

No console setting is needed (see hooks below). Evidence:
`scratch/runs/20261011T0545Z-serious-sam-noconsole-w6` (default input),
`scratch/runs/20261011T0400Z-serious-sam-levelload-w6` (first gameplay).

## Module bases (seeded order Engine, Game, Entities)

| module | runtime base | original base |
|---|---|---|
| Engine.dll | 0x574000 | 0x600c0000 |
| Game.dll | 0x811000 | 0x604a0000 |
| Entities.dll | 0x93f000 | 0x60280000 |
| msvcrt.dll | 0xbee000 | 0x78000000 |

Engine runtime = original − 0x600c0000 + 0x574000. Engine exports its C++
methods by mangled name (`tools/pe-exports.js`), which names most addresses
below.

## Identified functions (Engine originals unless noted)

- `CTStream::ExceptionFilter` 0x600d92d0: filter for EXCEPTION_ACCESS_VIOLATION;
  reads ExceptionInformation[1] (address) and [0] (read=0 → `bReadAccess`),
  finds the stream through FS:[0x2c][Engine `_tls_index`] → block+0xc stream
  list, calls the stream's commit-page virtual. Streams are a two-page window
  over a reservation: on a fault at page p it decommits what it holds and
  commits p and p+1, loading them (inflating, for GRO members) inside the filter.
- Entity load loop 0x6015f794 (`call [edx+0xc]`, progress = i/count →
  "LOADING ENTITIES n%").
- `CRationalEntity::Read_t` 0x6019d8e0 (state-stack count; appends one entry
  per iteration — a corrupt count stalls here), `CMovableEntity::Read_t`
  0x601c8120, `CMovableBrushEntity::Read_t` 0x601c6150.
- zlib `inflate_fast` around 0x601bcff0 (match copy loop 0x601bd087).
- Graphics probe: SearchPathA `OPENGL32.DLL` then `3DFXVGL.DLL`, then
  LoadLibrary; 0x601085a6 uploads a 1x1 GL_RGBA8 texture and enables 32-bit
  textures only if `glGetTexLevelParameteriv(GL_TEXTURE_GREEN_SIZE)` is 8.
- Input hooks installed at 0x600cc1c3: `SetWindowsHookExA(3, 0x600cafb0, 0,
  tid)` and `(4, 0x600cb000, 0, tid)`, handles at 0x6022aed4/0x6022aed8; both
  procs pass the message to the key processor 0x600cae70 and CallNextHookEx.
- Entities.dll static initializer table at 0x603cd2ac (initializers such as
  0x602b8c50).

## Fix chain (all on main)

027c12a54 DLL static TLS · c7c234629 fault mode 5 `reservedPageFaults` ·
ce3aeaad5, 32b9526ec nested fault run keeps `$ip`/page registers ·
bc110628c OPENGL32.DLL system-file stub · 8ed49c3dc glGetTexLevelParameteriv ·
5529ce4aa, 13da5a055 MEM_DECOMMIT unmaps (size-0 bound) · d10ba697's
26aba0e61, d81e4b7e8, 212959d8d decoded-code spill + SEH-walk `$ip` ·
f6c58213a page-crossing accessors re-translate after a fault filter (the
straddling dword that corrupted the state-stack count) · 4cbde5326 registry
entry + browser `reservedPageFaults`.

## Ruled out / stale

- "Hooks 3/4 are unsupported, so movement needs `/inp_iKeyboardReadingMethod=0;`"
  — stale. WH_GETMESSAGE (3) runs for GetMessage and PeekMessage(PM_REMOVE) and
  carries every posted key message; movement works with the default reading
  method (2). WH_CALLWNDPROC (4) is still unimplemented (SetWindowsHookExA
  returns 0); it only sees sent messages and is not needed for movement.
- "The timer callback injected on the main thread corrupts entity loading" —
  wrong: the corrupt count reproduced with the timer thread; the cause was the
  page-crossing accessor (f6c58213a).
- ExceptionInformation[0] write classification: not needed so far.
- Browser route: registered and `reservedPageFaults` is wired into host.js, but
  exercised in a browser; see the bounded startup comparison below for current evidence.

## More addresses and root causes from the 2026-10-01 bring-up

(Recovered from branch `archive/shared-tree-presync-20261011`, Oct 2026. Same
module bases as above; private-build details dropped.)

- Without a working multimedia timer the engine aborts with `Problem with
  initializing multimedia timer - please try again.` Its periodic timer is
  50 ms, callback runtime 0x591610.
- Loading `classes/Player.ecl` from a GRO throws `Expected keyword Package: not
  found` when a reserved stream page reads as zero (default sentinel mode): the
  keyword-mismatch branch is runtime 0x58d931 (original 0x600d9931). The EXE's
  CRT scope filter 0x423830 is what calls `CTStream::ExceptionFilter`.
  `--fault-null=raise` globally is not a fix: it trips an earlier low read
  (address 0xa, EIP 0x580910) and reaches a generic Fatal Error.
- Streams are also reserved *below* 0x70000000 (e.g. 0x6fff0000 for
  `FleshGreen.tex`), so any "fault only above X" cutoff silently reads zeros
  (`TVER` mismatch); the bound has to be the reservation itself.
- A fault inside one REP MOVS must keep the completed iterations, and a second
  fault must not be raised before the first one's handler runs, or the stream
  pointer is clobbered by the exception record (bogus `AFIN` header error).
- Missing `CFlame` (`Class 'CFlame' not found in entity class package file`) is
  optional precaching, not a missing export to synthesize: the demo's
  Entities.dll really lacks `CFlame_DLLClass` (2146 exports). Engine 0x6019eb80
  catches component-load failures (handler FuncInfo 0x601f26e8);
  `CDLLEntityClass::PrecacheClass` 0x6019f2d0; `gam_iPrecachePolicy` BSS
  0x60243b38 (live value 1). The catch path rethrows through the CRT, which
  needs per-invocation SEH dispatch state (fixed in `11-seh.wat`/`09b-dispatch.wat`).
- Stream handling is per thread: `CNetworkTimerHandler::HandleTimer` 0x60175b00
  calls EnableStreamHandling at 0x60175b33 and `DisableStreamHandling`
  (0x600d9290) at 0x60175b6d. A timer callback that borrows the main thread's
  TIB/TLS therefore clears the main thread's stream list and later fails with
  `Can create memory stream, stream handling is not enabled for this thread`.
  The timer needs its own thread context (winmm's timer thread on main does this).
  Note `$apply_seg_override` (`07-decoder.wat`) adds `$fs_base` to the
  displacement at decode time, so swapping `$fs_base` alone under cached code
  does not change which TIB an FS: access reads.
- GL loader 0x5bd140 (runtime) resolves many names but requires only
  `glGetError` and ten WGL calls (including `wglGetCurrentContext`/`DC`).
  `glClearDepth` slot original 0x60231238 (name at 0x6021a838), called from
  0x600fdba7 with 1.0; `glDrawElements` slot 0x60231510, call site 0x6010c0bf.
- Windows: game window HWND 0x10006 (EXE proc 0x4047f0); Engine rendering child
  0x10008 (proc runtime 0x5d20b0) takes focus. An old bug let 0x10008 inherit a
  previous dialog's `WND_DLG_RECORDS` entry and eat Escape (`wnd_slot_reset` now
  clears it).
- `inp_iKeyboardReadingMethod` is original 0x60222ca8 (default 2 = hook array);
  `GetInput` 0x600cc290 polls GetAsyncKeyState when it is 0.

## 2026-10-14 user crash: cooperative lazy fault reads

Telegram76 reports Safari26.4, isolated/SAB available, module SHA256
`e6ac188dd8c7b16d04eaa4b74446ab2c4ab211422738709e33cffda5db444e7e`,
EIP `0x62` after `0xbf86cb`. The preceding address maps to `_CxxThrowException`
in the recorded MSVCRT layout. The earlier Worker io-fill fix `18d061540` is
already on main; it does not make the page able to block on a nested fault read.

On fresh Boat `bx_tgbme2h7`, original hash-pinned demo and MSVCRT SHA256
`887eb5ce93edb7192ca3e9220f07f9ca0f94db02af5862ebcbdfcb852db99fd1`:

| Chrome route | 60-second startup result, Enter after 15 seconds |
|---|---|
| Worker threads, baseline9ab60e86c | Croteam intro |
| `?no-threads`, baseline | Exact0x62 trap with matching register values except a heap pointer |
| `?no-threads&eager-files`, baseline | Croteam intro |
| `?no-threads`, policy fix43f04c7c4 | Croteam intro; automatic172-file/119112003-byte preload |

The cooperative reserved-page fault filter runs synchronously and cannot await
a lazy ReadFile cache miss. The browser file policy now keeps data resident for
that route, including explicitly lazy/ranged declarations. A real guest Worker
retains streaming. The tradeoff is startup download and memory for the complete
data tree on the cooperative route; existing launch progress UI covers loading.
No guest binary, handler return, or exception behavior is patched.

Evidence directories: `scratch/runs/20261014-sam-browser-threads`,
`20261014-sam-browser-cooperative`, `20261014-sam-browser-coop-eager`, and
`20261014-sam-browser-coop-fixed`. Each contains the probe, screenshots, logs,
state and dashboard metadata. Policy regression tests also check explicit
range/background declarations and that shared file declarations stay unchanged.
This verifies the reported startup failure in Chrome, not Safari-specific
behavior, full gameplay, audio or FPS. WebGL readPixels INVALID_ENUM warnings
remain visible in the eager/fixed runs and are not resolved by this change.

## 2026-10-14 low FPS: measured software-GPU bottleneck (TG80)

**This measures the separate test box, not the user's Safari hardware.**
Headful Chrome151 / Linux x86-64, `bx_tgbme2h7`, cooperative
`?debug&perf&no-threads&app=serious_sam_demo`, original assets, default640×480,
Normal difficulty, Karnak initial room. Enter inputs navigated Single Player →
New Game → Normal; clicking NETRICSA Exit entered gameplay. Relative mouse input
changed the view for a second sample. F1, `/hud_iStats=1;`, Enter, F1 enabled
the engine's own FPS counter without changing rendering settings.

Runtime log remained enabled. WinePerf recording remained enabled, with its
overlay hidden after NETRICSA so it would not obscure the Exit button. These
diagnostics add overhead; there is no logging-off control. No absolute FPS
generalization or production speedup is claimed. No Worker comparison was made.

Build: remote source `487e2c013216b12dfd8a27eaae621f6139078448` plus the
9-line Rodent patch (runtime equivalent of `df987a415`); module SHA256
`70c6d329d51eee5db553715f53ffc47f3e6e2491b54ae5327f1b8b012427d655`.
Reviewed evidence: `scratch/runs/20261014-sam-low-fps/`, containing screenshots,
raw frame samples, CPU profile, probe, synchronization diagnostics, build patch
and hashes. Browser/controller were closed and runtime ownership released.

| Sample | GL presents / elapsed | Actual GL rate |
|---|---:|---:|
| Initial room, looking upward |64 /20.10s|3.18/s|
| Identical view, CPU profiler enabled |68 /20.19s|3.37/s|
| Turned toward torch wall |81 /20.01s|4.05/s|

Second-scene frame intervals were p50=240ms, p95=324ms; the engine screenshot
shows3.9FPS. WinePerf **double-counted**:128 HUD presents versus64 actual
`OpenGLHostBridge.present` calls in the first sample. Do not quote its
PRESENT/s as application FPS here. Its `main` phase (HUD "guest") also includes
synchronous GL replay; it is not a measure of interpreter time alone.

First-sample cost per actual GL frame (nested timings, not additive):

- Main slice253.64ms, including **230.15ms GL replay**, of which **227.75ms
  was the complete GL presentation path**. Main work outside GL replay23.49ms.
- Cooperative thread work32.59ms; other step work11.51ms. Total step297.73ms
  versus wall314.04ms per frame. Increasing slice budgets is not supported by
  these measurements: the synchronous rendering call dominates.
- The narrower `GpuBackend.WebGLBackend.present` timer was only0.22ms. The
  later `Renderer.mergeGpuLayerIntoBackCanvas` calls Canvas2D `getImageData`
  before writing canonical GDI pixels, where the rendering wait becomes visible.
- 46.09 draws and4,938.56 submitted vertices/frame. CPU profile:21.32s sampled,
  15.01s (70.4%) in that `getImageData`,4.28s (20.1%) WASM. Hottest individual
  WASM function `$x87_island_fast`:0.47s (2.2% total). Interpreter optimization
  is not justified by this run.

The expensive readback **exposes pending rendering**, rather than spending
228ms copying pixels. Same-scene, same-settings diagnostics established:

1. Re-reading the completed640×480 frame took0.40–2.21ms; reading a CPU-canvas
   copy of the identical pixels took0.32–0.65ms.
2. Adding synchronous WebGL `readPixels` before backend present moved202.50ms
   per frame into that earlier call. Whole GL presentation remained207.71ms.
   It did not remove the work or change the rendered scene.
3. Even a **1×1 pixel** read before present in the second scene waited132–161ms.
   Four subsequent calls returned error0 and pixel `[75,58,41,255]`; the first
   reported error1282 with a pre-existing1280. Retain this imperfection when
   interpreting the raw checks. Earlier startup notes already record GL errors.
4. `gl.finish()` alone took0.04ms/frame and did not move the wait in this
   browser; it was not an effective completion discriminator. Wrappers were
   restored before the second scene.

**Environment trap:** the WebGL debug-renderer string claimed Intel UHD620,
but `/usr/bin/google-chrome` is a BetterChromium wrapper injecting
`--use-gl=angle --use-angle=swiftshader` and a fingerprint seed. Actual process
arguments confirm software rendering; there is no `/dev/dri`. The browser
occupied about3 CPU cores and raised host load from0.3 to about4 without a
second benchmark. The advertised WebGL renderer string is not hardware proof.

Next: repeat a fixed gameplay scene with logging off, and obtain the actual
Safari hardware profile before selecting a fix. The helper
`tools/page-probes/sam-frame-cost.js` installs diagnostic wrappers after launch;
call `samBegin()`, wait20seconds, and save `samEnd()`. It records explicit GL
present timestamps and nested replay/presentation cost alongside cooperative
phase times. Use Safari Web Inspector's CPU profile to split interpreter work
from the canonical readback boundary. If hardware reproduces this boundary
stall, investigate rendering completion/canonical-surface synchronization while
preserving GL/GDI ordering. If WASM dominates there, investigate its hot path.
Do not bypass canonical writes or change resolution to claim a fix. **The cause
and rate on the user's Mac remain unmeasured; no FPS fix is claimed.**

### 2026-10-15: local M1 hardware GPU baseline

The Mac is now measured in headful Chrome155.0.8059.40, ANGLE Metal Apple M1
(8 GPU cores), at an actual640×480 GL backend size. CDP GPU information and
browser arguments confirm hardware rendering. Source45c3d0bff5e95bdde5c4a1b863d241d066431ed3,
canonical WASM SHA256
`70c6d329d51eee5db553715f53ffc47f3e6e2491b54ae5327f1b8b012427d655`.
Evidence: `scratch/runs/20261015-sam-local-gpu/`.

Normal difficulty Karnak gameplay, stationary views, three20-second samples
each, logging off, cooperative `?debug&perf&no-threads` route:

| View | Actual GL presents/s | p95 presentation intervals |
| --- | --- | --- |
| Upward stone room |25.27,22.83,22.74|48.1,53.8,52.1ms|
| Torch wall |20.83,20.29,21.37|55.8,58.7,52.5ms|

Counted `OpenGLHostBridge.present` directly, not the double-counted HUD.
GL replay averaged4.90–6.00ms/frame, including4.00–4.71ms presentation.
Main slices averaged29.4–35.5ms and cooperative thread phases9.2–12.5ms.
These nested rendering costs must not be added to main slice time.
A separate20-second CPU-profile control measured18.50presents/s:
69.2% of sampled time in WASM,4.7% in `getImageData`,11.9% idle.
This supports CPU/emulation as the next investigation target on this Chrome
route; the Boat software-rendering wait does not dominate here. No fix claimed.

Reviewed before/after gameplay screenshots show the gun, health100, stone
architecture and torch. This is a stationary performance baseline, not a full
playability test. Safari and the guest-main Worker route remain unmeasured.
Other laptop applications remained open; timing wrappers/perf collection were
enabled with HUD hidden. Profiled and unprofiled samples are separate because
profiling measurably affects throughput. The Boat comparison is not a
controlled speedup: CPU, browser, logging and renderer differ. Benchmark Chrome
was closed after capture; no emulator implementation changes were made.

### 2026-10-15: deferred OpenGL window readback

Implementation36d060063 retains top-level GL window frames on the GPU. A
shared window-surface ownership flag triggers synchronous materialization
before a GDI source/destination descriptor exposes CPU pixels; ordinary GDI
does not make an extra host call. Context retirement and surface resize resolve
pending ownership. Bitmap drawables, child windows and older modules retain
eager publication. The real WAT GetPixel/SetPixel/resize regression, GL/GDI
ordering and context-retirement tests, Worker RPC and shared-render protocol
tests pass, as do existing bitmap, command-stream, frame-state, drawable-size,
screen-surface and frame-counter checks. Canonical build passes.

Headful Chrome155 on M1 hardware GPU,640×480, logging off, three alternating
20-second eager/deferred pairs per mode, using the SAME patched module and
disabling only renderer.deferGpuWindowReadback for the eager control:

| Route / scene | Eager presents/s | Deferred presents/s | Aggregate change |
| --- | --- | --- | --- |
| Cooperative / Karnak room floor |33.63,30.08,32.83|33.47,35.43,35.19|32.18→34.70 (+7.8%)|
| Guest + render Workers / TechTest courtyard |23.44,18.05,23.65|24.54,21.20,28.44|21.71→24.73 (+13.9%)|

These are within-route comparisons, NOT a comparison of threading speed: the
scenes differ. Laptop background applications remained open and the threaded
samples are noisy. The cooperative scene submitted exactly57draws/6,384vertices
per frame in all six samples. Every eager frame performed a window merge;
all six deferred gameplay samples performed ZERO window merges/readbacks.
An explicit post-benchmark Worker resolve returned matching GPU/canonical
RGBA `[83,203,255,255]` and cleared pending ownership. Reviewed screenshots
retain scene geometry, gun and health100. Both benchmark browsers were closed.

WASM SHA256 `2397fae60cc626a31d7a77c527266d2d8473a0005d1c6bbca27581c007181497`.
Evidence: `scratch/runs/20261015-sam-gl-lazy/` and
`scratch/runs/20261015-sam-gl-lazy-worker/`. Earlier Worker samples prefixed
`diagnostic-console-` were captured with the diagnostic console open and are
excluded. Safari remains untested; this does not establish full playability.

Scheduling instrumentation recorded no positive _scheduleStep delay in any
accepted sample. Cooperative gaps between steps totaled0.45–0.62seconds per
20-second sample. That rules out deliberate scheduler sleep for these samples;
it does not retrospectively identify every idle sample in the earlier separate
CPU profile. No scheduler behavior was changed.

## 2026-12-12 fresh original default first movement

Already works on the maintained Node CLI software OpenGL/GPU-stream-v2 route.
Fresh ordinary startup, Information dialog, intro, Single Player → New Game →
Normal reached Karnak's NETRICSA briefing and the initial room. Let the original
initial autosave finish before clicking NETRICSA Exit; its first rendered
briefing precedes completion of that work. No old save, snapshot or private
state was loaded. Audio, cooperative threading, original settings and the default
service clock were preserved; no renderer, CPU registration or clock change.
This checks bounded compatibility, not audio quality or performance.

The original Controls/00-Default.ctl defines Strafe Left twice: A/Q near the
start, then Arrow Left later. Two short A probes produced no player displacement;
the registered arrow control is the useful default here. One balanced Arrow Left
hold at batches20524–20527 produced visible leftward player displacement in the
starting room. The guest dequeued down at20526 and up at20536. Presentation18957
at batch20537 followed the observed key-up and retained the shifted doorway and
near pillar, with physicalUp=true, health100 and ammo3. Quit immediately then.
No firing, enemies, mission progression or further movement was exercised.

The fixture initially had no payload files or manifest. Recovered only the
recorded public SeriousSamDemo.exe (82,531,165 bytes, SHA1
9ba3a09da86754d27470c049a89e127959d1ecbe) from
https://archive.org/download/SeriousSamDemo/SeriousSamDemo.exe.
Its tested cabinet/SFX supplies173 original members and172 manifest mounts;
package/payload hashes and a recovery recipe are retained, and all payloads and
the manifest matched after running. This is cabinet recovery, not native
installer acceptance. No substitute DLL, guest patch or duplicate archive kept.

Node24.18.1 locked full build and eight focused GL, input, service-clock,
multimedia-timer, reserved-page-fault and host-stop controls passed. Retained
module SHA256 dbd3bf2735dbbb27ad9414005ff542cee6f8db0c7e196f8c1a1947d6ceb2fe0f
matches all157 compiler inputs and403 runtime source pins at
fe10b54d536d8cef9783cb2d7d40b2785d0b84ba. That includes the EnableWindow work
which was shared WIP during the build and subsequently landed unchanged.
No emulator repair or artificial RED/GREEN regression was added.

Three earlier ordinary scopes are UNKNOWN_CLOSED: two bounded controller ACK
timeouts, and one malformed trace command sent by this worker. None was resumed.
The final fresh run has guest/controller exit0, both output EOFs, and native
scope/launch exit0 with leaked=false. The outer tool nevertheless returned143;
that anomaly is retained separately and is not reported as a clean outer exit.
Evidence: scratch/runs/serious-sam-current-first-movement-runtime-fix-20261212T3720/.

## 2026-12-12 current default browser startup interrupted (4328)

ONE fresh ordinary browser launch verified the same 173 original members and
172 manifest mounts against the 3720 pins. No files were missing, no recovery
was needed, and all 174 payload/manifest pins remained unchanged afterward.
Configuration and generated state were confined to the run's temporary browser
profile/VFS. This retains the recorded cabinet provenance, not native installer
acceptance. No new terms, substitute DLLs, settings changes, saves or snapshots.

The original first-run Information dialog appeared and its OK click continued
startup. The last reviewed capture shows **LOADING WORLD TEXTURES**. The initial
Karnak room, initial autosave completion, NETRICSA Exit, two neutral room views
and first ArrowLeft movement were **not reached or tested**. No movement key was
sent. Default Threads, GL selection, audio and clock/CPU settings were preserved.
The selected WebGL route logged an OffscreenCanvas context failure and used the
software executor; this is not hardware-GPU evidence or a performance/audio claim.

At 18:26:17.791Z the actual native supervisor, PID1932689/start92591762,
received SIGTERM from an unknown sender, about99 seconds into its1000-second
scope. It recorded and propagated cancellation to the controller and browser.
Its disk guard had no trigger (minimum4,214,804,480 free bytes). This is an
actual primary-scope cancellation, not an incidental ancestor's disappearance.
The run-only lease guard includes the exact controller, native supervisor and
browser, and excludes informational ancestors. Authored controls produced
baseline RED / candidate GREEN / exact-reversion RED for healthy primary plus
dead incidental ancestor; primary exit/reuse, endpoint closure, cancellation,
deadline and disk-floor controls still reject. No global watchdog or native
supervision implementation was changed, and no retry was made.

The native receipt has SIGTERM, outer tool status143, leaked=false and both
browser output EOFs; the browser itself ended with SIGKILL. Normal stop,
memory-release ACK, guest/render retirement ACKs and final exception collection
are UNKNOWN: cleanup and collector flush found a detached frame. Nine collector
records before interruption contain no observed exception, but are incomplete.
The sender/root cause is unresolved; no guest API, GL or input defect was proved,
so there is no emulator fix or invented regression. Historical3720 outer143
remains UNKNOWN independently.

Node24.18.1 locked full build, authored capture/ArrowLeft prearmed release,
collector positive controls, primary lease controls and six focused GL/input/
clock/stop/LoadPE checks passed. Delivered WASM SHA256
`86f55e7bcf03680c61368360829de29ba0bff1217c1ab3a8ecffb6093a0f71a0`
matches all158 recorded compiler inputs and the verified browser delivery.
The build was based on8c41e4285eba06f3018012047d3c7448d7c36153 with pinned
PocketBass4320 WIP: three compiler and five tracked browser-source inputs differ
from that commit, with recovery diffs retained. This is not a clean-HEAD build
claim. Evidence: scratch/runs/serious-sam-default-browser-first-movement-runtime-fix-20261212T4328/.


## 2026-12-15 — SeriousSamCPU6408: fresh CLI menu profile; continuation cancelled

Strict locked normal pull began at canonical origin/main
`51433e2d7381d2fa50263771d61483b2a799a72c`. Node24.18.1 compiled all162
Git-pinned compiler inputs through an audited in-memory source resolver, preserving
foreign working-tree changes. The retained base module SHA256 is
`1a6b2267e85d9585f228bd209a8961f289b729b7e26b5b84071bab034f8af45a`;
its names/facts and snapshot-wrapped twin are retained. The wrapper SHA256 is
`38457480003a1b0fb41f678474080c15974dec710e50c0ceb0b2876962dbd7e0`.
Fresh media pins cover175 payload/control files. This is original-game emulator
compatibility/performance investigation; input and memory inspection stayed
inside the emulated game. No Wine reference, guest patch or replacement DLL.

The current registration disables uop and mounts the modern-controls overlay;
old3720's original-control route is only historical guidance. The fresh CLI used
registered renderer/audio/cooperative-thread defaults, batch10000 and branch-clock
from boot. It dismissed Information and reached Main Menu, then Single Player.
A new quiet snapshot saved at6317 without refusal (SHA256
`e7bd473d0497543d42afcb482297fa2717fc361848fd22067e5a36d3763637fe`).
This is a **menu checkpoint**, not gameplay or an accepted perf-suite input. The
first scope exited normally, both output EOFs observed, four actual Worker exits
and terminate joins recorded. Loading6317 in a separate fresh scope succeeded
(34337 pages, two instances,21 host parts), but full maintained snapshot verification
was not completed. No old snapfix or old4328 browser endpoint was used.

An approximately5-second CPU sampling profile during intro/menu rendering has
98.45% Wasm self time. The leading named functions are
`gl_sw_lod_sample`27.88%, `gl_sw_sample_prepared`18.32%,
`gl_2d_border_record`16.68%, `d3dim_texture_sample_keyed`11.11%,
`viewport_draw_textured_span`10.57%, and
`d3dim_texture_stage_combine`6.46%. Full named top20 and host attribution are
retained in transition-top20.json with the raw profile and compiler mapping.
These are sampling shares on the ops box, not throughput or performance numbers.
They describe the native main thread in cooperative CLI, not the laptop browser's
two reportedly saturated Threads workers. Guest main TID1 and cooperative
scheduler slot1/handle0xe1000/TID2 (winmm start0x7505d10) were observed; host
process-desktop Workers1/2 are separate identities. No gameplay instruction-class,
x87/MMX/SSE, side-exit/return/refusal census was earned. Uop is disabled by
registration, rather than a measured competitive tier result.

The CLI GL stream bridge was present and active with backend software, the
normal default without headless GL. Exit counters: draws0, triangles0,
presents5659, gpu-frames3, sw-frames5656, RT uploads5657, declines0,
declined-frames0. Reason16 counted5657 is the documented **depth not in sync**
DS-upload diagnostic, not5657 rejected draws. Actual WAT software raster work is
clear from the profile. The browser-pass2026-12-15 report in
shooter-modern-controls.md is a separate laptop observation; its raw browser-pass
run directory is absent here. These CLI findings do not establish why that
browser report said no GPU bridge, or prove a GPU admission defect.

Readonly candidate leads, **unimplemented and unmeasured**: gl_sw_lod_texel checks
pure gl_2d_border_record, then the no-record path calls gl_sw_sample_prepared,
which repeats the same lookup; factoring the already-checked plain sample could
remove one scan. gl_sw_lod_sample's unsigned dimension-halving loop could be
expressed as31-clz((w|h)|1), preserving zero's result. The ordered24-record scan
also recomputes quotient/remainder addresses. Gameplay evidence, exact state
comparisons, and both engines' generated code are required before choosing a
lever; no semantic assumption about unique DIB records or approximate float
math was adopted. Spelunky fold/return and private-arena ownership were untouched.

At04:44:09.231Z the new continuation's native supervisor41889/start113586385
received incoming SIGTERM from an unknown sender,24.57seconds into its1800-second
scope. Its disk guard did not trigger (minimum3081428992 bytes). This is an
observed cancellation, not an inferred rendering hang or emulator regression.
The child ended SIGTERM, supervisor cleanup reports leaked=false, and all tracked
native PIDs were subsequently absent. The cancelled scope has no normal Worker
retirement or output-EOF acknowledgements. It ended after Enter at6320, before
New Game/Karnak gameplay was confirmed. This scope is closed: no unchanged retry,
stale endpoint, or deadline extension. The earlier normal menu scope is distinct.

No production optimization, reusable gameplay recipe, source-isolated gameplay
control/variant/null proof, quiet-box PMU repetitions, or V8/SpiderMonkey native
optimization captures were completed. No Boat box was created (id/state/expiry/
watchdog/stop receipt all null). No full build is claimed: only the named canonical
compiler stage passed, and this publication changes documentation only. The CPU
optimization assignment remains unfulfilled; no gain or equivalence claim.
Evidence: scratch/runs/serious-sam-cpu-20261215T6408/ (result.json sealed last).


## 2026-12-15 software GL duplicate lookup candidate (6440; WIP)

Implemented, but **not committed or performance-qualified**: the exact
`gl_sw_lod_texel` miss path selects the existing border or prepared Direct3D
sampler after its first ordered 2D-border-record search. It no longer calls
`gl_sw_sample_prepared`, which would repeat that same search. The hit path is
unchanged. No persistent cache, surface lifetime assumption across calls, guest
store, sampler policy or uop registration changed. LOD callers supply resolved
address modes (1, 3 or GL_CLAMP), so the general dispatcher's 1D/LOD sentinel
branches are unreachable here. Between the search and sampling, the original
metadata/palette getters perform synchronous reads on the admitted live texture
and palette wrappers; they neither yield nor invoke guest texture mutation. The
same getters remain in the same argument order, with their original access
faults. This is emulator compatibility/performance work; original-game input
and memory inspection serve only that purpose.

The tested source-isolated base is b9cd668abf7267faa84aa454c7ae05ebe5725dcd,
plus only the owned GL edit for V. This is not a later private-arena or Spelunky
candidate. The maintained structural qualifier admits the named C/V modules as
`named-code-only`: only function8321 changes, with identical local declarations
and every non-code section. The earlier helper-extraction prototype is separate
superseded evidence. The final direct-call implementation passed the locked
full tools/build.sh under Node24.18.1, WAT checks and caller checks.

New uncommitted tests are test/test-gl-known-border-lookup-6440.js and
its test/helpers/gl-6440-fixture.cjs instrumentation helper. The helper adds only
test exports and per-instance counters to the actual compiled sampler. Original
code is RED at the repeat-lookup assertion; V performs one search per sampled
LOD texel. The independent literal pixel cases exercise mip filters, wraps,
palette alpha and invalid backing access traps. The test samples22528 LOD
texels; old code with the explicit measurement-only allowance and V end with
identical full536870912-byte memory and all5148 original mutable globals.
Existing software-mipmap, rank-one6228, nonmip6240 and line6268 fixtures pass
both arms, with matching complete memory/main-instance mutable-global digests.
Their literal oracles also cover 1D/2D, two texture units and image borders.
These synthetic fixture comparisons do not supply original-game, all-instance
host/audio/scheduler qualification.

Native captures use V8 15.7.57 TurboFan and SpiderMonkey C158.0 Ion on Linux
x86-64. The LOD texel body grows2112→3904 bytes in V8 and445→677 in SM; SM's
stack allocation changes0x90→0x80. The old SM body calls the generic prepared
sampler; V directly chooses the existing border/prepared sampler after its
single record search. Larger inlined V8 code is not proof of a CPU improvement.
No ARM64/M1 capture or GPU performance claim is made. CLI software OpenGL does
CPU rasterization; a GPU-stream presentation bridge is not a hardware GL
executor. The old6408 menu profile is not representative gameplay evidence,
and registered uop:false remains the conservative original setting.

Before any game, detached/owned-keeper controls proved a healthy32-second child
and real Worker join, intended SIGTERM cancellation with its handler intact,
and parent-exit pdeathsig cleanup. The parent-exit control proves process absence,
not normal EOF/retirement. The native phase wrapper separately preserves child
exit7 and SIGTERM143 instead of reporting success. All scopes retain fixed
bounds and actual stdout/stderr EOF and close observations.

A different ordinary producer loaded the healthy6317 menu snapshot under its
original876d4259 source/module. Enter selected New Game/Normal; it reached world
texture/model loading and saved a quiet loading7582 snapshot. It then closed
normally with native0, actual both EOFs and four Worker exit/terminate joins.
That loading snapshot is not gameplay and has not passed maintained restore
verification. A loading CPU sample was idle and is explicitly unusable.

A separate b9cd named-module boot reached Information1000. My attempt to close
it for a peer build used the wrong envelope, cmd:snapshot-save, producing the
known unknown-input error. That scope was closed. An offline control using the
actual pinned CLI parser, snapshot dispatcher and command queue then proved the
old envelope RED and action:snapshot-save ACK. The coordinator explicitly
admitted one repaired ordinary producer; no old endpoint was contacted. It
reached the intro at6002 and acknowledged Enter down/up through6004. The next
300-batch step exceeded its fixed120-second ACK deadline at05:21:49 UTC.
Completion is UNKNOWN. Controller/native parent exit1, actual child close0,
both EOFs and its two Worker exit/terminate joins establish cleanup, not the
missing step result or gameplay. No deadline was extended and that scope is
closed without another attempt. The earlier6408 unexplained SIGTERM remains a
separate cancellation with no sender explanation inferred here.

Consequently no representative gameplay profile, verified gameplay snapshot,
reusable gameplay perf-suite entry, original C/V/N full guest/audio/scheduler
proof, complete gameplay WARP or quiet interleaved instructions A/B was earned.
No gain is claimed and the production change plus tests remain shared-tree WIP;
this publication records the result only. No Boat box was created: box id,
state, expiry, watchdog and stop receipt are null. Spelunky6412, arena6420,
frozen6360 and other owners' work were preserved.

Evidence and recovery: scratch/runs/serious-sam-gl-cpu-20261215T6440/ contains
source-view configs/audits, exact owned patches, compiler facts/modules,
code-only-compatible.json, test-final-results.json, native2-captures.json,
native-analysis.json, synthetic lifecycle/schema controls and closed producer
receipts. result.json is sealed last. The candidate must earn actual gameplay
and the required quiet comparison before it can be landed as an optimization.

## 2026-12-15 — CPU6472: Karnak gameplay, exact 19.90% instruction reduction

The released6440 change earns a gameplay win: `gl_sw_lod_texel` bypasses the
second ordered border-record search after its first search has already missed.
It chooses the existing border or prepared sampler directly, with no persistent
cache, new guest writes, changed locals, or altered surface/palette read order.
This implements original guest OpenGL sampling inside the emulator. It does not
patch the game or capture host input. The implementation and literal regression
fixture are now qualified for publication; the preceding6440 findings-only
entry remains the history of that earlier, unsuccessful scope.

The first operation was a strict normal pull under the git-sync lock. This
experiment rebuilt source `32ed1be866094fb01fbbe4bbf39e439c50cb0b62`, which
already includes the private arena/NC087 work, rather than relabelling the old
b9cd module. C/V differ only in function8324; all non-code sections and that
function's locals are identical. The named source modules are
`05767db09f4bdd1c9cfcc4e82e36f928c854ff11a5cf3d00a8079774f991111d` (C) and
`5e227a8e29488589c8f4df25846b491a1d77020c474235dc9c483b47575b3998` (V).
Their replay wrappers add the same state exports and one wrapper-depth global;
those exact measured modules are
`c1f37c693020efa0494003b2bf0e075af5f3d7200644f9f2f2e0972436c2dc94` (C),
`36661a6f1e579404fb470f8085deb0908bb4c31abd34b659ad72c2f53a51a45c` (V), and
`fcaa2a87fd798a9be8ea08fc4a8fe8469420a90752151201b35c29088539008d` (N,
one entry NOP). Subsequent fleet commits are integration-build inputs, not the
source identity of these measured modules.

The changed controlled ordinary producer retained the original renderer, audio,
cooperative threading, `uop:false`, and modern registered controls in private VFS.
Small STEP1..5 commands acknowledged normally. Normal/new-game loading reached
NETRICSA at18884 after a long, progressing entity-reference cleanup loop in
`Engine!CWorld::UntargetEntity`; it was not a stalled single batch. Exit earned
an actual Karnak room with revolver and health100. Balanced ArrowLeft input
visibly changed the view. Named screenshots29/31/32/33 retain the briefing,
room and input evidence; the W probe alone does not establish walking.
`karnak-left.wasnap` is a quiet, completed19251 gameplay checkpoint.

A native-main CPU profile (Linux TID362068, 10.105 seconds,37881 samples) assigns
16.77% to `gl_sw_lod_sample`,12.66% to `gl_sw_sample_prepared`, and10.89% to
`gl_2d_border_record`:40.32% together. Wasm is91.48% of this host-main sample;
that is not a measurement of guest main-thread share. Guest helper costs are
now visible, and the sample does not cover every host thread. Guest Win32 TIDs
are1 (main) and2 (winmm cooperative timer, handle0xe1000/internal slot1).
Node Worker IDs1/2 (desktop) and3/4 (named-event authority) are not guest TIDs or
Linux TIDs; all joined at closure. The early native-TID census predates their
creation and is not a complete later process census.

This is software GL CPU rasterization with an active GPU-stream presentation
bridge. At the representative endpoint the bridge reports gpu-frames3,
sw-frames19430, draws0/tris0, rt-uploads19431, and decline16:19430
(`depth-not-in-sync`). Upload/presentation does not mean hardware GL drawing.
A hardware stream route would require correct depth ownership and supported
execution; switching renderer, audio or threading would invalidate this A/B.
The profile and counters identify the actual CPU raster lever without inferring
guest CPU share from the Wasm percentage.

Maintained snapshot verification restores19251 and advances two batches: all
512MiB,5148 mutable globals per instance,21 HOST sections, audio/scheduler and
PNG agree. Ordinary source-isolated C/V/N host runs of125 and450 batches also
agree in full guest state, API/crossing work and PNG. Every non-META chunk of
the450-batch ordinary endpoints matches the original recorded endpoint,
including all HOST payloads. Complete-END WARP19251..19701 records451 marks,
8908 run calls,490232 exports,122034 imports, two instances, and full hash
`[3283423788,1889638967]`. Strict C/V/N replay preserves original calls,
results, marks and full END hash, with no settings, loose comparison or flush.
Full512MiB and all5149 wrapper globals at start/end-mark/actual END agree;
actual END also matches the original snapshot's complete guest state. Full-scan
and audited ranged-scan two-batch captures agree exactly. Ranges cover retained
surfaces, palettes, stacks, clock, metadata, native mapped targets and GL stream
storage; allocations extend them. There is no pure/light override.

The reusable, validated entry is
`scratch/runs/serious-sam-cpu-20261215T6472/suite/serious_sam_demo/recipe.json`
(`node tools/perf-suite.js validate --suite=.../suite`). Its450-batch window
contains128 completed presentations and16930821 authentic branch-clock guest
milliseconds (84654105 retired blocks). The large virtual duration follows the
original5000-blocks/second clock; the legacy frozen tick global is not used as
the denominator. Original authenticated gzip segments remain compressed. The
qualifier now reads them through the maintained bounded gzip reader and checks
every segment pin and transport hash. A discoverable authored `.js` test proves
raw/gzip audit and full-state observation equivalence and rejects missing,
drifted, corrupt and truncated input. No correctness gate is weakened.

Quiet x86-64 AMD EPYC4-core measurements use actual perf6.8 `instructions:u`,
Node24.22.1/V8 13.6.233.17-node.58 `--predictable`, three interleaved groups
C/V/N, V/N/C, N/C/V, real five-byte FIFO ACKs and100% enabled/running time.
Each arm retains complete original replay work and exact state. Median C is
756299984697 instructions, V605789492586, N756303468802: **19.900898% fewer
instructions**, with null+0.000461%. C/V/N full ranges are0.001122%,0.002340%,
0.002394%. The counted interval excludes full-state hashing. This is a replay
instruction result for this gameplay window, not FPS, browser frame pacing,
or an ops-box CPU-time claim. Raw negative and exploratory arms remain retained.

Failure history is part of the evidence. The ordinary producer's final diagnostic
incorrectly referenced unavailable `require` in its control VM; it closed with
actual guest0, parent1, both EOFs and Worker joins. Its oversized5000 aggregate
remains incomplete even though constituent commands progressed. Actual queue/VM
RED/GREEN controls reject that aggregate and use a pure supported evaluation;
no old endpoint is reused. An old capture observer kept a Worker alive after
END; real Worker RED/GREEN controls preceded the changed, normally closing
capture. An overlarge451-mark full-memory observer hit its fixed deadline;
its completed C and incomplete V are retained, and the changed boundary observer
hashes complete memory at the actual boundaries while preserving all451 original
marks and FULL replay. An i64 snapshot-codec mismatch was separately corrected
with a changed-value negative control. No deadline or cancellation was ignored.

The maintained standalone correctness consumer additionally passes16110 full
entry/exit state observations across the original two-batch gameplay capture.
It compares the entire512MiB and both instances'5149 mutable globals at every
import/export crossing. Both supervised observations exit0 with both EOFs;
the result revalidates through `verify-correctness`. This is a correctness
capture, separate from the450-batch PMU window, not a shortened performance unit.

The first quiet box's collector tried to read a FIFO after its three guest arms
had closed. It is not accepted as a completed nine-sample experiment. After
regular-file-only collector RED/GREEN controls, a new immutable nine-sample
scope produced the medians above. Unique evidence from the first box was
recovered and SHA-verified before archive. The nine-sample box's subsequent
auxiliary native collector incorrectly required TurboFan: the actual measured
Node `--predictable` tier was Liftoff. Its actual control0 capture and failed
assertion remain retained. A parsed-jitdump RED/GREEN control preceded a fresh,
native-only scope on the same Node/V8 version and exact C/V snapshot modules.
Both real450-batch native replays exit0, FULL/exact, with both EOFs. Liftoff code
is640→1024 bytes and stack reservation0x58→0x68. Static call sites increase11→17
because both prepared branches are explicit; this is not a dynamic call count.
The duplicate scan disappears from the miss call path despite the larger body.
Separate fresh-source V8 TurboFan shell and SpiderMonkey Ion captures are
retained with their own engine versions, module pins and tiers. They must not
be represented as the measured Node Liftoff code.

No guest binaries or repository copy were sent to any box. All three have
fixed6900-second TTLs and independent finite watchdogs. Unique evidence was
backcopied and SHA-verified before each normal archive:

| Box | Scope | Expiry (UTC) | Verified stop receipt |
|---|---|---|---|
| bx_as5prqqf | failed collector, three exploratory arms | 08:45:27.786 | stop_5ed7ca0780ceca60 |
| bx_vthkasaf | nine accepted PMU arms; later wrong-tier assertion | 08:56:00.985 | stop_85eadd2a777344ea |
| bx_axchacqs | changed native-only C/V capture, actual Liftoff | 09:05:53.538 | stop_d7a36a07f3400a59 |

The sealed result records actual create/archive times, CPU/core/engine/module
identities and watchdog/Worker/process closure receipts. Archived is the normal
clean end state; no box remains running.

Before landing, integration source `e27f3eee9f7d45230857f04cd50d0a16d25b89ea`
(plus the same single owned hunk; subsequent54f is documentation only) passes
the required Node24 `flock /tmp/wine-build.lock bash tools/build.sh`,55 build
processes,22528 literal sampler texels, authenticated gzip test,18 qualifier
tests, caller check and both new `.js` tests' unit-tier discovery. Its matching
C/V512MiB/all5150 base-global fixture digests agree. The current canonical
control is `ecde2c0c6c37e44ebe21d73ad73f9264d1b3be0b589a0eab2cc268b4cc651e9d`;
the actual full-build candidate is
`9d99865ca81eb46b479376fa4574a8f45c790b961d1ae1cb72a0c9f2b63546fc`.
Only function8330 changes, with locals and every non-code section unchanged.
Matching exact-module native captures use V8 15.7.57 TurboFan (2112→3904 bytes)
and SpiderMonkey158 Ion (445→677 bytes). Stack reservations grow in V8 and shrink
in Ion; neither static size nor spill changes alone establish a gain. The
measured Node Liftoff and32ed gameplay result remain separately identified.
No ARM64 or second gameplay measurement of the later integration module is
claimed. The native images have verified lossless gzip recovery manifests.

An initial integration attempt passed the full build, border and gzip fixtures
but failed one of18 qualifier tests: the source-view harness intercepted Git
inside the authored test's temporary repository and supplied the wrong frozen
host inventory. The strict gate correctly refused. The corrected view delegates
only external-working-directory Git queries to real Git, preserving every
emulator source pin and state/counter rule. A separate fresh complete integration
scope passes all18 unchanged tests, native captures and actual both-EOF/exit0
closure. The failed scope and real RED/GREEN logs remain retained.

Evidence/recovery lives only in ignored
`scratch/runs/serious-sam-cpu-20261215T6472/`: source pins and owned patches,
original supported input/control receipts, named screenshots/profile,
`karnak-left.wasnap`, snapshot verdict, full host-arm proofs, complete WARP and
recipe, fixture state digests, native captures, raw perf records, nine-sample
proof/median analysis, failures and process/Worker/EOF/box cleanup receipts.
Modules and compressed inputs are unique retained artifacts or hardlinks;
duplicate snapshots were removed only after complete chunk comparisons, with
recovery manifests. Git contains source/tests and this note, not run artifacts.

### 2026-12-15 CPU6520: current-source gameplay profile and exact traversal

This follow-up starts with a normal pull at `e164dbb35`; the later
`e7e38c6aa` update only registers the predecessor's recipe. Predecessor6472's
19.900898% result remains specific to its measured32ed modules. Its later e27
integration, three archived boxes, unknown/failed producer scopes, sampler and
observer limitations, corrected external-fixture Git delegation, and absence of
ARM64/browser-FPS evidence remain as recorded above. GL6460's ordinary f32
transform and single-producer locking negatives are retained; D3D6456's
unannounced-DataView mutation negative and uncommitted generation/upload changes
are excluded from this control and patch.

The original6472 snapshot rejects the current module at its normal SHA guard,
before memory or instance restoration. No metadata or globals were migrated.
After rehashing the actual old recovery inputs and174 local media identities,
a fresh finite ordinary producer follows the18 acknowledged balanced controls
to Normal/Karnak. The resulting19251 snapshot passes the maintained full512MiB,
all5150 mutable globals in both instances, all21 host parts, continuation and
roundtrip verification. Its continued19251..19701 route again performs128
presentations,84654105 blocks and8908 run calls. The named endpoint screenshot
still shows the Karnak room, health100 and revolver.

A full449-batch native wall-sampler diagnostic on the shared ops box attributes
73.1369% exclusive samples to software raster/sampler/shader work,12.0026% to
the threaded interpreter,8.4515% to x87/MMX and1.0592% to guard/TLB mapping.
The two guest thread instances execute40837610 and43816495 blocks. Their host
inclusive timings include synchronous imports and are not native thread CPU
utilization or quiet performance measurements. Uop execution stays disabled by
the original app configuration. Warmed leaf shares are39.7040% textured-span,
11.4179% shader log2, and0.001312% border-record. The earlier50-batch lead's
12.9506% border-record share therefore does not predict the full-window gain;
tier mix/inlining remains a limit requiring actual measured-engine evidence.
The retained executor is a software NativeDevice: geometry draws are zero,
while uploads/presentation remain active. The CPU-depth-ahead gate in
`glg_enter` returns before enabling a GPU frame; stat32 (reason16) is a
once-per-frame synchronization wait, distinct from an ordinary decline.

The first candidate changes only `gl_2d_border_record`'s record address:
for its closed i=0..23 loop,56+floor(i/12)*360+(i%12)*24 equals
56+i*24+(i>=12?72:0), including modulo-i32 base addition. Ordered eager loads,
per-iteration base reads, repeated COM lookup, writes, locking and floating-point
operations are preserved. Thirty-five controls cover all records, duplicate
first-hit order, live DataView/COM retargeting, base reentry, a joined real
concurrent writer, eager out-of-bounds trapping and continued lookup after the
trap. Old code passes their semantic states but executes922 divisions/remainders
and fails the final cost contract; candidate code executes zero and passes.
Complete512MiB, all5150 original mutable globals and access traces agree.
The unit-tier-discovered JS regression, eight caller fixtures,18 qualifier tests,
gzip/discovery/caller checks and the required Node24 flock full build pass.
Initial test-instrumentation import/zero-wrapper mistakes remain raw negatives.

The controls establish semantic equivalence and the cost contract; the
separate quiet measurement below establishes the instruction result. Initial
named-module V8 15.7.57 TurboFan code shrinks1536→1472 bytes and SpiderMonkey158
Ion code288→262 bytes. Matching prepared snapshot modules independently yield
1536→1472 and287→261 bytes, respectively; neither is assumed to be the actual
predictable Node measurement tier. Original ordered loads remain in both.
The separate GHASH-only diagnostic correctly refuses strictCandidate before
instantiation because that mode requires FULL. The replacement keeps strict
FULL unchanged and adds the original GHASH afterward, including x87/status
getters and assertions that those reads preserve every memory byte and mutable
global. Both two-batch full/bounded calibration captures pass C/V/null with
these guards and raw global bit-word endpoint hashes. The fresh450-batch WARP
retains490232 exports,122034 imports,8908 run calls, original
FULL[1057472958,2766553269] and GHASH[369465752,3549314341]. Recording takes292s,
of which242s is observer scanning; this is not a timing result. Full450 C/V/null replay subsequently passes the original FULL, END and GHASH
guards and all5151 prepared-module raw global bit-word hashes. Its strict
replay subprocess succeeds; a following offline recipe packaging step rejects
an extra retiredBlocks schema key. The original invalid metadata and outer
exit1 remain a negative, while a separately validated v2 uses the maintained
schema and keeps84654105 blocks in diagnostic recovery metadata.

Two all-crossing attempts remain failed/UNKNOWN, without accepted END or
candidate comparison: the first weight2+1 overlap hit the unchanged2500MiB
RAM guard (2482.97MiB); the fresh exclusive ALL3 pass held RAM above3048MiB
but later hit the unchanged1610612736-byte disk guard. Both native scopes
closed with both pipe EOFs, no leaks, and all recorded processes absent.
Their output directories and raw receipts remain immutable negatives. The
later fresh proof uses recovered headroom and its own output directory; neither
failure authorizes reusing an endpoint, extending a scope, or relaxing guards.


Current-host integration at09b71d873 also completes C/V/null on all450
batches: every one of24 non-META snapshot chunks (all512MiB memory,
all5150 mutable globals per instance, FP state and every host/backing chunk),
PNG bytes, GPS counters and per-TID work agree with the original capture.
The bounded native census retains122276 host entries and490277 export
entries in each arm. These definitions differ from WARP: cooperative host
forwarding contributes121 nested wait_single and121 set_event entries;
recorder boundary observations read seven presentation getters four times
each, while native verification reads one policy count and49 policies.
Service-clock synchronization differs by23 svc_flush entries; individual
call-stack provenance for those extra flushes was not instrumented. No
recorded call is removed or filtered, and all per-function native counts agree
across arms. The initial raw-total comparison failed after native C completed;
that completed immutable control is reused offline, never via an old endpoint.
An offline wrapper then failed before starting V/N because of an undeclared
variable; fresh V/N scopes complete with real Worker exits/joins and both EOFs.

Explicit sampled runInstance ancestors map to the actual two guest TIDs over
all8908 calls, without fitting clock offsets. Thread1 accounts for83.56% of
the profile and spends most samples in rasterization; thread2 accounts for
15.05%, including44.54% x87/MMX and37.44% threaded interpretation.
Unattributed samples remain visible. These are exclusive synchronous stack
samples in one native Node thread, not OS per-thread accounting. Native host
JS leaf work is about2.51% in the earlier full profile; software canvas present
and upload are included, without claiming browser GL/driver/GPU timing.

A finite actual cancellation control proves the quiet-box watchdog survives
as a sibling of the supervised keeper, then both children are actually joined.
The final custodian actually joins the keeper and watchdog with both EOFs,
exit0 and all recorded local process identities absent.

The fresh exclusive all-crossing proof passes on the full two-batch calibration:
16110 call/return/throw observations per arm compare all512MiB and all5151
prepared globals in both instances at every boundary. This is a two-batch
boundary proof, separate from the complete450-batch strict/native endpoint
proofs. An additional C/V/null boundary observer compares all99 floating globals
per instance as raw IEEE words at all16110 boundaries and fails closed on NaN;
all three arms contain zero NaNs and have the same raw-word digest. There are
no guest-state masks, reset counters, filtered recorded crossings or weakened
END/FULL/GHASH guards. The complete native endpoint PNG MD5 is
`75f8f9a83fd36d10139bcedd4834cff1` in all three arms.

The final current-head integration pins `e97bd16b4`: required Node24/flock full
build, all nine focused/caller fixtures, gzip,18 qualifier tests, test-tier
discovery and caller checks pass. Its raw candidate module is byte-identical
to the earlier tested candidate `e051e3bb66dfbfab1faf063e4780f1932c52e7274b7d15ec092811f3fa2bb5fd`.
All162 compiler inputs of the intervening source heads were checked; later
main updates through `8d1d0dc9d` are documentation only. Frozen source reads
exclude every foreign uncommitted source hunk and delegate external-fixture
Git commands to real Git. The new regression is discovered in the unit tier.

Quiet-box instruction measurements accept the exact traversal change under
the gate written before box allocation. Nine interleaved C/V/N repeats use
orders C,V,N / V,N,C / N,C,V. Medians are control605772886418,
variant585204766308 and null605792690344 instructions:u: a **3.395351719%**
reduction, with null displacement+0.003269200%. Variant is below both other
arms in each round; the largest within-arm range is0.011938830%. Each actual
perf sample identifies its native target PID/start, keeps the original fixed
enabled interval, receives the real five-byte ACK, and has equal positive
enabled/running times. All nine retain full450-batch work and the original
state/count/END/FULL/GHASH guards. Raw samples, enabled/running times and PID
receipts are retained; this gate is not a statistical confidence interval.

The measured engine is Node24.22.1 / V8 13.6.233.17-node.58 on a four-core
x64 AMD EPYC box. Its exact prepared module SHAs are control
`40038e05f46602a193f166d5d1ea79dd8393b09b064f1046a4bb5a2172322d17`,
variant `7a3f44d0bcafecc8c467807f0319cf66650911fad5d30e7508116918405e7e01`,
and null `4939dd88518279bb808acbc31dbcc47dae63238742268a7324c459d31d77b211`.
The measured source is the e164 control plus the sole owned traversal hunk,
not an assumed later-main module. The predecessor's19.900898% is neither
relabelled nor added to this result. No throughput, ARM64 or browser-FPS
claim follows from retired instructions.

Separate unmeasured captures on that same Node engine observe both Liftoff
and TurboFan for function8387. Liftoff stays512 bytes; TurboFan grows768→832
bytes while replacing the divide/remainder magic multiply/360-byte stride
with multiply24, compare12 and select72. The captured source/module/native
code identities and disassemblies are pinned. The jsvu V8/SpiderMonkey
optimized results above belong to different engines. Selected actual-Node
native code bytes and disassemblies were SHA-backcopied; the original bulk
jitdump was removed after target extraction, so whole-jitdump reanalysis
requires its recorded finite recovery command.

A separate matching predictable-Node control profile covers the same original
450 marks and samples73.3901% software raster/sampler/shader,10.9143% threaded,
9.2239% x87/MMX,0.5896% guard/TLB and0.0020% uop. Its top exclusive leaves are
textured span41.5650%, log2 10.0003% and th_fpu_mem_ro6.1991%; border-record
is0.011934%, which does not establish an inlined contribution. This replay
profile's0.8133% native host/replayer includes recorded-import delivery and
transport, not live NativeDevice/browser GL timing. An initial classifier
omitted viewport/d3dim prefixes; its incorrect grouped report is retained,
and v2 recomputes these groups from the same immutable profile. The earlier
per-TID classifier correction is likewise retained.

The ranked remaining leads are: (1) exact work elimination in textured span /
LOD log2, including a conservative rho<=0.5 magnification guard whose positive
coefficient f32 bound was checked offline, but whose actual frequency and
caller/fault controls have not been qualified; (2) x87 memory operations and
threaded dispatch, especially guest thread2; (3) smaller guard/TLB costs.
Sampler/texture-stage arithmetic remains above host presentation in these
profiles. These are hypotheses, not additional implemented changes or a
claim of a globally optimal lever. Ordinary f32 transform offload, relaxed
single-producer locking and D3D6456 generation/partial-upload changes remain
excluded. Software fallback, pixel/clip/depth/FP behavior and renderer defaults
are preserved.

The owned box `bx_wkmsvr2q` (`wine-bench-sam-6520-202612151009`) was created
2026-12-15T10:09:31.877Z with fixed expiry12:04:31.877Z. All unique selected
evidence was SHA-verified locally before stop `stop_4ad3a7a32bb534ec` completed;
state archived was verified at10:23:01.571Z. Actual perf6.8.12 uses the approved
sudo path without any policy change. No repository or game media was copied.
The watchdog's deadline and actual sibling custody/joins are retained.

Raw negatives also include the strict GHASH-only refusal, initial route-count
and Node20-zstd offline errors, an oversized Git-read buffer refusal, the
post-replay recipe-schema failure, initial native fingerprint refusal, a
posthoc native/WARP count-definition mismatch, and offline wrapper failures.
Each runtime scope closed with both EOFs and no tracked leak; none was resumed
through an old endpoint. A local atomic lease-write experiment made after
quiet launch was never selected by the running processes, was reverted to
the prelaunch bytes, and remains explicitly identified as unselected.
The recipe is a maintained-schema recovery/discovery entry; generic compressed
engine-process perf-suite integration is not claimed.

Evidence and raw failures remain only in ignored
`scratch/runs/serious-sam-cpu-20261215T6520/`. Closed duplicate snapshot payloads
were removed only after complete chunk comparisons; byte-identical WARP segments
are hardlinked. Full native images retain verified lossless gzip recovery.

## 2026-12-15 — SeriousSamCPU6616 exact magnification LOD guard

This continuation starts at published `6fe245335`, after the ordered
border-record traversal. Original game binary, memory and input analysis is
emulator compatibility/performance work inside the guest. The selected
function is `$gl_sw_lod_sample`; software sampling still computes its original
rho, then used to run the SIMD shader log2 polynomial unconditionally before
asking whether LOD exceeded the MAG threshold. Prior traversal work did not
remove that polynomial cost. A new complete450-mark predictable Node24.18.1
profile of the current traversal control still places textured span and
shader log2 among the largest exclusive leaves. This shared-host diagnostic
is not an instruction or throughput measurement.

The change skips only the pure polynomial when both ordered comparisons
`rho>=0` and `rho<=0.5` hold. The caller only reads LOD at strict `>0` or
`>0.5`, and inside that branch. For normal0<rho<0.5 the original exponent is
at most-2; subnormal normalization keeps its corrected exponent at most-127.
The normalized mantissa bounds rounded z to[0,0.5] and z² to[0,0.25]. Bounding
all nine positive Horner coefficients by1 with every individual f32 round
bounds the fractional term by1.9235860109329224. Even adding exponent-2 gives
at most-0.07641398906707764. At rho0.5 original log2 is-1; both signed zeros
yield-infinity. Replacing this dead comparison operand by0 therefore preserves
all subsequent decisions. Negative nonzero, NaN and infinite rho execute the
original log2. The helper has no loads, stores, mutable-global accesses,
imports or guest FP-status changes. Original texture/descriptor loads, quotient
and line/triangle gradient arithmetic remain before the predicate. No state is
cached across a call or reentry; live texture, wrap, border, palette, mip and
filter reads remain at their original sites.

The new discovered unit regression instruments compiled production functions.
It checks265 sampler cases, all8,388,607 subnormal mantissas and all8,388,607
normal mantissas at exponent-2, signed zero, normal/minification thresholds,
NaN payloads, infinities, negative forced rho and the original eager slot-load
fault. The largest sampled normal log2 is-1.000000238418579. Original and
candidate sampler decision records agree. The cost assertion fails on the
original compiled sampler and passes on the candidate: rho0.25 eliminates one
polynomial call. Nine existing GL caller fixtures pass C/V with complete
recorded memory/global/FP/work comparison, including real shared mutation,
reentry and eager border faults. The required Node24 flock build, caller and
discovery checks pass. A fresh required Node24 build and RED/GREEN/caller/
discovery repeat also pass at e65973595 after the unrelated CLI help fix; all
162 compiler input hashes still match measured6fe. The newer tools source is
kept separate from the pinned quiet measurement identity.

The original6520 WARP remains an e164 capture, never relabelled as current.
All34 recovery entries were rehashed. All162 compiler input hashes of the
published6520 traversal candidate exactly equal6fe main. This establishes the
current control module's source identity. The original source-bound checkpoint
and module guard are unchanged; declared code-only crossbuild execution
retains every non-code section and local layout. Only function8331 changes
between this task's C/V. Full450 strict C/V/null replay passes the original
FULL/END/GHASH,84,654,105 blocks,8,908 run calls and identical all512MiB/all5151
prepared-global raw-word endpoints. Native C/V/null gameplay also passes the
original24 non-META snapshot chunks, raw global save words, per-TID work,
GPS/API/crossing counts and PNG MD5`75f8f9a83fd36d10139bcedd4834cff1`.
Raw IEEE words for all99 floating globals per instance agree at all16,110
call/return/throw observations of the two-batch calibration, with zero NaNs.
The fresh two-batch full-memory observer also agrees at all16,110 crossings:
complete512MiB and all globals per instance, SHA256
`6f0dbb2f3be5a8f9a537d01bfe79b31ecbcacb4d6cf335a83b5be9bb623e41d7`.
Its baseline remains the original e164 capture; its candidate includes published
traversal plus this guard. This is separate from fresh current C/V/null
full450 endpoints and raw-FP crossing proof. No source or checkpoint guard is
rewritten. Fresh quiet-box measurements below determine the performance claim.

Separate x64 shell captures pin V8 15.7.57 TurboFan and SpiderMonkey158 Ion.
Function8331 grows7808→8320 and1382→1423 native bytes respectively. V8's stack
reservation grows240→248 bytes; SpiderMonkey keeps64. Ion shows two ordered
comparisons, AND and a conditional call to original function10235 after the
original rho call8328. These shell captures are separate from the actual
predictable Node measurement engine/tier. All native bytes and commands are
retained with verified gzip recovery.

Evidence is only in ignored `scratch/runs/serious-sam-cpu-20261215T6616/`.
GL6460 transforms/single-producer locking, foreign D3D6456 generation/partial
upload WIP, generic Spelunky uops, renderer defaults and deployment are outside
this owned change. No ARM64 or browser-FPS claim follows.

Fresh quiet fixed-work instructions:u on owned x64 AMD EPYC4-core box
`bx_4h34u6sw`, Node24.22.1 / V8 13.6.233.17-node.58, uses the original
branch-clock marks19251..19701 and complete450 workload. All nine qualified
samples are retained, ordered C/V/N, V/N/C, N/C/V. Each proves the actual
Node target PID/start identity, real five-byte enable/disable ACK, positive
identical enabled/running durations, all memory/global endpoints and original
END/FULL/GHASH. No sample is dropped or corrected.

| Arm | Median instructions:u (three repeats) |
| --- | ---: |
| Current traversal control | 585,212,494,299 |
| Magnification guard | 584,033,283,618 |
| Entry-NOP null | 585,203,295,520 |

Reduction is **0.201501282%**, versus null delta **-0.001571870%**. The largest
within-arm range is0.007432426%; the variant beats both C and N in every
interleaved round. These satisfy the rule recorded before box allocation.
This is a modest net full-route instruction saving; it does not eliminate
the entire shader/log2 profile category. Fallback comparisons and larger
native code remain costs, and no universal minification-workload improvement
is claimed. Earlier6520/6472 gains remain separate source/module results.

The authority for ranking is the fresh unmeasured profile from this same
predictable Node24.22.1 engine and complete450 mark window: textured span
38.7954%, stage combine7.7965%, shader log2 7.2026%, x87 memory-read helper
5.7686%, bilerp3.6121% and border sampler3.5381% exclusive samples. These
sample weights differ from the shared-host diagnostic and are not invocation
counts, removable instruction fractions or speedup predictions.

Actual matching Node target captures contain Liftoff1792→1856 bytes and
TurboFan5056→5248 bytes. TurboFan retains its176-byte stack reservation.
After original gradient/sqrt work, two ordered comparisons and TEST at
0x5d9..0x5fa skip the inlined original log2 region0x600..0x809. This directly
shows why the bounded path removes polynomial work despite larger code.
Both tiers are captured in separate matching-engine fixed-work runs; this is
not per-instruction tier attribution inside the PMU run. The separate jsvu
V8/SpiderMonkey sizes above remain separate engine evidence.

All unique quiet evidence was SHA-backcopied before stop. The independent
watchdog, keeper and allocation helper actually joined with both EOFs; all
remote target processes are proved absent. Box bx_4h34u6sw was verified
ARCHIVED at11:25:58.417UTC, stop receipt`stop_f12324c2e0ce2e26`, fixed
TTL6900s/expiry13:01:32.917UTC. The create response and later canonical box
receipt differ by437ms in creation time; both raw responses are retained.
The local audit closes29 native scopes,4692 recorded PIDs absent and five
Worker logs with no missing exits or terminate joins.

The expected old-cost RED is retained. An unselected lossless native-XOR
storage experiment saved no space, so all original gzip images were kept.
Publication-controller preparation initially selected the system Node20
execPath; a dispatcher correction before admission made every build and test
actual Node24. No failed/unknown game runtime, stale producer endpoint or
archived benchmark box was reused. Complete raw evidence and limitations are
sealed in this run's result.json after publication and ownership release.


## 2026-12-15 — SeriousSamCPU6660 exact sampler arithmetic and coefficient selection

This continuation starts at published `3200807bd7`, after 6616's magnification
guard. Original binary, memory and input analysis remains Win98 emulator
compatibility/performance work inside the guest. The combined source change
is confined to `$gl_sw_lod_sample`: its minification fallback consumes only
lane0 of `$d3d_shader_vm_log2(splat rho)`. The vector helper and every other
caller remain unchanged. Bilerp and color interpolation were already SIMD;
this experiment does not claim their vectorization.

The first scalar-only candidate passed every semantic qualification but was
not adopted: its median instruction reduction was1.007894126%, below its
1.189225961% variant range. Null displacement was+0.000336574%. All nine
samples remain in the root quiet evidence, including the unusually low third
variant. Its cause is unresolved; separate tier captures do not establish
per-PMU tier attribution. Box bx_zspqmtbw was archived at 12:17:03.417Z
(stop_0f4926d9ccf4ea06; expiry 14:03:17.642Z).

The combined candidate adds lazy unit coefficient construction. The original
three v128 selects construct both units' U/V/Q vectors, then discard one
set. Each becomes a result-v128 if using the same any-nonzero condition.
The 18 coefficients are defined, non-imported, private per-instance f32
globals. Global reads/lane construction cannot trap or touch shared memory;
there is no call/import/dispatch in the expression. Instances of this
module define their own globals, and host reentry cannot intervene. The selected nine
reads stay fresh on every call, in their original relative order; nothing
is cached across calls or spans. No live descriptor/tap access is removed.
The discovered regression checks 320 raw tuples over unit0/1/2/-1/INT_MIN,
including payload NaNs, signed zeros, infinities and subnormals, with changed
globals between calls. A separately injected unselected-operation fault is
a cost witness (old RED/new GREEN), not a claim about a real fault.

The scalar expression preserves the original absolute-input bits, subnormal
normalization, exponent correction, mantissa construction, division, z², all
nine Horner coefficients and each individual f32 multiply/add round. The
SIMD all-ones comparison mask AND23 becomes scalar predicate times23. There
is no reassociation or FMA. Zero, infinity and NaN selects retain their
original ordering and return the original absolute special-input bits.
Only dead locals e/au/av/rho are reused; frac/threshold return to their entry
+0 before existing filter decisions. Local declarations and every non-code
section remain identical. Only function8331 changes.

The replaced helper has no calls, imports, loads, stores or mutable-global
access. The replacement is equally pure and cannot trap. All descriptor/tap
reads and every resource/counter side effect remain at their original sites.
No shared-memory immutability or reentry assumption is made. Conservative
analysis of the textured-span call closure reaches host imports and indirect
dispatch; absence of lexical coefficient writes does not establish safe
cross-call caching. That proposed optimization was not adopted.

The discovered unit test cuts arithmetic from the compiled production sampler
and compares raw result words against its original vector helper. It checks
42,018,483 words: every negative subnormal, all mantissas in normal exponent
fields1/126/127/254, special values and reproducible random exponent/sign
coverage. This is not enumeration of all 2^32 inputs; the opcode mapping
supplies the general equivalence argument. A separate complete sampler
fixture checks 216 decision rows, signed-zero coordinates, NaN payloads,
infinities, filter/mip combinations and the eager metadata-load fault. C/V
states agree. Only the original fails the final cost assertion: minification
must eliminate the vector-helper call. The candidate passes. Nine existing
caller fixtures, shared-writer/reentry/fault controls, caller/discovery checks
and the required Node 24 flock build pass; its module equals the prototype
byte for byte. The inherited6616 magnification regression passes both arms.

All 34 actual recovery inputs were rehashed. All 162 compiler input hashes at
3200807bd equal the published 6616 candidate. The original immutable e164
capture remains source-bound; no checkpoint metadata, fingerprint or restore
guard is changed. Full450 C/V/null replay retains 84,654,105 blocks,8,908
runs,128 presents and original END/FULL/GHASH, complete 512MiB/all 5151-global
raw-word endpoints. Native C/V/null matches all 24 original non-META snapshot
chunks, raw global saves, per-TID work, GPS/API/crossing counts and PNG MD5
`75f8f9a83fd36d10139bcedd4834cff1`. The separate original two-batch calibration checks all 99 raw FP globals
at 16,110 call/return/throw observations, with zero NaNs.

Separate optimized shell captures retain V8 15.7.57 TurboFan and
SpiderMonkey 158 Ion. Function8331 sizes are 8320→9664 bytes (V8) and
1423→1758 bytes (Ion). Larger native code
is retained as a cost, not hidden. Actual predictable measurement-engine
tiers and the matching complete 450 diagnostic profile are separate evidence.

The `uop:false` policy was already present at original registration
`4cbde532690038007e83f7ee6a6238d0df065294`, before 5a5bfa22ac's sparse-index
restoration. The registration says it matched every verified run; it does
not explain the underlying reason for disabling it. No policy
A/B was attempted and no default, generic SEH/PIC/CALL-RET, renderer or
deployment change is included.

Evidence is in ignored `scratch/runs/serious-sam-cpu-20261215T6660/`.
The first offline preparation stopped at an unpinned historical driver; a
fresh static preparation explicitly pinned those inputs. The first recipe
validation used a source-reader view that hides non-Git directories; fresh
read-only physical validation succeeds with one authentic recipe. Its
transport-host-and-native-shell scope and generic integration limits remain.
The shared-host Node 24.18.1 profile has no exclusive log2 leaf, consistent
with inlining; it is not a measurement-engine ranking or a zero-cost claim.
Raw failures remain retained. No closed runtime endpoint or archived box is
reused. D3D6456 frozen generation/partial-upload bytes and peer experiments
remain separate.

The full-memory observer also agrees at all 16,110 original calibration
crossings: complete 512MiB and all 5151 globals per instance, SHA256
`6f0dbb2f3be5a8f9a537d01bfe79b31ecbcacb4d6cf335a83b5be9bb623e41d7`.
Its baseline remains originale164; the candidate includes already published
traversal/MAG plus the combined scalar/selector expressions. This two-batch all-crossing proof
is distinct from complete 450 endpoints/native and raw-FP crossing controls.

The combined candidate was rebuilt and requalified independently, including
all complete 450 and16,110-crossing proofs above. Its quiet fixed-work result
is 1.735978536% fewer instructions:u versus
published 3200807bd, with null displacement+0.001201210%.
The largest within-arm range is0.004794558%.
All nine samples qualify and V is lower than C and N in every interleaved
round. It passes the same strict policy that rejected the scalar-only arm.
These are combined source effects; no additive scalar/selector attribution
is claimed. Original traversal6520 and sampler6472 remain separate sources.

| Arm | Three instructions:u samples | Median | Range % |
| --- | --- | --- | --- |
| control | 584029015024, 584025194920, 584028273979 | 584028273979 | 0.000654096 |
| variant | 573889668499, 573912698961, 573885183489 | 573889668499 | 0.004794558 |
| null | 584035289384, 584046139582, 584028308005 | 584035289384 | 0.003053168 |

The measured environment, engine flags, CPU/core count, exact target PID and
start token, five ACK bytes61636b0a00, enabled/running and actual native tier
captures are pinned in selector/quiet and selector/quiet-analysis.json.
This is an x64 Node 24.22.1 (V8 13.6.233.17-node.58, AMD EPYC,4 cores) predictable-engine fixed-work instruction claim;
no ops-box timing, browser FPS, ARM or universal throughput claim follows.
Actual tier code growth/inlining and complete 450 diagnostic profiles remain
separate from PMU qualification. Selected helper callsites are established
by source and fresh sampler profile; inlined code has no exclusive log2 leaf.

Prepared modules C/V/N are respectively
`9ce2eb90885d43bacb770097f047914dc767bc4dc688751f3825231ff77ffc00`,
`7ff09b769b139d28c9189b3d4d6d43a9c0b936c1a6f980719a1fa7b97dbe4ff1`,
`989103e8c3a0ce23fd28050e4f77a5011d41af37ed8e9886e135da353a29f5a6`.
The raw named combined module is
`1f299f0b8dd01b59f6c31f6e1d2115f58002e678b6792e105515e922aba06f39`.
Only 8331 changes, with identical locals and non-code sections. The later
required Node 24 flock build is pinned to4a5f584a01a298e54764b5781a1da20a0652d679;
all 162 compiler inputs match the measurement source and the resulting
module is byte-identical. Foreign WIP is excluded from runtime/build source readers.
Later phone/Elasto touch and unit-discovery commits remain outside all 162
compiler inputs and the exact Serious Sam app block; their Git blobs are
separately pinned by selector/later-main-source-audit.json. The 4a5 build
does not claim to test those later browser changes.
The current recipe validates one authentic transport/native-shell case;
its targetMetfalse and generic integration limits are retained.

Both fresh owned boxes have finite independent watchdog custody, actual
child joins/EOF, SHA backcopy before verified archive and retained stop
receipts. Combined box details are in selector/quiet/stop-receipt.json:
box bx_rmt3qkhh, verifiedarchived at 2026-12-15T13:03:39.508Z,
stop stop_fe6b1269030cbef3; canonical created 2026-12-15T12:56:08.661Z, TTL 6900s; recorded expiry 2026-12-15T14:51:08.995Z.
No archived box or failed runtime endpoint is reused. Raw static setup
failures and the original scalar-only policy failure remain in the evidence;
post-preparation completion is separately recorded, not silently rewritten.
The first combined FP controller exited1 before Wasm because its generated
root path was too shallow. Its both-EOF/no-leak closure remains. A fresh
fp-crossing-proof-v2.cjs changes only that path and redoes the entire proof;
no failed runtime endpoint existed or was reused.

The matching predictable-engine complete 450 control profile has exclusive
sampled shares 21.089933% in gl_sw_lod_sample,14.758513% in
viewport_draw_textured_span,9.850919% in gl_2d_border_record,7.209900%
in d3dim_texture_sample_keyed and6.405700% in th_fpu_mem_ro. These are
diagnostic samples for this source/engine and include tier/inlining mix;
they are neither invocation counts nor gain ceilings. Actual measured-node
sampler captures retain Liftoff 1856→2368 and TurboFan 5248→8576 bytes.
TurboFan visible vdivps goes1→0, vdivss 9→10 and calls 31→58. The larger
code/call mix is retained. The captures use the same fixed-work environment
but do not attribute individual PMU instructions or the A outlier to a tier.

The old uncompressed6616 launcher lacks detailed childClose metadata. Its
exit0/PID absence and separate native/Worker closures remain distinct
historical proofs; the new6660 keeper/watchdog/allocation children have
actual both-EOF and child-close joins. No stronger historical receipt is
manufactured. Source/tier/failure limits remain in result.json.


## 2026-12-15 — SeriousSamCPU6712 keyed-floor investigation

The exact keyed-floor reuse was investigated and rejected by the unchanged strict instruction policy. No production source change is adopted.

Base c6c8aee8a0a0c2582c0de85ba475e87955518a44. Binary, memory and input
analysis stays inside the emulated Win98 guest for compatibility/performance.
The authentic e164 Karnak6520 source capture, snapshot and every original
crossing, END/FULL/GHASH guard remain unchanged. The 162 current compiler
inputs match the predecessor's published combined sampler candidate, and
all 34 actual recovery inputs were rehashed. Foreign/frozen WIP is excluded
by a Git source reader and has not been edited.

Fresh full 450 control profiling precedes selection. This shared-host diagnostic
uses Node 24.18.1/V8 13.6.233.17-node.50 and actual same-process Liftoff/TurboFan
captures. It does not inherit predecessor 6660's quiet Node 24.22.1 ranking.
The keyed sampler is observed in Liftoff; a separately optimized shell does
not establish its actual full 450 tier. Sampler/span/border/keyed shares include
tier/inlining mix and are not invocation counts or gain ceilings.

The prototype changes only function 9398, d3dim_texture_sample_keyed, reusing
fx/fy for the floor(sx)/floor(sy) values before assigning fractions. Parameters,
local declarations and all non-code sections match. The scaled coordinates
cannot be NaN after the original nonfinite sanitization; signed zero and
infinity floor results are deterministic. Saturating conversion and floor are
pure and total. Each fractional subtraction, original rounding and subsequent
arithmetic is unchanged. The four ordered tap calls, palette/index reads,
addressing, aliases, eager faults, imports, reentry/concurrency and counters
stay in place. No span invariant is cached. Bilerp/color interpolation remain
SIMD, and uop policy, renderer/defaults and generic CPU paths are unchanged.

The focused production fixture covers 20,000 reproducible coordinate/format/key
cases, IEEE edge-word inputs through the JS f32 argument bridge, independent
literal pixels, live backing/palette writes, zero-weight eager second-tap faults and the original mirror zero-divisor
trap. Complete 512 MiB/all 5150 exported global values and pixel hashes
agree C/V. Dynamic Wasm linear floor sites fall 4 to 2 (point remains 2); only old cost fails RED.
This fixture is not exhaustive 32-bit enumeration or a proof that the JS
argument bridge preserves signaling-NaN payloads. The source argument and
separate raw game-state crossing/native proofs supply those exactness guards.
Original shared-writer/reentry/fault caller controls also pass.

Optimized V8 15.7.57 x64 already CSEs duplicate floors: 9398 grows 2432 to 2496
bytes, 617 to 646 static instructions, 15 to 16 calls, stack 0x60 to 0x58.
SpiderMonkey 158 Ion stays 975 bytes/251 instructions/12 calls/stack 0x60.
Both retain 4 static floor sites across point+linear paths. These static facts
are distinct from actual predictable measurement-engine tiers and PMU.

The first profiling wrapper exited 1 after the guest had completed successfully:
an offline analyzer tried requiring JSON .cpuprofile as JavaScript. The guest
exit 0/strict guards and both-EOF/no-leak closure are retained. A corrected,
separate offline analyzer uses those existing bytes; no runtime retry or old
endpoint was used. This failure is not relabelled as a successful wrapper.

The first caller wrapper exited 1 on a copied preload helper path that was one
directory too deep, before that test instantiated Wasm. Its prior two caller
successes, error and both-EOF/no-leak closure are retained. A fresh v2 suite
changes only the helper path and artifact names; every original test and guard
remains. No failed guest or old endpoint is resumed.

The raw Wasm grows 6 bytes: local reuse removes 2 floor opcodes but adds
local get/set traffic (2 more bytecode operations overall). This cost is
retained; lower floor count alone is not a CPU improvement claim.

The separate actual Node 24.22.1 keyed captures show Liftoff 1664→1664
bytes, 445→443 static instructions and 6→4 floor sites (including point).
TurboFan stays 3072 bytes/783 static instructions/4 floor sites/19 calls.
Stack reservations remain 0x98 Liftoff and 0x68 TurboFan. The sampler caller
remains 2368 Liftoff/8576 TurboFan bytes. Thus baseline code removes real
floors, while this optimized engine already CSEs them. The PMU cohort still
fails the unchanged policy; individual PMU instructions are not tier-attributed.


The required Node 24 flock build equals the prototype module byte for byte.
Nine original caller fixtures pass in both arms. Discovery/caller checks
and qualifier/gzip tests also pass. Full450 C/V/N retains 84,654,105 blocks, 8,908 runs and 128
presentations, original END/FULL/GHASH, complete 512 MiB/all 5151-global raw
endpoints. Ordinary native hosting matches all 24 original non-META snapshot
chunks, raw global saves, per-TID work, API/GPS/crossing counts and the original
PNG MD5 75f8f9a83fd36d10139bcedd4834cff1. All 16,110 original calibration
call/return/throw observations match complete memory/globals. The separate
raw-FP proof checks all 99 FP globals at those observations, with zero NaNs.
These two-batch crossing proofs remain distinct from full 450 endpoints.

Prepared C/V/N module hashes are respectively
`7ff09b769b139d28c9189b3d4d6d43a9c0b936c1a6f980719a1fa7b97dbe4ff1`,
`ed18646af48ab58d587bcb2abfcb349a9906f875d92f09a66f2e9d6d8df31e2d`,
`a96c3482eb99039f58b8ad961d1e26cd4be4386f200415dbf47dd059111d66e8`.
The code-only delta changes 9398 only; original capture metadata and module
restore guards have not been relabelled.

| Arm | Three instructions:u samples | Median | Range % |
| --- | --- | --- | --- |
| control | 573881573820, 573890690010, 573878522103 | 573881573820 | 0.002120282 |
| variant | 573899961828, 573889982076, 573933046136 | 573899961828 | 0.007503757 |
| null | 573878937978, 573885385588, 573891047278 | 573885385588 | 0.002110055 |

The nominal variant median is 0.003204147% more instructions than control.
Null displacement is +0.000664208%; the largest within-arm range is
0.007503757%. V is lower than both C and N in none of the three rounds.
This cohort establishes no qualified CPU improvement or reliable slowdown.
Acceptance checks and the policy recorded before allocation are retained in
acceptance.json and acceptance-policy-before-pmu.json. This result is scoped
to pinned c6c8aee8a plus the stated prototype, actual predictable Node 24.22.1,
its recorded V8/CPU/core count and x64 quiet box. No ops-box timing, ARM,
browser-FPS, universal throughput or per-tier PMU attribution is claimed.
Separate actual measured-engine native captures and full 450 diagnostic
profile retain their actual tier/code-growth mix.

Evidence and reusable controllers live in ignored
scratch/runs/serious-sam-cpu-20261215T6712/. All 9 PMU samples retain actual
Node PID/start, real 5-byte FIFO ACK 61636b0a00, equal positive enabled/running,
exact fixed work and every original guard. Both optimized shell native
images are losslessly retained with raw SHA. The fresh box bx_7z47zxr2 is
verified archived after SHA backcopy; create/expiry/stop receipts and finite
independent sibling watchdog actual joins/EOF are in quiet/. Original closed
boxes and failed/UNKNOWN endpoints were never reused. Detailed canonical
creation/expiry/stop timestamps are retained verbatim in result.json.
The perf-suite still validates 1 authentic recipe, targetMet:false, with its
transport/native-shell scope and generic integration limits unchanged.

After rejection, the separate required canonical Node 24 flock build passes
and restores the exact c6 control module (raw SHA256
`d22eef6834fcd21a49bc31a1fe6d0d391cac963cdeea7889bc375c1ff56cff5e`).
The final audit closes 59 native receipts, finds all 4,167 observed PIDs
absent and verifies all eight Worker logs. All 34 original inputs rehash
unchanged. No tracked regression is added for this rejected prototype;
maintained 6660 unit discovery and scratch 6712 RED/GREEN remain distinct.


## 2026-12-15 — SeriousSamCPU6744 exact mip-chain CLZ

The exact mip-chain traversal replacement was investigated and rejected by the unchanged strict instruction policy; no production change is adopted.

This is original-game Win98 emulator compatibility/performance work; binary, memory and input analysis stays inside the emulated guest. Source 8d052e4575ddb254f319ca4b37a5633fc223e0d0 has the same 162 compiler inputs as the published combined sampler control. All 34 authentic Karnak6520 recovery inputs rehash unchanged. The immutable e164 capture, module/restore guards and original crossings remain authoritative. Foreign D3D6644/Spel6652 and frozen WIP are preserved. No floor reuse, scalar-only6660, span invariant caching, renderer/uop/default or generic SEH/PIC/CALL-RET change is included.

Matching-source fresh6712 profiling identifies gl_sw_lod_sample 37.80095% and viewport_draw_textured_span 13.49308%; those sampled shares include tier/inlining mix and are neither invocation counts nor gain ceilings. The actual predictable Node24.22.1 control sampler TurboFan image retains the repeated dimension-halving loop, unrolled four times. These source and native facts select this different integer lever; the prior keyed-floor negative remains rejected.

Only function8331, gl_sw_lod_sample, changes. For unsigned n=w|h, the original loop performs no shifts for n<=1; otherwise its shift count is floor(log2(n))=31-clz(n), and final w=1. The replacement retains that unsigned predicate, adds the same count to last modulo2^32 and sets w=1. Local declarations and every non-code section match. Only pure integer locals change. Every shared dimension/descriptor/palette/tap read, FP operation/IEEE bit behavior, fault/trap, import/reentry/alias/concurrency opportunity and counter remains in its original order. Bilerp/color interpolation remain SIMD.

The first focused harness failed on the control arm because it wrote and expected32-bit dimensions in16-bit DxObject fields. Its code1, error and actual both-EOF/no-leak closure are retained; quiet admission failed closed before allocation. A separately named fresh v2 fixture uses proper u16 fields and tests full32-bit values through a cut of the compiled production traversal. It passes 65,120 sampler/filter/IEEE/literal-level/eager-fault cases and 1,000,000 reproducible full32-bit production tuples, including modulo addition to preexisting last. Complete512MiB and all exported global values agree C/V. The old traversal-cost assertion is RED and CLZ is GREEN. This is not exhaustive2^32 enumeration or a raw JS signaling-NaN bridge proof; the unsigned argument and separate raw full-state/FP gates supply those limits.

Optimized x64 shell captures are V8 15.7.57 TurboFan and SpiderMonkey158 Ion. V8 target bytes9664→9408, complete disassembly lines2091→2064, call sites98→96; stack reservation remains0xf0. Ion bytes1758→1681, lines433→412, calls10→10, stack0x40 unchanged. Both replace the traversal with one lzcnt. Original V8 logs displayed2000 lines; complete native disassembly was recovered from the same retained lossless code image, without an engine rerun. Actual predictable measurement-engine tiers are captured separately and pinned in matching-native-analysis.json; native shape alone establishes no CPU gain.

The first offline actual-engine analyzer asserted that every byte in the complete JIT image must decode as x64 instructions. It failed on tail bytes after the final call in both TurboFan images. The corrected offline analyzer retains all bytes/lines and reports those undecodable tails; their classification as tables/padding is an inference, without a parsed V8 metadata boundary. Both variant Liftoff and TurboFan images contain the guarded CLZ at the identified code site, and both control images retain the loop. Runtime closure and the strict negative decision are unchanged; the archived box was never contacted again.

The Node24 flock tools/build.sh passes and reproduces the exact variant module. Nine original caller fixtures pass C/V, including live shared writes, reentry and eager faults; caller/discovery/qualifier/gzip controls pass. Full450 C/V/N retains84,654,105 blocks,8908 run calls,128 presents, original END/FULL/GHASH, complete512MiB/all5151-global raw endpoints. Ordinary native hosting matches all24 original non-META snapshot chunks, raw global saves, per-TID work, API/GPS/crossing counts and original PNG MD5 75f8f9a83fd36d10139bcedd4834cff1. All16,110 original calibration call/return/throw observations match complete memory and all globals; the separate raw-FP proof compares all99 floating globals with zero NaNs. The calibration is distinct from the full450 measurement window.

| Arm | Three instructions:u samples | Median | Range % |
| --- | --- | --- | --- |
| control | 573888989560, 573891748597, 573886153561 | 573888989560 | 0.000974933 |
| variant | 571099563962, 571083997926, 571080777992 | 571083997926 | 0.003289528 |
| null | 571084027529, 571092685062, 571070170080 | 571084027529 | 0.003942499 |

Variant median instruction reduction is 0.488769028%; null displacement -0.488763869%. The largest within-arm range is 0.003942499%. Variant beats both C and N in 1 of3 rounds. Every sample retains actual Node PID/start, real5-byte FIFO ACK, positive equal enabled/running, branch clock and original full work/guards. The fixed strict policy is recorded before allocation. These numbers apply only to the pinned source/modules, actual predictable Node24.22.1/V8 environment and this owned x64 quiet box. No ARM, browser-FPS, shared-ops timing, universal throughput or per-PMU-tier attribution is claimed.

The aggregate C/V difference does not qualify the lever: the unchanged entry-NOP control has a comparable displacement and V fails to beat both controls in every round. The retained native images show distinct original-loop and CLZ code. The cause of the null displacement remains unresolved; these samples establish a policy rejection for this pinned workload and environment, without an intrinsic-cost, universal-speed or gain-ceiling conclusion.

Prepared modules C/V/N are 7ff09b769b139d28c9189b3d4d6d43a9c0b936c1a6f980719a1fa7b97dbe4ff1, ee6e56356bceffe9ee0fc1bd946f023dd7951db1bf26ea28a535740b9e455656, 48e295ba62febc2aaffaca5949787f4b2274c2441b4b657a8c25e3308fdb9e96. Evidence and reusable scripts are in ignored scratch/runs/serious-sam-cpu-20261215T6744/. Quiet box bx_9affnjwr was SHA-backcopied and verified archived at 2026-12-15T15:47:38.128Z, stop stop_7958720c1c265b43, recorded expiry 2026-12-15T17:36:13.983Z. Independent finite sibling watchdog and actual child joins/EOF are retained. Historical closed boxes/endpoints stay closed. The existing authentic perf-suite recipe validates1 case with targetMet:false and transport/native-shell scope; generic integration limits remain unchanged. No deployment.


The rejected prototype is not adopted. A second required Node24 flock build restores the exact canonical control module d22eef6834fcd21a49bc31a1fe6d0d391cac963cdeea7889bc375c1ff56cff5e (canonical-build-proof.json), with all required build checks passing. Both frozen physical source files remain byte-identical. No tracked regression is added for the rejected prototype; focused v2 RED/GREEN and the validated existing unit discovery remain in the run evidence.

## 2026-12-15 — SeriousSamCPU6788 textured-span source/native review

No substantial exact local span lever survived this bounded review under the required original arithmetic and live-read order. No emulator code or regression test is adopted, and no new speedup is claimed. This is a result for the candidates examined, not a proof that the function cannot be optimized.

Source `2ba4b004f31144b25538e231b13e554543b3dbc2` has the same 162 compiler inputs as the qualified combined-sampler control. All 34 authentic Karnak6520 recovery inputs rehash unchanged. Function 9418, `$viewport_draw_textured_span`, is the only source function reviewed for a new lever. Guest binary/memory/input analysis serves original-game Win98 emulation only. Frozen and foreign physical WIP remains untouched. Keyed-floor6712 and CLZ6744 remain rejected; renderer/defaults, uop policy and laptop generic CPU levers are unchanged.

The authenticated matching-source full450 profile from 6712 reports 13.493075585% exclusive samples in the span. Its same-process predictable Node 24.18.1/V8 13.6.233.17-node.50 captures contain 11200-byte Liftoff and 13184-byte TurboFan span images. These are inherited diagnostic artifacts, not fresh measurements or attribution to the earlier quiet Node 24.22.1 PMU processes. Actual TurboFan retains scalar interpolation and perspective divisions at offsets `102c`/`1035`, with a `0x250` stack reservation. The sampled share is not an invocation count or gain ceiling.

The prominent arithmetic proposals fail concretely. Sharing `1/tq` and multiplying changes finite normal `3/7` from raw f32 `3edb6db7` to `3edb6db8`. Incrementing interpolation changes covered pixel 6 of the right-exclusive 0..7 span: original `f32(6*f32(1/7))` is `3f5b6db8`, while six rounded additions give `3f5b6db7`. `arithmetic-counterexamples.json` records rounding after every operation. This is a finite-value disproof, not a raw signaling-NaN or complete-emulator proof. The first illustrative width-3/x-7 example was outside coverage and was corrected offline before the documented conclusion; no guest runtime was involved.

The apparent control-flow shortcuts also violate this task's constraints. The nested point-index sampler in the key predicate is an eagerly evaluated operand of `i32.and`; placing it behind an outer key guard suppresses original reads and faults. Skipping overwritten interpolation, grouping live U/V/Q coefficient reads, or precomputing mutable row/span state changes the original read/arithmetic order. Moving alpha/stipple/depth rejection ahead of sampling changes calls, faults, alias/reentry observations and counters. Coalescing filter/tap/destination reads loses their distinct live access sites. Immutable endpoint-difference caching is mathematically distinct from mutable-state hoisting, but moving its f32 subtractions outside the prescribed per-pixel sequence is outside this task's operation-order constraint. Small setup predicate or 16-bit packing identities were not promoted as a substantial hot-path lever; no executed frequency or gain is inferred for them.

Fresh optimized V8 15.7.57 TurboFan and SpiderMonkey 158 Ion control images are 22016/7433 bytes, with three scalar division sites each (one span reciprocal and two perspective divisions), zero packed division sites, and `0x268`/`0x170` primary stack reservations. V8 retains perspective `vdivss` at `3c98`/`3ca2`; Ion retains `divss` at `a99`/`aad`. `native-analysis.json` records these module/engine/SHA identities, actual child close/EOF receipts and the inherited actual Node tiers. Static sites are not executed counts.

No candidate was compiled or benchmarked. New RED/GREEN/caller/build/full450/native-host/crossing/FP qualification and quiet PMU A/B/null are therefore not claimed. The original complete 450 interval, branch clock, blocks/API/GPS/PNG, END/FULL/GHASH, complete-memory/raw-global and original-crossing guards remain the unchanged admission policy for any candidate. No shortened or masked-state workload substitutes for them.

Evidence is in ignored `scratch/runs/serious-sam-cpu-20261215T6788/`, with result.json written last. Node 24 recipe validation still finds one authentic case with `targetMet:false` and the existing transport/native-shell integration limits. No quiet box or guest Worker is allocated, no closed endpoint is contacted, and box ID/state/expiry/stop receipt are all null. Local native work uses finite supervision, actual close/EOF, all three emulator locks and the existing resource guards. This is a docs-only publication; no code-publication build/test claim is made.


## 2026-12-15 — SeriousSamCPU6812 exact packed alpha blend

Adopted one exact common-factor specialization of gl_sw_blend_rgba.

Source 8eb36c93bd058e8f3a61409aac959d8b81cd5933 has the same 162 compiler inputs as the qualified combined-sampler control. All34 authentic Karnak6520 recovery inputs rehash unchanged. Guest binary/memory/input work serves original-game Win98 emulation only. The original e164 capture, all14 immutable WARP segments, full450 interval, branch clock and every original state/crossing guard remain authoritative. Frozen/foreign physical WIP is preserved. Prior6712 keyed-floor,6744 CLZ and6788 span reciprocal/interpolation negatives remain closed.

Matching native controls were inspected before implementation: optimized V8 15.7.57 TurboFan inlines repeated factor chains inside the channel loop; SpiderMonkey158 Ion retains two factor-helper call sites per iteration. A fresh, separate original full450 Node24.18.1/V8 13.6.233.17-node.50 control profile observes blend Liftoff576/TurboFan768-byte images and2.264098834% exclusive samples. This diagnostic share includes tier/inlining mix and is neither an invocation count, a gain ceiling nor the quiet measurement engine. The inherited2.1347% profile contained no saved blend images and was not relabelled as fresh native evidence.

Only function8392 changes, with identical parameters/locals and non-code sections. For factor5/6 (SRC_ALPHA/ONE_MINUS_SRC_ALPHA), two packed independent u16 lanes compute RGB and alpha with complementary integer weights. Each weighted lane is at most65025; after original+127 rounding, n<=65152 and n+1+(n>>8)<=65407, so neither packing nor correction carries across lanes. The identity floor(n/255)=(n+1+(n>>8))>>8 is exact over this domain. Saturation is inactive on this complementary pair. The original generic loop, every other factor and unknown-enum fallback remain verbatim. The helper is pure total integer arithmetic; no live shared reads, FP operation, fault, guest state, API or GPS work is hoisted.

Focused compiled-production tests pass212394 literal/factor/unknown/rounding/channel cases, including all256 alphas and100000 deterministic full-RGBA tuples. Complete memory/all exported global values agree C/V. Executed helper-call cost is oldRED/newGREEN:8->0 for the common pair, while the generic pair still executes8. A separate offline JavaScript enumeration checks all16777216 single-channel tuples with packed-lane isolation; it is not misrepresented as exhaustive execution of production Wasm. New test discovery is unit. The regression and its instrumentation helper are published.

Both fresh optimized engines emit the packed fast path and preserve the original fallback. Whole-function V8 native size grows768->960 bytes; SpiderMonkey296->488 bytes. Both retain stack0x40. Whole-function helper-call sites include the untouched fallback and do not measure executed fast-path cost. Node version, V8 version and executable SHA256 match every PMU phase. Actual predictable Node24.22.1 captures are separate untimed original full450 processes: control JS:gl_sw_blend_rgba-8392-liftoff: 576 bytes; control JS:gl_sw_blend_rgba-8392-turbofan: 768 bytes; variant JS:gl_sw_blend_rgba-8392-liftoff: 832 bytes; variant JS:gl_sw_blend_rgba-8392-turbofan: 960 bytes. Packed-mask sites occur in every observed variant tier and none in control. Complete raw images and disassembly tails are retained. Their code structure does not attribute individual PMU samples to tiers.

Required Node24 flock tools/build.sh passes and equals the candidate module byte for byte. Twelve original caller fixtures pass in both arms, plus qualifier/gzip/discovery/caller checks. Full450 C/V/unchanged-null preserves84654105 blocks,8908 run calls,128 presentations, original END/FULL/GHASH, complete512MiB and all5151 raw global endpoints. Ordinary native hosting matches all24 original non-META snapshot chunks, every raw global save, per-TID work, API/GPS/crossing counts and original PNG MD5 75f8f9a83fd36d10139bcedd4834cff1. All16110 original two-batch calibration call/return/throw observations match complete memory/globals; the distinct raw-FP proof checks all99 FP globals at each observation with zero NaNs. Calibration crossings do not substitute for the full450 endpoint gates.

The first outer replay wrapper exited1/BOTH_EOF before admission or guest loading because it selected a missing source-reader config. It is closed and retained. Fresh separately named full-replay-v2/pipeline-v3 uses the existing pinned config with identical candidate/inputs/guards. The initial metadata validator also saw an empty suite because a Git-only directory scanner hid ignored data; a fresh metadata-only scope admits exactly the immutable suite directory and passes. No failed/UNKNOWN runtime or stale endpoint was resumed.

Prepared C/V/N SHA256 values are 7ff09b769b139d28c9189b3d4d6d43a9c0b936c1a6f980719a1fa7b97dbe4ff1, a3b5697653b91a1fccff96849f47b0c38cf12e0913671a25bb52437e4f1e7c19, 7ff09b769b139d28c9189b3d4d6d43a9c0b936c1a6f980719a1fa7b97dbe4ff1. N is byte-identical to C and runs in an independent fresh process; it has no entry-NOP or other layout change. Policy was fixed before analysis/allocation: V must beat both C and N in every round, with positive median gain strictly above absolute null displacement and every within-arm range.

| Arm | Three instructions:u samples | Median | Range % |
| --- | --- | --- | --- |
| control | 573876146439, 573875937265, 573880529216 | 573876146439 | 0.000800164 |
| variant | 572080081076, 572094201389, 572088035580 | 572088035580 | 0.002468206 |
| null | 573874049469, 573900145920, 573883437332 | 573883437332 | 0.004547343 |

Variant median instruction reduction is 0.311584803%; null displacement 0.001270465%. V beats both C and N in 3 of3 rounds. Every strict acceptance check passes. All9 samples preserve actual Node PID/start, real5-byte FIFO ACK, positive equal enabled/running and original fixed work/guards. Numbers apply only to these pinned modules and the recorded predictable Node24.22.1/V8/x64 CPU environment on this owned quiet box. No ARM, browser FPS, shared-ops timing, universal throughput or per-PMU-tier claim is made.

Evidence and reusable controllers live in ignored scratch/runs/serious-sam-cpu-20261215T6812/. Owned box bx_3v747txz was SHA-backcopied before verified archived at 2026-12-15T20:14:57.571Z; stop stop_5e0010a02d831525, expiry 2026-12-15T22:02:51.976Z. Independent finite sibling watchdog and actual child joins/BOTH_EOF are retained. Historical closed boxes/endpoints remain closed. The own-path code publication retains foreign WIP. Authentic perf-suite validation still reports one case, targetMet:false, with existing transport/native-shell integration limits. No deployment.

## 2026-12-15 — SeriousSamCPU6836 bilerp source-only negative

No production change or performance gain is adopted. This bounded review rejects
five concrete packing/common-input shortcuts; it does not prove that every exact
unpack design is unhelpful. Git source `2eb685ceba5f34469cf058dfb6a94648c2a1652a`
matches all 162 inputs of the published6812 variant. Bilerp, function9399, and
its callers are unchanged. All34 original Karnak6520 recovery inputs rehash
unchanged. Original-game binary, memory and input analysis serves emulator
compatibility only; this review needs no new guest execution or binary analysis.

The inherited full450 profiles report bilerp exclusive shares5.520509799%
(6712) and4.517492152% (6812). These are pre-alpha diagnostic profiles, not a
current-alpha measurement, invocation counts or gain bounds. Their retained
named native images do not include bilerp, so actual matching Node bilerp tiers
remain unavailable. No old profile is relabelled as a new measured-engine proof.

Offline inspection of retained6812 V8/SM full native images identifies a unique
bilerp-shaped leaf prefix unchanged between their control and alpha-only variant.
That association is explicitly inferred from the three equality tests, four
unpack chains, nine ordered interpolation operations and final conversion/pack.
The separate capture journals' raw-image hashes do not match these retained
images; their segment offsets point at other code and are rejected. Thus these
are inherited diagnostic native observations, not fresh image-paired captures or
candidate qualification. In the inferred V8 15.7.57 TurboFan leaf, unsigned input
conversion already lowers to one `vcvtdq2ps` per widened pixel: merely changing
the source conversion to signed offers no input-conversion instruction saving
there. SpiderMonkey158 Ion retains the longer unsigned conversion sequence;
its different result cannot establish a V8 or measured Node gain. Four packed
broadcasts and eight widening instructions remain; their removal is unqualified.

A scratch-only interpreter executes the literal unchanged helper AST without
compiling Wasm. Its5,881 model checks cover exceptional factors, both zeros,
subnormals, extrapolation, random colors and the existing all-equal shortcut.
Five literal counterexamples reject the proposed shortcuts:

| Proposed shortcut | Literal inputs and original result | Changed result |
| --- | --- | --- |
| Extract low channel bytes after truncation | alternating0/`0x01010101` rows, fx256/fy0: `0xffffffff` |0|
| Replace the narrow chain with an ordinary byte clamp | same rows, fx32768/fy0:0 |`0xffffffff`|
| Ignore fx for two constant rows | rows`0x20202020`/`0x40404040`, fxNaN/fy0.5:0 |`0x30303030`|
| Return the top row when fy is zero | top64/64, bottom0/255, fx=max-finite-f32/fy0:0 |`0x40404040`|
| Return c00 at a zero horizontal fraction without the vertical work | distinct`0x11223344`..`47`, fx0/fyNaN:0 |`0x11223344`|

The unsigned narrow opcodes consume signed source lanes. At32768 the first
narrow preserves an i16 sign bit and the second produces zero; this is not
ordinary clamp-to-byte behavior outside the convex interval. Finite fx alone
also does not prevent overflow in the unused bottom interpolation. Guarded
equal-row specializations and exact shuffle/zero-lane unpack designs are not
proved slow or impossible by these counterexamples. The original f32 operation
order, truncation, narrow chain, all-equal return and generic helper stay intact.

Evidence is in ignored `scratch/runs/serious-sam-cpu-20261215T6836/`. An offline
native-count assertion initially omitted the output conversion's subtract;
the corrected v2 explicitly distinguishes nine interpolation operations from
conversion-lowering arithmetic. That analysis failure and the wrong-map
exclusion are retained. The interpreter is a source model, not compiled Wasm,
caller execution or an old-costRED/new-costGREEN result.

The active D3DTex6644 finite HL capture keeps all three local slots undisturbed.
No compiler, native engine, emulator, Worker, runtime queue or quiet box is
launched. No full450,512MiB/raw-global/99rawFP/16110-crossing/native-host/API/GPS/
PNG/block qualification or Node24 flock build is claimed rerun. These gates and
the predeclared strict C/V/byte-identical-null instructions policy remain required
for any future admitted candidate. This is a docs-only negative publication.
Node24 perf-suite metadata validation finds one authentic recipe, targetMet:false,
with its existing transport/native-shell limits. Box ID/state/expiry/stop receipt
are null. No closed endpoint, forbidden earlier lever or deployment is used.


### 2026-12-16 — SeriousSamCPU6852 exact zero-lane bilerp: measured negative

One exact candidate was compiled and measured; production remains unchanged.
Only the four packed-input splats in `d3dim_bilerp` were replaced by lane0
insertion into a zero vector before the same two unsigned widenings. The four
consumed channel lanes therefore remain identical for every packed input.
All nine original f32 interpolation operations/order, unsigned trunc_sat,
signed-input unsigned saturating narrows, all-equal shortcut, callers and
shared reads/faults remain verbatim. This is emulator compatibility/performance
engineering. No unsafe output shuffle, common-row/endpoint skip, earlier
span/floor/CLZ/alpha lever or generic renderer/default change was investigated.

Ignored `scratch/runs/serious-sam-cpu-20261215T6852/` retains source pins at
`c2087663a6064c062373c2761227906e55f51cc2`, overlay/recovery scripts, exact
modules and fresh native evidence. All162 compiler inputs match the published6812
control; the compiled C is byte-identical to that published module. Only
function9399 changes. Snapshot preparation preserves all original function
bodies/indexes and appends its existing run wrapper. The source proof covers
8,192 consumed-lane checks and the unchanged expression for all raw factor bits.
Compiled production tests pass42,162 literal/category/random/lane cases, both
signs of zero/subnormal/normal/infinity/qNaN/sNaN, all256 exponent fields and
sNaN bits reinterpreted inside Wasm. Complete512MiB memory/exported-global state
and pixel digests match. The executed input-replication counter is4 for C and0
for V; the same cost assertion is RED on C and GREEN on V. That instrumentation
counts Wasm construction sites, not executed native instructions.

Fresh V8-15.7.57 TurboFan and SpiderMonkey-C158.0 Ion captures authenticate the
same module, post-read hashes, compiler name/index, segment table and full image.
Both controls retain four move/broadcast pairs; each candidate uses one shared
zero and four inserts. V8 raw leaf sizes are320/320 bytes including padding;
SM sizes are410/401. These shell observations do not establish Node cost.
Separate original450 C/V captures on the actual measured Node24.22.1,
V8-13.6.233.17-node.58 executable (SHA256
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`)
observe BOTH Liftoff and TurboFan. Each Node tier materializes four separate
zero/insert pairs, replacing four move/broadcast pairs without reducing the
eight input instructions. Raw tier sizes remain832/832 and320/320. These are
separate unmeasured captures, not per-PMU-process tier attribution. The saved
original450 profile also observes the named helper.

Nine quiet `instructions:u` samples use the immutable Karnak6520 original
full450 interval19251..19701, branch clock, predictable engine and unchanged
work:8,908 run calls,84,654,105 retired blocks,128 presentations. All original
FULL/GHASH/END checks and complete512MiB/every-global endpoint comparisons
match; real5-byte FIFO ACKs, actual target PID/start identity, equal positive
counter enabled/running times and target absence qualify every sample. N is
EXACTLY C bytes in a fresh process, with no layout perturbation.

| Round/order | C instructions | V instructions | N instructions |
| --- | ---: | ---: | ---: |
| C/V/N |572095903876|572076626577|572086668595|
| V/N/C |572093874490|572090504426|572099022188|
| N/C/V |572084204648|572078723398|572071541376|

The median apparent reduction is0.002648358%; null displacement is-0.001259565%.
Within-arm ranges are C0.002044984%, V0.002425864%, N0.004803610%. V loses to N
in the final round, and median gain is below the largest spread. Both predeclared
necessary performance checks fail. No extra sample/candidate was tried after
observation. This is a concrete measured negative for this one design under
this policy, not proof against every exact unpack design or a browser/ARM gain.

Local compile/native and focused scopes acquired ALL3 normally after the peer HL
capture ended; both scopes closed normally with BOTH_EOF. Remote measurements
then ran on an owned quiet box while a fresh peer GL capture held local slots;
only idle API/custody controllers ran locally. The still-UNADMITTED local profile
queue was cancelled through maintained supervision AFTER the measured rejection,
with BOTH_EOF/no leaks; no engine had started. Its dependent pipeline exits143
at that phase (pipeline status1), an intentional cancellation retained in evidence.
The busy slot is not rejection evidence. Additional original caller/discovery,
full Node24 flock-build, two-batch99rawFP/16110-crossing and native-host/API/GPS/
PNG gates remain unearned and required for any code adoption. No helper or
maintained regression code is published, so no complete qualification is claimed.

All34 original recovery inputs rehash unchanged. Node24 authentic perf-suite
metadata validation finds one recipe and targetMet:false, retaining existing
transport/native-shell integration limits. Intervening be37715c2 browser/host
changes are outside this pinned experiment; no old receipt is relabeled.
Owned box `bx_27vn2w3d` (AMD EPYC,4 cores) was SHA-backcopied before verified
ARCHIVED at2026-12-16T04:05:15.901Z; server expiry05:52:24.574Z,
stop receipt `stop_23e7c956d9041025` completed, delete time null. Independent
finite sibling watchdog/custodian actual joins and BOTH_EOF are retained.
No peer interruption, closed endpoint reuse or deployment occurred.

### 2026-12-16 — SeriousSamCPU6872 packed x87 memory dispatch

Qualified and adopted one integer dispatch specialization in `fx-mem-arms`.
The memory handlers use the already-packed group/reg nibbles as the jump-table
index instead of reconstructing `(group*8)|reg`. The 96-entry table preserves
all old high-reg aliases and the unsupported-group default; its shared macro
requires the corresponding operand at both188 and190 callers. No arm body,
FP arithmetic, operand access, fault, pop, MMX pending guard, redirect or
steps/history/budget ordering changes. Only compiled functions1093/1094 differ.
No rejected bilerp, floor, reciprocal, CLZ, generic uop or renderer lever changes.
This is original-game Win98 emulator compatibility/performance engineering.

The immutable Karnak6520 original450 interval19251..19701, branch clock and
all34 recovery inputs remain authoritative. Current162 compiler inputs match
published6812 control. Preselection uses Git83b5fb8bc82b055db261c196b99ad4f323008de7;
candidate Gitb2687ae1217903d754ba0e46883d81a35bbcccba has the same compiler closure.
The original host gate deliberately keeps its pinned runtime, so intervening
peer recorder changes do not replace the original oracle. The historical6712
6.96% exclusive profile was a lead only. A fresh same-module original450
Node24.18.1 profile gives6.548654% exclusive samples, also not a gain estimate.

A diagnostic-only census on the complete original450 route observes243,441,849
handler calls,242,511,123 fast completions and930,726 slow fallbacks (99.6177%
fast). Leading opcodes are D9/0 FLD m32 92,826,021, D8/1 FMUL61,817,532,
D9/3 FSTP46,593,700, D8/0 FADD21,588,788 and D8/4 FSUB14,270,182.
Fast-arm selections: arithmetic98,108,248, load92,969,821, store49,109,837,
compare390,531, FILD1,834,198, FIST103,012. All11,565 MMX-pending encounters
have the original closed direct guard; no entry redirect was observed.
The instrumented census itself matches original complete512MiB/all-global
endpoints and exact work. Its accumulated stage-marker total is not call count.

Fresh V8-15.7.57 TurboFan and SpiderMonkey-C158.0 Ion captures authenticate
same-capture segment tables, module pre/post hashes and complete native images.
V8 entry-through-jump static instructions fall40->39; SM linear entry70->66
contains identical cold stubs (actual fast path60->56). Those are source/native
leads, not measured gains. Separate original450 captures on the actual measured
Node24.22.1 / V8-13.6.233.17-node.58 executable observe BOTH Liftoff and TurboFan.
TurboFan removes LEA(group*8) plus OR, with one extra move to preserve the packed
word:45->44 entry instructions. Its larger table grows code8512->8896 bytes;
Liftoff grows8896->9664 and no baseline-tier saving is claimed. These captures
are unmeasured diagnostics, not invented per-PMU-process tier attribution.

The discovered unit test invokes production1094, preserves raw operands inside
Wasm, and covers1,800 literal/category cases: zeros/subnormals/infinities/qNaNs/
sNaNs/raw payloads, PC/RC/status/tags/images, all opcode/unsupported forms, MMX
pending/redirect guards, real unmapped faults and original pop ordering,
base/displacement wrapping and steps/history/budget continuation. Complete512MiB
and all5,150 original raw mutable globals match C/V (the snapshot adds its
existing wrapper global). All1,606 executed table entries count two index numeric
operators for C and one for V: original cost assertion RED, candidate GREEN.
These are executed Wasm operators, not a native instruction benchmark.

Eight original image/status/MMX/precision callers pass for both modules.
The original400-case fast-versus-slow fuzz test exposes one PREEXISTING control
failure at case376/seed1144999785 in MMX/FPU slot state; the failed scope is
retained. A fresh ordinary scope reproduces identical failure rows for C and V,
then compares all400 original generated cases C/V independently with fast arms
on and off: zero differences in either mode. The derived run-only drivers alter
only those mode flags; the generator/reset/full digest are original. No case is
excluded and the baseline arithmetic discrepancy is not fixed or hidden.

Required Node24 `flock /tmp/wine-build.lock bash tools/build.sh`, load-PE caller
check and actual unit-tier discovery pass. Full450 C/V/EXACTnull replay preserves
FULL/GHASH/END, all512MiB/every mutable global and work8,908 calls/84,654,105
retired blocks/128 presentations. Original two-batch qualification preserves all99
floating globals at16,110 actual call/return/throw crossings, with zero NaNs and
identical raw finite words. Strict original crossbuild boundary qualification
and native-host C/V/null compare every24 non-META snapshot chunks, API/GPS/raw
globals/per-TID work and exact PNG MD5`75f8f9a83fd36d10139bcedd4834cff1`.
Actual Worker exits/terminate promises, BOTH_EOF and process absence are retained.
All local heavy phases acquire ALL3 normally with unchanged RAM/disk guards and
finite independent custody; admitted peer captures are never interrupted.

The owned quiet AMD EPYC4-core box measures genuine `instructions:u`, original
full450 fixed work, predictable engine, actual PID/start identity, real five-byte
FIFO ACKs and equal positive enabled/running times. Null is byte-identical C in
fresh processes; all9 samples qualify complete state and work.

| Round/order | C instructions | V instructions | EXACT N instructions |
| --- | ---: | ---: | ---: |
| C/V/N |572093895576|571382619999|572092246522|
| V/N/C |572078981284|571364293236|572081742802|
| N/C/V |572083220107|571371912658|572080976562|

Median instruction reduction is0.124336359%; null displacement is-0.000258233%.
Within-arm ranges: C0.002607014%, V0.003207502%, N0.001969991%. V beats C and
N in EVERY round, and median gain exceeds absolute null and largest spread.
The predeclared strict policy passes without resampling or candidate retuning.
This is a fixed-work x64 Node instruction result, not browser/ARM/FPS evidence.

Recovery and receipts are in ignored
`scratch/runs/serious-sam-cpu-20261216T6872/`: pinned Git source plus
`dispatch-overlay.cjs`, exact compiled modules, new-file/binary/source patches,
all failed and successful scope receipts and the strict acceptance policy.
Git remains the source archive; no source tree or media bundle is retained.
Node24 authentic perf-suite validation still finds one case, targetMet:false,
with unchanged transport/native-shell integration limits. Owned box
`bx_ejrv9wmm` was SHA-backcopied before verified ARCHIVED at10:29:16.806Z;
server expiry2026-12-16T12:14:16.156Z, completed stop`stop_86b55ccae42213fe`,
delete time null. Independent finite watchdog/custodian joins and BOTH_EOF pass.
No closed endpoint contact, foreign/frozen overwrite or deployment occurred.


## 2026-12-16 — SeriousSamCPU6880 filter predicate: current-source negative

No adoption. Exactly one candidate replaced the MAG half-threshold predicate in gl_sw_lod_sample8331 with `(flags & 97) == 33`: the preceding linear assignment is flags&1, so bits0/5 must be set and bit6 clear. Only that compiled function changes on measured Git bd14661c07223493588aff45a5fb5a794cf2144b (published6872). The source preserves float order/raw FP payloads, eager/live accesses and faults, reentry/thread observations and counters; no renderer/default/uop or laptop CPU policy changes. Earlier6712/6744/6788/6836/6852 negatives remain closed. This is original-game Win98 emulator compatibility and performance work.

Selection used fresh original Karnak6520 full450 interval19251..19701, branch clock, all14 retained WARP segments and34 immutable input hashes. Fresh actual Node24.18.1 native Liftoff/TurboFan and V8-15.7.57/SM-C158.0 native captures preceded selection. A full450 diagnostic census executed the predicate176,901,343 times (flags105:107,996,426; flags495:68,904,917), preserving original state/work. The old36.623867667% sampler profile share was only a lead. Actual executed numeric predicate cost is6->2 sites, with old-cost RED/new-cost GREEN.27,534 raw/literal controls include signed zero, subnormals, infinities and qNaN/sNaN payloads reinterpreted in Wasm; three eager invalid-slot faults remain. Complete512MiB/all5,150 original mutable globals match.

On that pinned cohort, originalfull450 C/V/EXACT-byte-identical N passes complete512MiB/every raw global/FULL/GHASH/actual END and exact8,908 calls/84,654,105 blocks/128 presentations. Eight original x87/MMX and nine GL callers pass both arms, including live writes/reentry/faults. Caller binding audit confirms distinct actual arm modules. The known original fast/slow fuzz case376/seed1144999785 fails identically on C and V; all400 independent C/V comparisons match in each mode, with no case omitted. Full Node24 flock build, exact candidate bytes, test unit-tier discovery and authentic recipe validation pass. An earlier integration directory-view discovery failure is retained, followed by a fresh ordinary same-candidate integration-v2; no weaker oracle.

An owned quiet box measured three interleaved C/V/N rounds with actual instructions:u, PID/start/FIFO ACK, positive equal enabled/running times and originalfull450 state/work in every sample. Counts by arm C/V/N:

| Order | C | V | EXACT N |
| --- | ---: | ---: | ---: |
| C/V/N | 571447777876 | 570472007634 | 571357041140 |
| V/N/C | 571405730357 | 570503989604 | 571356200604 |
| N/C/V | 571366131429 | 570474619576 | 571426231312 |

Pinned-cohort median reduction0.162950900%, absolute null shift0.008520954%; C/V/N ranges0.014288699/0.005606204/0.012256908%. V beats both controls in every round and exceeds all preregistered null/spread thresholds. Actual measured Node24.22.1/V8-13.6.233.17-node.58 C/V captures observe both Liftoff and TurboFan; ordered FP arithmetic/operands match (33/111 sites). Static predicate windows are15->4/9->4 respectively; these are not PMU savings. Fresh optimized V8/SM images and register-allocation/CSE effects are retained. This is historical fixed-work x64 Node evidence, not current-origin qualification, browser FPS or ARM64 gain.

Before remaining queued gates could admit, origin/main advanced to62f95dfd99f9d0dc2b0e13fac9cea70b09356acd. Source comparison finds13 added functions and a net global, including DX_SURF_ATTACH_BASE, split GTC slot globals, indexed texture headers at+24 and attachment state at DX_PROCESS_STATE+44. The unchanged compiler emits every explicit declaration: the measured module has18,523 functions/7,001 globals; these source additions necessarily imply18,536/7,002. Sections3/6 cannot satisfy the qualifier’s byte-identical non-code check (noncode-source-theorem.json); this is a source-derived count proof, not a compiled-current receipt. This breaks the required unchanged non-code/layout contract with the original snapshot/WARP cohort; no current-origin module was compiled or executed, and no runtime regression is inferred. Strict pull fails closed on foreign WIP in09a8-directx/09abg; every physical foreign byte remains intact. No source baseline, original module/snapshot/restore guard or endpoint is rewritten to qualify the candidate.

FP99/16110-crossing, native HOST/API/GPS/PNG and original boundary jobs were still ordinaryALL3 pending behind an active peer. Their unadmitted owned metadata is now actually closed/joined with both EOF; native-host/boundary jobs never launched. These gates are UNKNOWN/unexecuted for6880, never reported as passes. No active peer/guest/Worker was interrupted. Thus this ONE candidate closes as a concrete current-source negative despite the older-cohort measured gain; no production/test adoption, resampling, second candidate or open-ended producer search follows.

Evidence: ignored scratch/runs/serious-sam-cpu-20261216T6880/, especially current-origin-source-negative.json, current-origin-source.diff, own-pending-cancellation.json, quiet-analysis.json, original-callers-proof.json and exact patches. Git is the source archive, not a copied tree. All unique quiet evidence was SHA-backcopied before bx_7usgm7sj was verified ARCHIVED at2026-12-16T12:00:05.416Z; server expiry2026-12-16T13:43:28.867Z, stopstop_dfda84d1a26643b6 completed, delete=null. Independent finite watchdog/custodian joins and both EOF are retained; no further box contacts. result.json is written last after publication/disposition and ownership release. No deployment or deploy-list edits.


### 2026-12-16 — SeriousSamCPU6900 fresh current-source Karnak

Source `ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c` was strictly pulled before the fresh compile and Normal/Karnak boot. The new snapshot and original 450-batch WARP cover 19251..19701: 8,908 run calls, 84,654,105 retired blocks, 128 presentations and 16,930,821 virtual guest milliseconds. Complete END/FULL/GHASH, the entire 512 MiB and all 5,150 original mutable globals plus the snapshot wrapper in both instances match the fresh native WASNAP endpoints. The fresh WARP records 490,232 export calls and 122,034 import calls across 14 gzip segments.

Maintained two-batch snapshot verification starts from this fresh producer checkpoint and checks continuation, all non-META host chunks, PNG and round trip. Actual Worker exits and awaited termination joins are retained. The compiled control has 18,536 functions and 7,002 globals; sampler index 8335. Historical snapshots, layouts, endpoints and PMU are separate evidence.

The fresh current-module diagnostic census counts 176,901,343 sampler calls (flags 105: 107,996,426; flags 495: 68,904,917), preserving complete state and work. Actual Node 24.18.1 Liftoff/TurboFan and authenticated V8/SpiderMonkey control captures are retained. These diagnostics alone establish no instruction or CPU improvement.

The sole exact MAG/min integer predicate `(flags & 97) == 33` passes all fresh current-source semantic gates and three interleaved C/V/exact-byte-identical-null repetitions. Median instructions:u are C 571418674912, V 570550455541, N 571431222454: 0.151941021% fewer instructions, absolute null shift 0.002195858%; C/V/N spreads 0.005464321%/0.004926986%/0.002271558%. Every V sample beats every C and null sample. Actual measured Node24 Liftoff/TurboFan images pass the nine-process review; optimized V8/SpiderMonkey captures also match the intended predicate. Full current C/V/null END/512MiB/raw-global/GHASH/native HOST/API/GPS/PNG/blocks/presents checks pass, as do the fresh 16,110-crossing full-memory and 99-FP finite-word proofs, literal/fault/old-cost-RED/new-GREEN tests, existing GL/x87 callers and Node24 flock build. Original case376 remains unchanged in both modes. Actual USER+SYS medians C/V/N are 33147889 us/34689234 us/32564120 us with large spreads; they do not establish CPU-time or browser-FPS improvement. Own box bx_p766pyc6 is verified archived after unique SHA backcopy, and its independent watchdog has actually joined.

Recovery: [karnak-6900](../perf/recipes/serious_sam_demo/karnak-6900/README.md). Evidence: ignored `scratch/runs/serious-sam-cpu-20261216T6900/`; `result.json` is written last after publication, delivery and ownership release. The metadata validator admits one authentic recipe with `targetMet:false` and the existing transport/native-shell integration limits. No renderer, default, generic-uop, Spelunky or deployment change; no browser FPS claim.

Closeout metadata rehash v1 failed on the recovery script’s relative path, and v2 failed because that original entry records SHA-256 without a byte count. Both failures are retained; fresh v3 preserves every recorded size equality and all 65 full-content SHA-256 equalities and passes. No historical input or retired-prototype capsule byte changed.


### 2026-12-17 — SeriousSamCPU6916 scalar coefficient transport

The qualified scalar transport inlines the original `gl_sw_lod_rho`/`gl_sw_lod_eval` arithmetic into `gl_sw_lod_sample`8335 and transports selected U/V/Q coefficient words through dead scalar locals. It removes the redundant SIMD packing/extraction while preserving every original f32 operation, operand and evaluation order, coefficient read order, guard, line/triangle derivative, raw payload, eager fault and observable counter. The original quotient/add/mul/sqrt/min/max sequencing remains; no reciprocal folding, reassociation, NaN canonicalization or shared-state cache. Declarations and non-code sections remain byte-identical; helpers8331/8332 are unchanged. This is original-game Windows98 emulator compatibility/performance work; tracing and disassembly serve that purpose only.

Strict initial pull selected published predicate `a54e91c62` as baseline. Fresh current `f5aae6eddd8add911cf757f2a5463d1c13bcf28c` compiles reproduce the already-tested C/V raw, named and snapshot modules byte for byte. The only loaded-source difference is three SVG-label lines in `tools/perf-release-report.js`, read by two static scanners and no compiler/runtime process; every other loaded input SHA matches. The old blanket source-barrier negative is retained alongside the fresh current compile/compatibility proof. C/V raw module SHAs are `4193db7f421ae12754bcbaaa07f3e6a255ee1bfab96feeb01cebecb2e42111f5` / `7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`. Genuine fresh6900 Karnak original 450 interval 19251..19701 is reused only after current-control/layout/non-code compatibility and original END/FULL/GHASH/full512MiB/every raw global/instance/native-HOST equivalence. Its FF8 recorder module, original snapshots and recipe retain their identities; no6880 or pre-sync module is relabeled. Historical inputs and ROOT6892's retired capsule remain byte-exact.

Authenticated V8-15.7.57, SpiderMonkey-C158.0 and named Node24 native captures preceded selection. Fresh automatic Node24.18.1/V8-13.6.233.17-node.50 full 450 C/V/null captures then show that hot TurboFan C already inlines rho. The eager17/18-instruction path saving does not describe that code. All14 reviewed hot unit/guard/line/max paths preserve exact native FP/operand-origin/read/guard/result graphs and save only2 static instructions per path; the sampler grows8576->9600B. The full fixed-work PMU result below includes the remaining native code/allocation effects, not a dynamic attribution to those2 instructions. Each of the nine actual measured processes retains both Liftoff and TurboFan images plus its compressed complete JIT dump; ordered native FP and the complete reviewed hot derivative region match fresh automatic-tier references.

Literal/raw production-prefix102740-case tests and extended102824-case tests pass both Node tiers, including signed zeros, subnormals, infinities, exact NaN words, line/triangle cases and three eager faults. Complete512MiB/all5150 original mutable globals match. Executed old packing/call-cost RED and scalar GREEN remain. Full 450 C/V/exact-byte-null preserve original END/FULL/GHASH/all512MiB/every raw global/instance,8908run calls,84654105blocks and128presents. Native HOST24non-META chunks/API/GPS/per-thread work/exactPNG match; actual Workers exit and awaited termination joins pass. All99FP globals match raw finite words at16110 crossings per arm, and maintained boundary observers compare full512MiB/every global at all16110 events. Ten existing GL and eight x87/MMX callers pass both arms; original case376/seed1144999785 remains unchanged in both modes, with all400C/V comparisons equal in each mode. The synthetic GL helper adapter injects its existing synthetic rho at the original post-rho guard for both arms, preserving earlier reads/faults and every assertion; production/raw/full 450 tests are unadapted.

Three preregistered interleaved instructions:u rounds on an own quiet four-core AMD EPYC box use exact Node24.18.1, a fixed predictable engine/branch clock and all original work/state guards:

| Round/order | C | V | Exact-byte null |
| --- | ---: | ---: | ---: |
| 1 C/V/N | 570558454146 | 560391381455 | 570543478266 |
| 2 V/N/C | 570540306852 | 560408714981 | 570549234096 |
| 3 N/C/V | 570524248879 | 560374520318 | 570543930474 |

Median reduction is 1.778827065%; absolute null shift0.000635121%; C/V/N spreads0.005995241%/0.006101925%/0.001008832%. Every V beats every C and null, and gain exceeds absolute null and every spread. No sample was discarded, replaced or repeated. Each has authenticated PID/start, real FIFO ACK, positive equal PMU enabled/running times, actual healthy closure/BOTH_EOF and complete original state/work. Actual all-thread USER+SYS medians C/V/N are53931580/49456620/54090293us, with11.1763%/23.1904%/8.0061% spreads; no CPU-time, browser-FPS or ARM64 improvement is qualified.

Node24 flock full build, exact V bytes and unit-tier discovery pass before measurement. Its parent cleanup failed because the pinned view could not read the new temporary own test files; the failed scope is retained and a fresh ordinaryALL3 cleanup removes exactly those own bytes and restores the generated C build without rerunning the candidate. Final recipe-validation metadata initially failed because the source inventory hid the ignored suite; the first recovery also failed because the stage runner overwrote its env config. Both scopes closed with BOTH_EOF; a fresh explicit-source dataRoot validation passes without a runtime/PMU retry or changed oracle. The original validator admits one authentic recipe with `targetMet:false` and existing transport/native-shell limits. All heavy phases use ordinaryALL3, unchanged resource floors, independent finite custody and natural peer handoffs.

Evidence/recovery: ignored `scratch/runs/serious-sam-cpu-20261216T6916/`, including frozen overlay/configs, exact source/new-file/binary patches, current compiled modules, every raw native/PMU sample and failed/successful closure. Git is the source archive; no source-tree or frame bundle is kept. Final preservation hashes all183 recorded historical/current inputs and ROOT6892 capsule rows. Own box `bx_2e8vw3ud` was SHA-backcopied before verified ARCHIVED at2026-12-17T00:41:12.481Z; original expiry2026-12-17T02:26:36.636Z, stop`stop_bb2a8d0c95651a2f` completed, delete=null. The independent watchdog and custodian have actually joined with both EOF. No foreign box, closed endpoint, renderer/default/generic-uop/Spelunky or deployment change. The final physical-source build, publication, Telegram delivery and ownership release precede `result.json`, written last.

Before publication, main advanced to a7e8c94e1f655bea8476d2faae22612799aa7fff with docs and an unreferenced observer tool/tests. No actually loaded compiler/runtime input changed. Fresh actual current C/V compiles reproduce every measured raw/named/snapshot byte (late-source-compatibility-proof.json); the measurements retain their original F5 identity. The physical Node24 flock build reproduces V SHA7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6, and the actual tracked raw/fault/cost regression passes both Liftoff-only and TurboFan modes with unit discovery. This exact scalar transport is adopted; no second candidate or performance resampling.


### 2026-12-17 — SeriousSamCPU6960 current census; coefficient-unit coalescing negative

Strict initial pull selected published scalar sampler `a54f781bb3a432edfce037521ca70dcf737ab8e2`. Canonical Git reads exclude mutable foreign WIP; the current raw/named/snapshot builds reproduce the adopted6916 variant byte for byte. Raw SHA is `7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`, snapshot SHA `a3d42b731574a973d681efa7ad587cc5054bacea577ddd5e28e6f42a2b1a90cc`. This is Windows98 emulator compatibility/performance work; guest disassembly, tracing and memory/input observation establish emulator requirements only.

Fresh control uses genuine fresh6900 Karnak original450 batches19251..19701, after current code-only/non-code/layout/importer compatibility. Original START/MARK/actualEND, FULL/GHASH, complete512MiB and all5150 original mutable raw globals in both actual instances match. Fixed work remains8908run calls/84654105blocks/128presents. Fresh native HOST/API/GPS/PNG matches all24 original non-META chunks. All four actual Workers exit and their terminate promises are awaited; healthy finite closure and BOTH_EOF are retained. The recorder FF8 metadata, snapshots, fourteen WARP segments and original endpoints retain their identities.

The current1ms CPU-profiler census brackets the strict original450 replay. Wasm self samples total31365738us of34055062us sampled overall. Software GL/D3D/viewport raster families account for72.679020% of Wasm samples (66.939567% overall); guest x87 9.406184%, other guest execution/address/decode helpers14.054664%, MMX0.649087%, uop0.013579%, remaining Wasm3.197467%. The general guest group contains12.858234% non-FP threaded handlers and1.196430% address/decode/other helpers; all sampled `th_` handlers including their x87/MMX subsets total22.472419%, an overlapping name-family view. The classification includes GL command handling in the raster family. Inlining belongs to its containing sampled function. Restore, replay JS, validation and compilation are inside the overall bracket; these are sampled function shares, not guest instruction counts, PMU attribution, or separate Liftoff/TurboFan shares. Historical36.6% sampler attribution is not reused: current sampler is38.665900% of Wasm /35.612459% overall.

| Current executed function | Wasm self samples % | Actual Node Liftoff / hot TurboFan bytes |
| --- | ---: | ---: |
| 8335 `$gl_sw_lod_sample` | 38.666 | 3072 / 9600 |
| 9430 `$viewport_draw_textured_span` | 14.373 | 11200 / 13184 |
| 1094 `$th_fpu_mem_ro` | 7.045 | 9664 / 8896 |
| 9411 `$d3dim_bilerp` | 4.729 | 832 / 320 |
| 8227 `$gl_sw_border_sample` | 4.702 | 2304 / 3712 |
| 646 `$th_load32_rop` | 2.101 | 640 / 1344 |
| 8396 `$gl_sw_blend_rgba` | 1.832 | 832 / 960 |
| 8340 `$gl_sw_center_triangle` | 1.776 | 2880 / 8448 |
| 647 `$th_store32_rop` | 1.385 | 640 / 1856 |
| 1091 `$th_fpu_reg` | 1.285 | 7808 / 3776 |
| 8582 `$glg_prim` | 0.908 | 4160 / 4992 |
| 9407 `$d3dim_texture_fetch_prepared` | 0.901 | 1152 / 576 |
| 9406 `$d3dim_address_texel` | 0.813 | 640 / 256 |
| 1093 `$th_fpu_mem` | 0.747 | 9536 / 7872 |
| 8226 `$gl_sw_border_tap` | 0.604 | 704 / 896 |
| 7831 `$gl_list_intercept` | 0.560 | 8448 / 12800 |
| 1180 `$th_load32_base_run` | 0.531 | 768 / 1536 |
| 620 `$th_add_r_i32` | 0.525 | 704 / 384 |
| 710 `$th_jcc_z` | 0.474 | 2112 / 1408 |
| 1175 `$th_test_jcc` | 0.432 | 1024 / 1728 |

All20 retain both tiers from the actual automatic-tier original450 Node24.18.1/V8-13.6.233.17-node.50 process, plus complete compressed JIT dump. `top20-native-path-map.json` binds names, module, image hashes and both optimized-shell captures. Fresh authenticated V8-15.7.57 and SpiderMonkey-C158.0 code preceded the sole candidate. Actual original START/END HOST GPS state has `NativeDevice.kind=software`, zero draws/nativeDraws/triangles at both endpoints,128 further uploads and128presents, and no new shader/readback activity. The presenter layer's `kind=gpu/api=gl-gps` describes presentation; the actual executor remains software. This interval has software raster sampling followed by upload/presentation, not GPU-bridge raster drawing.

The ONE candidate merges three repeated `unit` decisions selecting U/V/Q coefficients into one decision. Its overlay preserves the original selected leaf ASTs and U/V/Q access order, locals/declarations/non-code sections, FP operations/operands/order, payload transport, faults, guard/line/triangle/reentry/thread behavior and counters; only sampler8335 changes. It is not a retry of the frozen CLZ/floor/reciprocal/zero-lane/reassociation/source-negative prototypes.

Native inspection rejects adoption before any candidate original/quiet run. Current measured hot Node sampler already has one unit decision at0x68c..0x788 selecting all nine original globals; the paired eager Node C/V selection/transport instruction sequences are identical after branch-target normalization. Eager paired modules are compile-only evidence, not measured candidate execution: sampler12608->12672B; Liftoff3008->2944B. Actual automatic-tier control is3072/9600B, so eager sizes must not be substituted for measured hot code. SpiderMonkey retains three decisions in C and one in V (2117->2085B); newest V8 is12544B in both. Those compiler differences do not earn a hot Node saving. `native-coalesce-negative.json` records the exact native block and pins. No second candidate, production implementation, new original candidate qualification, FP99/16110-crossing claim, or quiet C/V/null round follows this already-eliminated lever. Earlier full qualification and successes remain historical and unchanged.

Diagnostic process CPU is USER34105409us + SYS720507us =34825916us on the shared ops box, including profiler/validation work. There is no paired CPU-time or instructions:u gain claim, no PMU PID/FIFO/enabled-running claim, and no browser FPS inference. No bench box was created: box/state/expiry/stop/delete are null.

Evidence and recovery: ignored `scratch/runs/serious-sam-cpu-20261217T6960/`. `control-source.json` pins canonical source; `candidate-source.json`, `coalesce-overlay.cjs`, `owned-source.patch` and the C/V binary patch recover the sole rejected variant without a source-tree copy. Keep original6900 recovery arguments and original module identity when restoring; use the independently compatible execution twin only as documented by `crossbuild-runtime.cjs`. The original recipe/recovery JSON is unchanged and `targetMet:false` remains honest. Offline analyzer failures (profile JSON loader, function-name mapping, GPS version framing) are retained with actual closures; each fresh metadata-only correction uses existing captured bytes, without replay or endpoint retry.

Focused checks retain exact C/V raw outcomes, all512MiB and all5150 original mutable-global words within each of Liftoff-only and TurboFan modes:102824 cases and3 eager faults per arm/tier, all literal and zero-packing/call assertions pass. The first aggregate mistakenly demanded cross-tier equality after all four children passed; the control already has different raw outcome hashes between tiers. That failed, closed/BOTH_EOF scope remains. A fresh metadata-only review compares the complete existing C/V records separately in each unchanged tier, without rerunning tests or projecting/canonicalizing outcomes. Three existing GL callers and eight x87/MMX callers pass both arms. All400 original generated cases compare C/V independently in each original mode; preexisting baseline case376/seed1144999785 is unchanged and remains disclosed, with no new bug inference. Actual unit-tier discovery and the Node24 flock full build pass; generated raw bytes equal the census control. All183 historical full-content rows and frozen continuation/capsule hashes pass, and the original metadata validator reports one authentic recipe with targetMet:false. Finite ordinaryALL3 phases keep the resource floors and3500ms handoff unchanged; no peer interruption. Only this dated note and the existing recipe README are published. Telegram delivery, ownership release/STOP and final lifecycle audit precede result.json, written last.

Strict publication pull advanced main through peer changes to CLI/recorder/application inputs while src/ stayed unchanged. `late-publication-source-provenance.json` records the exact source/read-input delta. Every census, native image, original control/HOST check and build retains its measured canonical a54f781bb identity. The later CLI source is not relabeled as tested, and no new-head runtime, candidate or PMU qualification is inferred. Foreign WIP remains untouched.

### 2026-12-17 — existing-local IP bookkeeping, CPU7176

[CPU7176 evidence and recovery](serious-sam-existing-local-cpu-7176-20261217.md):
the sole existing-`$g` encoding passes maintained sole1094 compatibility with
identical8i32+2f64 and fresh matched game-trained Node24 LF19→15/hotTF11→10
entry lowering; all400 x87 and both-arm production fault/raw/caller controls
pass. The full exactness harness then incorrectly self-compares the original
with `Q.compatible`, which requires distinct bodies, and closes1 before any
WARP/guest instantiation. No retry or adoption follows; complete original450
raw/internal-checkpoint/native lifecycle gates and quiet CPU measurements
remain unearned. This is bounded harness nonadoption, not a semantic or CPU
negative. Physical source is unchanged and no box was allocated.


### 2026-12-17 — original identity repair, exactness earned and RAM-limited quiet experiment, CPU7236

The identical7176 sole1094 existing-`$g` original-IP encoding remains **unadopted**. Full original-route exactness and fresh build/focused controls pass, but the fixed60-sample quiet experiment stops at54 after the local RAM guard. Final six SpiderMonkey samples never ran; no instruction gain or complete performance acceptance is claimed. Physical06 remains unchanged, and no code/test is published. This is Windows98 emulator CPU/memory/fault compatibility and performance work: base-register load first, IPadvance before displacement access/fault, displacement from originalIP, existing`$g` only until unchanged group initialization, identical8i32+2f64 locals. No extra-local7116, second lever or checker change.

Ignored evidence is `scratch/runs/serious-sam-identity-gate-cpu-20261217T7236/`. All335 sealed7176 artifacts and protected6992START6900END7072Aend bases are reauthenticated. New literal-original self-identity follows the maintained qualifier's existing exact-byte branch; distinct C/V still use unchanged `Q.compatible` and every noncode/local/name/layout guard. Ten controls pass original-self oldRED/newGREEN, distinct positives and wrong-byte/noncode/local negatives. Original7176's pre-instantiation failure remains sealed. Own metadata/caller/schema/fingerprint failures are preserved with demonstrated controls and fresh scopes; they are not candidate semantic/performance negatives.

`exact-warp-proof.json` passes original/C/V/exact-byte-null on unchanged original450:451 marks19251..19701,8908runCalls/84654105blocks/128presents, strict FULL plus original GHASH, complete512MiB and all7003 actual raw globals across both instances at START/originalMARK/actualEND. All99 FP globals are checked at **1224532** actual call/return crossings per WARP arm, derived from612266 calls, without truncating to historical16110. No masks/reset/NaN normalization/new semantic maps are used.

The first native fingerprint failure came from an added --crossing-window argument. Closed `native-exact2` then added --snapshot-retranslate, absent from original6900's authenticated capture command, and its original-only END differed by1305145 memory bytes/950 pages/114 mutable cells. ROOT7260's argument facts plus `native-argument-controls.json` prove oldRED/newGREEN without changing expected state or checkers. Interim docs commitab5d90c6281031fbc0138af4c6b3685318ebe204 reported that then-unestablished boundary; its failure and unique snapshots remain retained. Fresh `native-exact3` uses the actual original invocation and passes seven scopes: originalA and C/V A/C/R. Complete non-META saved END/MEMM/GLOB/HOST/API/GPS and selected PNG match sealed original; continuation/roundtrip comparisons pass. Full runs complete8908calls/84654105blocks/128presents with **1224726** actual FP99 observations (612363 calls). Four actual Workers per scope exit and have awaited termination joins; roots close0/BOTH_EOF/no survivors.

`transaction-branch-proof.json` pins source, actual decision stacks and save calls. Unchanged original/C/V all return false from actual needsTransaction and execute zero lexical internal rollback checkpoints. All raw globals at actual save/report points match. This authenticates the branch actually taken; it does not claim a positive transactional checkpoint or rollback. Native START/MARK/actualEND placements stay distinct from WARP placements and the sealed saved END. Original capsule and compatible execution twins, including common previously adopted8335, also remain distinct. This component proof does not claim Q.loadInputs or an original450 current-producer manifest; the carried calibration host manifest's five changed files remain disclosed.

Fresh Node24 flock full build reproduces exact7176V a92fc378e1494defd512d6ed1e4c08ef40082cf28781846f1c39171cf82c9957, then restores canonical generatedC. Both-arm production raw80/fault/caller controls, all400 generated cases independently within both original modes, and the six-case base/displacement fault/wrapping-IP/alias regression pass; actual unit discovery finds the standalone test. Preexisting baseline case376/seed1144999785 stays unchanged and disclosed. The restored untracked test is retired only after a fresh fsynced patch plus actualNEWpath byte-exact recovery proof; no code/test adoption follows incomplete performance qualification. Portable original/C/V/null dry execution also passes after a demonstrated export-only observation/transport caller repair; the earlier pre-instantiation export7 failure remains closed.

The quiet plan fixes five interleaved C/V/exact-byte-null repetitions on Node24V8 and SM163Ion, both all inherited threads and main/no-inherit. At **2026-12-17T12:01:02.151Z** the local guard samples **2488.84375MiB <2500MiB**, sends SIGTERM and closes the driver143/BOTH_EOF/no leak. This is an actual resource stop, not an emulator or CPU counterexample. Fifty-one samples had been copied back; the independent sibling watchdog retrieves the in-flight Node main triplet at its actual watchdog-17 paths, yielding **54 valid samples:30 Node (five repetitions),24 SM (four)**. A transient pre-production download404 is retained; cleanup later retrieves every unique phase17 file and verifies all SHAs before archive. No old command endpoint is contacted after closure. Final SM all/main fifth repetition (six samples) never launches. No sample is discarded/replaced/resampled, no second box or experiment follows, and the frozen60-sample arithmetic gate is not run on partial data.

`partial-quiet-proof.json` authenticates all54 literal production records, original producer hashes, complete original state/work, hardware instructions:u type/config, actual target PID/start, real FIFO ACK, positive equal enabled/running, actual inheritance and closure. All30 actual measured Node processes retain game LF19→15 (9664→9600B, memory11→9) and hotTF11→10 (both8896B, memory5→5/frame0x80), plus full losslessly recovered JIT dumps. All24 actual SM163Ion processes retain17→15/memory11→10,7149→7141B/frame0x60 and full recovered native images. Historical7176 V8/SM158 captures remain separate; installed d8-16.2.40 is not a measured performance arm. These native facts and partial counters establish no CPU-time/instruction-gain/FPS/ARM/wider-corpus or no->1%-regression claim.

Own boxbx_ckbr9eta is verified **ARCHIVED2026-12-17T12:03:27.216Z**, stop receiptstop_e67f9473e7e9ef29/completed, delete=null, after unique SHA-backcopy. Lease expiry was14:03:40.736Z; final GET's createdAt reports11:03:40.377Z (359ms earlier than create receipt), giving verified expiry14:03:40.377Z; both identities are retained. Actual CPU/core/engine/module hashes are recorded. Independent guard exits0; keeper exits143 for the resource stop; both are actually joined/BOTH_EOF/absent. No peer interruption/floor reduction/extension occurs. All heavy local phases use finite ALL3, original13:59:19.478Z admission cap,4500MiB/2100000000B entry,2500MiB/1610612736B continuous floors and global+sampled3500ms handoff. Low-memory serial literal text-artifact retirement frees498258238B only after fsynced gzip, actualNEWfile exact reconstruction and durable proof before raw unlink. Native binaries, protected/peer files and sealed7176 helpers remain untouched; new metadata readers expose identical original bytes. The never-admitted full audit queue is retired only because its complete60-proof prerequisite became impossible, not due to busyness.

Precise missing gate: **complete unchanged fixed60-sample quiet C/V/null experiment, specifically six final SM samples, and its gain/null/spread/every-V/no-regression gate**. Source adoption and a physical adopted-source build remain unearned. Only these two dated documentation sections are published. Recipe.json/recovery.json and targetMet:false, prior scopes and Spel/H3/peer WIP remain unchanged. Git plus exact own patches, relevant sealed binary patches and RECOVERY.md recover this separate run without source-tree copies. Final publication, preservation, watcher/custody cleanup and ownership release precede result.json LAST. No deployment/DESKTOP_APPS.

### 2026-12-17 — custodian provenance and recovery-cap prerequisite, CPU7380

The same7176/7236 sole1094 existing-`$g` optimization remains unadopted. Evidence is `scratch/runs/serious-sam-custodian-cpu-20261217T7380/`. This task authenticates retained Win98 emulator CPU/memory/fault evidence; it does not rerun the closed originals or reuse the archived7236 box or its54 samples.

The7368 pin failure is explained byte for byte from the7320 session's recorded file additions and transformations, evaluated against an in-memory filesystem only. Its12:31 freeze pins custodian3843B/SHA853fc5cdbc12d636471167c656042e9f93a9b9bbb1e678ec15a893ac9dd3e6b7. A12:35 cleanup revision produces4142B;12:43 allocation-uncertainty handling and the v3-control reference produce the retained4166B/SHA4d9d8e2aa4f319ad7dd7696f96389fcd027850bcd7c6563032ca291fb6e78f91. Phase, watchdog and production-verifier revisions also exactly reconstruct their frozen and current hashes. The original freeze and failure remain unchanged. A new version-aware caller proves oldRED/newGREEN and rejects altered current bytes and invented historical pins; it does not replace the old pin with an unchecked current hash.

`control-byte-map.json` identifies the exact helper versions used by eight historical control receipts. Resource, watchdog, mock streaming and fake stdio controls have their literal scopes. None proves execution of either custodian version or the production allocation phase. New exact-text virtual custodian controls demonstrate the old incorrect `cleaned:true` on uncertain allocation, the retained version's `parentFinished` handoff, partial-backcopy recovery and the complete20-phase orchestration. Fresh task-owned process controls independently pass slow/queued-peer/resource-veto/dead-parent/partial-copy, watchdog queue/join, transport and protocol checks. These are synthetic controls, not remote custody or PMU measurements.

`authentication-v2.json` reauthenticates canonical inputs, physical06,335 sealed7176 records, protected bases, module/null/sole1094 identities and all four earned everymark proofs:452 full512MiB/all7003x2 points,451 original marks,FP99 at1224532 crossings. The retained comparison's actual job names `everymark-compare-v2`, not the caller's constructed `everymark-compare-queue-v2`; preserved oldRED/newGREEN receipt resolution fixes only the new reader. `native-authentication-v3.json` authenticates the unchanged seven native scopes, actual Worker/EOF closures, arguments and exact compressed snapshot bytes through nested recovery recipes. Reader failures on a retired intermediate base and a genuinely null R-scope report remain retained with causal controls. No game execution or expected-state change follows them. Actual false transaction decisions/zero rollback stay their earned scope; no positive rollback, Q.loadInputs or current-original-producer claim is added. Both old worker cancellations remain SIGTERM/senderUNKNOWN with absent author results; old WIP remains PARKED readonly.

The original post-cap recovery prerequisite remains negative and preserved: exact historic watchdog/resource-phase text rejects recovery at13:59:19.479Z before backcopy/archive. Fresh versioned helper controls separate local-original admission (unchanged13:59:19.478Z) from remote/recovery deadlines within the original10200/10800s lease and server expiry. OldRED/newGREEN deadline controls, actual V4 resource/watchdog EOF and join controls pass with unchanged ALL3 floors, fair global+sampled3500ms and actual child close. These controls do not establish remote custody by themselves.

Two fresh preallocation scopes close before any allocation request or sample. V4 lacks the locally copied authenticated everymark proof; V5 fails module loading because its require names nonexistent resource-phase-v5.cjs. Both failures remain retained. Exact proof-copy and actual CommonJS prologue controls demonstrate the respective caller corrections without executing guest code. The wholly fresh V6 fixed60 experiment then uses its pinned caller and independently armed finite watchdog; upload/setup close with verified backcopy. No old54 sample or original replay is used.

V6 obtains **21 of60 samples** across seven complete triplets: Node24 all/main repetitions0 and1, SM163Ion all/main repetition0 and all repetition1. Each retained sample passes exact original work/state, hardware instructions:u with real target/FIFO/coverage/closure, measured native lowering and SHA-backcopy. Actual Node LF19→15/memory11→9 and hotTF11→10/8896B/frame0x80, and SM17→15/memory11→10/7149→7141B/frame0x60, retain their measured scopes. No partial gain/null/spread acceptance is calculated. The remaining39 samples never launch. Complete60 arithmetic, gain/null/every-spread/every-V/no-regression, source adoption and adopted-source build remain **OPEN**.

At14:40:58.649Z production7 queues after actual release of phase6. Real free disk is below unchanged2100000000B entry; ten actual500ms samples confirm nonadmission. The worker deliberately cancels only its verified own pending queue PID1811667/start134449776 with SIGTERM at14:42:10Z, before its unchanged finite deadline. It has no admission, guest child or slotFD. This is a known-sender bounded resource cancellation, not deadline expiry or a failed measured sample. Queue closesSIGTERM/BOTH_EOF/absent; custodian closes1/BOTH_EOF/absent; independent watchdog closes0/BOTH_EOF/absent. No floor change, peer cleanup/interruption, sample replacement, launcher bypass or source change follows. The readonly duplicate inspection finds only1400832B potential savings and makes no storage mutation.

Own box **bx_fmcafhar** is verified **ARCHIVED14:42:12.782Z**, receipt **stop_65b466cce93168a4/completed**, after every unique completed phase and setup file is SHA-backcopied and losslessly packed with recovery proofs. Create receipt gives14:19:20.284Z/TTL10800/expiry17:19:20.284Z; archiveAfter17:19:19.747Z and final GET createdAt14:19:19.731Z imply earlier17:19:19.731Z expiry and are retained literally. Independent watchdog16:41:00.737Z and original remote lease16:31:00.737Z remain earlier; delete=null. Only this dated documentation append is published. Physical06, old parked runs, peer WIP and source/test adoption remain unchanged. No CPU-gain, wider-corpus, FPS, elapsed CPU, ARM or deployment claim is made.

Exit cleanup removes only duplicate synthetic fixture copies, retaining authenticated control inputs, every authored failed partial and explicit copy-back recipes in fixture-retirement.json. A separate final full-byte audit has a fresh90s admission bound; it never enters ALL3 because free disk remains below2100000000B, then closes1/BOTH_EOF/absent with no child. That final full-byte audit is **UNEARNED**. The metadata inventory carries the actual per-phase SHA/readback receipts and labels any unrehashable entries; it does not claim a fresh whole-tree verification.

### 2026-12-17 — lossless native-evidence storage repair, CPU7460

This is storage engineering for Win98 emulator CPU/memory/fault compatibility and performance evidence. Run: `scratch/runs/serious-sam-evidence-footprint-cpu-20261217T7460/`. CPU7380's packer compresses large JSON/log/text, but retains each actual native JIT dump gzip independently. Its backcopy authenticates each compressed file before packing. Neither old helper nor any protected run, input, donor base or archived box is changed here.

`tools/evidence-delta.cjs` adds `pack(targetGzip, donorGzip, newArchiveDirectory, provenance)` and `restore(archiveDirectory, donorGzip, newOutputDirectory)`. Content-defined decoded chunks (32–1024 bytes) retain literals or SHA-indexed donor offsets without normalizing any byte. The delta is gzip-compressed; its manifest pins the original target gzip, decoded target, donor gzip, payload and caller provenance. Recovery verifies donor/payload pins, reconstructs the raw bytes, recompresses at gzip level6 and checks the **original compressed SHA and length, including headers**. Packing additionally byte-compares an actual NEW-path reconstruction before its final `proof.json`. Unsupported gzip byte representations reject and retain the input; equality of decoded content alone is insufficient. Recovery requires the completion receipt. Use the recorded Node24/zlib environment, and always verify the resulting compressed identity.

Streams use64KiB reads; raw inputs are capped at32MiB, donor indexes at262144 entries, chunks at1024 bytes and manifests at64KiB. Payload/output writes have byte limits. One decoded donor is held in an exclusive recovery directory for random access, then removed. A caught failure removes only the newly created transaction directory; an interrupted writer may leave an incomplete directory, which cannot be restored as a completed archive or overwritten by retry. Inputs are never removed by the helper. A caller may retire only its owned staging copy after the returned reconstruction proof. Keep donor gzip files pinned and available; there is no fallback to an unpinned donor. No launcher, resource admission, metric, oracle, native lowering or candidate source changes accompany this representation.

The actual seven retained game triplets supply21 gzip files, each rehashed against its original7380 backcopy receipt. NEW regular donor copies (V8 control, V8 candidate, SM) are independently checked and made read-only. Each NEW target staging copy passes pack's byte/SHA comparison and a second independent NEW-path restoration before only that staging copy is retired. All21 protected source files still match their original pins afterward. Native gzip storage is **41132687B before,17870730B after**, including5793316B of pinned donors and12077414B of archive/receipt files: **23261957B saved (56.6%)**. These savings describe a new representation, not reclaimed space from protected7380. Every literal, original compressed identity and sample provenance remains recoverable.

`native-measurement.json` records actual sequential storage; the10ms sampler sees29899650B logical/30191616B allocated peak for the task directory and minimum free2056060928B. `peak-contract.json` accounts deterministically for every retained archive, the one staging target, one decoded donor and one compressed NEW-path reconstruction:29860994B native-file peak, plus a1MiB ancillary reservation, covers the observation. The helper also records a conservative per-operation bound independent of compression ratio. Repeating the observed21-file distribution to60 illustrates117030999B native gzip becoming41081084B retained/50301218B peak; this is **a projection, not a bound for39 unlaunched files or the rest of the evidence**.

Focused discovered unit test `test/test-evidence-delta.js` covers shifted content, exact gzip headers, missing/corrupt donors, payload corruption, failed raw reconstruction, existing-output preservation, finite index rejection, deterministic archive bytes/bounds and a real SIGKILL during writing with both inputs intact. The actual-game storage checks are run-local rather than tracked tests reading scratch evidence. Node24.18.1 focused tests and physical `flock /tmp/wine-build.lock bash tools/build.sh` pass. Git plus exact owned patches remains the source archive; no source-tree copy is made.

At the final storage admission observation, actual free disk is2067329024B, **32670976B below unchanged2100000000B entry**, before fresh inputs or retention. Sustainable space for a wholly fresh60 is not established, so no box or game/performance process is allocated. CPU7380 prerequisites are not promoted to a new experiment authentication, and all complete60/exactness/native/performance/no-regression/adoption gates remain OPEN. Same1094 remains unadopted; old7320/7368 cancellations remain senderUNKNOWN. Box ID/state/expiry/stop receipt are all null. No deployment.

### 2026-12-17 — per-phase delta/backcopy integration and bounded storage controls, CPU7484

This is Win98 emulator CPU/memory/fault compatibility and performance evidence engineering. The same7176/7236 sole1094 existing-`$g` candidate remains **unadopted**. Evidence and NEW run-local helpers are in `scratch/runs/serious-sam-delta-pipeline-cpu-20261217T7484/`. Main was pulled first, preserving peer WIP. Published `bf034f832`'s maintained `tools/evidence-delta.cjs` and its test are unchanged. No old game/everymark/native scope is rerun, no old21/54 samples are reused, and no archived box is contacted.

The new `phase.cjs` calls the new `backcopy.cjs` consumer directly after the production command and before production/native review. Its signed-URL stream adapter supplies the literal producer manifest and files to `pipeline.cjs`; packing is inside receipt production, rather than a later footprint survey. The consumer pins source/runtime/zlib, production bytes, each original input and compressed gzip identity. It retains one permanent donor per V8-control/V8-candidate/SM group, calls the published delta helper, and requires a second independent NEW-path byte comparison and SHA reread plus a durable recovery recipe before retiring only its staging/proof files. Literal text/log/bin packing and multipart recovery keep the original byte identity. Measured evidence status and engine-closure fields remain the producer's actual fields; storage recovery does not invent process joins or successful measurements.

`Store.open` and finite transfer attempts let a later recovery process authenticate already packed item payloads/donors and reuse their prior NEW-path proofs without downloading or retaining another full native dump. Interrupted staging/partials remain in their own attempt directories. The phase-review adapter retains the exact pinned existing production/native checker source and exposes recovered original files to it; full SM native gzip reconstruction is transient for that review. **Backcopy/packing/recovery execute in the synthetic controls below; the production-command/native-review seam and remote custody remain unexecuted.** The new phase is not qualified for a fresh experiment.

The first ordinary control queue closes1 before admission because the inherited guard tries to read an absent lease file for the new storage-only phase. The failed caller is preserved; the new storage-phase branch corrects that file lookup without changing original/remote/recovery deadlines or any floor. Its separate corrected queue then expires its finite120s admission deadline, also before any test-child birth. Both queue children have actual awaited close, both EOFs and absence observations; absent PIDs alone are not used as joins. Neither refusal is relabelled passed.

At15:16:26Z the coordinator explicitly corrects its inherited task requirement for **these zero-emulator synthetic controls only**, authorizing a NEW finite bounded source/storage caller above the owner's1500000000B free-disk floor. Heavy benchmark/original/upload/full512/native phase guards remain unchanged. The new60s caller uses96MiB old-space/4MiB semi-space,256MiB RSS and16MiB staging vetoes, actual continuous disk/RAM sampling and `tools/native-supervise.cjs`. `control-pipeline.cjs` then **passes** actual local HTTP streaming through the same new `backcopy` consumer, filesystem delta/literal/multipart packing, exact NEW-path byte/SHA recovery, corrupt/missing donors, interrupted transfer, newly opened-store recovery, abort-before-write, donor reuse and cleanup. Completed-store recovery makes only the pin HTTP request, without another native download. These are run-dependent synthetic controls, not tracked tests or measured game samples. The actual child closes0/BOTH_EOF/awaited join/no leaks.

A separate finite synthetic writer is stopped by an authored resource veto during an actual staging write. Its65536B partial matches the retained deterministic input recipe; no successful backcopy receipt exists. Actual SIGTERM, both EOFs, awaited join and no survivors are recorded. Normal control observed peak is511917logicalB/557056allocatedB and104439808B RSS; resource-stop RSS peaks54210560B. A conservative sum of all finite-control writes, including retired staging and reconstruction bytes, bounds logical storage at3891431B and allocation at4940007B. Those bounds concern these exact fixtures only; sampling alone is not used as proof of peak, and none is projected to future60.

Ten finite storage samples and the earlier queue receipts are retained in `storage-admission.json` and `controls-admission{,-v2}/`; their earlier control-unexecuted label is historical. `pipeline-control-summary.json` and actual supervisor receipts establish the subsequent control results. Actual disk remains below the unchanged2100000000B benchmark entry floor. Continuous2500MiB/1610612736B, ALL3 custody, global plus sampled3500ms handoff and the old local-original cap remain unchanged for actual heavy phases. Parser/write/concurrency ceilings are recorded as implementation limits, not a sustainable complete60 bound. CPU7460's exact21-file recovery and56.6% representation reduction retain their original scope; its extrapolated60 remains explicitly not a bound. Headroom7476's separately owned artifacts and claims are untouched.

Consequently no benchmark box, sample, guest original, adoption build or deployment is launched. The complete wholly fresh60, sustainable full-run storage plus transient recovery/evidence, fresh source/prerequisite authentication, actual measured native lowering, exactness, gain/null/every-spread/every-V/no->1%-regression and physical adopted-source Node24 flock build gates remain **OPEN**. Remote production/native-review integration and independent finite box watchdog/backcopy remain unexecuted. Node24 syntax checks cover all new run-local helpers; no maintained code/test change, unit-discovery claim or full-build claim follows. Only this dated documentation append is published. Box ID/state/expiry/stop receipt are null; recovery notes, exact own helper patches, queue failures/joins, Telegram receipt, watcher close, inventory and `result.json` LAST preserve the task's actual outcome.

### 2026-12-17 — durable command/terminal recovery and bounded fresh-run failure, CPU7644

[CPU7644 detail](serious-sam-durable-recovery-7644-20261217.md) records published
`4c7da2105` command identity/disposition custody, terminal-publication waiting,
unique regular-file plus endpoint-metadata recovery, and finite watchdog failure
semantics with real controlled-child production-seam tests. The wholly fresh
experiment stopped at the frozen80MiB retained-store guard:30 reviewed/33
produced samples, no complete60 qualification, gain calculation or1094 adoption.
All unique setup+11-triplet evidence (556 regular-file checks/99 metadata rows)
was verified before both actual task boxes were archived. The live watchdog
joined1/BOTH_EOF/absent with `pass:false, cleaned:true`, preserving the failed
recovery. No old samples, boxes or UNKNOWN signal diagnoses were reused.

### 2026-12-17 — sole1094 preparation and recovery admission failure, CPU7752

[CPU7752 detail](serious-sam-cpu-complete-ab-7752-20261217.md) records exact
candidate source/module authentication and a passing locked Node24 build.
The published recovery guard refuses allocation; a complete read-only decode
of all43 permanent bases finds no zero pages for sparse recovery to save.
No complete fresh60 batch is admitted, no performance result is added and no
CPU source is adopted. The note preserves the author's scheduling error: the
scan/build preceded explicit handoff, and the build caused Spel's lock refusal.
No box is created; ID/state/expiry/stop receipt are null. Old7704 remains closed.

### 2026-12-17 — bounded exact review decoder, CPU7760

[CPU7760 detail](serious-sam-streaming-review-cpu-7760-20261217.md) records the
published opt-in Node dictionary decoder, complete378-object/43-base cold
byte/SHA recovery, measured working buffers, focused controls and locked build.
Review avoids the raw disk base; ingestion retains its original donor temporary.
Fresh CPU preflight refuses the unchanged2.1GB entry floor. No fresh60, box,
performance result or1094 adoption follows; both author caller failures remain
preserved alongside the successful correctness evidence.

### 2026-12-17 — source-offload recovery prerequisite unavailable, CPU7772

[CPU7772 detail](serious-sam-cpu-headroom-and-ab-7772-20261217.md) records the
retained296,049,152-byte UT2004 KEEP source, unavailable Mac mirror transport
and unearned independent NEW restore/authorization. Its restore exceeds the
initial512KiB SOURCEONLY allowance; H3 then Spel heavy priority is preserved.
Existing proposed fallback targets remain protected or unknown. No headroom
operation, fresh60, box, performance qualification or1094 adoption occurs.

### 2026-12-17–18 — bounded dictionary ingestion trial, CPU7784 (unadopted)

[CPU7784 detail](serious-sam-ingest-dictionary-cpu-7784-20261217.md) records real
Node24 dictionary compression, expanded focused controls, unchanged historical
defaults and a complete378-object/43-base production-path allocation census.
The fresh ingestion/cold-recovery run reaches its fixed300-second deadline:
293 objects have both cold every-byte/SHA receipts; full378 remains unproven.
The implementation stays uncommitted and unadopted, with all failed/partial
evidence retained. No author locked build, CPU adoption, fresh60, box or cleanup
follows. Candidate1094 remains unadopted; Mac5607/5608 remain pending.

### 2026-12-18 — ingestion write batching trial, CPU7796 (unadopted)

[CPU7796 detail](serious-sam-ingest-throughput-cpu-7796-20261218.md) records
an authenticated bounded write-batching change and meaningful guard/default
checks. Identical fixed work reduces whole-scope checks17→3, but the ONE fresh
full378 attempt stops after37 durable proofs: a nine-extent payload uses4,096
more physical bytes than its rounded encoded-length census ceiling. No bound
waiver or retry follows. All843 historical pins remain unchanged; all old69/293
partials remain unqualified. Source stays uncommitted/unadopted; no conditional
build, CPU gain, game/box/fresh60 or1094 adoption is claimed.
