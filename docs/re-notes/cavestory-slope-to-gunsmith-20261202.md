# Cave Story: earned doorway, chest and first gun, 2026-12-02

**The fresh original run entered the gunsmith room, examined its chest,
displayed the gun acquisition panel, returned from the ensuing cutscene with
a level-1 weapon HUD, and fired a visible projectile.** The starting gun is
consistent with Polar Star. Its Japanese name cannot be read from this run's
garbled dialogue. No enemy damage, weapon upgrade or Japanese text repair is
claimed. No emulator defect or source change was established.

Task T-c2; evidence: `scratch/runs/20261202-cavestory-slope-to-gunsmith/`.
This is Windows 98 emulator compatibility engineering using original Cave
Story and ordinary guest keyboard controls, not capture of real user input.

## Preparation and admission

Read CLAUDE, Dashboard requests, agent workflow, CLI, build and the Cave Story
preparation/current-execution/active-window/clean-record/weapon-route notes,
including `cavestory-gunsmith-finite-queue-20261202.md` and its earned-route
references. The named `cavestory-demo.md` is absent locally; the registered
game's existing Cave Story notes supplied the game context. Personally viewed
the prior selected 4515 and 4811 captures in their original run. Decoded the
installed Shift-JIS `Manual/KeyControl.html` with JavaScript: arrows move,
Down examines on the ground, Z jumps, X fires, and X/Z advance dialogue.

A finite controller and exact 151-command earned route were prepared before
launch. The route includes the earlier approaches and damage; the failed
early-spike shortcut was not repeated. The controller and request adapter
check actual child state and native terminal receipts before every control
request. Child exit permanently closes control authority. No retired endpoint
was contacted and no original game was restarted.

One native-supervised `flock -w 2400 -E 74 /tmp/wine-build.lock` request retained
its queue place until acquisition at 21:18:20 UTC. The sole admission observed
1,547,079,680 bytes free against 1,509,076,880 required: the actual
1,500,000,000-byte floor, measured replacement workspace 8,826,880 and retained
evidence allowance 250,000. Output allocations were rounded to blocks with
directory allowance. There was no retry or reduced admission requirement.

The full `bash tools/build.sh` passed under that same stable lock, held through
game closure and postflight. Maintained `tools/watx-facts.js` verified all 152
compiler inputs and current module provenance before and after the game.
Normal module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
2,624,624 bytes. All 435 installed original-file pins matched before and after;
EXE SHA-256 is
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
Runtime pins and canonical perf files remained unchanged. This is pre/post
provenance, not actual-read instrumentation.

## Personally viewed original consequences

There was one original boot, one default-memory emulator slot (slot 1, weight
1), cooperative execution, 800×600 viewport, 100,000-block batches, explicit
20 ms batch clock, seed 42, frozen stdin control, CLI guard 600 seconds and
native deadline 660 seconds. Automatic EXE compatibility patches were disabled
with `WA_SKIP_EXE_COMPAT_PATCHES=1`. No snapshot or historical module was used.

Balanced opening Z pulses and all 151 earned controls reproduced slope 4811
exactly, with health 1. Right 30, then Right+Z 45, release both and settle 10
reached the doorway platform at 4896. Left 8/release/settle 6 followed by
Down 5/release/settle 100 did not visibly enter. Left 12/release/settle 10
aligned the character at the doorway at 5037. Down 8/release/settle 120
entered the room at **5165**.

The new room visibly contains the left entry door, an NPC/table and a red
chest on the right. Right 75/release/settle 8, then Down 8/release/settle 100
opened chest dialogue at 5356. Two balanced Z pulses with 60-batch gaps showed
the gun acquisition panel at **5486**. An early attempted movement/fire check
still showed that panel, so it supplies no firing evidence. Further ordinary
X/Z dialogue advancement entered the computer-room cutscene at 5856.
Balanced Z pulses returned to the chest room by **7056**, now with the gun
icon and level-1 HUD. Left 25/release/settle 8, X 4/release produced the
personally viewed bright projectile left of the player at **7093**.

| Retained exact-pixel crop | Observation |
| --- | --- |
| `room-entry.png` | Batch 5165: new room, NPC/table and chest. |
| `chest-dialogue.png` | Batch 5486: gun icon acquisition panel; garbled text. |
| `polar-star-shot.png` | Batch 7093: weapon HUD, player holding gun and visible projectile. |

All 12 navigation images were personally viewed. Only these three small crops
remain, personally viewed again after cropping, with no rescaling or color
reduction. `capture-ledger.json` records original identities, crop rectangles
and exact RGBA readback hashes. The 250 KB allowance is a retained-evidence
bound; transient full navigation PNGs exceeded it before selection.

## Closure, recovery and limits

All 297 requests have matching ACKs. Additional gameplay after 4811 stayed
within the prepared 2,500-batch bound. Cleanup released all six action/movement
keys, stepped to 7094, received explicit `quitting: true`, ended stdin and
observed child close with exit 0, null signal and both stdout/stderr EOF.
Build, game and queue native receipts exit 0 with no leaks; all 66 tracked
PIDs were independently absent or non-running. Build lock and slot released.
Unlike the prior externally terminated run, this scope achieved normal closure.
The prior SIGTERM sender remains unknown; it supplies no emulator-defect claim.

The sampled 100 ms disk guards never triggered or failed. Sampled minima were
1,546,022,912 bytes during build and 1,539,674,112 during game, both above the
correct floor. These are sampled observations, not a continuous guarantee.
Focused checks pass for exact route, ACKs/key balance, closure, source/module/
media/perf preservation, image/log readbacks and own evidence schema/containment.
Source-only production input-hook and control-session tests pass. Repository
evidence checking reports 97 foreign containment errors and 61 missing foreign
references; its compressed report is retained separately from own-run checks.

Recovery uses admission HEAD in `identity-before.json`, `relevant.diff.gz`,
`runtime-new.patch.gz`, `runtime-pins.json.gz`, retained launch/input transcripts
and original media at its existing pinned paths. Rebuild and require the
recorded module SHA. No module, compiler-facts, media or source-tree copy was
made. Canonical performance evidence was preserved; no performance measurement,
snapshot/WARP creation, download, guest-state edit, speculative patch, worker,
Boat box, public deployment or automatic-review rejection occurred.

Only this note is committed with explicit paths and immediate strict pull/push.
Artifact readbacks and publication precede `result.json`, written last under
250,000 retained bytes. Box ID/state/expiry/create/delete/stop receipt are all
null. Ownership is released and this single-task worker stops.
