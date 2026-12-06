# GTA2 occupied WELLARD: bounded traffic clearance attempt — 2026-12-06

One exact normal S2586 restore produced further ordinary vehicle translation
and steering, but did not establish sustained open-road travel. Traffic contact
remained visible. No maintained emulator change was justified.

This is guest Windows input/rendering compatibility engineering. Numeric keys
affect only the emulated game. No workers or forced guest writes were used.
Evidence: `scratch/runs/gta2-occupied-car-open-road-driving-20261206T034138/`.

## Restore and transport

Used the predecessor's complete `post-driving-recovery.json` argv unchanged:
Node `/home/user/.nvm/versions/node/v24.18.1/bin/node`, batch-size 10000,
branch clock, DirectDraw slot 7, frozen stdin/snapshot control, max-batches
3001, max-seconds 900. Source snapshot SHA-256:
`8bece808e5b7c86e61317b481bba0dc95b66438138a327c24a97d3cd4242cdb5`.
Module SHA-256:
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Strict restore checked all 536870912 memory bytes and all 4411 saved globals
in both instances; normal restore verified all 19 host part digests.

Before transport, 387 source pins included runtime/MIDI dependencies,
`tools/build-compile-wat.js`, `tools/watx-facts.js` and compiler closure.
Build provenance checked 153 inputs. The 99 input pins cover registered
game files, standard mounts and the harmless fixture, not full installer
acceptance. All 136 fixture and 147 original actual source loads matched
pins, with unchanged hashes after execution. Git identity, binary diff and
untracked relevant-source patch retain recovery evidence without source copies.

The fresh harmless fixture executed numeric keys 13/32/37/38/39/40,
ordinary and DirectInput forms, held/released async checks, balanced mouse,
nonce/memory queries, read-only snapshot, PNG, save DONE and ordinary Quit.
Its proof file gated original launch in JavaScript; no shell continuation
launched the original after a failed fixture. Runtime/controller/supervisor
Node children used explicit Node24 with executable SHA and native zstd checks.

Qualification gaps remain: the original's released-key-list query was not
executed verbatim in the fixture; original held async states were not queried
(only fixture held states and original released states were observed).
Syntax-only preflight Node children used explicit Node24 but did not each
execute the SHA/zstd guard. These are not retroactively qualified by success.

One global weighted slot and runtime readiness preceded first transport.
Admission remained separate from the unchanged 55-second reply timer.
Every immutable command had at most five TOTAL advances. Fixture/original
had 160/222 matching raw replies, no UNKNOWN or resend. There was one original.

## Fresh frames and bounded movement

The S2586 frame shows the occupied brown WELLARD angled southeast beside the
STOP road marking, green car and purple van ahead, median curb north and
gantry east. Static STOP lettering, curb and gantry anchor world displacement;
NPC positions are not assumed fixed.

- Reverse35, released10 → S2631: no clear occupied-car movement against
  STOP/curb; black NPC moved independently.
- Reverse65, released10 → S2706: still essentially fixed against landmarks.
  This does not establish a working reverse model or diagnose its cause.
- Forward+Left60, released10 → S2776: a few pixels of translation and small
  heading change; traffic still adjacent.
- Forward+Left90, released10 → S2876: nearly east-facing, approximately
  40 pixels east and 10–15 south relative to the STOP/median. Camera follows
  the player car: the static map shifts left/up while the car stays central.
- Forward95, released10 → S2981: approximately 30 further pixels east
  relative to STOP/gantry. Sparks at the purple van show continuing contact;
  the van also moves, so its displacement is excluded as driving evidence.

All six named gameplay PNGs were inspected. Approximate pixel measurements
are visual comparisons, not guest-coordinate telemetry. Steering and bounded
player-car displacement are established; collision-free or sustained free
travel is not. The unchanged cap and remaining traffic are the bounded blocker.
The cap was not raised, so no altered-cap fixture compatibility is claimed.

## Checkpoint and closure

With keys released, `traffic-aligned.wasnap` completed normally at **S2982**,
before Quit, with no refusal. SHA-256:
`cdffafdbde8b56d85fd900838e32e34961330bcdfa14f10081caff8e16348fb2`.
`traffic-aligned-recovery.json` gives exact complete argv, source/input pins,
module identity, fingerprint and verified chunk hashes/trailer. Offline decode
confirmed two instances and 19 parts. No second restore was attempted. This
checkpoint preserves east alignment and local progress but only 19 advances
remain under its unchanged cap; any future cap increase needs qualification
before that task's original restore.

Original scope lasted about 101 seconds, used 396 advances and five gameplay
choices plus one save. Both scopes quit ordinarily with code 0 and both EOFs.
All seven owned runtime/supervisor/controller/watcher PIDs were absent, and
the slot holder exited. Minimum sampled /home free: 2850955264 bytes.
No WARP, full dumps, boxes, module/media copies or maintained code edits.
Box ID/state/expiry/stop receipt are null.

Prior initial signal sender attribution remains **UNKNOWN**; this clean
scope does not change it. Evidence `result.json` is written last after
publication, cleanup and release. Only this unique note is committed.
