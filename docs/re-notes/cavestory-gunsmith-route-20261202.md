# Cave Story gunsmith route attempt, 2026-12-02

**The first weapon remains unproved.** One fresh original-game run crossed both
floor-spike obstacles without dying and reached the lower water pillar alive.
A jump from dry shore nearly reached its top, but fell short. The disk guard
then permanently closed the scope during shore realignment. No gunsmith room,
weapon pickup, firing or player-caused enemy/object consequence was observed.
This establishes a route limitation, not an emulator defect; no source fix is
justified. Evidence: `scratch/runs/20261202-cavestory-gunsmith-route/`.

This is Windows 98 emulator compatibility engineering. Ordinary emulated
arrows and Z control the original Japanese game; they do not collect host-user
input. There was no guest patch, cheat, forced scene, imported save, historical
module execution, fetch/copy of media, snapshot, WARP, browser, profile allocation,
benchmark, timing claim or box. No workers were launched.

## Review before execution

Read `cavestory-first-weapon-20261202.md`, the clean-record, current-execution,
active-window and preparation notes before running. Decoded the installed
Shift-JIS manual with JavaScript: arrows move, Down examines, Z jumps and X
fires. The manual contains no First Cave route map. Personally inspected the
prior water-approach, pillar-jump-close, below-ceiling-safe and second-spike-clear
PNGs before launch. The initial hypothesis that a lower-left door might avoid
the water was not established: the observed descending passage bends right
and returns to that water. No binary disassembly or reference Wine run was used.

The improvement over the prior six-death attempt was to reuse its successful
spike crossings, brake on land, inspect each bend, and line up a full jump from
dry shore rather than repeatedly jumping from the water floor. No death/retry
was observed in this run. Bat damage reduced health from 3 to 1.

## Original inputs and fresh build

All 435 installed manifest files match the prior per-file SHA-256 pins, before
and after execution. `Doukutsu.exe` is 1,478,656 bytes, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
The allowed DirectX source is exactly
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
the retired GetCaps source was never recreated or executed.

Admission source basis is shared `main` at
`c9f1fb5a80a173f7ca291e5c3efeac8122c27a2e`, plus `source.patch` and
`runtime-new.patch`. Foreign changes were preserved. The full locked build
passed before gameplay:

```sh
flock /tmp/wine-build.lock bash tools/build.sh
```

The driver retained its output under the same lock as `current.wasm`,
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 152 compiler input hashes and all preflight source pins matched before the
first ordinary stepping request. Complete compiler facts are losslessly retained
as `watx-facts.json.gz`, with uncompressed hash/recovery instructions.
`lib/snapshot/format.js` changed concurrently later; postflight names that drift.
This task did not use snapshots or claim the clean-record task's stronger
fail-closed actual-read qualification.

The runner used the original registered `cave_story` app, explicit batch clock
20 ms, 100,000-block budget, seed 42, cooperative threads, 800×600 viewport,
frozen stdin control, `--max-seconds=890`, and `--max-batches=30000`.
`command.json` and `initial-input.txt` retain exact launch arguments and balanced
opening Z pulses. `commands.jsonl`, `replies.jsonl` and `guest.log` retain the
ordinary route. No memory writes, guest patches or unsupported diagnostics were
requested.

## Personally inspected route checkpoints

Every generated PNG was personally inspected. Thirteen selected named captures
remain; the capture ledger records hashes and removal of intermediate images.

| Capture | Batch | Observation |
| --- | ---: | --- |
| `start.png` | 2700 | Starting platform, health 3. |
| `first-cave.png` | 2967 | Original door transition into First Cave. |
| `below-ceiling.png` | 3246 | Below hanging spikes, health 3. |
| `lower-left.png` | 3346 | Second floor spike cleared, health 3. |
| `lower-turn.png` | 3543 | Lower route bending right, health 2. |
| `shore-edge.png` | 3763 | Dry approach to water, health 2. |
| `water-jump.png` | 3808 | Airborne with visible bat-damage response. |
| `pillar-rise.png` | 3854 | Water-floor jump cannot clear pillar; health 1. |
| `dry-shore.png` | 4004 | Returned to dry shore alive, health 1. |
| `dry-launch.png` | 4039 | Full-height jump from shore. |
| `pillar-top.png` | 4068 | Feet near pillar top, still left of landing. |
| `pillar-edge.png` | 4077 | Fell against pillar into water. |
| `shore-realign.png` | 4168 | Returning toward shore alive, health 1. |

The start-room door route and both spike crossings reuse the prior successful
inputs. At 3246, Left+Z for 40 followed by release, settling and a short Right
brake reaches 3346 alive. Short Left pulses then descend through the lower bend;
Right pulses follow the passage to the shore. The initial shore jump at 3773
starts too early, and the water-floor jump at 3829 rises insufficiently.

The more useful dry-shore alignment is 4004: Right for 5, then Right+Z for 30
reaches 4039; another 28 held batches and one released batch reaches 4068.
The character's feet are approximately level with the pillar top, but the body
is still about 20 display pixels left of it. Eight more Right batches reach
4077 below the top. A slightly later dry launch is a hypothesis for future
ordinary play, not a proven route. The last acknowledged step is 4206 during
shore realignment; its requested PNG was never sent because the guard refused
the request. Weapon pickup/firing remains wholly unproved.

## Resource closure and evidence limits

The first task disk sample was 1,604,268,032 bytes, meeting the requested initial
1.60 GB threshold. Shared usage reduced it to 1,588,707,328 at pin collection and
1,587,396,608 at driver start. Subsequent build/game admission used the runtime
1.56 GB guard; there was no renewed 1.60 GB check at launch. Slot admission tried
any free one of the three nonblocking flocks, with a five-minute bound and no
queue yielding. Slot 1 was acquired immediately, weight 1. The game ran from
17:35:19 to 17:40:02 UTC, within the fifteen-minute cap.

Both the driver and request adapter check terminal state and disk before every
ordinary request; the driver also samples disk each second. Subprocess close
promises were attached at spawn. At 17:40:02, a pre-screenshot check saw
1,559,764,992 bytes and permanently closed the scope. It sent SIGTERM to its
owned child; the game closed with SIGTERM. Guard monitoring remained active
through that close, with a durable final receipt at 17:40:02.695, minimum
1,557,843,968 and final 1,557,839,872 bytes, above the 1.5 GB hard floor.
The attempted terminal sample also raised the disk guard, so `disk-terminal.json`
was not written; `guard-close.json` is the final monitor receipt. No further
ordinary request, stale endpoint contact or restart occurred.

All 166 issued commands were acknowledged. All gameplay key edges balance in
the delivered transcript; no final physical-input diagnostic was requested and
no normal quit is claimed. Native supervision reports exit 1, no leaks; all 54
tracked native PIDs and the supervisor are absent. The outer tool launcher
returned 143 without its promised close-receipt file; the sender/cause is unknown.
The independently retained native and guard receipts establish game closure.

Only selected images, exact inputs/logs, source diffs/pins, compiler facts and
one fresh module are retained. The final evidence is checked against the 6 MB
limit excluding that module. Git is the source archive; no source/media tree
copy exists. A nested app-named preparation under
`scratch/perf-suite/cave_story/gunsmith-route-20261202/cave_story/` passes only
with preparations allowed and is refused as a measurement. It explicitly lacks
a new recording and quiet timing. The canonical recipe remains byte-identical
at SHA-256 `0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d`;
no earlier timing is inherited as current.

The preparation path initially lacked the required app-name leaf; that static
validation failure was corrected without starting a guest. Focused run-local
artifact, media, PNG, input-balance and closure checks accompany the locked build.
This documentation is the only tracked change. `result.json` is published last
after own-path commit, strict pull/push and evidence validation. Box ID, state,
expiry, creation/deletion and stop receipt are all null. No automatic-review
rejection or public deployment occurred. Ownership is released and work stops.
