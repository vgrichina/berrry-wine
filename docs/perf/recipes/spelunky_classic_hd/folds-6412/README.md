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

## CPU6652 fresh HD inputs and finite capture negative, 2026-12-15

The original five-present CPU6412 recipe keeps its preparation classification.
CPU6652 uses the same pinned source and stock-mask C/V pair described in the
[Classic recovery addendum](../../spelunky_classic/folds-6412/README.md), without
legacy DFOLD activation. Exact Classic state and helper coverage do not imply
HD neutrality; this GMStudio C++ route needs its own actual zero-activity and
<=1% regression checks.

Evidence is under `scratch/runs/spelunky-cpu-20261215T6652/`. Verified healthy
inputs are `verify-hd-c/S.wasnap` and
`verify-hd-v16-ordinary/S.wasnap`, both at214550. They follow an ordinary
unchanged 1,000-batch continuation from the black213550 preparation. Do not
substitute that black save, the 99-present24000 pilot or the untimed107-present
26000 pilot for a canonical capsule. No snapshot fingerprint is edited.

`canonical-route-hd-v2.json` retains the original input prefix and extends it
with balanced actions. Its historical `k:24000` field is not the producer's
count: the actual frozen `capture-joined-v10.cjs` command supplies26000, with
original batch1000/tick5 and requested window214550..240550. Do not edit the
frozen recipe/configuration to hide that distinction. Fresh control
`canonical-hd-c-26000-v2` closes at its original supervisor deadline after CLI
max-seconds stops at234156, short of240550. Its19,606 partial batches and raw
stdout81-present difference do not qualify the requested original route.
The earlier unadmitted queue with no `-v2` suffix was cancelled before guest
creation and stays closed. A matching V16 producer was never launched.

Retain `canonical-hd-c-26000-v2-bounded-negative.json`, the selected PNG's
visual-inspection receipt, complete custody/EOF/signal audit and
`canonical-hd-c-26000-v2-capture/scanner-joins-negative.json`. All eight actual
Workers exit, including four scanner joins during incomplete-recorder cleanup;
this is not successful recorder completion. No final original MARK/END,
endpoint.json or complete recorder index exists. Both EOFs and no-leak closure
are confirmed at22:29:02.250Z; supervisor SIGTERM/SIGKILL have a recorded sender.
The deadline and all limits stayed unchanged. No failed endpoint was reused,
no cause for the post-loop wait was invented, and no HD game/perf bug is inferred.

`qualify-hd-v16-26000-phase.cjs` is prepared only. It requires both original
END/FULL/GHASH, FP/pages, all512MiB/everyglobal, strict PNG/API/HOST/work,
complete grammar, literal constructors, original zero-fold gates and separate
zero-chain diagnostics, with at least100 actual new presentations. Keep
source-specific custody/EOF/actual Worker joins and inspect each endpoint PNG.
No HD canonical pair, quiet A/B or <=1% result was earned. The source repair
remains unapplied; this is documentation-only publication. Box ID/state/expiry/
stop receipt are null. A future task must earn new finite custody and complete
original C/V routes before quiet measurement; the prepared scripts and old
pilots supply no replacement acceptance.

## CPU6844 source-only shutdown diagnosis, 2026-12-15

The [HD dated findings](../../../../re-notes/spelunky-classic-hd.md) now explain
the incomplete producer's post-loop wait. Four observer keepalive intervals
prevent process exit until scanners stop; recorder finish lives in the exit
handler and normally stops those scanners. At8100s cleanup stops them first,
then the exit handler's full scan waits on exited workers. Exact virtual-source
SHA matches, the retained exit audit, real eight-Worker exit chronology and
four source-only VM ordering controls support this attribution. The original
final stack was not captured. The selected retained segment20 CRC/header check
is diagnostic only, never full grammar/END qualification.

Evidence: `scratch/runs/spelunky-cpu-20261215T6844/diagnosis.json` and
`recorder-order-model-v2.json`. Re-run the latter's adjacent `.cjs` only into
a fresh owned output name; it models Workers/timers/files and runs no guest.
The explicit finish-before-join order passes the model, but no fresh native
producer control or adopted fix exists. Do not reuse the old8100s scanner
deadline with a longer CLI bound or mistake an early finalization for the
required original240550 endpoint.

This is a documentation-only negative. The exact original214550..240550,
26000 batches, batch1000/tick5/input, full memory/global/FP/HOST and original
END/FULL/GHASH requirements remain intact. Neither99/107-present pilot is
promoted. No canonical HD pair or <=1% result exists, and the authentic perf
suite has no HD directory. No current-source helper/game requalification,
quiet box, fresh native/tier captures or CPU gain is claimed. Box ID/state/
expiry/stop receipt are null. The folded-helper/return-chain goal remains open.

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
perf suite remains without an HD entry; no CPU gain or HD <=1% result is claimed.


### CPU6860 fresh Classic pair and HD preparation (2026-12-16)

The genuinely fresh source cohort is pinned to
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`; subsequent shared-main
commits are not relabeled as this cohort. Classic's original29400..29700
C/V300-batch pair now passes both complete native producers, real Worker
exit/terminate joins and both EOFs, full replay, all512MiB/every raw global,
FP/FULL/GHASH/END, host effects, original crossings/work, grammar and all25
fold-counter-writer gates. Both produce126 new presents and identical final
PNG. Fresh original-payload tracing proves618720 return-helper executions
(instance0/thread1); the untraced control records zero markers. The trace
changes only that helper body and preserves every non-code section and
complete replay state. This is coverage, not timing or proof of every next
S1 selection. Evidence: `fresh-source-ff8f0f9eb993/original-classic-pair-qualified.json`
and `current-canonical-trace-continuation-qualified-v1.json` beneath
`scratch/runs/spelunky-cpu-20261215T6860/`.

All four HD full/bounded four-batch calibration producers and both same-arm
strict comparisons also pass. The original HD control26000-batch producer
was admitted at18:03:46 UTC with its predeclared21400-second native and
21000-second guest bounds; its complete pair remains pending. Original
214550..240550, batch1000/tick5/input, every state/host/fault/SMC/callback/
Send/COM gate and the separate failed historical8000-second cutoff remain
unchanged. No shortened route, deadline extension or old endpoint reuse
is accepted.

V16 is still unapplied. Both original games, native and actual measured-tier
evidence and quiet interleaved instructions:u C/V/EXACT unchanged-null with
strict gain/noise and exact HD<=1% gates are required before a CPU outcome.
No quiet box has been created at this stage (ID/state/expiry/stop receipt
null). The authentic perf-suite Classic entry is still game-preparation at
SHA-256 `42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`;
the HD directory remains absent. These observations do not promote either
recipe or claim CPU-time/FPS gain.

### CPU6860 completed recorder repair and helper CPU qualification (2026-12-17)

Run: `scratch/runs/spelunky-cpu-20261215T6860/`. Recorder repair published as
`2da9200cf` (strict pull/push merge `b2687ae12`). The producer now completes the
original final MARK/hash/GHASH/END before scanner retirement, awaits actual scanner
exit and terminate promises, and only then permits process exit. Twelve real Worker
controls (success/early cutoff/error/cancel/unstarted/missing scanner, raw/gzip), six
real CLI controls, discovered unit coverage, nine focused tests and the full Node24
flock build pass. Incomplete/max-seconds scopes remain failed even if a prefix END
exists. The historical final native stack was not observed; the old four VM models
remain simulated controls, not repair qualification.

Fresh C/V builds and both games were genuinely re-booted at sealed source
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`, with stock `0x666ffdb7`. This is the
experiment's exact source, not a claim that later shared-main commits were measured.
All 375 caller cases/21,752 natural cuts, original fault/SMC/callback/Send-frame/COM
gates, FP observers and 25 guarded counter writers pass; full SendMessage/vblank
integration is not claimed. Classic retains original 29400..29700, 300 batches of
100000 and 126 new presents. HD retains original 214550..240550, 26000 batches of
1000, tick5, original input and 107 new presents. Every original crossing, full
512MiB, every raw global (5151 per instance: Classic4/HD3), FP, HOST, fixed work,
grammar, END/FULL/GHASH and matching named end PNG pass in both C/V pairs. Each
original producer joins all eight actual Workers (four scanner natural exits and
four actual terminate promises), both EOFs, normal0 and no leaks. The earlier HD
8000s/19606-batch cutoff stays failed and separate from the cleanup defect.

The canonical trace-only helper module records 618720 return-helper entries
(diagnostic activity key `0:1`: 618720), with exact final state. This is coverage, not CPU
evidence or proof of a subsequent S1 pick. V16 changes neither globals/layout,
compiler regions nor pending transport.

All 36 predeclared quiet instructions:u samples completed in their original
interleaved C/V/EXACT order: three rotated repetitions for each game and all/main
scope, unchanged-null module and replay. Eight real complete-END local trials were
used only to plan finite bounds. Nine-sample grouping was refused before allocation;
the new twelve three-sample jobs were sealed before launch (90s sample, 550s batch,
600s API; no extension, prefix acceptance or accepted-batch repetition). Raw PMU
receipts prove actual Node PID/start/euid, FIFO ACK, inherited user-only counting,
at least 99.99% running and exact original END/full state/work. Local wall and incidental CPU
fields are not final performance evidence.

| Game | Scope | V16 instruction gain | EXACT-null delta | Largest arm range |
|---|---|---:|---:|---:|
| classic | all | -0.281150% | 0.017247% | 0.042249% |
| classic | main | -0.480757% | 0.019670% | 0.075587% |
| hd | all | -0.016564% | 0.002532% | 0.062531% |
| hd | main | 0.043221% | -0.145973% | 0.277640% |

Strict Classic above-noise/every-round acceptance: **FAIL**.
HD exact-state <=1% every-round/median regression gate: **PASS**.
This is a genuine fixed-work performance negative; **V16 remains unapplied**.
The recorder repair is retained. No CPU-time, FPS, browser or ARM gain is inferred.

Native evidence contains all six fresh forced captures (Node24/V8 TurboFan and
SpiderMonkey Ion, both C/V) and four separate original-game measured-Node captures
with actual observed tiers. Classic return-helper materialized only Liftoff; HD
materialized no new helper functions. Actual entry/opt-entry code grows128 bytes
in both games; these static observations do not assign the measured CPU delta.
Manual native findings are in `manual-native-review-v1.json`;
module hashes, engine versions, code/tier offsets, commands and complete custody
receipts are retained. Forced engine versions: node24 Node v24.22.1 / V8 13.6.233.17-node.58; v8 V8 version 16.2.39; sm JavaScript-C163.0.

Owned quiet box `bx_4ef8k42f` (AMD EPYC,
4 cores) has verified API creation 2026-12-17T00:20:35.970Z, expiry
2026-12-17T03:20:35.970Z, and was verified **archived** at 2026-12-17T00:41:18.557Z, after
SHA/length-verified unique evidence backcopy. Stop receipt: `stop_591896af73027066`.
Independent detached watchdog actually joined with both EOFs and no surviving
process. No foreign box was acted on.

Authentic perf-suite status is unchanged: Classic still has only its historical
`game-preparation` recipe (SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`);
HD has no perf-suite directory. These qualified run-local replays and CPU-negative
measurements do not silently promote either suite. Recovery recipes and exact Git
plus relevant binary diffs/new-file patches remain with the run; no binary or run
artifact is committed.


## 2026-12-17 — CPU6948: CopyRecord continuation bounded negative

Run: `scratch/runs/spelunky-cpu-20261217T6948/`. This is Windows98 emulator
compatibility/performance work; guest code/input/memory observations establish
how the original game runs. The sole new candidate is **unapplied**. V16 remains
a measured CPU negative (+0.281150% Classic all / +0.480757% main instructions),
not an accepted baseline. No second optimization was attempted.

Canonical experiment source is Git `a7e8c94e1f655bea8476d2faae22612799aa7fff`,
strictly pulled before work, plus only the owned explicit patch. Foreign WIP was
excluded by the sealed Git source loader. Later peer main changes are not claimed
as measured. Only `$th_delphi_rtti` changed: successful CopyRecord would return
directly into an existing cached opcode-470 uop head, avoiding the threaded RET
and its second dispatch. No new globals/helpers or broad entry/exit probes.

**Why it fails:** the safety check requires the page's settled no-bump bit and
then a live opcode-470 destination. The only stock `page_nobump_mark` caller
marks nonzero `uop_try` verdicts (settled declines/dead heads); a live map or
successful install returns zero. Installation retires the page entry. The
original Classic300 diagnostic recorded **0 committed continuations**.
Of 760999 probes reaching destination checks, 405771 fail no-bump; the remaining
355228 pass opcode470 but fail the live map lookup. No committed continuation
remains. Detailed stage counts and exact-state receipt are in `trace-coverage.json`;
`causal-review.json` retains canonical source excerpts and hashes. The fresh
natural caller coverage test also failed: all 509 surviving lookups declined at
the no-bump gate, with no committed continuation. Its 738 full-memory/raw-global
comparisons passed, but that is **not positive path coverage**. The earlier 1856
zero-coverage caller comparisons are likewise not seam acceptance. Failed scope
closed exit1 with both EOFs; no old endpoint was reused. No bit, flag, budget or
hotness counter was forced to manufacture coverage.

All four current C/V replays qualify the original CPU6860 Classic 29400..29700
(batch 100000) and HD 214550..240550 (batch 1000/tick5) unchanged inputs. Every
original START/MARK/complete-END/FULL/GHASH, complete 512MiB, every 5151 raw global
in all 4 Classic / 3 HD instances, all original FP crossings, work and API deltas
match. Classic retires 206733083 blocks / 126 presents; HD 191641709 / 107. Original
native HOST/API/GPS/PNG and all original 8-Worker actual exits/awaited joins were
authenticated separately; these are reused producer proofs, not new replay
Workers. Recovery recipes and exact input/module pins remain in the run.

Matching local V8 TurboFan and SpiderMonkey Ion captures precede any performance
claim: helper code grows 21056→21952 / 5923→6450 bytes; entry handlers and RET stay
unchanged. Separate ordinary Node24 `--predictable` C/V captures on both exact
game routes retain **actual** observed tiers, code and spills in
`manual-native-review.json`. Classic actually materializes this helper in Liftoff (9088→10432 bytes)
and TurboFan (15680→15808); HD never materializes it in either arm. Entry/opt-entry,
RET and branch-end code sizes match between C/V in each game. Local forced
engines are V8 15.7.57 and SpiderMonkey JavaScript-C158.0; actual Node is
v24.22.1 / V8 13.6.233.17-node.58. Forced tiers are not actual-tier evidence. Static
size and local wall times are not dynamic CPU results. No quiet box or PMU trial
was allocated: box ID/state/expiry/stop receipt are all null. Thus this is a
coverage/causal negative, not a new measured instruction-regression claim.

The full canonical `test/test-delphi-fold.js` suite passes, including cold,
partial and SMC cases; unit discovery passes. Node24 flock `tools/build.sh`
compiled the candidate, then stopped at callback-census because the changed
helper's lifetime/writes/targets require review (38 later steps not started).
This failed build is retained honestly; no code or test is landed from it.

Next causal target for a separate assignment: inspect the existing
`bx_hot_bump/uop_try` transition **after** its original hotness/page-resolution
effects, and prove a real live destination before designing a fold return
continuation. Do not retry this gate, drop its effects, repeat V16, or infer a
CPU gain from endpoint equality.

Earned perf-suite status is unchanged: Classic remains historical
`game-preparation` (recipe SHA256
`42a56e349ba6d8576623a73b77713088d6ba1308d07191b4a43f019a31f198a9`); HD
has no perf-suite directory. These run-local qualifications do not promote
either game. `RECOVERY.md`, owned source/new-file patches, relevant binary diff,
failed scopes and final `result.json` stay ignored in the run.
## CPU6984 unchanged HD status (2026-12-17)

The authentic perf suite still has no HD entry. CPU6984's sole reachable
CopyRecord continuation is unapplied; positive Classic seam/caller coverage and
forced native captures do not establish HD neutrality. See the
[dated HD note](../../../../re-notes/spelunky-classic-hd.md).

Current compatibility checks refused old CPU6860 fixtures. A genuinely fresh
named control ran the original HD214550..240550/26000-batch route, batch1000/tick5
and original input, but its enclosing finite scope hit the original1700000000B
disk guard at1677893632B and closed SIGTERM/BOTH_EOF/no leaks. Partial A/C/R state
files are retained, not qualified; no final accepted Worker-join/game proof or
fresh WARP/FP99/every-crossing pair exists. The closed endpoint remains closed.

`scratch/runs/spelunky-cpu-20261217T6984/RECOVERY.md` pins source/modules/owned
patches and exact closed-duplicate recovery. No guard was reduced, metadata
rewritten, route shortened or peer interrupted. Actual measured Node tiers and
quiet instructions:u C/V/exact-null gates were not run; HD<=1% remains unearned.
Classic stays game-preparation. Box ID/state/expiry/stop receipt are null.
