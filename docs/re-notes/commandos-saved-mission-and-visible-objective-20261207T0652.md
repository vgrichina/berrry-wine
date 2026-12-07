# Commandos: retained crouched approach, mission consequence unproved

Evidence: `scratch/runs/commandos-saved-mission-and-visible-objective-20261207T0652/`.
Task T5289186/T797. Original-game inspection and ordinary guest input here
are Windows 98 emulator compatibility engineering. No guest patch, forced
call, Wine reference, production source change, recording or benchmark was used.

The requested meaningful mission consequence remains **unproved**. The sole
original run earned two checkpoints and visibly used the Green Beret's prone
posture and knife selection while approaching the guarded road under trees.
There is no verified enemy strike, successful patrol evasion, radio action or
mission completion. Do not count this as an objective success or re-credit the
inherited snow emergence. The final movement remains a limited approach.

## Recovery and native qualification

The old run's snapshot path is absent. Its retained equivalent is
`scratch/perf-suite/commandos_demo/mission-interaction-20261204/emerged.wasnap`,
SHA-256 `fbd00e37213367204a1dc1545c071221a27e9235529c1820e9206f9f5a38e543`.
The retained normal module is `current-base.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
its snapshot twin is `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
The layout is `fdcc71c454050a29`. All 33 media/manifest hashes match before
and after the run. All 152 compiler inputs and 118 distinct historically
loaded runtime sources recover from retained Git objects and patches.

`preload.cjs` reconstructs an extended 177-file historical runtime in memory
from Git `a31ab1f64751f978b0b05578335228199b9d0d4c` plus the retained
`gameplay-actual-source.patch` and `gameplay-runtime-new-files.patch`. It
verifies installed package pins and refuses unpinned repository modules.
The original's 143 actual load observations match these pins. The mutable
shared `test/run.js` is untouched and is not used as the runtime source.
There are no source-tree copies. Optional unexecuted static dependency paths
remain listed in `offline-v3/immutable-preflight.json`; no replacement for a
missing required historical dependency was introduced.

The first authored native fixture failed its independent memory oracle:
the checker omitted subtraction of the PE image base. Its short settles
also left queued mouse events. That closed scope and its logs are retained.
The new `attempt-v2/native-v2/` fixture corrects the oracle and settles
inputs before checking them. Both dequeue and DispatchMessage traces prove
all 11 tested key down/up pairs and left/right edges at four coordinates.
The independent saved-memory MSG oracle matches. Native queries, bounded
ACKs, five PNGs, partial review-file ignoring, atomic completed publication,
SAVE/STEP/later SAVE and normal Quit pass before the original starts.
The coordinate family is the 640×480 viewport, without exact-string gating.
The actual review reader is exercised in the native fixture. Its completed
files use write/fsync/rename/directory-fsync; incomplete temporary files
remain ignored. Native stdout fragmentation was not deliberately forced.

## Personally inspected original

The original uses absolute Node 24, `commandos_demo`, 640×480,
`--batch-size=20000 --tick-ms-per-batch=16 --no-threads`, the exact retained
module and earned S40369. Before any step, observers compare every byte of
the full 512 MiB, all 4,410 globals in each of three instances, and all 19
host part digests. All comparisons pass. The restored canvas equals the
inherited emerged canvas by decoded RGBA hash.

| Batch | Ordinary input / observed result |
|---|---|
| 40369–41039 | C, ground click, Up camera movement; north view exposes truck and guards |
| 41040 | First quiet save, `crouched-road-recon.wasnap`, one advancing step |
| 41040–42360 | Ground order toward road; patrols change position |
| 42360–42400 | Clicking the already selected portrait deselects the Green Beret; it does not recenter him |
| 42400–44085 | Portrait selects him again and changes camera; X selects knife; reviewed endpoint shows him prone beside rocks |
| 44085–45205 | Click at a visible guard's last position; endpoint shows more crawling beneath trees, no verified enemy consequence |
| 45206 | Later quiet save, `covered-knife-approach.wasnap`, then normal Quit |

The grouped selection/knife/click decision was too coarse: reselection changed
the camera before the later coordinate was applied. That click cannot be
credited as targeting the guard visible in the previous view. Future work
should inspect a fresh PNG after portrait selection and reserve more of the
advance budget for the actual interaction. Crouched travel is slow: the
final inspected segment covers only part of the wooded approach.

The first checkpoint is 8,639,026 bytes, SHA-256
`37947ea4b374b7488cfe1036583b56873fd2b66e6145c6e5e9b12ad487c290f5`.
The later checkpoint is 8,792,920 bytes, SHA-256
`eb7809ae10dd18692713814ee6ce361c5d69ab7ceb37a23abe026e702072d363`.
Both are in `attempt-v2/original/`. Offline container checks verify their
full memory size, three global arrays and 19 host records. The first is
continued for 4,166 more steps before the second save. Neither new snapshot
is claimed to have undergone another normal original-game restore.

`recovery-command.json` supplies the exact Node, working directory, immutable
loader, source/module/media pins and arguments with the later checkpoint.
Recovery must use a fresh owned output directory and normal weighted slot
admission. Both original task scopes remain closed; do not contact their
endpoints. `owned-inputs.patch.gz` recovers the task helpers and pin files;
their reconstruction and the authored fixture PE rebuild pass offline.

## Closure and limits

The original completes 4,837 advances, 12 conservatively counted choices,
eight personally inspected PNGs (each below 4 MiB), and 1,096 matching
command ACKs. It quits zero at S45206 with balanced inputs, zero credits,
empty observed scheduled/pending/cross-thread/renderer queues, both pipe EOFs,
and completed/fsynced gzip logs. Button and guest-post queue counts are
explicitly unavailable in this historical query interface.

The detached controller and native supervisor exit zero. The finite 900-second
admission obtains one weighted slot for 512 MiB; it is released after child
and output joins. All 71 recorded native PIDs across both fixture scopes and
the original are absent or non-running at the final audit. The successful
scope's sampled minimum home free space is 9,650,847,744 bytes. No external
signal interruption or supervisor repair is claimed.

The offline audit's first HOST decoder call also had an authored framing
error; its failure is retained, and a new offline checker passes using the
actual version-prefix framing. Historical failures and protected producers
remain unchanged. CPU, FPS, and box ID/state/expiry/create/delete/stop receipt
are all null. The unique per-game entry is preparation only; no canonical
performance recipe or qualified replay was changed.
