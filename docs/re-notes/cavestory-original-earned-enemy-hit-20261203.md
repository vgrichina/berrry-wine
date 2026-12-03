# Cave Story: earned gun and actual enemy hit, 2026-12-03

**One fresh original run earned the starting gun, left the gunsmith room and
hit an enemy: observed enemy health changed from 2 to 1 with bullet damage 1.**
The final consequence capture was personally inspected. Defeat and removal are
unknown. This is Windows 98 emulator game compatibility work using ordinary
guest controls and bounded original-binary observations.

Evidence: `scratch/runs/20261203-cavestory-original-earned-enemy-hit/`.
Only this note changes in Git; no shared runtime/source edits were made.

Preparation followed CLAUDE, CLI/build/tracing/workflow/snapshot guidance,
[the successful route](cavestory-slope-to-gunsmith-20261202.md),
[the interrupted capture](cavestory-earned-gun-perf-capture-20261202.md) and
[the static hit contract and observer plan](cavestory-original-shot-hit-contract-static-20261203.md).
The reviewed schedule retained the complete successful 151-command approach
and actual subsequent dialogue controls, with balanced keys through batch 7093.
No shortcut over the known spike route was attempted.

## Current build and ordinary route

The ordinary full `bash tools/build.sh` passed under `/tmp/wine-build.lock`;
its wall-budget warning was nonfatal. Maintained provenance verified 152 inputs.
Admission HEAD: `b152c18f7f9115db0e9599e3893870891c522927`.
The pinned tested module is 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The build lock was released before gameplay. A small copy of that just-built
module prevents later builds replacing the admitted file. No historical module
or snapshot was loaded; checkpoint restore prerequisites were not qualified.

All 435 installed media identities matched the retained original inventory
before and after. The in-place `Doukutsu.exe` SHA-256 is
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
Actual CLI-mounted standard inputs were inventoried and verified, including
the absent/unselected optional localOnly `stdole32`; no dependency-closure claim.
Node 24.18.1/libuv 1.52.1 passed the maintained Linux clock-domain qualification.
Relevant binary diff, new-source patch, source hashes and compressed build facts
provide the recovery recipe with the admission Git commit and pinned media.
Postflight source drift was limited to unrelated `tools/bench-box.js` and
`test/test-uop-six-arm-producer.cjs`; game runtime/media/standard pins matched.
These are pre/post identities, not actual-read instrumentation or a source lease.

One default-memory slot (slot 2, weight 1), cooperative execution, 800×600
viewport, 100,000-block batches, explicit 20 ms batch clock, seed 42 and
`WA_SKIP_EXE_COMPAT_PATCHES=1` were used. The CLI was frozen/stdin-controlled,
bounded to 900 seconds; native gameplay/cleanup deadlines were 960/980 seconds.
The controller imposed finite ACK deadlines and a 14,000-batch input bound.

Personally inspected `earned-gun-7093.png` shows the level-1 weapon HUD and
projectile. Left 50/settle 5, Down 8/settle 120 exited normally at 7276
(`room-exit-7276.png`). Short inspected movements returned through the cave.
At 7598, `below-bat-7598.png` shows the player below a bat and a nearby hopping
enemy. The seven planned probes were armed there, immediately before the first
bounded X pulse. The EXE loaded at `0x400000`, original base `0x400000`: actual
delta **0** was applied to every absolute code and data address.

## Actual hit evidence

The first rightward shot and second upward shot supply positive creation/update
observations only. After one alignment adjustment, ordinary Right+Z 10,
release Right, Up+X 8, then release X/Up/Z reached **7647**. The personally viewed
`final-hit-consequence-7647.png` shows the nearby enemy's orange impact/damage
effect. The hit target is NPC 185, not an asserted bat species.

| Ordered observation | Before subtraction | Surviving continuation |
| --- | --- | --- |
| Sequence / original site | 21 / `0x47204a` | 22 / `0x472146` |
| Frame EBP | `0x074ffc40` | `0x074ffc40` |
| NPC index / address | 185 / `0x004ade6c` | same |
| Bullet index / address | 0 / `0x00499c98` | same |
| Enemy condition / flags | `0x80` / `0x9021` | same |
| Enemy health | **2** | **1** |
| Bullet ID / active / damage / penetration | 4 / `0x80` / **1** / 1 | same |

All other copied fields, including enemy/bullet coordinates, match across those
consecutive tuples. A separate parked post-hit sample corroborates active NPC
185 with health 1. Three observed creation entries and 17 bullet-update entries
agree with level 1, ID 4, limit 8 and damage 1. Ordered generation 1 retained
**22 records of 128, suppressed 0**, with no unreadable hit fields.

The original static subtraction contract plus these matching pre/post tuples
establishes one enemy hit. They do not provide an immutable invocation token,
slot generation/lifetime identity, an interior-store probe, an atomic simulation
snapshot or Worker coverage. No lethal/removal tuple was retained; this does
not establish absent execution. Defeat, removal and later progression remain
unknown. No further gameplay was attempted after the established hit.

## Closure and limits

All **373** commands have matching ACKs. All six keys were released, one cleanup
batch reached 7648, quit returned `quitting: true`, and stdin EOF was sent.
Actual CLI PID 2932981 closed with **exit 0, null signal and both output EOFs**.
The outer terminal subsequently reported **143, cause unknown**. The gameplay
native-supervisor, outer-scope and watcher terminal receipts are absent; native
`noLeaks` is therefore **unknown**, not silently reported as a successful receipt.
Independent `/proc` PID, command-line and open-file checks found no remaining
owned processes; the owned slot was independently acquired/released afterward.
No closed endpoint was contacted. The wrapper signal is not a game failure.

The 30 MB evidence forecast had more than 6 GB free plus 300 MB headroom.
Build/game scopes installed 100 ms disk guards at 6.1 GB. The build's retained
sampled minimum was 7,685,509,120 bytes, without trigger/failure. Gameplay's
sampled minimum is unavailable with its missing supervisor receipt; subsequent
observations remained above 6 GB. Only four selected PNG crops remain, with
original/crop identities in the ledger. No frame series, media/tree copies,
WARP/capsule, guest-state edits, forced calls, downloads, browser, benchmark,
timings, workers, rejected-action retries or deployment occurred.

Eight maintained ordered-probe checks, source-only production input checks,
control-session/deadline checks and run-specific ACK/key/hit/closure assertions
passed. The evidence checker has unrelated historical errors; no global pass is
claimed. Artifact readbacks and strict immediate own-path commit/pull/push
precede `result.json`, written last. No FPS or release-promotion claim.
No box was created: ID/state/expiry/create/delete/stop receipt are all null.
Ownership is released after sealing; this single-task worker stops.
