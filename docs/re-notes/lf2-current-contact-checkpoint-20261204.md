# LF2 current contact checkpoint, 2026-12-04

**CURRENT_CONTACT_CHECKPOINT_VERIFIED.** Evidence and exact recovery/argv:
`scratch/runs/20261204-lf2-current-contact-checkpoint/`
(`recovery-recipe.json`, `identity-before.json`, `inspection.json`).
This is original Windows guest-game input/rendering compatibility inside
the emulator. No real-user input capture or combat input was performed.

One registered CLI boot used the unchanged reduced index and the exact
31 stock menu packets from [the prepared route](lf2-next-combat-route-20261204.md).
It saved `combat.wasnap` at **1131**, without sliding, then exited normally.
Base SHA-256: `fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
schema `e3e00e329920801b`, 19 host parts. Exact base and snapshot twin are
retained alongside the checkpoint. Current source identities, Git/diffs,
manifest and all 517 media declarations were pinned; installer/EXE source
pins and the 536-byte reduced index matched. Source/module hashes remained
unchanged through acquisition and the final check. Asset identities beyond
the established source pins do not establish independent provenance.

Exactly one frozen restore loaded batch 1131 and passed the production
loader's schema, container/trailer and restored-part digest checks. I personally
inspected `restore-before.png`, the full 800×600 HUD/tag/contact image. It is
byte-identical to the prepared route's retained `fight-before.png`: P2 tag 2
near (299,490), largely occluded in contact with blue sword-bearing Com near
x300–330; yellow tag 3 is airborne/tumbling to the left near x245. All three
red HUD bars remain nonempty. Geometry matches; no approach was invented.
Zero guest batches were released. Capture and quit both received successful
matching ACKs. This establishes one visible restore, not full continuation
determinism, current combat success or a P2 knockout.

Boot limits: 180-second CLI guard, 1152 batches, independent 210-second total
watchdog. Restore: 60-second active guard, independent 90-second total watchdog.
Each held weighted slot 1 (512 MB, no bigMemory); disk guard was 6.5 GB and
sampled free space stayed above 10.6 GB. Both exited 0 with stdin finished,
both output EOFs, tracked processes absent and slots released. Control used
stdin only. Both logged the existing ole32.dll not-on-disk warning; no ordinal
crash occurred. No retries, source/media changes, builds, downloads, benchmark
or remote boxes. Box ID/state/expiry/stop receipt are all null. Canonical LF2
note and TODOS foreign changes are preserved.
