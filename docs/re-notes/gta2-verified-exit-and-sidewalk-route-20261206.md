# GTA2 vehicle-exit verification: resource admission and offline input check

This task did not establish vehicle exit, pedestrian movement, a payphone,
mission interaction or a new checkpoint. The original-game Windows 98 emulator
input/rendering investigation remained offline because the single bounded
resource-admission window did not provide sufficient disk reserve. All examined
controls concern only the emulated game. No emulator defect was established.

Evidence: `scratch/runs/gta2-verified-exit-and-sidewalk-route-20261206T051705/`.
See `admission.json` for the completed 300-second window and every disk sample.
Admission requires 1,600,000,000 bytes: the owner's 1.5 GB floor, approximately
75 MB for the required early normal checkpoint, and 25 MB for host/evidence
growth. This preserves the guard and does not authorize unrelated cleanup.
Shared usage dipped below the owner's floor during this window. This task
launched no fixture or original, acquired no emulator slot, and performed zero
restores, transport requests, advances or gameplay choices. Therefore there
was no awaited emulator-fixture qualification, normal save DONE or game Quit.

## Preserved starting point

The recipe remains **verbatim**
`gta2-open-intersection-turn-and-road-20261206T042846/opposite-road-recovery.json`:
S3589, max6000, full512MiB, two instances with4411 saved globals each,19 host
parts, D9 module. This task freshly verified snapshot SHA
`783546f78aa287bed6ca58506e5a40606925d36aa46053e026ba1e11dd3d7c97`
and build provenance/module SHA
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
It did not perform a strict live restore. `retained-recovery.json` records the
exact historical recipe; `compiler-inputs.json.gz`,384 source pins and98 input
pins record fresh offline identities. No media or module was copied.

The prior task's named S3589 and S3649 captures were inspected in place.
The brown car is southwest of the blue car, beside a north/south crosswalk
and STOP lettering, below a large building's south sidewalk. The steel bridge
support at screen right and building/curb are static landmarks; the blue car
is traffic and cannot serve as a stationary reference. The brown car's
displacement relative to those static landmarks between the historical views
does not identify a separate player sprite. Those views remain historical;
neither exit nor complete stopping is proved by them.

## What the offline check establishes

Installed `Program_Executable_Files/readme.txt` lines33–39 specify arrows for
forward/backward/turning, Enter for ENTER/EXIT VEHICLE, and Space for
HANDBRAKE/JUMP. Lines14–15 suggest answering the first payphone. The readme
does not document an exit-speed threshold, door-clearance prerequisite or
phone interaction key. None was inferred as a game rule.

`lib/apps.js` registers GTA2's Enter button at VK13 and Brake at VK32.
`test/run.js` sends numeric `di-keydown`/`di-keyup` through `_asyncKeys`,
`pokeKeyDownState` and DirectInput notification. The actual production CLI
branch was syntax-compiled and executed against the actual installed renderer
input methods in a host-only check:13/32/37/38/39/40 each became physically
held and then released, with the corresponding async state. All12 checks
passed (`offline-input-check.json`). No game, guest memory or transport was
involved; this does **not** substitute for the required awaited harmless
emulator fixture.

`lib/renderer-input.js` tracks physical ownership separately from the queued
Win32 `_asyncKeys` snapshot. Numeric Enter uses an unknown-side owner and
retains the documented legacy aggregate fallback for DIK1c. Releases clear
that physical owner. `src/09a8-handlers-directx.wat`'s `$di_kbd_state` queries
the physical bridge for ambiguous keys and otherwise reads the mapped VK
high bit through `lib/host-window.js`. That host bridge can use an active
input-message snapshot. Thus `_asyncKeys` alone is not a complete observation
of the physical key state or of the game's acceptance of the key.

## Concrete next action

After resource admission, qualify the exact next caller, commands, read-only
queries, capture paths and normal-save path in the awaited harmless emulator
fixture before any original transport. The syntax-only `future-query.json`
adds `renderer.peekKeyDownState(k)` alongside `_asyncKeys` for the six keys;
it is not currently emulator-qualified. Keep the S3589 argv unchanged and
freshly pin the full runtime/compiler/MIDI/build closure before transport.

On the one strict restore, first reground the brown car, player if identifiable,
curb, building and bridge support. Use a short balanced handbrake action with
released settling and inspect static landmarks. Only then make an appropriate
fresh balanced Enter press; inspect a separate pedestrian sprite and test one
short balanced arrow movement to show that sprite moving independently of
the car. Released observations between actions distinguish inertia and camera
scroll from an exit. Save a useful normal checkpoint early and await exact-path
DONE; retain its exact restore recipe. Continue toward a visibly identified
sidewalk/payphone cue only after independent pedestrian movement is proved.
Do not replay the traffic-contact route or guess a phone key. These are future
verification steps, not observations from this task.

No maintained code changed, so no code build was required. Every task Node
invocation used explicit Node24.18.1 with its own executable SHA and zstd
round-trip guard, including preparation. No supervisor/runtime was launched.
No workers, WARP, boxes, guest writes, dumps, media/module copies, stale
endpoint contacts, resends, second original or rejected cleanup retries.
Box ID, state, expiry and stop receipt are null. Ownership and the board
watcher are released before publishing `result.json` last.
