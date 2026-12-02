# Worms 2 demo: aimed combat, 2026-12-02

Assignment T-797f7d86; evidence `scratch/runs/20261202-worms2-aimed-combat/`.
Only the existing nonpublic `worms2_demo` fixture was run. Input implements
emulator compatibility for the original game; no guest patch, forced state,
fabricated hit, Wine reference, historical executable module, snapshot or WARP
was used. The retired DirectX GetCaps change was neither applied nor retried.

## Original media and actual module

Before compilation or execution, verified all 158 `installed-10oct` files,
including 140 WAVs, against the installed fixture inventory and the documented
original executable/data hashes. `media.json` retains each size/SHA-256;
`original-media.json` retains the existing ZIP, SETUP.EXE and data1.cab identities.
No media was fetched, reinstalled or copied. Read the installed controls/guide,
candidate test, current Dashboard requests and project CLI/snapshot/perf docs.
The December 1 unknown-SIGTERM route was consulted only as notes, never executed.

Fresh named compilation under the build lock used main
`81a99f11f6a078087b36dbf77261862df0158182`, with the relevant shared-tree diff
retained. Source owners were asked to hold inputs through compilation. All 152
input hashes matched before/actual compiler reads/after; 161 compiler reads were
audited. `compile-admission.json` and `compiler-reads.jsonl` are the receipts.

* Fresh named module: `a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
* Actual snapshot twin: `803a97010cc5c1a6d9de09547fd44ee1f348c60fd99d0737b8d87525a8bd1f7a`.

The actual compiler and runtime bytes are retained, with constructor/load
identity checks. These identify this task's newly compiled bytes even where
another task independently compiled identical bytes. Later CRT main changes
are not attributed to this module. Runtime read pins identify each host source
actually used, including the snapshot-only repair below.

## Ordinary shot and persistent consequence

CLI: 512 MB, screen 800x600, 100000 blocks/batch, virtual step 5 ms, entropy 42,
repaint every batch. Exact finite ordinary input is retained in `input.txt`.
Read installed controls before using the aim arrows, weapon F1 and held Space.

The early Fudge bazooka shot missed into water and is **not** combat proof.
On Player 2's Nadger turn, Down at batch 3050, release 3060, then hold Space
3065..3085 aims and fires the ordinary bazooka. Personally inspected:

* `nadger-aimed-before.png`: intact castle/right bank and Nadger 100 before firing.
* `nadger-charge.png`: held power charge.
* `nadger-impact.png`: large new crater removes the castle/right bank.
* `later-turn-crater.png`: the same crater persists during Player 1's next turn;
  Nadger is now 63 health, previously 100.

The restored uninterrupted endpoint `acr6/C.png` independently shows the same
crater, Nadger 63, and Player 1 turn. This proves aimed weapon terrain change
and a lasting turn/gameplay consequence. Nadger's damage is self-damage; no
opposing-worm hit is claimed. Walking into water is not the acceptance route.

## One minimal emulator repair

The first 800-batch snapshot verification (`acr5`, 3065..3865) failed only the
renderer host part: a pending mouse event's `cursorWarpSerial` was 2 versus 1.
All 512 MB memory, 245451 crossings and end pixels matched. The renderer omitted
its top-level `_cursorWarpSerial` as wiring, but `getMousePosition()` compares
that serial with queued mouse events to implement guest SetCursorPos authority.
It is observable state, so the repair saves/restores it with the other renderer
state. It does not normalize or exclude the mismatching event.

Published `5994989cd`: `lib/snapshot/host-parts.js` and
`test/test-snapshot-cursor-warp.cjs` only. The scratch-independent focused test
fails on old source (queued position incorrectly superseded), passes repaired
source, tests both current and superseded event authority and exact renderer
state round trips. Snapshot codec, dialog release and renderer modal-input tests
pass. Full `flock /tmp/wine-build.lock bash tools/build.sh` passes. The same author
tested the original: fresh `acr6` from boot passes 3065..3865, including memory,
crossing digest, 19 host parts, pixels, 22 non-META snapshot chunks and all 4323
mutable globals of its actual one instance at both endpoints. Strict pull/push
succeeded immediately after the explicit-path commit.

## Scope custody and limitations

The initial ordinary scope was stopped by its owner at the disk guard threshold
(1.7 GB), after combat proof. Its independent guard had unexpectedly exited 143;
sender/time are unknown. This was discovered and disclosed immediately, followed
by SIGTERM to the exact owned supervisor, cleanup and absence checks. The native
receipt records SIGTERM/no leaks; this was not a normal successful process exit.
No stopped endpoint was contacted. The fresh crater snapshot was losslessly
compressed with decoded SHA verification; `snapshot-compression.json` records
recovery. No source tree or media archive was made.

After external closed-file compression restored headroom, separately named fresh
snapshot/perf scopes used an independent finite disk guard, native-supervise,
and one weighted flock slot (512 MB). Three early pre-guest scopes failed closed
on missing source-pin inventory entries; their original failures are retained,
then the pin inventory was corrected before separate new scopes. No rejected
action or guest failure was rerouted. The first 50-batch `acr4` passed; `acr5`
exposed the cursor serial bug; `acr6` is the repaired full combat verification.

No ops-box CPU/performance numbers were taken. No benchmark box or public
deployment was created: box ID/state/expiry/create/delete/stop receipt are null.

## Complete recording; perf-suite admission excluded

Tiny bounded calibration 3065..3067 passes strict FULL replay: 33 actual guest
milliseconds and 2 presentations. Its seed covers every nonzero fresh-S page,
all live saved HOST allocation spans (including zero buffers), and named input
regions from the actual compiler facts, rounded outward to 64 KB. Later allocations
use the maintained recorder's paired mapping endpoint tracking. Impure imports
and pure probes retain full-memory scans. Recorder/loader owners were notified
of the read window; their maintained files were not edited by this task.

The complete 3065..3865 combat recording also passes strict FULL replay:

* 10,733 actual guest milliseconds, 644 presentations (counter 2568 to 3212).
  The 801 MARKs are batch boundaries, not frames.
* 800 run calls, 44349 exports, 248045 imports, 631 memory runs/42240 bytes.
* Actual END/EOF with no open crossing stack; all 512 MB final memory matches
  uninterrupted A/C: `8e2652e9:a8f79822`.
* All 4323 mutable globals of the actual one instance match the original raw
  endpoints at both boundaries. No settings, loose mismatch, flush, promoted
  writer or verification exclusion was accepted. Replay uses `now:()=>0`.

Original producer receipts and raw global JSONL are immutable hard links under
`scratch/perf-suite/worms2_demo/aimed-20261202/`. The recording is **not qualified
or queued**. Current `tools/perf-suite.js` rejects projection with
`producer getter boundary conflict`: the WARP's actual getter results are
`[3212]`, whereas the raw all-global endpoints and original CLI ledger correctly
say `[2568,3212]`. `test/run.js` calls `presentFramesSnapshot()` before the first
`replayRecorder.mark()`, so the starting getter occurs before recording arms.
The current loader requires both getter calls inside the recorded crossings.
No start call was inserted, no endpoint assertion rewritten, no loader gate
relaxed, and no second emulator/tool fix attempted.

The first package candidate additionally referenced empty successful stderr
files; its original capture/recipe/error remain retained. A fresh capture catalog
excluded those empty references while preserving every producer receipt byte;
this exposed the getter contract blocker above. Despite its candidate filename
`capture-admitted.json`, admission **failed**. It is not a qualified capture.

Finite static reproducer (no guest execution/module instantiation):

```sh
node scratch/runs/20261202-worms2-aimed-combat/reproduce-admission.cjs
```

It rechecks pinned original identities, validates the measurement recipe, and
requires the exact getter-contract rejection. `admission-blocker.json` records
the actual maintained loader hash and result. The canonical suite recipe is
`game-preparation`; normal measurement loading refuses it. No quiet-batch queue
entry exists. A future loader/producer contract repair must admit the original
raw endpoint chain before this recording can join a later quiet batch.
