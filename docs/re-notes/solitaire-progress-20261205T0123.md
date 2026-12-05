# Solitaire: S283 to a new legal 3♣ placement

Run `scratch/runs/solitaire-progress-20261205T0123/` continues qualified
[S283, score 20](solitaire-progress-20261205T0115.md), published in
`509a34860`. This is Windows 98 emulator compatibility engineering using
original guest pointer controls. The earlier 10♦→J♠ is not new progress.

## Personally reviewed action

Normal restore loaded S283, one instance and all 19 parts. Its PNG exactly
matches the predecessor's saved PNG. An attempted 9♥→10♦ was invalid
(both red), left the PNG byte-identical and earned no progress. This was
an operator color-rule mistake, not an emulator defect.

Two ordinary stock clicks at (70,110), each followed by 20 batches,
exposed Q♦ and then **3♣** as the accessible waste card. Both views were
reviewed before choosing a placement. DOWN (175,110), five batches,
MOVE (150,235), five batches, UP (150,235), twenty batches legally placed
**3♣ onto 4♥** in column two. `05-three-on-four.png` at S383 was personally
reviewed: 3♣ is beneath 4♥ and score rises **20→25**. Exactly one successful
new placement is claimed. Foundations remain empty; no win is claimed.

## New checkpoint and normal restore

`progress.wasnap` saved without refusal at **S384**, 1447 pages, one
instance, 19 parts, **677452 bytes**, SHA-256
`5f0ea6ff90cfe02343430cd6084c9891797589be4df77d52bb9d66b2356461d2`.
The original continued five batches to S389. A fresh ordinary runtime
restored S384 and continued five batches to S389. Saved/restored PNGs
and both continued PNGs match byte for byte, SHA-256
`a0fef1819e6e77dce509680226b8ebae3a43f4e77230a61c83214b54fba85246`.
The restored continuation was personally reviewed and retains score 25
and the new placement. Full-memory/crossing equivalence was not tested.

Exact command vectors and actions are in `driver.log` and `commands.jsonl`;
`restore-comparison.json` records all comparisons, including the no-op.
Reuse the exact retained module by path:
`scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm`,
SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The source input is the predecessor run's `progress.wasnap`, also reused
by path. No module, media or checkpoint copy was made. `preflight.json`
records Git identity and 241 pins; all match both the predecessor census
where available and postflight. Relevant binary Git diff and untracked
runtime patches are retained. The module's derivation from today's dirty
source is not asserted. All qualified/current/open-comparison pins remain
untouched; nothing was archived.

## Resources and limits

Coordinator0123 reserved 5 MB within the whole proposed 2455 MB fleet above
the actual 6 GB `/home` floor. A 4.5 MB before-write guard and 4.3 MB sampled
stop threshold bounded runtime evidence; no runtime guard fired. During
finalization an unguarded shell redirection of the global evidence checker
briefly raised apparent task storage to 5023547 bytes, exceeding decimal
5 MB. Its verbose global report was immediately compacted to a summary;
retained evidence is below 2 MB. This cap breach is a workflow error, not
an unverified save: both runtime checks had already passed below the cap.
The finite native-supervised scope acquired weighted slot 3, ran both CLI
processes to exit 0 with both streams closed, then released its lock.
The native receipt reports exit 0, `leaked:false`, and minimum sampled free
space **10716233728 bytes**. All tracked process identities are absent.
There were no remote boxes (ID/state/expiry/stop receipt all null).

No WARP, CPU capture, guest patch, cheat, memory inspection, assertion
dismissal, redeal, production edit or worker was used. The prior rejected
`/tmp/solitaire-progress-docs.txt` cleanup was not retried; that file was
left untouched. Evidence metadata is published as `result.json` last.
