# Elasto Mania: controlled return to the starting tree, 2026-12-02

**Apple collected and the middle valley crossed upright; flower contact and
completion were not observed.** One original Warm Up ride ended with an
acknowledged finite-controller quit, exit 0, both output EOFs and no leaks.
Evidence: `scratch/runs/20261202-elasto-flower-after-headroom/`.

This is original-game compatibility engineering for the Windows 98 WebAssembly
emulator. Only ordinary emulated Enter, arrow and Space controls operated the
guest game. No guest memory, save, bindings or media were edited. I read the
original Elasto notes and manual, the early-brake proposal, and the
original-return-after-recovery result. That predecessor actually reached apple
1349, then its supervisor received SIGTERM from an unknown sender. Its return
packet was never sent and supplies no return or flower outcome.

The manual specifies Up acceleration, Down blocking both wheels, Right
clockwise rotation, Left anticlockwise rotation and Space reversal. Food
disappears on wheel/helmet contact; the flower completes a level only after all
food is collected. Failed riding in historical runs establishes no emulator
defect, and no compatibility source change was warranted here.

## Dependency, fresh build and finite lifetime

The bounded dependency wait began at 18:52:32 UTC with a fixed 19:22:32 deadline.
Both storage workers initially finished without positive readiness. The
coordinator's explicit 19:00:17 `RECOVERY_READY_SEQUENTIAL` correction admitted
individually measured sequential scopes. DiabloII, Caesar and CaveStory actual
scope releases were observed before Elasto admission. Preparation-only waiters
were reloaded to exclude task-file releases, release mentions and negative
readiness text; none launched a build or game, and the deadline was retained.

The single admission at 19:13:53.724 found 1,516,187,648 bytes free against
1,504,893,040 required: the 1,500,000,000 floor, 4,543,040 measured build
workspace and 350,000 selected-evidence reserve. Workspace counts the current
facts temporary and metadata rounded to allocation blocks plus 1 MB slack.
Already allocated unchanged modules/combined WAT were excluded under the
maintained no-unchanged-write build behavior.

A detached `flock /tmp/wine-build.lock` holder covered the fresh full build,
maintained provenance and the whole single game scope. A separate finite Node
child test proved the detached supervisor survived its launcher exiting
(parent PID became 1), then exited without leaks. The actual lock holder was
also observed under PID 1. No old endpoint was reused.

Full build passed. Maintained `verifyBuildProvenance` passed for all 152 compiler
inputs before launch and after closure. Explicit canonical module:
`build/wine-assembly.wasm`, 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Facts SHA-256:
`7d4c8d5db1a31e9f1e80a4c0c7b3f084cce3b4ab5ac6bd245d0f18fb5cbd6b23`.
Module and facts were referenced without copying. Git HEAD, relevant compressed
binary diff, new runtime-file patches and tool/media pins record the shared
dirty checkout. Foreign WIP was preserved.

## Actual acknowledged controls and personal observations

`command.json`, `commands.ndjson.gz`, `acks.ndjson.gz` and `game.log.gz` retain the literal
launch and exact 170 successful requests/ACKs. Launch used registered original
`elasto_mania`, explicit current module, 200000-block batches, tick 16,
copy-superops, seed 42, 640x480, cooperative scheduling and frozen control stdin.
No authentic compatible route snapshot with maintained restore checks was
established, so the game booted originally. No snapshot was created or loaded.

Menu: Enter 120/121, 260/261 and 400/401, fifteen one-batch Up pulses from
540, Enter 690/691, then settle to 1050 selects Warm Up. Space 1050/1051;
Up 1060..1165; Right 1165..1171; coast to 1240; Up 1240..1280 and
1280..1310; Right 1310..1314; Up 1314..1334 and 1334..1349 reproduces
apple collection. I personally viewed `01-apple.png`: the apple is gone at
the documented wall position.

Down 1349..1465, Space 1349/1350, Right 1350..1356 and 1370..1373,
Left 1425..1431, Up 1465..1480, coast to 1495, Left 1495..1499,
coast to 1510 and Up 1510..1550 reproduce the braked landing/approach.
**Up releases at 1550; Down 1550..1558 brakes earlier; coast to 1570.**
`02-early-brake.png`, personally viewed, shows both wheels supported and the
rider upright before the ridge.

Up 1570..1590 and coast to 1610 reach the crest upright. Coast to 1626,
Right 1626..1628 and coast to 1646 produce a raised-front airborne descent.
Coast to 1676 shows the front dropping; Right 1676..1678 and coast to 1703
restore a more level upright attitude. Coast to 1713, Up 1713..1738 and
coast to 1753 cross the valley and reach the slope beside the starting tree
upright. Coast to 1793 reaches `08-tree.png`: the tree partly occludes the
bike, and the flower/flag area is visible far left. This image does not prove
flower contact or the bike's complete attitude behind the tree. The failed
historical crest Left pulse and long downhill wheel lock were omitted.

I personally viewed all eight small adaptive captures. Three selected PNGs
remain (`01-apple.png`, `02-early-brake.png`, `08-tree.png`); intermediate
selection/reduction hashes and every capture ACK remain. Full-resolution PNGs
were transient and immediately reduced 2:1 with nearest-neighbor sampling.
No frame series, video or capture bundle is retained.
The 350,000-byte reserve applies to selected final evidence, not a proven
transient peak: the eight small observations temporarily coexisted before
selection, alongside uncompressed logs and each transient full-resolution PNG.

## Closure and limits

The controller's finite 200-second fallback sent actual `quit`, received
`{"quitting":true}`, ended stdin and awaited child close. The single native
scope was 19:15:05.013..19:18:25.408 (200.395 seconds), within 240 seconds.
Native exit 0, signal null, termination reason null, `leaked:false`; the CLI
also exited 0 with stdout/stderr EOF. All issued key edges balance. All tracked
build/game PIDs are absent. One common emulator slot and the build lock were
released. Disk monitoring did not trigger; game sampled minimum was
1,504,878,592 bytes. Samples do not establish continuous space between samples.

A proposed packet 9 continuation was locally refused after terminal receipts
already existed, before queue append or guest contact. It generated no request,
ACK or PNG and is excluded from the route above. There was no restart, second
ride, post-terminal endpoint contact or fabricated signal attribution. The
controlled return reached farther than the previous failed valley route, but
the requested flower finish remains **unproved**.

Control-session framing/serialization/exit tests, native-supervisor five-group
tests, disk lifecycle tests, detached lifetime proof and final media/tool/
module/ACK/key/EOF/process checks passed. All 513 original media paths,
including `state.dat`, remain unchanged. Existing honest Elasto perf-suite
artifacts remain byte-identical; no timing, qualification or promotion was
added. Small evidence is ignored, with `result.json` written last. Only this
owned note is committed and immediately strictly pulled/pushed.

No module/media/facts copy, WARP, guest edit, Wine reference, browser, download,
worker, benchmark box, rejected-action retry or deployment occurred. Box
ID/state/expiry/create/delete/stop receipt are all null. Ownership is released
and this single-task worker stops after publication.
