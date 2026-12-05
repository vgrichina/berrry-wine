# Solitaire: recovered score95, then 2♦ to foundation

Run `scratch/runs/solitaire-progress-20261205T0857/` restored qualified
[0508 S1090](solitaire-progress-20261205T0508.md), recovered the unsaved
[0542 score95 position](solitaire-progress-20261205T0542.md), then made
**one further legal move: 2♦ onto A♦, score95 → 105, exposing 3♣ in column two**.
I personally viewed the restored score85 board, recovered score95 board,
new score105 board, and restored continuation. Ordinary guest input serves
Windows98 emulator compatibility. The earlier 2♠ move counts only as recovery.

`01-restored85.png` matches qualified0508's `03-saved.png` byte-for-byte.
At S1090, ordinary `dblclick:315:320` followed by20 batches recovered score95
at S1110, with 2♠ on A♠ and 3♦ exposed in column four. After inspecting that
board, ordinary `dblclick:150:250` followed by20 batches moved the visible
2♦ to its foundation at S1130. No other gameplay move was attempted.
The named PNGs and `commands.jsonl` retain the input and visible consequence.

Normal checkpoint **S1131** saved without refusal: **706282 bytes**,1616 pages,
one instance,19 parts, SHA-256
`ed7b16cab2c32ad1b4fda5cfaec98a2211be8f9e975ad43d703e1822b1cfaefd`.
The original continued five batches to S1136 and closed0. One fresh short
ordinary restore loaded S1131, continued five batches to S1136 and closed0.
Checkpoint/restore and continuation PNG pairs are byte-identical;
`restore-comparison.json` records the comparisons. This verifies visible
restore and continuation, not full-memory/import-crossing equivalence.
NoSaveMenu is inherited; no game menu or authentic save claim. No win claim.

## Recovery and pins

Use the literal arguments in `recovery-command.json`, preserving argv0
**/usr/bin/node v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
The input capsule is qualified0508 S1090 SHA-256
`a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`;
the exact retained0025 module is SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
For continuation substitute this run's `progress.wasnap` snapshot path.
Module derivation from the dirty tree is unclaimed; retained bytes are required.

Current recovery reconstructed **277 entries covering269 distinct source/helper
files**, with **320 pins** checked, from Git
`cbb24b423b645400d5006105d25f0f5890dc008d` plus retained tracked binary diffs
and untracked patches. Reconstruction and pin verification occurred before
supervision, before each guest, and after closure. Current library files and
the native-supervise.cjs → native-proc.cjs → cli-child-observation.js helper
closure are included. Historical074644 recovery alone was not used to qualify
current sources. `preflight.json`, `verify.cjs`, patches and
`recovery-verifications.jsonl` retain recovery evidence. Shared files cannot
be frozen between physical hashing and a later Node read; postflight matched.
Original0542 manifest remains unchanged at SHA-256
`983633fa99577155d27e5dc6b9bf5250143a611dd842513050ac63e401794f59`.

## Admission, closure and performance status

The current whole-batch reservation is
`scratch/usage-watch/goal12-refill-20261205T1002-reservation.json`,115000000 bytes;
the0857 worker reservation retains its10MB cap including2MB final reserve.
Preparation observed6212460544 free bytes; pre-supervision observed6292799488.
The8MB before-write guard preserved finalization headroom. One finite native
scope waited for weighted global slot1 before either guest. It had900/920second
runtime/cleanup deadlines and a250ms6GB disk monitor. Native exit0,
`leaked:false`, no guard refusal or disk trigger; sampled minimum6171500544.
Samples do not prove continuous compliance between observations. Both guest
exit/pipe-close events were received; all16 known process identities were
absent after closure. Slot and board watcher were released. No retry or stale
endpoint contact; all earlier closed scopes remain closed.

Perf status `scratch/perf-suite/sol/progress-20261205T0857.json` links the exact
existing `scratch/perf-suite/sol/visible-progress-20261205T0025/sol/recipe.json`
and records this gameplay/restore outcome. That recipe remains unchanged and
preparation-only. **No new CPU evidence or qualified performance measurement**
exists. No local timed benchmark, WARP, large capture, source fix, rebuild,
cheat, memory patch, forced call, worker, box, archival or deployment occurred.
Qualified/open inputs, SQLite and rejected cleanup were preserved.
Box ID/state/expiry/stop receipt are all null. No automatic review rejection.

Documentation-only publication requires no build. Focused validation checks
current recovery/pins, immutable0542 manifest, exact PNG comparisons,
checkpoint hash and released resources. Own note is committed and immediately
strictly pulled/pushed. `result.json` is written last after publication and
ownership/resource release, then this worker stops.
