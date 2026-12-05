# Homeworld: fresh hw1022 load and one Move response

Evidence: `scratch/runs/homeworld-progress-20261205T1102/`.

The fresh original Load Game UI loaded authentic **hw1022**, 756044 bytes,
SHA-256 `529d6abc7e1943b73f871f4fc32464cdab72ef3f5681b9b5ef924bf026fcd3ae`.
I personally viewed its selected row, returned scene, **7 x SCOUT** label and
the blue selection dot beside **Aggressive** in the actual Tactics submenu.
This establishes a cross-process ordinary save load and retained fleet/tactics
state; whole-world memory equivalence is untested.

One new ordinary Move order produced a viewed fleet response beyond the
inherited1022 target destruction. After inspecting the original Game Options
panel (which again contained no objectives list), I returned to the seven
Scouts, opened M and placed a destination at (450,350), displayed as4100 m.
The sole destination down/up committed at batches4940/4950. At5070 the
Scouts visibly turned and several had short trails; at5270 and6070 they had
settled into changed orientations with small screen-position differences.
For example, the upper-right health bar moved from approximately y100 to93,
and the bottom bar from y440 to436. No camera input followed the before
image at4900. This supports a bounded maneuver response, **not substantial
travel, destination arrival, a regroup completed or objective completion**.
The selected fleet label remained seven Scouts. No second order was issued.

This is Windows98 emulator compatibility and gameplay investigation; all
input stayed inside the guest. No guest patch, cheat, memory probe, Wine
reference, new save, WASNAP/WARP, CPU benchmark, box, peer or worker was used.

## Controller correction and recovery

Before the sole guest scope, the own controller was corrected to create
`ordinary/acks/` before starting its session and to latch request/publication
failure through the guest-close callback. Local synthetic-child checks
published and read a matching ACK through the actual maintained session/file
channel. A missing-directory publication failure followed by child exit0
retained controller status1; an independent subprocess also exited1 after
the same failure/zero-close lifecycle. Both checks passed before supervision.
Own helpers and tests are retained in `owned-new-files.patch`; shared code was
untouched. No production code change or full build was required.

Read AGENTS.md, CLAUDE.md, workflow, CLI, app and performance docs,1022/1042
notes and1042 result/controller/recovery patches. The requested1012 Markdown
note does not exist (its result records guard-stopped publication); its
retained result and recovery evidence were read instead.

Reconstructed115 unique historical guest sources in memory from0404 Git
`d818b06721b20534dc93eff0cbe04440709edc0a` plus its retained source.patch and
runtime-new-files.patch, before supervision and again after queue before
dependent requires. Seven maintained native/control helpers were independently
reconstructed from recorded current Git plus `pre-supervision-native.patch`
and `post-queue-native.patch` at those boundaries. Actual114 loaded historical
sources matched. All54 physical postflight pins (38 inherited inputs, save,
seven helpers and eight own scripts) matched. Recovery uses Git and retained
patches, with no source-tree copy. Exact args are in ordinary/runtime.json.

Original `/usr/bin/node` v20.20.2 and actual compiled module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
were verified. Original mounts and512MiB were preserved; only snapshot
arguments were removed and authentic hw1022 mounted at its original pathname.
Maintained emu-slot-runner used ANY-slot finite900-second admission and a
1200-second scope, one weighted slot(1). All133 commands received successful
published ACKs, including explicit quit. Guest/controller and both native
scopes exited0, EOF true, failure null, leaked:false. Owned processes and
watcher stopped and the slot was released. No retry or stale endpoint contact.

## Evidence limits and performance

The dynamic guard reread the live1022 reservation before dependent work,
writes, controls and publication:65MB initially, later30MB, above the6GB
floor. Own cap10MB includes2MB reserved final closure. No refusal occurred
through the checks recorded here. Native sampled minimum was6050746368
bytes; samples do not prove continuous unsampled headroom. Qualified capsules,
ALL OPEN exact inputs, SQLite and rejected actions were preserved.

Exact existing recipes and hashes are in perf-links.json and
`scratch/perf-suite/homeworld_demo/progress-20261205T1102.json`: root recipe,
ordinary-20261202, mission-progress-20261204, fleet-order-20261205 and
fleet-action-20261205T001430. All six recipe/capture references matched.
Existing capture status remains reviewed/gameplay with snapshotRestored,
replayVerified and hermetic true. No new CPU evidence or ranking claim.
Focused source/pin/ACK/syntax/lifecycle/resource checks passed. The global
evidence checker exceeded its bounded output allowance; that check is incomplete.
Box ID/state/expiry/stopReceipt are all null. Only this note is published;
result.json is written last after publication and release, then STOP.
