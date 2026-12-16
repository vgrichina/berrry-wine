# spelunky_classic: CPU6412 gameplay preparation (2026-12-15)

This retained route earned a gameplay snapshot on Git `4bb8cd7f4ef55c45a031dace37a287e4f5df6d1b`. It is a `game-preparation` recipe: the short assay is outside the canonical measurement-window policy. It must not be registered or reported as a canonical CPU measurement. The prototype was rejected; no speedup is enabled.

`input.json` is the exact route object used by CPU6412. The Classic tutorial window is standing animation after walk/jump/whip input; HD is the earned cave gameplay screen after the recorded actions. Inputs occur before the save. Do not infer physical browser FPS from replay batches or presents.

To re-earn on current main, first build with Node24 and the build lock while all three emulator slots are free. Reserve all three slots for snapshot/recording work, admit only with at least 4500 MiB available RAM and sufficient measured disk headroom, supervise with finite primary/cleanup deadlines, and keep the 2500 MiB/1.5GB floors. Do not compile alongside guests. Run from the repository root with the registered local binaries present:

```js
// Invoke this inside the finite native supervisor and emulator-slot custody.
const fs = require('fs');
const { spawnSync } = require('child_process');
const r = JSON.parse(fs.readFileSync('docs/perf/recipes/spelunky_classic/folds-6412/input.json'));
const out = 'scratch/runs/REPLACE-WITH-FRESH-ID';
const args = ['tools/snapshot-verify.js', '--out=' + out,
  '--at=' + r.at, '--k=' + r.k, '--timeout=850', '--', ...r.flags,
  '--uop-opt=0x666ffdb7', '--no-build', '--wasm=build/wine-assembly.wasm',
  '--input=' + r.events, '--max-seconds=800'];
const result = spawnSync(process.execPath, args, { stdio: 'inherit', timeout: 900000 });
if (result.error || result.signal || result.status !== 0) process.exitCode = 1;
```

This earns a **new** current-main result. Record the actual source/module/media/input hashes, snapshot verdict, PNG and full state; do not relabel it as reproduction of the 6412 module. No source patch, old-snapshot fingerprint rewrite or translation reset is implied. `test/binaries/SOURCES.md` gives media sources; original game binaries remain local.

Exact 6412 recovery uses `scratch/runs/spelunky-cpu-20261215T6412/`: `verify-classic-default-control/verdict.json` names the stock-control snapshot, `replay-plan.json` pins complete gzip WARP segments and prepared modules, and `candidate-chain-archive.json` plus `owned-supporting-code-archive.json` identify rejected source patches. The earned stock-control WASNAP remains in `verify-classic-default-control/S.wasnap`. `quiet-production-archive.json` and `recovered-stock-production-archive.json` record exact gzip recovery for completed benchmark productions; verify each original production pin before analysis. These ignored binaries/evidence are not in Git. If they are pruned, use this route to re-earn new artifacts and qualify them afresh.

Each original capsule requires own-source FULL 512 MiB/originalGHASH and all mutable globals through complete END, including trailing writes after MARK. Cross-source comparison additionally checks the full guest projection, register/FP images, HOST, complete API sequence, actual per-instance Win32 thread work, presents and PNG. Compiler/private-store differences and raw step bounds are retained; they are not counter-reset or blanket-inertness exemptions. Classic's active music instance is Win32TID3/internal2; HD's active audio instance in this route is Win32TID2/internal1.

## CPU6596 review, 2026-12-15

This recipe retains CPU6412's source identity and preparation classification.
CPU6596 verified all 237 retained media pins and replayed the original
common-mask C/V capsules through complete original END/FULL/GHASH for diagnostic
profiling. It did **not** earn a replacement current-main window. Its separate
8d1d0dc9-source Classic boot ended at batch25040 on an incoming SIGTERM with
unknown sender, before producing the requested snapshot. Do not retry that
scope/endpoint or treat it as recovered gameplay. A future fresh producer needs
independently managed finite custody with tested cancellation, both EOFs and
actual Worker joins, plus a newly earned/verified snapshot and representative
active input/window. Eighteen old presents remain insufficient.

The caller-integrated fold v2 is rejected on actual host-state observation,
not timed: natural steps253/254 survive production Send frame save/restore
and an actual COM callback, and caller diagnostic text differs. Neither its
source patch nor DFOLD activation is enabled. Both modules explicitly used
common0x766ffdb7; no stock/source gain is inferred. Recovery lives in
`scratch/runs/spelunky-cpu-20261215T6596/`: `candidate-v2-archive.json` pins
Git8d1d0dc9, `caller-integrated-v2.patch`, modules and pure transformation scripts;
`v2-source-isolation.json` checks identical initializers/layout/data;
`state-v2b-proof.json.gz` retains every raw full-state inequality;
`natural-observer-proof.json.gz` and `state-classification.json.gz` qualify the
negative. `causal-review.json` pins original capsules and paired native code.
Some closed diagnostics are losslessly gzipped; `closed-compaction*.json`
and the complete `gzip-recovery-inventory.json` record recovery hashes.
No CPU6596 quiet box or final perf result exists.


## CPU6632 recovery and disposition, 2026-12-15

This route remains preparation. CPU6632 did not launch a new gameplay producer,
earn a snapshot or qualify a canonical measurement window. No snapshot SHA was
edited. Never replay the closed 6596 incoming-SIGTERM scope. A future gameplay
producer still needs genuinely changed independent finite management with
tested cancellation, EOF and actual Worker joins.

CPU6632 pins Git `70761e3b342fb9d8d3ca41e7788ed35afae34c2e`. Recovery lives in
`scratch/runs/spelunky-cpu-20261215T6632/`: `control-source.json`,
`variant-trace-source.json`, `tick-source.json`, `source-view.cjs` and pure
transform scripts reconstruct modules from Git without foreign WIP or source
tree copies. `candidate-archive.json` pins scripts/configurations/modules;
`qualification.json` verifies the only changed binary function body and every
other section/function byte-for-byte. Fixtures explicitly use common
`0x766ffdb7`, with no stock-versus-enabled or accidental default comparison.

Within fresh ALL3 custody, Node24 and the build lock, `trace-phase.cjs` rebuilds
and traces the rejected caller service; `tick-phase.cjs` rebuilds and checks
the separate counter candidate. These scripts use spent output names: recover
into a fresh owned evidence directory, changing only output/config paths, and
never overwrite a closed receipt. The source reader pins Git and checks each
overlay SHA. `diagnosis.json` explains cold entry, cache-hit charge, partial
continuation and full-return landing behavior. A fixed per-call subtraction
is not an accepted repair.

`tick-direct-result.json`, `tick-green-fixture-result.json`,
`tick-natural-observer-proof.json.gz` and `tick-owner-proof.json` retain exact
helper/control evidence without a private-state exemption. Send controls use
production frame methods and JSON roundtrip, not full SendMessage/vblank;
COM invoke/diagnostic text use actual production code. `tick-native.json` pins
both engines' structural native observations. The counter candidate remains
unpromoted; there is no new original END/FULL/GHASH gameplay, quiet C/V/N or
instructions:u result. No Classic gain or HD-neutral claim follows.

`trace-phase/closure.json` and `tick-phase/closure.json` retain normal native
exit, both EOFs, RAM/disk guards and identity closure. The separate accidental
`wasm-native --help` extraction outside ALL3 is recorded in
`accidental-help-negative.json`, never accepted as native/perf evidence. No box
was created; ID/state/expiry/stop receipt are null. `result.json` is written
last after publication, physical-byte audit and Telegram delivery receipt.

## CPU6652 recovery and current earned scope, 2026-12-15

The original CPU6412 `input.json` remains preparation. CPU6652 independently
earns a source-specific canonical Classic pair; this does not relabel an old
18-present capsule or enable the old candidate. Its base is
`c6c8aee8a0a0c2582c0de85ba475e87955518a44`, with stock `0x666ffdb7` in both arms.
Evidence and pure pinned-Git readers live in
`scratch/runs/spelunky-cpu-20261215T6652/`.

`exit-v16-source-archive.json` pins `exit-v16-source.patch` and its source
reconstruction. `current-exit-v16-source-proof.json`,
`exit-v16-counter-semantics-proof.json`, `entry-landing-owner-proof.json` and
`v16-module-scope-proof.json` record original guard/counter/owner/layout scope.
The compiler is unchanged. The helper is called from its settled uop owner,
after `uop_run` returns; original logical entries and return transitions are
performed, not normalized after execution. Keep the source-level cold/cached,
budget, decline and V15 raw-counter negatives.

`verify-classic-c/S.wasnap` and `verify-classic-v16/S.wasnap` are the verified
source-specific 29400 inputs. `capture-joined-v10.cjs` with count300 and mode
`bounded` retains the original input/constructor and 100,000-block batches.
Actual capsules are `canonical-classic-c-300-capture/` and
`canonical-classic-v16-300-capture/`. Both have 126 new presents and identical
healthy endpoint PNGs. Their native work is 122,836,658 main blocks plus
83,896,425 music blocks; preserve per-instance attribution rather than assuming
one instance per Win32TID.

`qualify-v16-300-source-qualified.json` records both portable regressions and
the complete original replay, FP/pages, strict source pair, literal constructor,
complete grammar, fold-gate and separate activity checks. The source pair
compares all 512 MiB and every raw global. HOST is raw exact apart from the
maintained actor-incarnation mapping with explicit negative controls. The
diagnostic trace's 618,720 admissions are coverage evidence, not timing or
proof of every following S1 pick. Node24/V8/SM native identity and structural
observations are in `current-v16-native-inspection.json`; no speed follows
from native code size.

Outputs and closed custody names are spent. Recover into fresh owned output
paths, retain each pinned Git/overlay SHA, and re-earn every dependent gate.
`remaining-qualified-route-sequence-v2.json` is unexecuted continuation guidance,
not an accepted result. HD canonical C/V and the eight local replay smoke arms
must pass before allocating a quiet box. The planned 36 interleaved C/V/N
instructions:u samples require actual PID/start, every five-byte ACK, enabled
intervals, null/noise and matching native captures. No such CPU result or code
adoption was earned. The fresh HD control closed at its original deadline with
an incomplete recorder; no matching HD V was launched. Follow the dated HD
recipe's negative disposition rather than resuming its spent endpoints.

Closed JSON is losslessly stored using `closed-json-recovery-v3.json` and
`closed-json-recovery-v4.json`; each row pins gzip and raw lengths/SHA-256.
Recover only a selected needed raw file, checking gzip SHA before decompression
and raw SHA after it, with sufficient disk headroom and exclusive output
creation. Retain the gzip and manifest. The older native capture index is now
`current-native-v16-prepared/captures.json.gz`. Current modules/facts, capsules
and verified active input snapshots were not removed by these JSON archives.
If unique evidence is pruned, re-earn it; do not rewrite a fingerprint or claim
that a new module reproduces the old binary.

This bounded run publishes only the four dated documentation sections. The
two-file source patch remains unapplied; no code-publication full build or
tracked regression discovery is claimed. `final-physical-audit.json` preserves
the initial foreign source bytes, with Sam's separately published GL delta
accounted for in `final-sam-physical-attribution.json`. Historical documentation
prefixes are SHA-pinned in `documentation-before6652.json`.

`final-owned-closure-audit.json` covers 60 admitted scopes, 52 detached receipts,
1,793 native PIDs and 529 keeper/watchdog/known identities, all absent at audit.
Its 24 historical missing Worker joins remain explicit in
`worker-join-negative-classification-final.json`; this audit does not qualify
failed scopes. No box exists: ID/state/expiry/stop receipt are null. Final
`result.json` is written last after the own-path commit, strict normal pull/push,
Telegram delivery and ownership release.

## CPU6844 recorder cause and unchanged CPU status, 2026-12-15

The [HD recipe's CPU6844 addendum](../../spelunky_classic_hd/folds-6412/README.md)
records the source-proven scanner/exit finalization cycle and exact loaded-source
reconstruction. Four Node24 VM controls model the dead scan and a successful
explicit finish-before-join order. Their Workers/timers/files are simulated;
no fresh native producer repair is qualified. Evidence and recovery script
are in `scratch/runs/spelunky-cpu-20261215T6844/`.

The original Classic300-batch/126-present CPU6652 evidence and375 caller/
21752-cut result are retained without being relabeled as current qualification.
Both physical helper files remain exactly stock; the V16 patch is unapplied.
Current-source full512MiB/everyglobal/FP/END/FULL/GHASH/grammar/HOST, caller/
fault/SMC/callback/Send/COM and both-app game checks still precede any adoption.
No laptop generic lever, compiler widening, default flag or guest-layout change
is added. The original helper/chained-return objective is unchanged.

CPU6844 publishes concrete source-only negative findings, with no build,
tracked-test discovery, native/game run or quiet measurement claim. The actual
perf-suite Classic recipe remains `game-preparation`, unchanged at SHA-256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`.
There is no strict gain over unchanged-null/spread or HD<=1% evidence, no
new box, and no code landing. Box ID/state/expiry/stop receipt are null.

## CPU6860 recorder completion repair (2026-12-16)

The explicit producer finish/stop/actual-join repair is qualified by twelve
real Worker controls, five real CLI controls, nine maintained focused tests,
unit discovery and the required Node24 flock build. Both EOFs and all actual
exit/terminate joins are checked; original final MARK is required and early/
max-seconds/error/cancel remain failed. See the app's dated re-notes and
`scratch/runs/spelunky-cpu-20261215T6860/` for scopes and retained failures.

V16 remains unapplied. Current compiled caller checks do not constitute CPU
qualification; both original game routes and native/measured-tier/quiet
instructions:u C/V/EXACT-null gates remain in progress. Original endpoints,
inputs, stock flags and every state/host/fault gate are unchanged. The real
perf suite remains Classic game-preparation; no CPU gain or HD <=1% result is claimed.
