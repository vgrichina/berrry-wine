# Warcraft III: third Prophet circle, 13 December 2026

Run `warcraft3-find-prophet-first-objective-20261213T4896` reaches the third
visible Prophet circle in Chasing Visions using six ordinary right-click
movement orders. **The requested first quest/objective update is unverified.**
F9 after orders 1, 3, 5 and 6 retains Find The Prophet, Follow the narrator's
directions, and Find The Prophet, with the original description and no
completion marker. Thrall remains at 500/500 HP and 285/285 mana. No hostile,
attack, emulator fault or production compatibility fix is established.

This is original-game Win98 compatibility/rendering/input engineering inside
the emulator. No disassembly, private game-state inspection or guest writes
were needed. No Windows reference, performance, deployment or Boat work ran.

## Identity and normal route

At preflight, published main is `7a08c40f166772e7cf52417df60ce133d09cb95c`.
Fresh Git-blob checks match all 160 source inputs in the retained canonical
compiler facts; compiler and build fingerprints also match. The actual served
module is `76018fbe64569f4286b8b2fb3a1b1be5b21761a5f7eb58ceabd3f8eea5bae40a`.
This repins the earlier module to the published source at launch. Later
CursorPoint/ClipRect publications do not identify this running module.
`source.patch` records observed foreign WIP, not changes compiled into it.
The module, compiler facts, HTTP hashes and exact driver are retained.

All twelve original registered media paths match their before/after hashes.
The unchanged app manifest and run VFS listing are retained; the original
EXE, DLLs, MPQ, map and Miles files have the expected mounted paths and sizes.
No media, registry entry, configuration or fixture was edited.

One fresh Chrome 151 headless SwiftShader browser uses `defaultViewport:null`,
default Worker/512 MiB/expanded cache/audio/clock/CPU/backend and registered
`-opengl -window`. Live metadata reports a running requested AudioContext;
sound quality is unverified. No software-renderer override was supplied.
Composited DOM screenshots use the measured rectangle x=10, y=194,
940×681, over an 800×600 backing canvas and 1280×913 viewport.

The visually reviewed route is Single Player → type profile `a` → Create →
Campaign → Prologue (Normal) → Chasing Visions loading → actual PRESS ANY KEY
prompt → Space → actual opening cinematic → Escape → select Thrall → F9.
The initial actual quest panel is `17-quest-panel-settled.png`.

| Order | Ordinary DOM right-click | Observed arrival |
|---|---|---|
| 1 | 565,403 | First Prophet circle; Prophet disappears |
| 2 | 610,251 | North path; tutorial arrow-camera hint appears |
| 3 | 625,335 | Second Prophet circle; Prophet disappears |
| 4 | 595,242 | Visible path north of second circle |
| 5 | 365,285 | Visible northwest bend past dead tree and rocks |
| 6 | 480,390 | Third visible Prophet circle; Prophet disappears |

Fixed circles, rocks and trees distinguish hero travel from camera movement.
Brief balanced arrow presses follow the actual tutorial hint. Several 100 or
250 ms presses leave the view unchanged; some pan far, and 500 ms Up presses
also overshoot the revealed terrain. Subsequent brief Down/Left adjustments
recover the visible path. These ordinary camera actions are logged separately;
no movement target is chosen in unrevealed ground and no camera/input cause is
inferred from this sampling. `52-northwest-prophet-search.png` shows the third
Prophet before order 6; `53-after-order6.png` shows Thrall there afterward.
`54-quest-final.png` establishes unchanged quest text. The six-order limit ends
the run; no seventh order, combat loop, second original or post-fix run follows.

## Run-only quit repair and closure

Before launching, the new exported `quit.cjs` tracks held buttons/keys and
releases only those inputs. Release errors cannot skip the ordinary Stop All
attempt. A cached promise makes Stop and browser/server/profile cleanup run
exactly once; the command receives the actual result even when a release,
Stop or cleanup fails. Genuine failures remain explicit failed results.
Five finite tests execute this same export: already-released inputs, held
left/right/arrow, thrown release, thrown Stop and thrown cleanup. All pass,
including continued releases, exactly one Stop/cleanup and one result reply.
This repairs the new run driver, not production emulator code. The failed
4884 scope was never contacted or retried.

The single original has a fixed prelaunch 08:43:31 UTC hard deadline and a
separate cleanup deadline twenty seconds later. It closes early at 08:38:17,
native exit 0, signal null, no termination cause and `leaked:false`. Normal
Stop reports guest runtime retired, render retired/finished, memory and
instance null, audio closed, no pinned memory and no forced retirement.
The quit reply is successful. Chrome/server close and profile removal pass;
all 23 sampled tracked runtime PIDs are independently absent. Process discovery
is sampled, not an exhaustive historical census. Slot 1 is released. Native
free-disk samples stay above 10.1 GB. No primary cancellation/fatal/deadline
occurred. Boat ID/state/expiry/create/delete/stop receipt are all null.

Node 24.18.1 quit tests, syntax check, published compiler/module/media pins,
and the existing LoadPE-caller gate pass. No fresh full build, authored emulator
regression, source reversion or new PE is applicable: no production change was
made. CI is unverified. All historical rejected actions, including the frozen
4840 cleanup scope, remain untouched; no alternate cleanup was attempted.

Recovery uses the launch Git commit, retained compiler facts/module, HTTP and
media hashes, run-only helpers and their patches. Selected named composited
screenshots retain route and final-state evidence; repeated camera captures
were discarded. The sealed result is written last in the ignored run folder.
