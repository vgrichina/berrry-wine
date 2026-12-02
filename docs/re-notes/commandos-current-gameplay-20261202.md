# Commandos demo: current original gameplay, 2026-12-02

Task T-5289186c. Evidence: `scratch/runs/20261202-commandos-current-gameplay/`.
This is Windows 98 emulator compatibility and gameplay work on the original
1998 demo. Inputs operate the guest game's emulated Windows interface.

## Original media and current route

The registered `commandos_demo` executable and all 31 manifest files are
present. Every declared size matches; `media-before.json` pins all 32 payload
files and the manifest. The documented `commandos-demo-SWonly.exe`
self-extractor is absent, but its installed payload is complete, so no fetch
or extraction was needed. `Comandos.exe`, shipped `MSS32.DLL`, `wargame.dir`,
DATOS, OUTPUT and VIDEO remain original. Historical October 6 captures are
lost, not evidence of a current regression. No guest patch, cheat, changed
configuration or imported save was used.

The current CLI defaults to the service clock, unlike the historical batch
clock assumptions. An initial service-clock run reached the welcome screen,
main menu and Mission 1 briefing. The fresh accepted route explicitly uses
`--batch-size=20000 --tick-ms-per-batch=16 --no-threads --screen=640x480`.
Its complete launch arguments, control requests and responses are retained.

| Batch | Ordinary input / observation |
|---|---|
| 15000 / 15001 | Return down / up at welcome |
| 23000 | New Game at 315,162 |
| 23250 | Mission 1 at 275,200 |
| 31000 | Saved and restored the briefing checkpoint |
| 31000 / 31001 | Escape down / up, once |
| 36001 | Mission map visible after the introductory camera movement |
| 37251 / 37271 | First portrait at 30,20, held down / released |
| 38271 / 38291 | Open ground at 250,400, held down / released |
| 38392 | Saved while the selected Green Beret was walking |
| 39017 | Green Beret near the destination; footprints cross the snow |

A same-batch click did not visibly select him. A 20-batch held press selected
the first portrait: it became colored, the camera centered on the Green
Beret and his inventory appeared. The held destination press visibly moved
him from the trees toward 250,400. Personally inspected full composited
640x480 canvas captures show his changed position, a long footprint trail
across the snow, and changed patrol positions. These are Software DirectDraw
640x480x16 captures, not arbitrarily selected surface slots. No compatibility
or controller code repair was necessary. Mission completion and audible
output were not tested. The intentionally silent Miles primary ring was not
used to judge audio.

## Snapshot and replay

Exact Q2 at batch 38392 passes A2/C2/R2 equivalence through batch 38492:
memory `7d626a9d:5a2a47d6`, 526,611 guest import crossings, crossing digest
`c81b0502:2e664cf7`, all 19 host parts, and identical full canvas PNGs.
All 22 non-META snapshot chunks match after save/load/save. C3 is the native
scope name for the accepted C2 outputs; a previous C2 admission found all
three common slots occupied and started no guest.

The one-batch calibration WARP has complete END grammar and passes strict
full-memory replay with hash `3999245816:3199357603`, all crossing counts,
three instances and five run calls. Replay timing was disabled (`now()=>0`);
no CPU measurement was taken.

The representative recording covers exactly batches 38392..39017 and
10,000 guest milliseconds. Its single 100,670,036-byte WARP has complete END
grammar and passes strict full-memory hash and every crossing count:

- Full hash: `2552213981:2380479948`.
- 3,125 run calls; 112,255 export and 2,046,457 import crossings.
- 153 memory records / 13,337 bytes; three snapshot instances.
- All-instance presentation denominator: 93 events (main 93, T1 0, T2 0).

These are actual presentation events at the recorder's exact loop-top
boundaries, not inferred logical frames or FPS. The final full canvas was
personally inspected and matches the live walk's final capture. The immutable
`scratch/perf-suite/commandos_demo/recipe.json` capsule is queued for the next
quiet V8/SpiderMonkey batch, five repetitions per engine. Its SHA-256 is
`b9cd67d538f1bc7373ee4eb3645b4b2cfee2baaea5c19aee6f9e736808cc3770`.
The maintained recipe loader and producer projection pass. No box or CPU
trial was started here.

The tested base module is SHA-256
`7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679`;
its snapshot twin is
`d19851a9432971c72ccbf610778b8f46bcf1171ee09d5342c5f8fc445f5d4ee9`.
All 152 compiler input hashes match the retained build facts. Git
`e7fc16cb653498914fd3f2724aa934c8798caa6a`, the phase-specific binary diffs,
runtime new-file patch, source hashes and retained modules describe recovery.
Foreign recorder/CLI edits occurred between snapshot verification and the
representative capture; old and new source identities are recorded separately.
The longer recording hashes actual source passed unchanged to Node's compiler
to bind its loaded host code without copying a source tree. All 133 actually
loaded JavaScript sources and all 152 compiler inputs recover exactly from
the retained Git objects and phase-specific patches.

## Excluded attempts and scope closure

The initial controlled service-clock scope received an outer supervisor
SIGTERM after its briefing capture. Its native receipt reports no leaks and
all tracked PIDs are absent. A bundled status/capture command produced two
connection refusals; the second was after the endpoint was known closed.
That error is retained, and endpoint 18582 was never contacted again.

The first A/C comparison used unequal crossing origins, 38392 and 38393.
Memory, all parts and canvas agreed, but the crossing interval was invalid;
it is excluded. The accepted comparison above uses the same origin.

The first full recording was author-stopped when its finite allowance was
insufficient. It remains incomplete and excluded. Its process scope was
closed before the fresh ordinary, endpoint-free recording with a longer
finite supervisor deadline. No automatic-review rejection occurred.

No benchmark box, worker, Wine process, Python process, public deployment or
`/dev/shm` scratch was used. Box ID/state/expiry/create/delete/stop receipt are
all null. CPU and browser FPS are unmeasured.

Final `flock /tmp/wine-build.lock bash tools/build.sh` passed on the current
shared tree. This later build is separate from the retained, tested module
above. An earlier build admission timed out without starting the build;
the direct locked build exited zero with no leaked processes.
