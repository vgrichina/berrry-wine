# Pocket Tanks: first local two-human shot (9088)

**Gameplay PASS:** the original v1.6 shareware reached the two-human arena,
fired Firecracker, cut terrain, handed control to Player 2, and quit normally.
This is Windows 98 guest compatibility/input/rendering work. No emulator API
fault was established, so no production repair or new API regression was added.
Browser playability, complete-match victory and audio fidelity were not tested.

## Original package and source

The retained 5464 recovery directory was partial: its executable, music and most
payloads were absent. It and all recovery maps were preserved. The existing
original installer matched SHA-256
`a3d7da899ab2d3cdd33c6b10747478628175c5a5e0c215eb43a629e6cf98c982`.
The documented `innoextract --extract --output-dir RUN/recovered INSTALLER`
recipe recovered the ordinary 141-file package (7,671,427 bytes) into this task's
ignored run. No installer, license control, download or replacement binary ran.
The shipped readme matches the surviving 5464 copy; both music assets match the
4120 hashes in the main game note. `media-before.json` pins every path, byte
count and hash; `ordinary-package-manifest.json` records its exact VFS mapping.
This is a new complete manifest from the pinned installer, not a claim that the
missing historical 4380/5464 JSON manifests were reread.

The readme identifies 2 Player as two humans, Random as completing weapon picks
for both players, Fire as firing the selected weapon, and Escape as ending a
match. No trial/calendar/registry reset, guest patch, settings change, audio
disable, CPU-rate lever, imported save or network game was used. CLI calendar
was `--real-calendar`; ordinary audio and cooperative execution stayed enabled.

The tested source was origin/main
`94b63f5921ac490f7d399b9f5b1cab72825930c1`. The Node 24.18.1 full
`flock /tmp/wine-build.lock bash tools/build.sh` passed through a run-owned
read-only Git source view. All 163 compiler inputs and compiler/module provenance
passed. Foreign WIP was excluded from source reads and preserved physically.
The canonical module is 2,916,591 bytes, SHA-256
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
Git, the narrow foreign binary diff, actual input hashes and recovery scripts
are the source archive; no source-tree copy was made.

## Observed gameplay and normal exit

Current 800×600 captures grounded the controls: Maybe Later, title Start,
2 PLAYERS, both default Continue buttons, then ordinary weapon selection/Random.
An initial interactive scope reached the arena at batch 1824 with Big Shot,
but received supervisor SIGTERM before Fire. Native status was 143, no tracked
leaks. It was before the 600-second deadline, with no established sender or
emulator defect. Every later command was refused locally before endpoint contact.
That closed scope was never resumed.

A fresh automated route through those observed menus saved a quiet arena at
1824 using maintained `--snapshot-save=1824+20:... --snapshot-save-exit`.
Its normal Random selection left Player 1 with Firecracker, angle 60°, power 20,
and 1st Volley. No historical snapshot or altered game state was imported.
The save carries the complete future-input plan: Fire down at 1850, up at 1852.
The resumed ordinary CLI scope showed:

| Batch | Selected evidence | Observed consequence |
|---|---|---|
| 1824 | `arena-prepared.png` | Player 1 turn, intact slope, Firecracker 60°/20 |
| 1860 | `projectile.png` | Projectile visibly leaving the left tank; turn arrow absent |
| 2000 | `impact.png` | Several orange Firecracker explosions in the slope |
| 2250 | `turn-consequence.png` | Terrain cutout; orange Player 2 arrow; Crazy Ivan 120°/20 |

The settled cutout changes 2,700 pixels in the independently reviewed terrain
rectangle x130..319/y240..354, with changed bounds x168..294/y262..309.
Projectile, blast and next-player HUD/marker establish a shot and turn consequence;
the pixel count alone is not the gameplay predicate. The volley remains 1st,
as expected before Player 2 shoots. No score, second shot or victory is claimed.

Escape displayed the game's End Game confirmation. Visible Yes returned to the
title. Title Quit displayed the normal exit Deluxe offer, and Maybe Later
completed guest `[Exit] code=0` at batch 3138. The native supervisor exited 0
without leaks or a terminating signal. The final pending `step 100` received a
socket hangup as the game exited; this is not a fabricated step ACK. No further
endpoint contact occurred. `exit-game.png`, `returned-menu.png` and
`quit-confirm.png` retain the visible exit route; the latter shows the exit offer.

## Fixed gameplay work

The declared window is **1824..2250**, including the first shot and settled
Player 2 control, under `--branch-clock`. The maintained snapshot verifier reused
the earned 1824 save with the **same complete future-input plan** in A/C/R.
It passed 25 chunks, complete memory, all 5,154 mutable globals in one instance,
all 21 host parts, round trip and 300,443 crossings. A/C end PNGs match exactly,
and match discovery's `turn-consequence.png` byte for byte. No input-plan mismatch,
refusal override, private callback invocation or observer-capacity increase was used.

The [perf recipe](../perf/recipes/pocket_tanks/first-shot-9088/README.md) records
the exact inputs, retained snapshot and reproduction commands. Recording/replay
and performance-readiness status are recorded there and in the final run result.
The single complete-effects/all-crossing WARP attempt stopped at its 600-second
runtime deadline before Fire, publishing only START 1824. Native status was 143,
no tracked leaks, and no disk guard fired. No complete END or exact replay was
established; the perf inventory is one honest UNREADY preparation and zero
measurement recipes. No capture retry or shortened window was used.
No shared-box CPU timing, FPS or performance gain is claimed.

Evidence is ignored at
`scratch/runs/pocket-tanks-first-shot-9088-20261219/`. `result.json` is written
last. All emulator scopes have finite 600-second native supervision, nonblocking
slot locks and disk guards above the owner's 1.5 GB floor. No public deployment,
Wine reference, subworker or remote box was used; box ID/state/expiry/create/stop
receipt are all null.
