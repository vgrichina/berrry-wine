# Solitaire: S384 to a new legal 5♥ placement

Run `scratch/runs/solitaire-progress-20261205T013014/` continues qualified
[S384, score 25](solitaire-progress-20261205T0123.md). Original guest controls
are used solely for Windows 98 emulator compatibility; no patches or cheats.

The initial normal restore matches the predecessor's saved PNG exactly.
An attempted 2♠→3♣ was an operator color-rule mistake: both black, unchanged
PNG, no progress counted. Two stock clicks at (70,110), each followed by
20 batches, exposed 7♠ then **5♥**. DOWN (175,110), five batches, MOVE
(480,235), five batches, UP (480,235), twenty batches legally placed
**5♥ onto 6♠**. `03c-five-on-six.png` at S484 was personally reviewed;
the new card is visible and score rises **25→30**. Exactly one successful
new move is claimed. Foundations remain empty; no win is claimed.

The Game menu was personally reviewed in `03d-game-menu.png`: Deal, Undo,
Deck, Options and Exit, with no Save or Load entry. No authentic game save
is claimed. Escape dismissed the menu before the normal checkpoint.

`progress.wasnap` saved without refusal at **S495**, 1553 pages, one
instance, 19 parts, **684912 bytes**, SHA-256
`cf30c95e0dc3b27c2fe5370c95fc9f062aab3c681e9bf6bc4fffd1f8b94b5fd7`.
The original continued five batches to S500. A fresh ordinary runtime loaded
S495 and continued five batches to S500. Saved/restored PNGs match exactly
(`24965fe1bd6c52862b372de87e5a041a3a9611eff1d6dbfe1929ec846dc4e932`),
as do both continued PNGs
(`cf7155311d4ef7439c4893830e78cb08ac9d5e911a9dd71d2227c058ccf54572`).
Both restored views were personally reviewed and retain 5♥ beneath 6♠ and
score 30. Menu dismissal repaints differ between S495 and S500 (notably
column two and waste); this is also visible in the original continuation.
No clean-repaint, full-memory or import-crossing equivalence claim is made.

Exact command vectors/actions are in `driver.log` and `commands.jsonl`.
Reuse the exact retained module by path:
`scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Input checkpoint is `scratch/runs/solitaire-progress-20261205T0123/progress.wasnap`.
No module/media/checkpoint copies were made. `preflight.json` records Git
identity and 242 pins, all matching predecessor records where available
and postflight. Relevant binary Git diff and untracked runtime patches are
retained; derivation of the module from today's dirty source is unclaimed.
All qualified/current/open-comparison pins remain untouched; no archival.

Coordinator reserved 5 MB within the whole proposed 2455 MB fleet above the
actual 6 GB `/home` floor. Runtime and finalization use the before-write
4.5 MB guard; compact checker API summaries avoid verbose global output.
Retained evidence is under 2 MB; no cap guard fired. Weighted slot 1 was
acquired after finite admission, both CLI processes exited 0 with both
streams closed, then the lock was released. Native supervision exited 0,
`leaked:false`; minimum sampled free space was **10470776832 bytes**.
All tracked process identities are absent; monitoring is closed at release.
No remote boxes were created (ID/state/expiry/stop receipt all null).

No WARP, CPU capture, memory inspection, assertion dismissal, redeal,
production change or worker was used. The rejected
`/tmp/solitaire-progress-docs.txt` cleanup was never retried or touched.
`result.json` is written last after publication and resource release.
