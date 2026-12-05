# BG2 western doorway traversal: saved, checkpoint not written

One ordinary continuation of qualified S10531 opened the western doorway of
the cage room and moved the three-member party into its furnished adjoining
room. The visible doorway changed from closed to open, the room became visible,
and the party crossed its threshold. This is useful area traversal toward the
Jaheira rescue search, not a claim that the key was acquired or Jaheira freed.
No recruitment or journal proof was repeated. All movement and door interaction
used the original game's ordinary keyboard and mouse controls for Windows 98
emulator compatibility engineering; no cheats or private guest patches were used.

Evidence: `scratch/runs/bg2-rescue-quest-action-20261205T0042/`.
Reviewed scenes are `start.png`, `door-hover-top.png`, `door-open-result.png`,
`equipment-room-traversal.png`, and `progress-quicksaved.png`. The initial
S10531 render is byte-identical to the predecessor's `progress-quicksaved.png`
(SHA256 `98f24de8b4f6dc763f42ab4d9ea521c3342f6b9020f090f798070c5961973c93`).
Westward clicks initially hit walls; these did not advance the party. The useful
route instead followed the lower walkway, crossed to the western door, hovered
its actual interaction region, clicked it at 213,177, and entered the room.
The exact command/reply sequence is retained in `commands.ndjson`.

Q produced the visible **Quick-save successful** message. Read-only VFS
extraction preserved all seven original save files under
`guest-save/000000001-quick-save/`, with byte counts and hashes. GAMEV2.0 reports
game time 256, party count 3, and AR0602 positions 3176,2826; 3240,2826; and
3208,2862. The predecessor's save had time 127 and positions near 3736,2586.
No guest save file was modified. These files are a recovery source, but this
task did not reload them through the guest menu.

## Incomplete new snapshot verification

The worker made a controller sequencing mistake: at batch 21451 it requested
`snapshot-save`, received **queued**, then extracted the guest save and quit
without stepping to the next quiet loop top. No `progress.wasnap` was written.
The original CLI exited 3; its controller/native wrapper exited 1, with both
stdio EOFs and `leaked:false`. No stale endpoint was contacted. No fresh runtime
was launched after this failure, respecting the one bounded ordinary-run limit.
Consequently there is **no new normal snapshot restore proof** and no qualified
successor replacing S10531. The requested task is only partially satisfied.
The authentic new save and visible traversal must not be presented as complete
checkpoint qualification.

## Pins, admission, and recovery

The coordinator's 0045 launch activated a fresh 100 MB reservation replacing
LF2 inside the 2700 MB whole-fleet budget above the 6 GB floor. Native supervision
made one finite 120-second slot admission, then held one weighted global slot
for the exactly 512 MiB guest. No obsolete ordinary-budget lock was used.
The native sampled free-space minimum was 8,804,446,208 bytes, with no disk guard
trigger; samples do not establish free space between observations. New local
evidence is below 20 MB against the 100 MB hard ceiling.

All 12 retained BG2 snapshot containers were verified offline using the
predecessor's exact Node v24.18.1. The default Node lacks zstd support, so an
initial decoder attempt could not read compressed snapshots; the exact-Node
check corrected that preparation error. S10531 has VFS version 2, schema
`e3e00e329920801b`, six instances, and the same module layout as the current
host. An initial conversational suggestion of a VFS mismatch was incorrect.
All 645 media hashes matched. Of 845 predecessor inputs, only `format.js`
(the predecessor's already-recorded streaming writer) and `process-tree.js`
(child-restore staging cleanup) differed from its initial inventory.

The pinned module remains `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The qualified 10-second capsule, its exact inputs, S10531 and predecessor saves
were retained without replacement or archiving. `inventory.json` records pins;
`postflight.json` records the final comparisons. Recovery uses the predecessor's
documented exact inputs and S10531, or the new seven-file authentic save through
an explicitly authorized ordinary Load Game route. Never treat the nonexistent
new snapshot as a recovery path.

No emulator code changed, no build was needed, and no WARP, new benchmark, CPU
claim, worker, or Boat box was created. Box ID/state/expiry/stop receipt are all
null. Native scope, slot and monitor closed; `result.json` is written last.
