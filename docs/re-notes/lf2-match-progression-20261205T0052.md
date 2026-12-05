# LF2 combat progression and S1817 normal restore, 2026-12-05

**Ordinary P3 attacks advanced the qualified S1768 match, reducing Deep's
rendered red HUD span from 83 to 74 pixels. New S1817 restores with a
byte-identical PNG and continues to S1822, where Deep's sword swing sends P3
airborne.** No kill, victory, health-unit measurement or exclusive damage
attribution is established.

Evidence: `scratch/runs/lf2-match-progression-20261205T0052/`.
Canonical game context: [Little Fighter 2](little-fighter-2.md).
Starting qualification: [S1768 normal checkpoint](lf2-next-match-20261205T003731.md).
This is original Windows 98 game input for emulator compatibility engineering;
no real-user capture, cheat, guest patch, WARP recording or CPU capture occurred.

## Reviewed useful progression

The original S1768 snapshot SHA256 is
`5b5852fd09b7d7ed08a87ef1c5322f1a5b59104702836d1eb093cc121970889d`.
The production runner loaded its 19 host parts and one main instance. The
reviewed starting frame shows P3 John beside CPU Deep, with P2 John far left.
Twelve Enter attack taps (two batches down, two up each) advance to S1816.
All controls are released before one further batch and the S1817 snapshot.

| Batch | Reviewed observation |
| --- | --- |
|1768|Active arena; Deep/P2/P3 red spans are 83/109/83 pixels.|
|1816|Further close combat; red spans are 74/112/73 pixels.|
|1817|Deep crouches beside P3, sword visible; normal checkpoint saved.|
|1822 after restore|Deep swings his sword and P3 is airborne to the right.|

`combat4-commands.ndjson` and `combat4-acks.ndjson` contain the exact controls
and acknowledged batches. `hud-observations.json` counts bright red pixels on
row 64 across the three original 126-pixel HUD spans. These are rendered widths,
not guest health units. The installed readme lists pause/restart and cheat
function keys, but no match-save command; this task used none of those keys and
makes no authentic in-game save claim.

## Current normal checkpoint

`progress.wasnap`: **5,406,578 bytes**, SHA256
`78f02cd122a3b2f9fc46c1e298544263ffe866e1b8c7ef222d02d30f6357510c`.
`checkpoint.json` records S1817, META and all chunk digests. The production
container reader validates chunk and trailer checksums. Its 19 parts and one
main instance retain module SHA256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.

The separate fresh `restore4` scope normally loads this checkpoint, captures
`restored1817.png`, advances five neutral batches and captures
`continued1822.png`. `saved1817.png` and `restored1817.png` are byte-identical.
All three were personally reviewed. This establishes normal restore and
continued gameplay; strict memory/global/import-crossing equivalence was not
tested.

Reuse the exact argv in `restore4-command.json`, referencing the retained
`scratch/runs/20261204-lf2-match-progression-2341/base.wasm` and this run's
`progress.wasnap`. Fingerprint: `--app=little_fighter_2 --no-build
--screen=800x600 --batch-size=100000 --clock=batch --tick-ms-per-batch=200
--control-stdin --frozen --snapshot-control`. Acquire one global weighted slot
before execution; decoded guest memory is exactly 512 MiB. This remains the
maintained reduced three-fighter compatibility profile.

## Failures and resource closure

Two earlier task-local controller scopes failed and are retained honestly:

- `ordinary`: inbox reader saw a partially written JSON file at batch 1780.
- `combat2`: after reviewed S1816 combat, allocation sampling raced an atomic
  inbox rename and threw ENOENT at batch 1862. No snapshot was made there.

Both launchers exited 1; each native supervisor closed its guest with exit 0,
`leaked:false`, and all tracked PIDs are absent. Neither stale scope was
contacted again. The local sender now publishes commands with an atomic rename,
and the allocation sampler tolerates vanished entries. These are ignored
task-local harness corrections, not production emulator fixes. `combat3` then
expired its finite 600-second admission before creating any guest or endpoint.
Following reported peer slot releases, a distinct final `combat4` scope used
finite 300-second blocking admission and completed the short save route.

The successful `combat4` and `restore4` scopes both have native exit 0,
`leaked:false`, stdout/stderr EOF, no pending ACKs and released slots. All
observed process identities and the board watcher are closed. Native deadlines
and sampled 6.05 GB guards bounded each guest. The initial coordinator reservation
is `scratch/usage-watch/goal12-refill-20261205T0057-lf2-match-progression-reservation.json`:
100 MB within the whole-fleet reservation above the 6 GB floor. Retained local
evidence is below 20 MB; the obsolete ordinary-budget lock was never used.

All 521 media hashes, the original checkpoint and the retained module match
before/after. Host source identity observations and Git recovery patches are
retained; shared-tree source drift is reported explicitly in `postflight.json`,
not treated as strict source equivalence. No production source changed in this
task, so there is no code-fix or full-build claim. The canonical note already
contains unrelated uncommitted additions and was preserved; this unique note
contains the complete new result.

All qualified and pinned comparison inputs remain retained. No owned replaced
closed inputs required archival. No workers, browsers, benchmark boxes or public
deployments were created; box ID/state/expiry/stop receipt are all null.
Publication and resource/ownership release precede `result.json`, written last.
