# Solitaire: preparation write refused; no guest started

Run `scratch/runs/solitaire-progress-20261205T070411/` did **not** make a
new move, save a checkpoint, or perform a short restore. Windows98 emulator
compatibility through ordinary guest input was the intended route. The
previous [0542 unsaved 2♠ foundation move](solitaire-progress-20261205T0542.md)
is not recounted. No new board or score consequence was viewed; whether 2♦
was visible was not investigated.

The single admission check passed at 07:04:57.800Z with **6076514304** free
bytes against the unchanged whole-batch reservation **55000000** bytes and
floor **6000000000** bytes. Independent recovery completed before any native
supervision: **283 retained pins** matched and **246 host/native-helper
entries** reconstructed in memory from Git commit
`7bc68c7a0359df22a282cd5fb01852bf7fcd3d63` plus the run's retained tracked
diffs and untracked patches. This includes `tools/native-supervise.cjs`,
`tools/native-proc.cjs`, and `lib/cli-child-observation.js`.

The next driver-preparation write threw **DISK_FLOOR_BEFORE_WRITE**. The
before-write check observed insufficient space after allowing for the write;
its exact free-byte sample was not retained. The write did not happen. The
scope closed **before supervisor, locks, or guest**. That action and the guest
route were not retried. Later free-space recovery allowed finalization only.
Continuous floor compliance is not claimed. No closed runtime endpoints were
contacted. The board watcher began only for documentation/publication, after
initial preparation edits; that workflow timing limitation is recorded.

The qualified [0508 S1090](solitaire-progress-20261205T0508.md) remains the
input: SHA-256
`a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`.
Retained `/usr/bin/node` is **v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
Original retained module
`scratch/runs/20261205T0025-solitaire-visible-progress/tested.wasm` has SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
module derivation is unclaimed. Original mounts/media/settings were not
changed. All pins and recovery entries matched again during finalization.
Physical hash checks cannot freeze shared files between hashing and later
reads. `preflight.json`, `verify.cjs`, individual patches,
`runtime-dirty.patch`, and `own-new-scripts.patch` preserve recovery.

Reservation:
`scratch/usage-watch/goal12-next-20261205T070411-reservation.json`, pinned in
`reservation-pin.json`. Own cap **5000000** bytes includes **500000** final
reserve; the preparation guard ceiling was **4500000** bytes. The oversized
write negative test was never reached. No game/native resources were acquired;
only the finite publication watcher needed release. Qualified/open evidence,
SQLite, and rejected cleanup were untouched. No source fix, WARP, CPU capture,
media/module copy, large staging, cheat, patch to guest state, forced call,
worker, box, or deployment. Box ID/state/expiry/stop receipt are all null.

Documentation-only publication needs no build. Evidence `result.json` is
written last after publication and resource release. Outcome: unmet due to
pre-guest preparation guard refusal; no new gameplay evidence.
