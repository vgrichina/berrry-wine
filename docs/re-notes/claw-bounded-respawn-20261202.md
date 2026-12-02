# Captain Claw: ordinary checkpoint respawn, 2026-12-02

Run `scratch/runs/20261202-claw-bounded-respawn/` establishes one ordinary
life loss, return to the raised checkpoint, and brief controllable continuation.
This tests original La Roca gameplay inside the Windows 98 WebAssembly emulator.

The single scope held `wine-build.lock` through a fresh full build and gameplay,
plus emulator slot 1, for 149.527 seconds. Build-workspace worker `083a5907a`
released its publication change first; perf-compare-fixture-repair acknowledged
and deferred its build. All build gates passed. Maintained
`verifyBuildProvenance` accepted 152 current inputs and the final module.
Historical compiler/input facts and loaded host sources also matched. Fresh
module SHA-256 remained
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The immutable retained module, facts and authentic S were referenced in place.
S SHA-256 remains
`643c36b5300190ed0018f3bb9ce5df9eb8673152103de971144621134d19ee27`.
Container integrity and execution fingerprint passed; runtime restored batch
2010, two instances and 19 host parts without a compatibility exception.

Personally inspected selected frames show:

- `before.png`, batch **2030**: queued Right 2012–2020 has finished. Living
  Claw stands beside the raised skull flag and barrel, **HP 65, two lives**.
- `respawn.png`, batch **2483**: living Claw has returned beside that same
  raised flag/barrel, **HP 100, one life**. Ordinary Right and Space crossed
  two ledges and dropped into the lower corridor. A personally observed
  intermediate frame at 2363 showed an explosion beside Claw; after 120
  input-free batches he was back at the checkpoint. Life consumption,
  restored health and return location establish respawn, beyond movement.
- `continuation.png`, batch **2493**: Left held for six batches, released,
  then four further batches moved Claw left and down to the lower floor.
  **HP 100 and one life** remain; the raised checkpoint is visible above/right.

The death animation itself was not retained: the adaptive inspection PNG was
reused, then renamed to `respawn.png`. The exact fatal damage source and exact
death batch within 2363–2483 are unproven. All 46 control requests were
acknowledged, with balanced ordinary key edges. Three final PNGs are 256×192
nearest-neighbor reductions performed before writing, from original 640×480
CLI captures; receipt byte counts describe the originals. No guest memory edit,
forced-death command, cheat, invulnerability or input workaround was used.

Both native supervisors report exit 0 and `leaked:false`; the CLI close receipt
is exit 0. No closed endpoint was contacted. The enclosing tool session later
reported status 143 despite the completed launcher recording status 0; that
transport discrepancy does not replace the retained native/CLI close receipts.
All tracked processes are absent, scope/slot release is recorded and the board
watcher was stopped. Admission was 1,534,709,760 bytes free against 1,517,400,000
required (guard 1,505,000,000 + workspace 12 MB + evidence 400 KB). Build/game
sampled minima were 1,533,841,408 / 1,528,893,440 bytes, with no disk trigger.
These are sampled observations, not a guarantee between samples.

Evidence is below 400 KB; exact Git identity, compressed relevant binary diff,
prior untracked-source recovery reference, commands, selected images and checks
remain in the ignored run folder. Original media, immutable snapshot/module/
facts and all prior Captain Claw perf files are unchanged. No new WARP,
snapshot, CPU measurement, perf entry, Boat box, download, worker or deployment.
Box ID/state/expiry/create/delete/stop receipt are all null.
