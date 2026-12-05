# Solitaire: S944 to one column-seven reveal

Run `scratch/runs/solitaire-progress-20261205T0404/` continues qualified
[S944](solitaire-progress-20261205T0350.md) with the exact retained module
and runtime. Original guest controls serve Windows 98 emulator compatibility;
no patches or cheats. The prior stack move and previous flips/foundation
placement are complete and not counted again.

One original guest click at **(560,225)** at S944, followed by twenty
batches, manually reveals **4♦ in column seven** at S964. Score rises
**70→75**. I personally reviewed the complete `02-action-review.jpg`.
Exactly one new legal reveal; no additional move, stock draw or menu input,
and no win claim. Foundation A♠ and column-six 10♥ remain visible.

Normal `progress.wasnap` saved without refusal at **S965**, 1613 pages,
one instance, 19 parts, **704724 bytes**, SHA-256
`2643028d55e2e11137f7399e4443c33183220918b70f6bd9f90264a40f02387d`.
The original continued five batches to S970. A fresh ordinary runtime loaded
S965 on its sole attempt and continued five batches to S970. Saved/restored
PNGs and both continuation PNGs are byte-exact. The initial S944 PNG also
matches the predecessor checkpoint PNG. Full-memory/import-crossing
equivalence was not tested.

I personally reviewed the complete restored scene through
`08-restored-review.jpg`, a 640×480 derivative of the retained continuation
PNG, confirming 4♦, foundation A♠, column-six 10♥ and score75. The earlier
660×495 restored preview displayed incompletely; retained PNG comparisons
pass. No guest rerun was used to generate review derivatives.

**NoSaveMenu** remains established by the predecessor's reviewed Game menu
([menu evidence](solitaire-progress-20261205T013014.md)). No menu opened here;
no authentic game save claimed. The checkpoint is emulator state.

## Exact normal restore recipe

Use the retained module directly, with no copies:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0404/progress.wasnap
```

Module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
input S944 SHA-256 `dd6c0c73f508aca1f8ccfa8993efdcd272bd8cb3ca0ac14f4a2380952c0b8e96`.
Node v20.20.2. Exact argv, controls and replies are retained in `driver.log`,
`driver.cjs`, `commands.jsonl` and runtime logs. Restore controls are PNG,
step5, PNG, quit; no game input is needed for recovery.

Finite blocking admission900s acquired global weighted slot2; Solitaire is
below512MiB. Wholebatch856000000B reservation checked above actual6GB before
admission; actual floor checked after admission and sampled during the run.
Both guests exited0 with both streams closed. Finite native supervisor
exited0, `leaked:false`; all tracked PIDs are absent. Slot2 and board watcher
released. Disk sampling is in the task driver; no supervisor disk monitor.
Minimum sampled free space is recorded in result.json.

All253 retained input/source pins matched the first postflight after both
runtimes closed. A later publication audit detected the concurrent
`heroes3-tls-fix-0408` worker's change to `lib/thread-manager.js`; all other
252 pins still match, including all guest inputs. The tested thread manager
is recoverable byte-exact from the recorded preflight Git commit, verified
against its original SHA-256 in `post-runtime-source-change.json`. No guest
rerun or shared-file restoration was performed. Qualified/open inputs
remain untouched. The task has a 5MB cap including 0.5MB finalization, with
a 4.5MB before-write guard; oversized-write negative check passed. Compact
checker comparisons, pins and own references pass. Built-in sol has no
corpus candidate ID; it remains null. Exact Git identity, relevant binary
diffs and untracked runtime patches are retained; deriving the retained
module from dirty current source is unclaimed. Git plus the recorded diff
and retained patches recover the runtime source; module and media recovery
use the existing pinned paths, without duplicate copies.

No production changes, build, WARP/CPU capture, module/media copies,
archival, workers or boxes. Box ID/state/expiry/stop receipt all null.
Prior rejected cleanup untouched; no automatic-review rejection or failed
restore here. Documentation-only publication requires no build. `result.json`
is written last after publication and resource release.
