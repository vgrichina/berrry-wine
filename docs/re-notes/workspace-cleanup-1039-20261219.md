# Owner workspace cleanup — 2026-12-19

Owner message 1039 asked to clean Boat storage and commit and merge workspace
work. The checkout inventory now contains only `/home/user/wine-assembly` on
`main`. This does **not** mean all remaining edits are ready to commit.

The stale detached Deus Ex 6308 workspace pointed to commit
`8aa5513882abfaa002a6d1f21adcd2c544c05bca`, already an ancestor of main.
Its surviving 13 tracked files matched that commit exactly, with no staged,
modified surviving tracked or unmerged source. After recording exact Git-file
recovery, those duplicate copies and 567 empty directories were retired and
the stale Git worktree metadata was pruned. All 16 unique generated artifacts
and aliases, including named Wasm/facts and compatibility proofs, remain in
place with unchanged hashes. Evidence and the individual source recovery
helper are in `scratch/runs/coordinator-stale-workspace-retire-20261219T1054Z/`.
No live workspace or source history was removed.

A later strict pull was blocked by incoming texture-decoder changes in
`src/09ab-handlers-d3dim-core.wat`, where an old unadopted span experiment
remained. Under the build and three emulator locks, the coordinator retained
the exact old file and patch, pulled main to `0e1e7dde5`, and restored the
experiment with a clean three-way merge. All original patch hunks and context
remain byte-identical apart from line offsets; 29 other modified tracked
payloads stayed unchanged. The experiment was not committed. Recovery and
merge evidence are in
`scratch/runs/coordinator-main-sync-20261219T1138Z/`.

SC3000 worker 9360 had already completed the fetched canonical build under
Node24 and all four locks. The coordinator independently matched all 163
compiler inputs to current Git and compiler facts, checked all 53 successful
build steps, and verified module SHA-256
`5289ad4e15ef4fd8e4ce465dcd9cd86147b975655e3f84c2af58b3d4963f0078`.
A fresh canonical texture-decoder test passed 550 decodes and 450 keyed texels.
No duplicate full build was needed. This validates the incoming code's focused
checks and build, not a local game performance measurement.

Separate [media recovery](unused-media-recovery-9328-20261219.md) retired 2,829
recoverable expanded files and measured 58,617,856 bytes of actual free-space
gain. Both original archives remain. Restore the complete mapped Populous or
Enigma fixture before launching that game again. Other closed proof storage
and its mandatory recovery donors are documented in
[the recovery note](closed-proof-recovery-20261219T1000Z.md).

## Remaining work disposition

The coordinator reviewed current diffs and their authors' release records:

- WinQuake's absent-arena thunk repair is assigned to fresh worker 9336 for
  regression tests, full build and one bounded default-renderer run. The old
  9312 baseline failed as expected, but its candidate was never compiled;
  that old result cannot establish a repaired game.
- Browser coordinate mapping WIP is assigned to fresh worker 9344 to finish
  implementation and test discovery, prove actual authored guest input, run
  the required build and publish its own paths. The old 5604 browser attempt
  timed out before startup and is not live proof.
- The Serious Sam FPU candidate was explicitly left unadopted by worker 8040.
  Earlier native and exactness results do not authorize a current-source
  performance claim or committing the candidate.
- Worker 7992 closed the Spelunky fold attempt as a negative under the owner's
  one-attempt limit. Remaining fold/compiler, observer and replay changes are
  preserved WIP; their fixture and partial game results do not establish the
  missing complete exactness and performance gates. No new fold or custody
  tooling attempt is authorized by this cleanup.
- Guest-thread lifecycle WIP was released with whole-host integration and
  genuine-game gates still open. Resource and ExtTextOut changes include
  separately held scopes and remain untouched.
- Queue-filter tests have historical focused/build results but unresolved
  neighboring expectations; historical notes, TODO additions and other test
  edits still need individual disposition. They are not bulk-staged.
- The small replay CPU-channel comment correction is now adopted. Its author
  had left it uncommitted after a publication conflict. It accurately
  distinguishes separate stdout/stderr channels from engine filesystem
  isolation: GNU time may leave a descriptor inherited by the engine. A fresh
  comparison proves that the entire file differs from main only in this one
  comment; no executable behavior changes. The current Node24 focused suite
  passes 28 reported groups, with all 27 direct subprocess closures observing
  both output streams at EOF. The locked full build passes all 53 steps and
  its unchanged build budget. Evidence is in
  `scratch/runs/coordinator-replay-comment-20261219T1130Z/`.

All unfinished edits remain in the shared tree with their existing recovery
evidence. No blanket add, stash, reset, rebase or force-push was used. This is
an inventory and disposition record, not a claim that the owner request, game
goals or every remaining untracked file has been completed.
