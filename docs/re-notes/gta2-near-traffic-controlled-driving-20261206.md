# GTA2 ordinary WELLARD entry and controlled steering — 2026-12-06

One exact normal S1684 restore established ordinary vehicle entry, forward
movement and a clockwise heading change under Forward+Right. A vehicle save
completed immediately after entry, and a second save retained the driving
result. No emulator defect or maintained-code change was needed.

This is Windows 98 emulator guest-input/rendering compatibility engineering;
numeric DirectInput commands affect only the guest game. No workers ran.
Evidence: `scratch/runs/gta2-near-traffic-controlled-driving-20261206T032212/`.

## Restore and qualification

Used the predecessor's `near-traffic-recovery.json` complete argv unchanged:
Node `/home/user/.nvm/versions/node/v24.18.1/bin/node`, registered `gta2_demo`,
batch size 10000, branch clock, DirectDraw slot 7, frozen stdin control,
snapshot control, hard max-batches 3001 and max-seconds 900. No startup,
stairs or alley replay occurred. Snapshot SHA-256:
`33863c6d4bef2af1d2bb258caf8f1799b4635427d206ead58062b46136e674cc`.
Canonical module SHA-256:
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Matching compiler facts verified 153 inputs. Strict wrappers checked all
536870912 memory bytes and all 4411 saved globals in each of two instances;
normal restore checked all 19 host part digests before its loaded message.

Fixture and original shared 385 runtime pins, including compiler entrypoint,
MIDI dependencies and actual CommonJS closure. All 136 fixture and 145
original actual loads were pinned; postflight hashes matched. The 99 input
pins cover 71 registered game files, 27 standard mounted files and the
harmless fixture. This does not claim complete installer acceptance.
Every Node child used explicit Node 24.18.1; runtime entry checked executable
SHA-256 `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd round trip. The fixture executed the planned nonce and memory
queries, read-only snapshot, PNG, numeric ordinary and DirectInput keys
13/32/37/38/39, parked async held/released states, balanced left/right mouse,
and queued save DONE before ordinary Quit. All 140 replies matched.

One weighted emulator slot (3) and runtime readiness preceded transport and
the 55-second reply timer. Each immutable command contained at most five
TOTAL advances. Both scopes quit ordinarily with exit 0 and both EOFs.
The original used 902 advances, eight gameplay choices and two save
operations, within 1200 advances, ten choices including saves, 15 minutes
and unchanged hard cap 3001. Its 432 raw replies matched; no UNKNOWN,
resend, stale endpoint contact or second original occurred.

## Grounded route and driving evidence

The actual S1684 frame showed the two brown cars southwest of the player.
The observed route followed the predecessor's successful entry sequence:

- Forward20, Enter10, released idle70 → S1784: knocked down, no entry.
- Idle150 → S1934: recovered next to the brown car.
- Forward40 → S1974: beside its north door.
- Enter10, released idle150 → S2134: $50, outside person, entry not yet credited.
- Idle220 → S2354: WELLARD name and $50 establish entry.

Immediately queued `vehicle-entry.wasnap`; one advance completed it at
**S2355**, no refusal, before further driving or settling. SHA-256:
`91988cd12e8ca1b0688a24e071c16e8432b2f9baa96085468582f73c254d1d5b`.

From S2355, held Forward40 and released20 → S2415. The occupied brown
car moved only about five pixels east relative to the STOP marking; NPC
traffic moved farther and is not the driving evidence. Held Forward+Right100
and released both20 → S2535. The brown WELLARD changed from horizontal
east-facing to roughly 35–40 degrees clockwise, with east/south displacement
relative to the STOP road marking and median. The camera tracked the car:
the marking moved left and up. Retained S2515 and S2535 captures distinguish
the rotated occupied brown car from surrounding green/purple NPC vehicles.
The car contacted nearby traffic; this is bounded controlled driving and
steering evidence, not a claim of an unobstructed route or sustained speed.

Space20, release30 → S2585; retained the rotated occupied car and released
inputs. This does not prove a separate handbrake model. A queued normal
`post-driving.wasnap` completed at **S2586**, before ordinary Quit. SHA-256:
`8bece808e5b7c86e61317b481bba0dc95b66438138a327c24a97d3cd4242cdb5`.
All retained PNGs were inspected. Both new saves passed offline chunk hashes
and trailer decoding, with two sets of 4411 globals and 19 host parts.
Neither new checkpoint was restored a second time.

`vehicle-entry-recovery.json` and `post-driving-recovery.json` contain exact
complete Node/argv recipes, module identity, snapshot fingerprint, chunk
hashes and dependency pin references. `route-actions.jsonl` and the immutable
ordinary requests retain every input edge. Controls ended balanced.

## Closure

All six owned runtime/controller/supervisor PIDs and the board watcher were
absent after cleanup; their slot holder exited. Minimum sampled /home free
space was 3033305088 bytes, above 1.5 GB. Box ID/state/expiry/stop receipt
are null. No guest writes, cheats, WARP, full dumps, module/media copies,
boxes, source snapshots, LF2 edits or maintained-code changes occurred.
Git identity and relevant binary diff/new-file patches retain the source
recovery view. Only this note is committed; no code build was required.

The predecessor's initial signal sender remains **UNKNOWN**. Its journal
attributes only its own forwarding; this successful fresh scope does not
change historical attribution. `verification.json` and `cleanup.json` retain
the checks; `result.json` is written last after publication and release.
