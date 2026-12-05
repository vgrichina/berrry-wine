# Solitaire: S965 to one stock progression

Run `scratch/runs/solitaire-progress-20261205T0416/` continues qualified
[S965](solitaire-progress-20261205T0404.md) using Node v20.20.2 and the
retained module directly. Original guest controls serve Windows 98 emulator
compatibility; no patches or cheats. Column seven's 4♦ reveal and score75
are inherited, complete, and not counted again.

Exactly one original guest stock click **(70,100)** at S965, followed by
twenty batches to S985, advances the waste from **Q♦ to Q♠**, with **10♣
and K♣** visible behind the new top. I personally viewed the complete
`02-action-review.jpg`. Score remains **75**; foundation A♠, column-six
10♥ and column-seven 4♦ remain visible. No further move, flip, stock draw,
menu input or win claim.

Normal `progress.wasnap` saved without refusal at **S986**, 1613 pages,
one instance, 19 parts, **705422 bytes**, SHA-256
`0c743580d96653d0d46abaa4ac032c79c1c7330147affc17ee636509f98df161`.
The original continued five batches to S991. A fresh ordinary runtime loaded
S986 on its sole attempt and continued five batches to S991. Saved/restored
PNGs and both continuation PNGs are byte-exact. The initial S965 PNG also
matches the predecessor checkpoint PNG. Full-memory/import-crossing
equivalence was not tested.

I personally viewed the complete restored scene through
`09-restored-review.jpg`, a 600×450 derivative of the retained continuation
PNG, confirming the new waste Q♠, unchanged tableau/foundation and score75.
The first 640×480 restored preview displayed incompletely; a complete
600×450 derivative was reviewed without another guest run.

**NoSaveMenu** remains established by the predecessor's reviewed Game menu
([menu evidence](solitaire-progress-20261205T013014.md)). No menu opened here;
no authentic game save claimed. The checkpoint is emulator state.

## Exact normal restore recipe

Use Node **v20.20.2**, with the retained module directly:

```sh
node test/run.js --app=sol --no-build --no-close --quiet-api --quiet-blocks \
  --screen=800x600 --batch-size=20000 --tick-ms-per-batch=5 --entropy-seed=2505 \
  --control-stdin --frozen --snapshot-control --max-seconds=300 --max-batches=2000 \
  --wasm=scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm \
  --snapshot-load=scratch/runs/solitaire-progress-20261205T0416/progress.wasnap
```

Module SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
input S965 SHA-256 `2643028d55e2e11137f7399e4443c33183220918b70f6bd9f90264a40f02387d`.
Exact argv, controls and replies are retained in `driver.log`, `driver.cjs`,
`commands.jsonl` and runtime logs. Restore controls are PNG, step5, PNG,
quit; no game input is needed for recovery.

Finite blocking admission900s acquired global weighted slot2; Solitaire is
below512MiB. The **772000000B whole-batch reservation** was checked above
actual6GB before admission; actual floor was checked after admission and
sampled during the run. Both guests exited0 with both streams closed.
Finite native supervisor exited0, `leaked:false`; all tracked PIDs are absent.
Slot2 and board watcher released. Disk sampling is in the task driver;
no supervisor disk monitor. Minimum sampled free space is in result.json.

All254 retained input/source pins match postflight; qualified capsules and
all exact open-comparison inputs remain untouched. No archival or cleanup.
The task has a 5MB cap including 0.5MB finalization, with a 4.5MB before-write
guard; oversized-write negative check passed. Whole-task size including this
note is checked before finalization. Compact checker comparisons, pins and
own references pass. Built-in sol has no corpus candidate ID; it remains
null. Exact prelaunch Git identity, relevant binary diff and untracked
runtime patches are retained. Git plus diff/patches recover the runtime
source; the tested module's derivation from dirty source is unclaimed.
Module/media recovery uses existing pinned paths, without duplicate copies.

No production changes, build, WARP/CPU capture, module/media copies,
workers or boxes. Box ID/state/expiry/stop receipt all null. Prior rejected
cleanup untouched; no automatic-review rejection or failed restore here.
Documentation-only publication requires no build. `result.json` is written
last after publication and resource release.
