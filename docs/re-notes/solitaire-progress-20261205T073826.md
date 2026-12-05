# Solitaire: preparation closed before guest

Run `scratch/runs/solitaire-progress-20261205T073826/` targeted recovery of
the observed, unsaved score95 position from [0542](solitaire-progress-20261205T0542.md),
starting at qualified [0508 S1090](solitaire-progress-20261205T0508.md).
Ordinary guest input would serve Windows98 emulator compatibility.
**No supervision or guest started. No board was viewed, move reenacted,
further move made, checkpoint saved, or short restore performed.** The done
condition is unmet. Qualified0508 remains the saved recovery point; 0542's
2♠ foundation move remains prior observed progress, not progress of this run.

Preparation generated an immutable `preflight.json` at Git commit
`c350408c1fd567d5fd2070df5c30c42045299c62`, with284 pins and246 source
reconstruction entries. The retained Git diffs/untracked patches reconstructed
all246 entries in memory, including native-supervise.cjs, native-proc.cjs and
lib/cli-child-observation.js, before any supervision. The generation verifier
passed. A later read-only check found all284 physical pins unchanged.
Shared-source mutation between checks and reads remains a general limitation.
The retained module's derivation is unclaimed.

Exact requested inputs were checked: `/usr/bin/node` v20.20.2, executable
SHA-256 `6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`;
0508 capsule `a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`;
0025 tested.wasm `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Original0542 preflight remains SHA-256
`983633fa99577155d27e5dc6b9bf5250143a611dd842513050ac63e401794f59`.
This run's manifest remains SHA-256
`b5c259ab1129df07b1df7e2b2d0522a6b023cc729f976d771de8909db9128b12`.
The prepared driver preserves the original guest arguments and would require
one global weighted slot before launch, but it was never invoked.

The unchanged073826 reservation specifies70MB for the whole batch, own5MB
cap including1MB final reserve, and6GB actual free-space floor. The4MB
before-write guard correctly rejected the oversized negative test before
creation. The subsequent attempt to write `guard-negative.json` failed with
`DISK_FLOOR_BEFORE_WRITE`; no receipt exists. Driver creation and explicit pin
checks had already succeeded. The shell stopped with exit1, without continuing
into verification or supervision. The precise free-space value at refusal was
not logged. Later inspection found6067347456 bytes free. Continuous6GB floor
compliance is not claimed. Neither refused write was retried; gameplay closed
at this preparation failure. No lock or admission wait was started. During
finalization a second verifier completed its pin/reconstruction loops, then
its attempt to append a verification receipt was also floor-refused. It was
not retried. The shell continued into the independent global evidence check;
its unrelated historical errors do not establish this run's validity.

The board watcher was stopped with exit130. No guest, native supervisor,
endpoint, emulator slot or box was acquired. Box ID/state/expiry/stop receipt
are null. Qualified/open evidence, SQLite, rejected Quake054201 cleanup and
its WIP note remain untouched. No runtime retry, source change, WARP, large
capture, CPU benchmark, cheat, patch to guest memory, forced call, worker,
box, or deployment. No automatic review rejection occurred in this scope.

Documentation-only publication needs no build or guest test. Finalization
checks evidence containment, pins, immutable manifests and source recovery;
publication uses this note's explicit path only. `result.json` is written last
after publication and ownership/resource release.
