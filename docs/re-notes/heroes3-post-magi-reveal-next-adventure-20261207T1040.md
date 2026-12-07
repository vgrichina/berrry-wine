# Heroes III: new coastal treasure chest after the Magi reveal

Completed a new adventure interaction: the **Treasure Chest at (16,26)**
paid **1,000 gold**. Orrin ends at (16,25), movement 919, gold 23,500,
Day 3, with no destination or path. The inherited hut visit/reveal and earlier
chest receive no new credit. The separate 500 gold from renewing the turn is
passive income.

Evidence: `scratch/runs/heroes3-post-magi-reveal-next-adventure-20261207T1040/`.
Concrete recovery is `recovery-instructions.txt`, `immutablepins.json`,
`gameplay-milestones.json` and `postflight.json` in that run. Per-game entry:
`scratch/perf-suite/heroes3_demo/post-magi-reveal-next-adventure-20261207T1040.json`.

Original-game read-only inspection and ordinary guest input are Windows 98
emulator compatibility/performance engineering. One worker, no spawning.
No maintained source changed or emulator defect was established. Frozen
LF20320 producers, protected UT, RF0948 rejected finalizer AND all parts,
other rejected actions, foreign WIP and historical failures remain unchanged.
No Wine, Python, worktrees, guest-memory writes, forced calls, stale-endpoint
retries, heavy capture, WARP, profile or benchmark were used.

## Native qualification and actual restore

The sole original directly restored the supplied completed-reveal S7488:
20,337,886 bytes, SHA256
`854f7da1e872f2c872be60811211b1a8aa883a34cf78a9bf7e49b55042a184f0`.
This task newly proves the native restore **before STEP**: all 512 MiB,
including zero pages, all sixteen instances × 4,322 mutable globals, and all
19 canonical host parts equal the saved state. This is actual native restore
proof, distinct from inspecting a container.

The immutable loader reconstructs 179 runtime inputs from Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained clean-20261202
host patch, SHA256
`0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
All 24 media pins and actual native loaded sources authenticate. Absolute
Node 24.18.1 and the exact recovery argv were used, replacing only the
snapshot-load path. The base module is SHA256
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
its snapshot twin is
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
Shared runner WIP was neither executed nor edited.

Before the original, an actual authored native PE independently qualified
all three serialized queries, every admitted mouse coordinate/key, PNG
parsing, save/continue/later save, and a fresh strict fixture restore.
Independent seeded state/grid/resource expectations, actual guest MSG values,
mouse move coordinates, dequeue/dispatch observations and sparse saved-memory
MSG reads pass. All three native PNGs were reviewed. Fixture byte rebuilding
is exact. The inherited native summary says `actualQueries:2`; the separate
reward-query oracle proves the third family.

## Fresh target, turn and chest reward

Fresh restored PNG01 shows Day 2 and gold 22,000. Ordinary hover at (152,344)
under camera (12,16) consumes world (16,26), and PNG02 identifies **Treasure
Chest**. The refreshed grid reports object 101, flags 3 and cost 641. Orrin
has only 196 movement. A normal click plots six nodes, destination first:

`16,26 ← 16,25 ← 17,24 ← 18,24 ← 19,24 ← 20,24`.

Ordinary hourglass (710,373) opens the explicit end-turn confirmation in
PNG03. Enter accepts. AI movement is allowed to finish without further
orders. PNG04's filename describes an intended renewed human Day 3, but the
actual image and query show blue AI side 1, hero 95, still Day 2. PNG05's
filename also describes intent: its actual calendar says **Day 3**, but the
image still shows the green AI transition; the selected state has already
become side 0/Orrin while the hover remains queued and the grid is empty.
These observations are preserved, not reclassified as settled human input.

After another 100 batches, S8656 proves human side 0, Orrin 0 at (21,24),
movement 1,560, camera (12,16), consumed hover (4,10)/world (16,26), empty
input queue and released buttons. The newly populated grid again reports
flags 3/cost 641 and the exact six-node path. Only then is balanced ordinary
M sent. Gold is 22,500 before the chest: the additional 500 is turn income.
The actual Day 3 calendar is established by PNG05, not the legacy raw day
word, which remains zero.

Orrin stops adjacent at (16,25), movement 919. PNG06 shows the new chest
dialog offering 1,000 gold or 500 experience. Ordinary selection at (336,365)
and Enter accepts gold; fresh resources become 23,500. The first useful
quiet save is immediate, retaining action 7 and the old path during the
interaction. After 40 continued batches, fresh state/resources show action
−1, no destination/path and retained reward. Reviewed PNG07 shows the chest
gone, Orrin at the coast, gold 23,500 and Day 3. Later BEST is saved next
batch, then continued another 40 batches with fresh state/resources.

| Earned save | Batch | Bytes | SHA256 |
| --- | ---: | ---: | --- |
| `native-v1/original/earned-new-coastal-chest-gold.wasnap` | 8923 | 21,158,277 | `3d375c6b872584b001eabb314e59ff52550257a57df4adb10978ec0d7814abf1` |
| `native-v1/original/best-completed-new-coastal-chest.wasnap` | 8964 | 21,231,284 | `f698faf12df0ff46748fb52483a061f81233270c78014c8bba4bbe66deb5ae46` |

Prefer BEST. Both containers authenticate all chunks/19 host parts and
23 instances × 4,322 globals. Independent raw saved-memory reads prove gold
23,500, the new chest's word changed from 101 to 3, and the inherited chest
at (20,18) remains absent. **Neither earned save was restored in another
original.** The actual original restore proof is S7488; the native fixture
restore is separate. A future original must newly prove all 23 saved
instances before STEP. Next-object access requires fresh camera/hover/grid;
the final retained grid still reflects the old path computation. No obelisk,
mine access or next route is claimed.

## Closure and performance

One finite 900-second queue admitted weighted slots 1/2 without preemption.
The detached owned controller survived foreground returns. The sole original
used 1,516/2,400 advances, 8/20 choices, seven original PNGs and ten total
PNGs, 56 operator requests and 373 control ACKs. All three scopes quit
normally with inputs up, empty queues, both EOF, six valid finished/fsynced
gzip logs and 67 recorded runtime PIDs absent. Both slots released; minimum
runtime free space on /home was 8,001,429,504 bytes.

CPU and FPS are null. No performance window or quiet-box measurement was
prepared; no Boat box was created. Box ID/state/expiry/create/delete/stop
receipt are all null. The distinct S8055 exact GM1/0408-facts recovery
blocker remains unchanged, with no broad search or substitute.
