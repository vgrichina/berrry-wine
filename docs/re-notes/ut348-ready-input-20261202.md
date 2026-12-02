# UT348 ready screen: ordinary Fire reaches guest input processing

Task `T-c2cdfca7`; evidence `scratch/runs/20261202-ut348-ready-input/`.
The original MorpheusDEMO ready prompt still persists. This investigation
establishes guest consumption beyond message delivery, but finds **no supported
Windows input semantic divergence** and makes **no emulator/controller fix**.
`UT348-READY-FIRE-NO-TRANSITION-20261202` remains open, now bounded after the
guest engine's input processing call rather than at host delivery.

This is emulated Windows input for an original game inside the emulator,
never capture of real-user input. Disassembly and code reads below establish
the emulator compatibility boundary. No guest/INI/registry/memory patch,
console command, cheat, GetCaps investigation or rejected-action retry occurred.

## Identity and the finite reproducer

The predecessor is [ut348-current-gameplay-20261202.md](ut348-current-gameplay-20261202.md),
published in `4cfa57bda`. Its original 600 media files were rehashed here:
all sizes and SHA-256 values match. The manifest remains 598 sidecars; its
stock Morpheus import/remap closure was not reconstructed or changed.

The retained base module is still
`c7d901a17a2c9f4ab013cce07ea00e6e36ee6aab7f5cced0df803414a40eee95`.
The predecessor's 152 compiled-input comparisons all match its original
launch manifest. Current changed WAT inputs are not substituted for that module.
Before restore, the recorded 401-file source manifest was compared with this
tree. The only host difference was `lib/guest-rpc.js`: MIDI caching inside
`createWorkerImports`, outside the cooperative `--no-threads` route. Its exact
diff is retained. Host, CLI, renderer/input, generated region map and remaining
recorded host paths matched. Source manifests and binary dirty patches bind
the observations to Git; no source tree or media copy was made.

The first finite scope attempted the pinned predecessor `terminal/world.wasnap`
at 671. It refused **before restore/execution** because its fingerprint also
requires the original `--save-vfs` destination. This run omitted that output
flag to avoid overwriting the predecessor's sealed VFS evidence. The failed
scope's log and native exit 1 / `leaked:false` receipt are retained. The
fingerprint was not bypassed or changed.

A fresh registered original route therefore earned `fresh-world.wasnap` at
671, four instances, 19 host parts, fixed 512 MiB shared memory. It uses
`ut348_demo`, `DM-MorpheusDEMO -window`, registered OpenGL, cooperative
100000-block batches, 20 ms guest ticks and seed 42. There is no `--real-ticks`,
alternate renderer or configuration override. One common weighted slot and
`tools/native-supervise.cjs` bound each runtime. No live control endpoint was
created or contacted.

The one ordinary balanced event is renderer mouse down at (320,240), batch
672; up at 682; finite stop at 689. The trace scopes repeat this same event
only to inspect successive guest consumers, not to try more input schedules.
`fresh-trace-job.json` and the subsequent job JSONs contain literal argv;
`node scratch/runs/20261202-ut348-ready-input/job.cjs <job.json>` runs each
with the common slot wrapper and finite native supervisor. Continuation jobs
load this task's fresh snapshot and retained predecessor base module.

## What the guest actually consumes

`fresh-trace/output.log` proves PeekMessageA returns the mouse down tuple
`{hwnd:65539,msg:0x201,wParam:1,lParam:0x00f00140}` and DispatchMessageA is
entered. Release is the balanced 0x202 tuple. This alone is delivery evidence.
The subsequent observations add processing evidence:

1. WinDrv calls `GetKeyState(1)` twelve times while held; each returns
   `0x8000`. `consumed-branch/output.log` records actual guest block entries
   at runtime `1146497e`, EAX `8000`, EDI `1`, then `1146498f`, with the
   tested byte result `80`. Original WinDrv `1110997e` tests `AH & 80` and
   takes its existing-key-still-down branch. The current press state is
   observed by guest code; it is not inferred from host enqueue logs.
2. `fire-consumer/output.log` records actual execution of
   `UWindowsViewport::CauseInputEvent`, original `11108e00`, runtime
   `11463e00`. Key is 1. Its downstream engine call returns EAX **1** for
   both the press (action 1) and release (action 3), recorded at original
   `11108e4e` / runtime `11463e4e`. The release path also returns normally.
3. `engine-event/output.log` follows the press into `UEngine::InputEvent`,
   original `10374560`, runtime `10d8a560`. Its script/console event's handled
   field is zero, so it takes `103746e4`, calls the input preprocessor,
   observes return 1 at `103746f5`, calls the input processor at `10374718`,
   observes return 1 at `1037471b`, and takes the handled return at
   `103746cc`. These are actual guest branches, not a stub success claim.

WinDrv's original export thunks, the runtime code dumps and engine vtable
entry establish the module arithmetic. WinDrv delta is `035bb000`; Engine
delta is `00a16000`. No compiler-placed emulator region address is assumed.
The first engine-address calibration used an incorrect inferred delta; its
zero-hit trace is retained and excluded. The vtable points to runtime
`10d17573`, matching original Engine export `10301573`, whose original and
runtime thunk both jump to the input-event body named above.

The original `User.ini` binds `LeftMouse=Fire`, `Alt=Fire`, and
`Fire` to `Button bFire | Fire`. Those unchanged bytes do **not** prove which
command string or player/script consequence was consumed at runtime. That is
the remaining boundary: accepted guest key/action processing versus actual
Fire command/player-state/match transition. No claim is made that bFire changed,
a match started, the player moved, a weapon fired, or the game is playable.

No GetDeviceState/GetDeviceData/Acquire/SetCooperativeLevel calls appeared in
the bounded ready-screen trace. That is an observation about this window,
not an assertion that the game never uses DirectInput. The polling main
instance's recorded focus is zero; the predecessor's T1 focus/capture 65539
does not establish this main instance's focus. No focus/capture/cooperative
level override was used, and focus mismatch is not promoted to a cause:
the actual mouse press and release reach the guest engine processing above.

Microsoft documents [GetKeyState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeystate)
as queue-dependent state and [WM_LBUTTONDOWN](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-lbuttondown)
as a client/capture-routed message with MK_LBUTTON in wParam. The observed
mouse values and branches do not establish a violation of those contracts.
[DirectInput GetDeviceState](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417897(v=vs.85))
requires acquisition and a matching format; there is no evidence here of a
failed DI poll to repair. GetAsyncKeyState was also included in the API filter.

## Checks, limits and closure

The fresh and final frames were personally inspected: textured original world,
animated sign, same ready prompt and camera. No gameplay A/C/R, ten-guest-second
WARP, complete END/fullhash/count qualification, all-instance presentation
denominator or quiet benchmark queue entry is earned. Exit presentation counters
include restored state and are not a window denominator. No CPU/FPS claim is made.

The full locked build passes. Two optional existing focused fixtures fail and
are explicitly not reported as passing: untracked foreign
`test/test-keyboard-state-snapshot-contract.cjs` cannot compile its extraction
(`Unknown global '$input_sync_toggles'`); `test/test-api-exit-observer.js` lacks
`traceApiOn` in its extracted VM context. Neither file was edited. The task-local
evidence check asserts the actual delivery, returned values, guest branches,
original media hashes and native scope closure; it reads retained logs and
lives only in this ignored run, not in the tracked tests.

The first module-relative/interior and absolute-entry breakpoint calibrations
did not emit trace-at records; they are excluded from guest-consumption proof.
The range traces above provide the positive observations. Tracing is diagnostic
and no timing quantity is drawn from it. During the later scopes another owner
changed `test/run.js` only to add WARP export-scan options. The end manifest and
patch retain that difference; these runs requested no replay recorder. This is
not an immutable host/gameplay performance qualification.

All eight runtime scopes are closed: the pre-restore fingerprint refusal exits
1, the seven executed scopes exit 0, all with `leaked:false` and tracked PIDs
absent. Earlier predecessor SIGTERM/ctl143 causes remain UNKNOWN and closed;
none of their endpoints was contacted. The owned finite board watcher is also
closed before sealing. No benchmark box was created: box ID/state/expiry,
create/delete times and stop receipt are all null. Foreign WIP is preserved.
Preparation remains blocked and unqueued. Evidence is sealed with `result.json`
last, ownership is released, and this single task stops without a speculative fix.
