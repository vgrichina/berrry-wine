# Southern hut approach prerequisite

Evidence: `scratch/runs/heroes3-reinforced-caitlin-southern-hut-20261206T060659/`.
Original Windows game compatibility/input engineering inside the emulator.

The southern hut's static interaction tile remains (21,24,0), with artwork
anchor (22,24,0). A new narrow map-mask check establishes that its three
northern neighbor tiles (20,23,0), (21,23,0), and (22,23,0) contain
non-visitable blocked vegetation. Their placement headers are at decompressed
map bytes40793,38229,40805, using templates44,108,29 respectively. Each has
bottom passability row0x7f and no visit bits: bit7 at its anchor is blocked.
This uses the mask orientation previously corroborated by the town records.
The original compressed H3demo.h3m SHA remains
`3dcf2ca27e4317456022d3d64eafdbe4a2d677b9ce6fded5b577045dc577fa49`.

The next live route preview must show how Caitlin goes around this northern
row. A lateral or southern approach is a candidate, not established safe or
reachable. Fresh identity, camera, hover, path and guard feedback remain
required. Preview does not establish arrival; arrival does not establish a
reveal or reward. No repeated town or garrison census was performed.

The predecessor resume recipe is retained verbatim (SHA668224dcd6caea9023bface9339db0ab48cc603cd555d2a2fa79a70b3ddc6f96).
S8055 remains SHAe2dd5e2ddce0704c5e559af9d0f36cb95f71a802e0a52063b9ac21d81292032f,
with all23 container chunks/trailer checked, full512MiB,45 instances,
4410 saved globals per instance and19 host parts. Caitlin's28Pikemen5Archers
are predecessor facts, not freshly observed. Historical module a3fcf80c and
matching facts2d65854f are referenced and rehashed without copying; their
historical late-pin provenance gap remains unresolved.

Current resource admission and final scope outcomes are recorded in the run's
result.json. No performance measurement is established by this static check:
perf-suite original FULL/canonical qualification remains incomplete, CPU and
FPS are null. No boxes, guest writes, broad memory dumps, module/media copies,
heavy recordings, or repeated rejected cleanup actions are authorized here.

The single300-second weighted admission expired with queue-timeout/exit75,
without acquiring slots or starting a fixture/original child or transport.
The required1620000000 free bytes remained unchanged:1500000000 floor plus
120000000 checkpoint/evidence reserve, including the34256245-byte source
checkpoint. No threshold bypass, retry or second admission occurred. Thus
there was no fresh fixture qualification, live restore, adventure progress,
arrival/reward or new normal save. Fresh396 source pins (including169 compiler
related paths) and41 input pins had no drift on postflight. All scripts and
emulator launch preparation used explicit Node24.18.1 with own SHA/native-zstd
checks; the separate repository-wide evidence utility used /usr/bin/node and
ran no emulator. No maintained code changed and no build was required.
