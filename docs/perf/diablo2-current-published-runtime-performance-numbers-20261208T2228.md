# Diablo II: actual published-main native USER numbers

The short Rogue Encampment window on actual published main
`c53aabb7ae850f9371448b8994338066d3ad5579` measures **884.564 USER CPU
ms per completed frame**, **1.130500449939179 CPU-derived fps** and
**0.10639429726566656 guestFps**. This is a direct native prepared-loop
measurement, with qualification caveats below. CPU-derived fps means completed
publications divided by process USER seconds; it is not physical display FPS
or logical game FPS.

Five fresh engine processes produced USER receipts of
1393840, 884564, 858428, 1588309 and 867383 microseconds. The reported numbers
come from actual middle repetition 2, sorted by USER. The 858.428–1588.309 ms
range includes concurrent V8 tier-up. CPU covers every engine-process thread,
ordinary Wasm, host JavaScript and software D3DIM/compositor work. Boot, initial
compilation, restoration, endpoint snapshot saves and verification, full
observers, controller, supervisor and SSH CPU are excluded. Five separate
captures authenticate the denominator; timed processes install no publication
observer hooks.

The work is batches 2423–2428: **one actual completed 640×480 D3DIM-GPS
publication, renderer sequence 179→180**, 46,998 retired blocks and **9,399
actual service-clock guest milliseconds**. The default service rate remains
5000; paused time stays 1000 ms, active instances stay zero. Five ordinary CPU
runs and five authentic capture runs match every canonical endpoint chunk
(META savedAt excluded), including memory, ordered globals and all 19 host
parts. All five authentic publication event chains match. Ten measured
processes acknowledge CLI stop2429, exit0 under supervision, and leave no leaks.

This closes the earlier 2188 source gap. The canonical module SHA-256 is
`1ffc4741e1c1605721f6fa6c7abebfa78cf029f55194d3631bd786aecd44c536`;
the actual compiled snapshot twin is
`cf78ae6500b9289e17eb466bbca209873baacce39e91654a4d907a0f80cbd390`.
The explicitly authorized Heroes2220 pair was reused only after checking
all 155 compiler input hashes, the published source/compiler inventory and
6,510 retained original immutable Git reads, plus both module hashes.
Runtime source comes from the same exact published Git blobs, excluding shared
foreign WIP. The existing D3DIM observer is separately identified as local
measurement tooling at blob `7ffc79afc26d7352c8f3d137cb6599c232b84ab8`;
only its require paths were relocated.

A fresh ordinary boot, character selection and balanced name/menu input earned
current-module camp2271. Ordinary budget partitioning to1000 earned2273; a
bounded continuation found the natural publication and legitimately earned
seed2423. No historical snapshot fingerprint or global ordinal was rewritten.
There was no quest, navigation, kill, loot, renderer switch, guest patch or
clock override. This is Windows98 emulator compatibility and performance work;
ordinary guest input remains unmodified.

The quiet dedicated box was `bx_kjcgst5t`, AMD EPYC, four logical CPUs,
x86-64, Node24.22.1 / V8 13.6.233.17-node.58. All100 retained evidence files,
59,031,288 bytes, were SHA-verified and fsynced locally before archive. Three
selected PNGs, the newest seed and one endpoint pair remain; repetitive saves
were excluded. The box archived at2026-12-08T11:11:13.384Z with completed stop
receipt `stop_c18937345cb68d40`; original expiry13:53:55.641Z.

This one-publication idle scene is limited coverage. Its9.399guest seconds pass
the8–12second duration gate, but independent WARP original-record/replay/import
crossings/input equivalence, SpiderMonkey, full production admission and native
guest ExitProcess remain open. No optimization claim or unlike-window speed
comparison with2188/2116 is valid. Missing runtime tables and missing local
observer caused two excluded pre-timing failures, retained literally. One fifth
CPU receipt was conservatively excluded because a status query could overlap;
its fresh replacement is the fifth receipt above.

Numeric suite entry:
`scratch/perf-suite/diablo2_demo/current-published-runtime-performance-numbers-20261208T2228.json`.
Evidence, exact scripts, provenance, source/binary diffs, failures, recovery
instructions and final result:
`scratch/runs/diablo2-current-published-runtime-performance-numbers-20261208T2228/`.
