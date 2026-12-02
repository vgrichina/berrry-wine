# AoE II Coastal input admission, 2026-12-02

Tasks T-5c9f3a19 and T-797f7d86; registered app `aoe2` only.
**Open blocker: AOE2-HOVER-PUMP-STARVATION-20261202.** A fresh current-main
Coastal run reaches the original map. H selects the Town Center; C spends
food 200 → 150 and starts villager training. Ordinary mouse selection still
fails. The mouse button messages remain in the host queue, before guest
button handling. Responsive-unit gameplay and a perf-suite capsule are not
qualified. No emulator fix was demonstrated in this finite investigation.

Evidence: `scratch/runs/20261202-aoe2-responsive-units/`.
This is emulator compatibility engineering. Original guest disassembly and
input tracing were used only to establish what the emulated Windows APIs
must deliver; no guest patch, cheat or forced success was used.

## Fresh provenance

The compiler admission commit is
`29512f483156f10a28b3de4a88503c06779ec0ad`, including the published Warcraft
III formatter change `1e65a8733`. The retained shared-checkout patches include
foreign WIP; this is not a clean-tree claim. All 96 registered media paths
were checked locally and matched the retained original SHA-256 and size
manifest. No media was downloaded or copied into evidence.

The named module was compiled afresh with `tools/build-compile-wat.js
--names`, under `/tmp/wine-build.lock`. All 152 actual compiler inputs match
before/read/after hashes; compiler fingerprint, read log and generated facts
are retained. Named and unnamed modules have identical non-custom sections.
Complete function/global identity maps pass the independent census.

- Named base: `a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
- Executed snapshot twin: `803a97010cc5c1a6d9de09547fd44ee1f348c60fd99d0737b8d87525a8bd1f7a`.
- Actual module compilations, host reads and media opens are guarded and logged
  in each scope's `runtime/` directory, including exact symlink aliases.

Historical module/snapshot/WARP artifacts were never executed. The earlier
AoE2 notes and media hash manifest were read as text only. Source inputs were
stable during this task's compilation; subsequent game scopes used the retained
fresh module and independently pinned actual host reads.

## Finite route and reproducer

`route2-command.json` is the exact successful from-boot vector. It uses
50,000 blocks/batch, 100 guest ms/batch, entropy seed 42, calendar origin
946684800000, and a bounded save at `1800+100`. EULA Accept is batch 30 at
canvas (161,433), then Single Player/new player/Random Map/Trial Coastal.
The fresh `S.wasnap` saved at exactly batch 1800, one instance and 19 host
parts. The reviewed `coastal.png` shows original units, terrain, Town Center
and HUD. No historical snapshot was restored.

`probe3-command.json` plus `probe3/commands.jsonl` reproduce the traced
selection failure from that fresh S. The controller starts frozen and enables
the existing API tracer after restore (`--trace-api-paused`, followed by
`{"action":"trace-api","on":true}`). Its ordinary inputs/steps are:

| Batch | Input or observation |
|---|---|
| 1800 | H down |
| 1802 | H up |
| 1820 | Move to canvas (170,267) |
| 1825 | Left down at (170,267) |
| 1835 | Left up at (170,267) |
| 1845 | Capture, queue inspection, then close |

Use the CLI controller's `{"cmd":"keydown:72"}` syntax; arguments are
colon-separated. Steps are ordinary `{"action":"step","n":N}` calls.
All exact commands, replies and finite supervisory deadlines are retained.
Ports in these logs are retired and must not be contacted. A new reproducer
must allocate a fresh unused port and fresh output scope.

The separate `probe2` uses the same point, H and C, a 20-batch left hold,
and a later period key. Its reviewed training capture shows food 150 and
villager training. The subsequent selection capture still shows the Town
Center. The period key queues behind the stalled mouse edges, so it does not
establish idle-villager selection in this task.

## Observed delivery and admission failure

The saved/native census contains the real top-level `0x1000f` with parent 0
and one hidden 1×1 EDIT `0x10010`, titled InputDisabledWindow. The deep-child
hit test at the unit returns 0. No phantom child or bad ancestry was proved.

Canvas (170,267) maps to guest (272,427), lParam `0x01ab0110`.
`WM_MOUSEMOVE` is dequeued and dispatched to `0x1000f`; `WM_NCHITTEST` also
reaches the guest. The renderer's `dispatched=1` means **queued**, as
`_dispatchMouseEvent` documents. Its generic “child of self” / “native child”
trace labels do not establish another child window or completed guest button
handling.

At batch 1845, read-only inspection records:

- Host FIFO: `WM_LBUTTONDOWN` (`0x201`, wParam 1), then `WM_LBUTTONUP`
  (`0x202`, wParam 0), both targeting `0x1000f` with the correct lParam.
- Pointer state for that window: `pending=true`, `nativePump=true`,
  `polled=false`, arrival guest ms 182000. Physical mouse buttons are up.
- CLI release hold floor is -1; the distinct coordinate-hover floor is 30 ms.
- No guest left-down or left-up dispatch occurs in the traced interval.

`lib/renderer-input.js`'s `takeInput` holds a coordinate press until pointer
arrival is acknowledged. For a `nativePump` pointer it deliberately refuses
to acknowledge the host's intermediate empty poll. `nativeInputPumpIdle`
acknowledges it only after native USER exhausts its unfiltered message pump.
The WAT empty GetMessage/PeekMessage paths emit that notification.

Here all **37** observed PeekMessageA calls are unfiltered
(hwnd/min/max all zero, PM_REMOVE), and all return TRUE: 30 WM_TIMER,
one key down, one key up, one paint, one mouse move, two NCHITTEST and one
SETCURSOR. None returns FALSE. The expected native idle acknowledgement
therefore never arrives and the button remains behind the hover barrier.
`input-analysis.json` and `analyze.cjs` independently verify those counts,
queue contents and missing button dispatch from the raw records. This is a
concrete admission-starvation reproducer, not evidence that the game rejected
an already-delivered selection command. A minimal general repair remains open;
no input flush, idle spoof, routing override or guest patch was attempted.

## Scope closures and qualification limits

Six finite native scopes used one global weighted emulator slot each. All
closed with `leaked:false`; recorded native PIDs are absent. Route1 exited 86
before loading the game because the task-local guard omitted the existing
`binaries -> test/binaries` alias. Exact realpath/hash alias binding corrected
that guard for the separate fresh route2. Probe1's controller typo was rejected
before input and the process was explicitly closed; its actual native exit is
0 after SIGTERM, correcting an earlier board label of 143. Probe2 and probe3
closed normally through the controller.

The final idle-first/right-ground probe4 encountered EADDRINUSE before control
readiness. No request was made to that port, no input was delivered, and only
the task's exact native PID was stopped. It was not retried. Right-click ground
movement remains unproved. Native process exit 0 does not change those failed
or incomplete scope outcomes.

The prior rejected temporary-file deletion was checked and excluded. No new
automatic-review rejection occurred. No foreign runtime/source file was edited.
Only this documentation is committed; no code/full-build qualification is
claimed.

The canonical recipe is a schema-valid `game-preparation`; its immutable copy
and `quiet-batch-queue.json` explicitly exclude this app. No S/A/C/R acceptance,
all-instance endpoint global comparison, tiny strict FULL calibration, complete
~10 guest-second recording or strict FULL replay is claimed. No prefix or old
capsule was substituted. There is no CPU measurement, FPS claim, benchmark
queue admission or benchmark box (ID/state/expiry/create/delete/stop receipt
all null).
