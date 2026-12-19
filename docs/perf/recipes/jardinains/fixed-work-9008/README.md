# Jardinains 1.2 fixed-work preparation, 9008

Status: **UNREADY**: bounded WARP capture stopped before the declared endpoint.
This entry is a preparation, not a measured recipe or a CPU baseline.

The retained registered `jardinains` fixture is the unchanged 138-file
source-recovered closure. It is not the historical 115-file native install.
The original installer and full historical 138-file hash inventory were absent;
there was no download, media recovery, settings/save/registry seeding or guest
reverse engineering. The manifest and all 138 files were checked against 8984's
retained inventory. This is continuity evidence, not fresh publisher authentication.

Evidence is local and ignored:
`scratch/runs/jardinains-perf-suite-9008-20261219/`.
The named base module, compiler facts and region map are `fixed.wasm`,
`fixed-facts.json` and `fixed-map.js`; `fixed.snapshot.wasm` is the maintained
snapshot twin. Base Git is `39c90eb257055a6e48569868c179b0a865473099`, read through
`source-view.cjs` to exclude foreign WIP. The base module is the unchanged Node
24.18.1 locked full build retained by 8984, SHA-256
`30b9b2fa7c5506ada901380a248fe5bfccb39aed3ff516f629543b1d3b5da6a7`.
All 163 compiler inputs and the module were rechecked. This task did not build
or change emulator source. The shared main checkout was unsynchronized at capture start: strict
pull was blocked by foreign 07d/07e edits.

`input.json`, `declared-window.json` and the `*-job.json` command vectors declare
the route and work. CLI configuration is 640×480 DirectDraw, cooperative guest
threads (`--no-threads`, four emulator instances), `--branch-clock`,
`--clock=batch --tick-ms-per-batch=16`, entropy 9008 and batch size 200000.
Audio and graphics quality were not overridden. This is not a default-browser,
physical-GPU, audio-quality, survival or FPS result.

The ordinary route moves over New Game at 1800, holds left at 1805..1845,
moves over Easy at 2150, holds left at 2155..2195, moves the paddle left at
2900 and right at 2930, and serves with left held at 2965..3005. The bounded
save request was `3018+40`, actually saved at 3018. The proposed window is
3018..3418, exactly 400 batch iterations, with declared ordinary paddle moves
at 3060, 3100 and 3200. Work must never be shortened after capture.

`prepared-S.wasnap` was earned by maintained load/save at batch 3018 with the
complete window input plan. `verify-corrected/verdict.json` passes the maintained
`tools/snapshot-verify.js` gate with `--from-snapshot`, `--reuse-from-snapshot`,
`--reference-snapshots` and gzip reports: all 25 chunks, complete memory, all
5154 mutable globals of each of four instances, all host parts, crossing
sequence/count/digest, final PNG and round trip. A/C report values are identical;
`deterministic-counters.json` records retired guest blocks and API counters,
and confirms branch clock in all instances. `$steps` is retained as a runtime
counter, not asserted to be native instructions or a cumulative guest instruction
count. No native CPU/instruction measurements are supplied by these checks.

The first verifier failed only because the caller changed `inputArg` and
`scheduledInput` after saving. `roundtrip-host-diff.json` retains the exact two
host-field differences. The corrected input plan used ordinary maintained
load/save; no snapshot bytes, equality masks or tool policies were edited.
The earlier FAIL is preserved separately. Selected images and `visual-proof.json`
show a parked then airborne ball, paddle displacement, score 0→85 and removed
blue bricks at the continuation endpoint. The red control retains occupancy;
its animated RGB bytes change and are not claimed identical.

To reproduce a command, run Node 24.18.1 `launch.cjs` with the corresponding
retained `*-job.json` after reviewing the pinned source/media and admission.
The launcher uses `tools/native-supervise.cjs`, a finite 600-second admission
and 600-second game scope, start disk 1.95 GB/RAM 2.5 GiB and all three emulator
locks below 2.2 GB. Its current supervisor uses the unchanged 1.75 GB runtime
floor. `launcher-history.json` discloses an initial caller omission: capture,
first verifier and prepare receipts have `disk:null`; continuous runtime disk
enforcement is not claimed for those closed scopes. Corrected verification and
recording enable the maintained disk guard. No foreign files were cleaned.

`S.wasnap` and the first verifier's `A-end.wasnap` were losslessly retired using
`tools/snapshot-phase-storage.cjs`, after an independent decode compared every
byte with each original. Their `.recovery.json` manifests pin the retained base,
patch and exact original length/hash. Recover into a new absent path using
`restore(manifest, path, {minimumFreeBytes:1750000000,maxOutputBytes:16777216,timeoutMs:60000})`.
Restore the original base path before opening first-verifier reference capsules;
never rewrite their manifests. The passing verifier's raw A-end and prepared-S
bases remain present.

Current existing queue inventory is in `queue-existing-measurements.json`.
Little Fighter 2, KKND2, KKND Xtreme and Total Annihilation pass current maintained
recipe loading and capture projection. A prospective three-game batch must include
Jardinains plus validated neighbors, with at least five odd repetitions. A missing
or incomplete Jardinains replay cannot be filled with a neighbor or partial window.
No benchmark box may be created for this single baseline. No unrelated recipe is
repaired by this task.

The bounded WARP attempt is closed **UNREADY**. CLI `--max-seconds=550` stopped at batch **3315**, before declared **3418**. Shutdown did not finish before the independent **600-second** native deadline; the supervisor sent TERM then KILL after its three-second grace. Native signal is SIGKILL (launcher exit137), `leaked:false`; both tracked PIDs and its receiver are absent. The requested END boundary, endpoint report/PNG, recorder report and gzip transport manifest are absent. The maintained gzip reader refuses the missing manifest. Retained gzip segments are incomplete/uncertain evidence, never a runnable recipe; no replay, changed window, blind retry or recorder/tool repair followed. Recording minimum sampled free disk was **1,953,837,056 bytes**, with no disk trigger. The maintained batch planner refused preparation before allocation. Zero measurements; all box identity/state/expiry/create/stop fields and stop receipt remain null.
