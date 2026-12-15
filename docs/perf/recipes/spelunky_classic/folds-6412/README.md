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
