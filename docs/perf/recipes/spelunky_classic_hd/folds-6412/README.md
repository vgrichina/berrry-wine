# spelunky_classic_hd: CPU6412 gameplay preparation (2026-12-15)

This retained route earned a gameplay snapshot on Git `4bb8cd7f4ef55c45a031dace37a287e4f5df6d1b`. It is a `game-preparation` recipe: the short assay is outside the canonical measurement-window policy. It must not be registered or reported as a canonical CPU measurement. The prototype was rejected; no speedup is enabled.

`input.json` is the exact route object used by CPU6412. The Classic tutorial window is standing animation after walk/jump/whip input; HD is the earned cave gameplay screen after the recorded actions. Inputs occur before the save. Do not infer physical browser FPS from replay batches or presents.

To re-earn on current main, first build with Node24 and the build lock while all three emulator slots are free. Reserve all three slots for snapshot/recording work, admit only with at least 4500 MiB available RAM and sufficient measured disk headroom, supervise with finite primary/cleanup deadlines, and keep the 2500 MiB/1.5GB floors. Do not compile alongside guests. Run from the repository root with the registered local binaries present:

```js
// Invoke this inside the finite native supervisor and emulator-slot custody.
const fs = require('fs');
const { spawnSync } = require('child_process');
const r = JSON.parse(fs.readFileSync('docs/perf/recipes/spelunky_classic_hd/folds-6412/input.json'));
const out = 'scratch/runs/REPLACE-WITH-FRESH-ID';
const args = ['tools/snapshot-verify.js', '--out=' + out,
  '--at=' + r.at, '--k=' + r.k, '--timeout=850', '--', ...r.flags,
  '--uop-opt=0x666ffdb7', '--no-build', '--wasm=build/wine-assembly.wasm',
  '--input=' + r.events, '--max-seconds=800'];
const result = spawnSync(process.execPath, args, { stdio: 'inherit', timeout: 900000 });
if (result.error || result.signal || result.status !== 0) process.exitCode = 1;
```

This earns a **new** current-main result. Record the actual source/module/media/input hashes, snapshot verdict, PNG and full state; do not relabel it as reproduction of the 6412 module. No source patch, old-snapshot fingerprint rewrite or translation reset is implied. `test/binaries/SOURCES.md` gives media sources; original game binaries remain local.

Exact 6412 recovery uses `scratch/runs/spelunky-cpu-20261215T6412/`: `verify-hd-default-control/verdict.json` names the stock-control snapshot, `replay-plan.json` pins complete gzip WARP segments and prepared modules, and `candidate-chain-archive.json` plus `owned-supporting-code-archive.json` identify rejected source patches. The stock and variant WASNAP compressed bytes are losslessly delta-archived in `current-hd-snapshot-archives.json`; retain its common-control base and verify the reconstructed original SHA/length before loading. `quiet-production-archive.json` and `recovered-stock-production-archive.json` record exact gzip recovery for completed benchmark productions; verify each original production pin before analysis. These ignored binaries/evidence are not in Git. If they are pruned, use this route to re-earn new artifacts and qualify them afresh.

Each original capsule requires own-source FULL 512 MiB/originalGHASH and all mutable globals through complete END, including trailing writes after MARK. Cross-source comparison additionally checks the full guest projection, register/FP images, HOST, complete API sequence, actual per-instance Win32 thread work, presents and PNG. Compiler/private-store differences and raw step bounds are retained; they are not counter-reset or blanket-inertness exemptions. Classic's active music instance is Win32TID3/internal2; HD's active audio instance in this route is Win32TID2/internal1.

## CPU6596 review, 2026-12-15

Keep this recipe on its original CPU6412 source and `game-preparation`
classification. CPU6596 verified the retained media and complete original
common-mask C/V replay END/FULL/GHASH for attribution diagnostics only. Every
HD instance starts and ends with zero DFOLD counters; the Delphi caller
experiment supplies no HD helper-coverage evidence. Its corrected v2 fails a
real host-state equality check in the Classic fixture, so no HD candidate
capture or quiet timing was started. Five old presents remain insufficient;
there is no new current-main window, flag activation or claimed speedup.

The patch/modules and source-specific facts are pinned in
`scratch/runs/spelunky-cpu-20261215T6596/candidate-v2-archive.json`.
`causal-review.json` pins original capsules and paired TurboFan/Ion captures;
`natural-observer-proof.json.gz` retains actual COM and production Send-frame
observations. The [Classic recipe's CPU6596 recovery note](../../spelunky_classic/folds-6412/README.md)
describes the strict negative and future fresh-producer requirements. No old
snapshot/global ordinal may be migrated to current source. CPU6596 box,
state, expiry and stop receipt are null; CPU6412's archived endpoint stays closed.


## CPU6632 follow-up, 2026-12-15

This is still a noncanonical five-present preparation, with no new HD snapshot,
recording, original END/FULL/GHASH gameplay qualification or quiet A/B. No
fingerprint metadata was edited and no old closed endpoint was replayed.
No HD-neutral/<=1% regression claim is earned. HD's C++ route has no Delphi-fold
activity in the retained evidence; this is not a substitute for measurement.

The [Classic dated recovery addendum](../../spelunky_classic/folds-6412/README.md)
pins Git `70761e3b3`, pure overlays, source/default isolation and the exact recovery
procedure in `scratch/runs/spelunky-cpu-20261215T6632/`. The caller-service
transition trace remains a negative. The separate unpromoted counter-selection
candidate has exact helper/control evidence (all 512 MiB/5,150 globals at ten cuts,
actual COM and production Send frame methods), not an HD game result.
Both engines' native captures are structural only. No code/default change or
box was created; ID/state/expiry/stop receipt are null. The 6412 cost regression
and 6596 strict host-state failure remain preserved. A future fresh gameplay
producer still needs changed independent finite custody with cancellation,
EOF and actual Worker-join controls before earning a source-compatible save.
