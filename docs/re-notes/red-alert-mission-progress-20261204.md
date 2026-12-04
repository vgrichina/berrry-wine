# Red Alert 95 Allied mission: squad movement and powered base

Run `scratch/runs/20261204-ra95-mission-progress/` used ordinary guest input
solely for Windows 98 emulator gameplay compatibility. No guest patches,
cheats, Wine, production changes, workers or benchmark boxes were used.

## Inventory and opening

The requested `scratch/perf-suite/red_alert_95_demo/` directory was absent.
The historical win and ore-delivery evidence directories named in the game
note were also absent. Offline META inventory of all 109 retained `.wasnap`
files found no Red Alert checkpoint. The executable and all eight registered
manifest companions were present; sizes and SHA-256 values are retained in
`inventory.json`. No media was acquired or copied.

One bounded ordinary opening used registered app `red_alert_95_demo`,
`--clock=batch --tick-ms-per-batch=33 --batch-size=100000`, fixed 512 MiB,
cooperative threads, and the current letterboxed 640×480 pointer route.
Clicks used displayed coordinates, with no y-minus-40 adjustment. The stale
registry comment describing the old mapping was not used.

The retained base module is SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All 152 source inputs match its retained WATX facts. Source inspection began
at commit `e7072e66d0ea0df7c8dd2dc1a5291b25d99f30c0`; the run retains the
relevant tracked binary diff, untracked runtime-file patch and source pins.
The execution source-pin commit is
`a31ab1f64751f978b0b05578335228199b9d0d4c`.
The ordinary scope's before/after source-pin comparison is empty. This is a
tested retained module identity, not a claim that every later shared-tree
change was built.

## Personally inspected actions and consequences

| Batch | Observation or ordinary action |
|---|---|
| 1800 / 1850 / 1900 | Start New Game, leave difficulty Normal, choose Allies. |
| 2310 | Briefing: clear the road for the approaching supply convoy. Click OK. |
| 2400 / 2401 | Snow map, squad and arriving MCV; initial mission checkpoint saved. |
| 2401–2407 | Drag-select squad from `(212,170)` to `(338,242)`; selection brackets and health bars visible. |
| 2407 / 2607 | Order squad to `(365,330)`; vehicles and infantry visibly move south. |
| 2607 / 2610 | Further southward order `(365,390)`; save moving-squad representative checkpoint. |
| 3010 / 3410 / 3910 | Squad has reached the southern road; MCV travels down eastern road, then stays at `(395,235)`. |
| 3910 / 4160 | Order selected squad west to `(250,300)`; infantry and vehicles visibly move away from the MCV road. |
| 4160 / 4162 / 4262 | Select MCV at `(395,235)`, click it again: Construction Yard replaces the vehicle; building sidebar unlocks. |
| 4262 / 5062 | Click Power Plant `(532,245)`; READY appears and cash falls **6000 → 5700**. |
| 5066 / 5246 | White valid footprint at `(310,220)`, place plant; completed Power Plant, green power meter, Ore Refinery and Barracks available. |
| 5247 / 5311 | Powered-base checkpoint saved; another 64 no-input batches preserve buildings, green power and 5700 credits. |

This establishes a squad advance and an ordinary deployed, powered base for
the convoy mission. No enemy kill, cleared convoy route, refinery income or
mission win is claimed. Unlike the older ore-delivery note's scripted
deployment observation, this opening required and demonstrated a player
deployment click. No emulator defect was demonstrated.

## Retained recovery

`mission-start.wasnap` is batch 2401; `representative.wasnap` is batch 2610;
`powered-base.wasnap` is batch 5247. All three control saves reported done,
with no refusal. The latest one contains the resulting base progress.

Use the retained `base.wasm`, original registered media and exact execution
arguments from `ordinary-args.json`; remove the control/frozen options for a
finite unattended restore and add `--snapshot-load=.../powered-base.wasnap`.
Do not override module, region, VFS or execution fingerprints. Snapshot META
identifies the **base** module; the compiled snapshot twin is separately
SHA-256 `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
An initial offline checker incorrectly compared those two identities;
`admission.json` records its correction from the production preparation code.
No runtime admission was changed.

The ordinary detached native-supervise scope exited 0 with `leaked:false`
after harness Quit at 5311. Harness Quit is not a guest menu Quit test.
It held one global emulator slot, used file stdio, finite deadlines and a
6,000,000,000-byte disk guard. Capsule/restore verification and final resource
receipts are recorded in the run's final `result.json`.

## Restore passed; strict capsule blocked by shared disk capacity

A separate detached, guarded scope acquired one slot after waiting. Ordinary
restore of `powered-base.wasnap` admitted all **19 parts and two instances**,
advanced 64 batches and exited 0 at 5311. The restored PNG is byte-identical
to the original no-input persistence PNG: 228321 bytes, SHA-256
`e6eabef105f8589a3b91e429a79b6535cba435f4e3e12da6e679ffbb920170f4`.
See `powered-restore-comparison.json` for the computed identity. The saved
base progress is therefore independently recoverable through normal admission.

The next process admitted the moving-squad snapshot at 2610 with all 19
parts. It used the exact recorded snapshot twin above, independently observed
in `gameplay/compiled.jsonl`. The requested WARP window was **2610..2913**,
303 batches at 33 ms, approximately **9.999 guest seconds**, with neutral
input after the squad's already-issued movement order. The original start
boundary reports guest milliseconds **86097**, main frameEnds **865**, and
timer-thread frameEnds **7**. No end boundary exists.

At **2026-12-04T23:53:06.973Z**, the native disk guard sampled
**5,992,390,656 bytes free**, below the unchanged 6,000,000,000-byte floor.
It terminated the scope with SIGTERM and swept the remaining recorder with
SIGKILL; final receipt `leaked:false`, all 24 recorded process identities
absent. This is a demonstrated operational capture blocker, not evidence of
an emulator compatibility defect. The failed scope was closed and not retried.

The WARP has **no END, no accepted replay SHA and no strict replay hash**.
Its two closed prefix files were losslessly gzipped with raw/gzip SHA-256 and
round-trip checks in `gameplay/exclusion.json`; neither prefix was replayed
or accepted as a capsule. The planned strict full-memory/all-global verifier
never ran. Actual loaded-source pins cover 132 loads / 115 unique paths,
all matching the retained recovery patches at inspection.

The distinct nested entry
`scratch/perf-suite/red_alert_95_demo/mission-progress-20261204/red_alert_95_demo/`
is **preparation only**, explicitly excluded from measurements. No frozen
corpus recipe was changed. No final CPU/FPS numbers or quiet benchmark box
were produced. A future complete capsule needs a separately authorized scope
with sufficient stable disk headroom; this run provides no strict 10-second
qualification.
