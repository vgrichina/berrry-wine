# UT348 S1643: bounded offline forward retrace

Run `scratch/runs/ut348-supported-passage-after-backaway-20261206T053745/`
did not clear the pillar or save a new checkpoint. Its single 300-second
resource admission requires 1.60 GB free: the 1.50 GB floor plus room for a
fixture and an early normal save. The window expired with1,520,320,512 bytes
free, below that reserve. No emulator slots, fixture, original restore,
transport, advances or gameplay choices were used. This is movement/rendering
compatibility engineering inside the Windows emulator.

The offline reader independently verifies S1643 SHA256
`f2b1657a02b6de6133d147a5649a78bf77192e9d3496d95a0bc3ccaf14f9a5f4`,
every chunk hash and trailer, full512MiB memory extent, four instances with
4411 globals each and19 host parts. Every selective MEMM pass verifies its
complete stream hash without materializing full guest memory. Translation
comes from the retained module's image-base getter, saved globals and the
current compiler's region layout. The reader rechecks the native-proven client
root, reciprocal engine/viewport/player links and exact rooted pawn class.

S1643 remains Walking1 at `(737.0097046,-527.9003906,1963.8000488)`, with
zero velocity, yaw-47466, CollisionRadius17 and CollisionHeight39. Original
Engine.dll `SetCollisionSize` at preferred VA `1036144f..10361462` proves
the radius/height member accesses; saved relocated code matches. Base496315648
has the exact exported **ALevelInfo** class. This identifies the recorded Base;
it does not locate a particular BSP face or prove future support. Floor and
native Health member offsets remain unresolved. No collision defect is proved.

One concrete previously traversed direction is almost directly **forward**
toward S1632 `(735.3676147,-515.0063477,1963.8000488)`. Delta from S1643 is
`(-1.6420898,+12.8940430,0)`, length12.9982. Projection onto the current
yaw's forward vector is12.9902, with0.4545 lateral residual. The prior
S1632→S1637 observations traversed that segment backward, with unchanged Z,
Walking and the same Base; S1642/S1643 then settled at zero velocity. This is
evidence for a short retrace, not clearance beyond the pillar or a guarantee
against dynamic obstruction. A future admitted run must re-ground its view,
make at most one short balanced Up38 tap, and check actual displacement and
support before another choice. Do not repeat the prior three-look/forward
sequence. The historical back-stop image shows a close crate on the left,
pillar ahead and foreground floor; it is not a fresh runtime observation.

Recovery remains the predecessor's `checkpoint-verification.json`
**restoreArgs VERBATIM**, also recorded unchanged in this run's `recovery.json`.
Use `/home/user/.nvm/versions/node/v24.18.1/bin/node` from this checkout.
The historical `--save-vfs` path and its exact two-file size/hash inventory
are independently unchanged; preserve and restore that inventory around any
future recovery. Original User.ini confirms Up38 MoveForward, Down40
MoveBackward, Left37 StrafeLeft and Right39 StrafeRight.

`inspect.cjs` reproduces the bounded offline checks with its executable SHA
and native-zstd guard. `offline-provenance.json` records actual reader/compiler
dependencies and Git identity; `relevant-source.patch.gz` preserves relevant
dirty tracked inputs. These are offline provenance, not runtime qualification.
Fresh complete runtime/MIDI/compiler/facts/build pins and an awaited harmless
fixture qualifying strict restore/save DONE and every planned command/query
remain mandatory before any future original transport.

No workers, guest writes, broad dumps/census, WARP, benchmarks, boxes,
media/module copies or maintained code changes occurred. Box ID/state/expiry/
stop receipt are null. No code build was needed. The predecessor's rejected
combined metadata/cleanup action was not retried, its result-staged metadata
was read as evidence only, and its two retained `/tmp` files were untouched.
This run publishes its own documentation and writes its own result last.
