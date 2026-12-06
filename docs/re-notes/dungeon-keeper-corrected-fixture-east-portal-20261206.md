# Dungeon Keeper corrected observer and fixture timing failure, 2026-12-06

No original game was launched. The corrected key observer handled the real
uninitialized renderer state, but a new task-owned fixture assertion checked
held state before advancing the queued numeric key command. That assertion
failed and closed the scope UNKNOWN. No retry or stale endpoint contact
followed. Connected east excavation, Portal identity/access and tutorial
progress remain unproved; normal S3212 is unchanged.

Evidence: `scratch/runs/dungeon-keeper-corrected-fixture-east-portal-20261206T043708/`.
This is rendering/input compatibility work for the original game inside the
Windows98 WebAssembly emulator. No production input or guest state was edited.

## Observer result and qualification limit

The exact task-owned query now uses
`!!(renderer._asyncKeys && renderer._asyncKeys[k])`, with an explicit
`initialized: renderer._asyncKeys !== undefined` observation. All four exact
cursor/claim/map/key queries compiled and executed against harmless bindings
without an async-key map, then executed in the actual fresh fixture. At batch10
the numeric37/38/39 results all had initialized=false and held=false. This
fixes the predecessor's undefined dereference without initializing anything.

After relative mouse motion and one advance, numeric `keydown:37` returned
`{queued:true,batch:11}`. The harness then read held state immediately, before
any further advance, and incorrectly required held=true. The query correctly
returned initialized=false/held=false. The assertion, not the query or guest,
failed. `test/run.js` explicitly queues frozen input until a later step;
the next authorized fixture must check the pending state first, advance the
ordinary queued command, then check held/consumed state, release, advance and
check released state. It must not change production input or initialize the
map to satisfy the observer. This session did not execute that continuation.

All11 immutable fixture requests and24 wire requests received replies.
Eleven advances retired; every command stayed within five TOTAL steps.
Only key37 down was queued, never consumed or released before scope cleanup.
Actual held/consumed/released key proof, balanced mouse consumption,
read-only action:snapshot, normal save DONE and ordinary Quit were not reached.
The inspected `qualified-shape.png` shows only the harmless fixture menu;
its filename does not establish completed qualification.

The driver labelled the assertion failure UNKNOWN and terminated its owned
scope. Its SIGTERM intent at04:40:56.936Z names the same native supervisor
that recorded incoming SIGTERM; the subsequent runtime exit0/bothEOF was
cleanup, not ordinary Quit. No external-sender claim is made. The awaited
fixture gate rejected original launch, with zero original requests/restores,
advances or choices, and no new checkpoint.

## Admission, identity and recovery

One bounded300second queue admitted two weighted slots1,2 at04:40:54.719Z,
about165seconds after launch. Stdin readiness preceded the first request;
the separate55second reply timer was unchanged. Absolute Node24.18.1 and
executable SHA `f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
plus native zstd were checked by every Node child, including the native
supervisor through its own pinned preloader. This closes the predecessor's
supervisor guard gap for the actual fresh fixture, not for an unlaunched game.

Before transport,243 source pins covered runtime/input/MIDI, watx-facts,
build-compile-wat and all seven build files;170 input pins and153 compiler
inputs passed. All135 actual fixture loads matched their pins. Module SHA is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Git plus relevant binary diff, untracked source patch and owned script patch
provide source recovery; no source tree, module or game media was copied.

The byte-for-byte S3212 recipe retains max4000 and its788 available advances.
Checkpoint SHA is
`6a24a381ce241da07079df4ca9df4e68007e48c46cc58e2abf6c39f074a8d5b4`.
Offline decoding confirms23 chunks,512MiB,3×4411 saved globals and19 parts.
Saved50..62,60 are type11/owner0;63,60 remains type3/owner5. The nine
type14/owner5 cells66..68,59..61 remain only a Portal hypothesis. No fresh
original cursor/map/visible terrain or strict original restore was observed.

All owned launch/controller/runtime/watcher PIDs are absent and both slots
are released. Runtime minimum free disk was1952509952bytes, above1.5GB.
No workers, WARP, boxes, guest writes, full dumps, media copies or deployment
were used. Box ID/state/expiry/stop receipt are null. Focused offline evidence,
closure and recovery checks passed; fixture qualification and gameplay did
not pass. Only this standalone note is committed and immediately published;
a production build is inapplicable. `result.json` is written last.
