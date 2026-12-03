# Heroes III fresh movement and verified WARP, 2026-12-03

**One fresh ordinary route visibly moved Orrin across the adventure map.**
Fresh snapshot A/C/R and strict FULL WARP replay passed. Current
`loadRecipe` and `projectCapture` both passed for the new capture. No local
performance result, optimization qualification, or quiet-replay queue entry
is claimed. Complete runtime-read admission remains **UNKNOWN**, as explained
below; authored receipt documents alone do not establish it.

Evidence: `scratch/runs/20261203-heroes3-post-gate-repair-movement/`.
The nested `heroes3_demo/recipe.json` describes only this new recording.
This observes original Windows guest gameplay for emulator compatibility and
performance engineering. No guest patch or forced call was used.

## Ordinary build and inputs

The [previous attempt](heroes3-current-mounted-cli-movement-capture-20261203.md)
never launched a game. This separately authorized investigation followed the
snapshot owner's 01:56:32 classification repair. Its own exact
`flock /tmp/wine-build.lock bash tools/build.sh` **passed**, closing at
02:10:01 UTC after a bounded queue. `full-build.log`, `build-close.json` and
`build-scope/receipt.json` retain the actual outcome. The build lock was
released before gameplay; this worker held no idle publication lease.

The canonical module was pinned in place, not copied:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Maintained `watx-facts.js --verify-build` passed. The current compiler facts
and 152 actual compiler-input identities are retained; the admission Git
revision, relevant binary diff and untracked runtime patch provide recovery.
Relevant source/host pins are bounded, rather than a whole-tree inventory.
One unique snapshot twin was freshly generated through `prepareModuleBytes`
for the loader, SHA-256
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Its hash matches the twin derived before gameplay and used in strict replay.
`heroes3_demo/module-recovery.json` records its derivation. No historical
module, snapshot, WARP or capsule supplied an execution input.

Installed Node **24.18.1**, libuv **1.52.1**, passed maintained
`callerClockDomain()` with null `NODE_OPTIONS`. Procfs identified that exact
Node executable for the actual original CLI child. All 24 registered H3
media files were already present and pinned without copies or downloads.
The published helper's explicit `cli-mounted` mode selected 27 standard
inputs, including existing `stdole2.tlb`; absent optional `localOnly`
`stdole32.tlb` was explicitly **unselected**. This follows the CLI selection
rule and does not prove complete application dependency closure. Actual
stderr warnings about absent local `shell32.dll` and `ole32.dll` are retained;
their fallback warnings are not relabeled as an observed gameplay failure.

An initial evidence-script typo referenced root `api_table.json` instead of
`src/api_table.json`. It was corrected before admission or game launch;
`preparation-limitation.json` discloses it. No fixture search, placeholder or
inventory repair followed a failed runtime.

## Personally reviewed movement

The maintained [fresh procedure](heroes3-movement-producer-preflight-fix-20261203.md)
supplied the ordinary held-input route, including its character-panel detour.
Execution kept `--batch-size=200000 --thread-slices=1
--tick-ms-per-batch=100`, an 800×600 viewport and batch clock. Inputs were
scheduled by the CLI; there was no external control endpoint or ACK producer.

The three named images under `heroes3_demo/review/` were personally inspected:

- `before-movement.png`, batch 5681: Orrin near the castle, with the southern
  coast still mostly shrouded.
- `during-movement.png`, batch 5781: the ordinary destination route and early
  movement, with changed hero/terrain relation and additional western coast.
- `after-movement.png`, batch 5964: Orrin substantially south of the castle,
  with the southern coastline, another chest and creature stack revealed.

The camera follows Orrin, but his changed position relative to the castle and
terrain distinguishes travel from a camera-only pan. Gold reads **21,500** in
both before/after movement images. These captures do not establish a fresh
20,500-to-21,500 reward increment. No encounter approach, combat, victory,
audio acceptance or browser result is inferred.

## Snapshot and original WARP evidence

`acr/verdict.json` is **PASS**: save at **5682**, no slide; A/C stop at 5965;
full-memory hash, 3,805,624 crossings and crossing digest, host parts,
non-META round-trip chunks and same-pipeline final PNGs agree. The fresh
snapshot is 19,885,403 bytes with ten retained instances and nineteen host
parts. `retention-moves.json` maps original runtime output locations to their
retained locations; outputs were moved, not copied into another capsule.

The one WARP continuation restored that fresh snapshot and recorded
**5682..5782** using the recipe's heavy scans and original impure-import
coverage. It contains the early movement window, not the entire completed
south walk. The personally reviewed `record-end.png` shows that distinction.
The single WARP segment is **102,784,832 bytes**, SHA-256
`ef880dbe98b24e1ff31bc248507d3fb54ca81f71d3357024a5039f192c5df56e`.

Untimed strict `replay-core.run` used `hash:'full'`, empty settings/loose lists,
`flush:false`, and `now:()=>0`. Its zero time fields are deliberately not
measurements. The typed audit verifies balanced crossings, contiguous marks,
unique final hashes and complete **END/EOF**. It finds **300 run calls**,
13,942 export crossings and 1,336,570 import crossings. Both boundary
observations compare every raw mutable global word: **4,323 globals on each
of ten instances**, plus size and hash of all **536,870,912 memory bytes**.
Changing one copied global word is actually refused. Recorded and replayed
FULL hashes agree: `[1709143597,956754688]`.

The two original `[replay-boundary]` lines give guest times **573900..583900**:
exactly **10,000 guest milliseconds**. Actual typed getter histories are
main `[303,311]` and three live cooperative instances `[0,0]`; the other six
retained instances have unchanged raw counters and no invented getter reads.
Snapshot META identities, raw counters and original CLI rows agree. The
denominator is **eight presentation events**, not logical game frames or
physical display FPS. Original stdout, nonempty stderr, versioned globals
JSONL, audit, correctness and boundary evidence are hash-pinned by the new
capture. `loader-admission.json` and `capture-projection.json` record the
actual maintained loader passes.

## Limits, cleanup and publication

There is **no complete actual runtime source/media read journal** or
edit/read/revert detector. Static media/standard inputs agree at postflight.
One pinned source, `lib/snapshot/session.js`, changed under its owner's later
02:17 identity fix; postflight records that drift explicitly. Admission Git,
patches and earlier hashes remain the provenance, rather than substituting
the later HEAD. This prevents a blanket unchanged-source/full-read admission
claim. No quiet replay was queued from that missing proof.

Maintained A/C/R uses `spawnSync` and merges each child's streams into its
log. Separate per-child close/EOF event receipts were not observed: those
specific lifecycle fields remain **UNKNOWN**. Its native scope and outer
wrapper closed successfully. The original recording CLI has an actual
exit-0 close receipt with **both stdout/stderr EOFs** and no latched failure.
Recording and correctness outer wrappers also retain close/EOF receipts.
All six native receipts report `leaked:false`; all remembered owned PIDs
were absent at postflight. These are sampled `pdeathsig` supervisor receipts,
not a kernel-wide custody claim. No closed endpoint was contacted.

Gameplay used one weighted free slot at a time: slot 2 for A/C/R and slot 1
for recording/correctness. CLI and independent process-scope deadlines were
finite. A 1 GiB capture reservation succeeded before gameplay, then released;
the 6.3 GB runtime disk guard never triggered and recorded free-space checks
remain above 6 GB. Only named evidence and selected images are retained.

Only this note is committed and published through strict SSH pull/push; no
shared code or tracked tests changed. Build, route, capture, correctness,
loader and evidence checks belong to this task. All owned processes, slots
and file ownership are released before stopping, with `result.json` sealed
last. No remote box was created: box ID/state/expiry/create/delete/stop receipt
are all null. No final FPS/CPU result, A/B, deployment or worker launch occurred.
The repository-wide evidence scan reports 120 foreign containment errors,
65 missing references and 323 invalid records; it is not a global pass. This
run's own references, hashes, sizes and physical containment are checked
separately before sealing.
