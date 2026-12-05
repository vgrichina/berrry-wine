# Solitaire visible tableau progress — 2026-12-05

Run `scratch/runs/20261205T0025-solitaire-visible-progress/` demonstrates two
legal tableau transfers, two manually exposed cards, and normal snapshot
restore. This is original Windows 98 emulator rendering/input compatibility
work. Only personally reviewed visible cards and ordinary pointer input chose
the moves; no private guest-memory inspection, patch, cheat, solver, new deal,
options change, assertion dismissal, WARP recording or CPU measurement occurred.

No retained Solitaire WASNAP was found. The separately authorized bounded
opening produced default deal **19264** at batch 80, with all seven columns
visible in an 800×600 desktop. The closed December 1 capture scopes were not
contacted, restored or retried. This fresh opening happens to show the same deal
and initial moves documented then; it does not extend that predecessor's
score-48 board or establish a previously unseen Solitaire rule.

## Visible consequence

The named checkpoints are complete desktop captures, personally reviewed:

| File | Ordinary action and visible result |
|---|---|
| `01-before.png` | Initial 7♣, 4♥, Q♥, 2♠, K♥, 6♦, J♠; score 0 |
| `02-jack-on-queen.png` | J♠ dragged onto Q♥; column seven's next card is face down |
| `03-uncovered-three.png` | Separate click turns that card into 3♦; score 5 |
| `04-two-on-three.png` | 2♠ dragged onto 3♦; column four's next card is face down |
| `05-after.png` | Separate click turns that card into 9♥; score 10 |
| `06-saved.png` | Same improved board at saved batch 181 |
| `07-restored.png` | Fresh normal restore at batch 181; PNG bytes identical |
| `08-restored-continued.png` | Five further batches to 186; PNG bytes still identical |

Each drag used DOWN, five batches, MOVE, five batches, UP, twenty batches.
Clicks each received twenty batches. `commands.jsonl` and the runtime logs
retain the actual coordinates, queue replies and input consumption. The score
increase and newly face-up 3♦/9♥ establish state consequence beyond pointer
motion. Foundations remain empty; game completion and native menu Exit were
not attempted. Both hosts closed through the normal CLI `quit` command with
exit 0 and both output streams closed, rather than a guest Exit claim.

## Saved progress and reproduction

`progress.wasnap` saved batch **181**, 1433 stored memory pages, one instance,
19 host parts, without refusal. Its SHA-256 is
`a907cfeaf75a6f8166dfd2e4f236a55d3c6752c3f99e6d107a2165fc56a1bd37`.
Normal restore logged all 19 parts loaded and then continued five batches.
`restore-comparison.json` records exact PNG equality across the final four
checkpoints. This is a normal restore and visible continuation check, not a
full-memory/import-crossing equivalence experiment.

The retained `tested.wasm` is the prebuilt module with SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
No production code was changed or rebuilt. `preflight.json`,
`runtime-dirty.patch` and individual untracked-source patches provide Git plus
dirty-source recovery; `postflight.json` reports no drift in the pinned host,
library, CLI and three registered Solitaire media files. The prebuilt module
is identified by its retained bytes, not asserted to derive from the dirty tree.

For continuation, reuse the exact base arguments in `driver.log`, including
`--app=sol --no-build --no-close --screen=800x600 --batch-size=20000
--tick-ms-per-batch=5 --entropy-seed=2505 --control-stdin --frozen
--snapshot-control --max-seconds=300 --max-batches=2000`, the retained
`--wasm=.../tested.wasm`, and `--snapshot-load=.../progress.wasnap`.
Reconstruct the recorded source state and provide the registered media; do
not silently substitute a different build or execution flags. Respect current
disk admission, supervision and weighted-slot rules before any future run.

## Admission, wrapper defect and closure

The single finite 580-second budget wait ran under `native-supervise.cjs`.
It acquired the budget and one slot before any guest. The initial non-TTY
tool session had already closed stdin, discovered when the first launch
command was refused locally. **No guest had launched.** Its idle wrapper was
explicitly stopped with SIGTERM; the original supervisor receipt records no
leaks. The corrected attached wrapper made one immediate `flock -n` admission,
succeeded, and ran the one original plus the small restore check. There was
no second queued wait and no failed game/capture scope was reopened. The
retained driver is the corrected non-waiting version; the original differed
only by `flock -w 580 3` in place of `flock -n 3`.

Admission observed 9.296 GB free for the attached wrapper. Its supervisor's
sampled free-space minimum was **9,203,507,200 bytes**, with no guard trigger;
the earlier waiting wrapper sampled **6,466,850,816 bytes** minimum. Samples
are observations, not proof about every instant. Owned new artifacts remain
well below 100 MB. No emulator slot was held while waiting. The attached
supervisor exited 0 with `leaked:false`; both runtimes closed 0, the driver
released its budget and slot, and no HTTP endpoint was created.

The isolated perf-suite entry under
`scratch/perf-suite/sol/visible-progress-20261205T0025/sol/recipe.json`
is preparation only. No timing, replay qualification or CPU result is implied.
Built-in `sol` has no candidate-corpus ID, so no unrelated dashboard candidate
is used. No box was created: box ID, state, expiry and stop receipt are all null.
