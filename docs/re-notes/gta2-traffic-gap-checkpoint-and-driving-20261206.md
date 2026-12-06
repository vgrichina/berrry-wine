# GTA2 traffic gap checkpoint and visible driving — 2026-12-06

One strict S2982 restore reached the traffic gap and saved it immediately as
normal S3106 DONE. Further ordinary steering and throttle moved the occupied
brown WELLARD east beyond the nearby traffic and the left median tip into the
open intersection. Normal S3207 and S3323 also completed DONE before ordinary
Quit, exit0 and both EOFs. This establishes a short visible road segment beyond
nearby traffic, not a long route or collision-free driving throughout.

Evidence: `scratch/runs/gta2-traffic-gap-checkpoint-and-driving-20261206T041709/`.
This is Windows emulator compatibility/input/rendering work through ordinary
guest game controls. No guest writes, workers, WARP, full dumps, boxes, source
tree snapshots, module copies or media copies were used. No maintained emulator
defect was established and no production code was changed.

## Restore and qualification

The original S2982 SHA is
`cdffafdbde8b56d85fd900838e32e34961330bcdfa14f10081caff8e16348fb2`;
the D9 module SHA is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The complete original argv is `ordinary-args.json`. It preserves the exact
predecessor recipe except for the already demonstrated operational cap3001 to
6000 change. An awaited harmless fixture again saved under cap3001 and restored
strictly under cap6000, advanced six batches, saved DONE and Quit. Canonical
fingerprints remained equal. The fixture did not itself execute batch6000.

The original checked every page of full536870912-byte memory, including zeros,
both actual instances with4411 saved globals each, and all19 normal host part
digests before reporting loaded. Only one original restore was made.

389 pretransport pins cover runtime/MIDI/compiler closure, all seven build-path
files including watx-facts and build-compile-wat, with153 compiler inputs.
99 input pins cover71 registered game files, standard mounts and harmless
fixture. Actual source loads were136 fixture,137 restored fixture,145 original;
all matched pretransport pins, and postflight source/input hashes matched.
Git identity and relevant binary diff plus untracked-source patch preserve
source recovery without a source-tree copy.

The guarded syntax fixture compiled the driver and exact query sources, then
executed memory/key-list/nonce queries, numeric37/38/39/40 held and released
after advances, read-only action:snapshot, capture, normal save/status DONE and
Quit forms. Original held states were queried after five advances and released
states after observation advances. Each immutable transport command admitted at
most five TOTAL steps. The driver awaited the fixture gate and acquired one
weighted slot plus readiness before its first request; admission was separate
from the unchanged55s reply timer. All238 original raw requests matched replies.

**Qualification gap:** every Node launch used the absolute v24.18.1 executable.
Fixture children, syntax preflight, original controller and action children
ran SHA/zstd guards. Original entry independently checked executable SHA,
version and zstd, recorded in `ordinary/runtime.json`. However the original
native-supervise child PID2868479 did not inherit NODE_OPTIONS and did not
execute its own SHA/zstd guard. Thus the task's EVERY-child requirement is not
fully satisfied. This is preserved explicitly; no second original was run to
replace that evidence. Historical predecessor signal senders remain UNKNOWN.

## Visible route

All seven selected PNGs were inspected. STOP lettering, median curb/tip,
gantry and crosswalks are static anchors. Moving cars/pedestrians and camera
motion alone are excluded as travel evidence.

1. S2982: east-facing near the purple van, sparks at adjacent traffic.
2. Forward+Left45/release8 → S3035: small northeast movement; sparks remain.
3. Forward+Left60/release10 → S3105: clear visible separation from nearby
   traffic, northeast displacement against STOP/curb/gantry, no visible sparks.
   Immediately queued normal save, advanced1 → **S3106 DONE**.
4. Forward+Right30/release5 → S3141: additional northeast movement; gantry
   overlaps car. This frame alone cannot prove successful eastward correction.
5. Forward+Right60/release5 → S3206: car visibly east/northeast beyond gantry
   near median tip; normal save advanced1 → **S3207 DONE**.
6. Forward45/release5 → S3257: heading approximately east, moving relative to
   median tip and crosswalks; traffic and original gantry remain behind.
7. Forward60/release5 → S3322: car beyond left median tip into open intersection;
   left median end moves from aboutx210 to80 while car moves fromx160 to110,
   so car displacement relative to that static end is about80px east.
   The front is aroundx140, with opposite median beginning aroundx300.
   No nearby contact/sparks are visible. Normal save advanced1 → **S3323 DONE**,
   followed by ordinary Quit. No extended crossing to the opposite road claimed.

341 original advances, six gameplay choices, three saves and Quit total ten
choices. No failed/UNKNOWN transport, resend or stale contact occurred.

## Exact checkpoint recovery

Use the complete `args` array and `node`/`cwd` in each named recovery JSON.
All retain cap6000, batch-size10000, branch-clock, dx-slot7 and the same D9
module; no guessed flags or shortened manifest are needed.

| Checkpoint | Recovery JSON | SHA-256 |
|---|---|---|
| S3106 traffic gap | `traffic-gap-recovery.json` | `750dd3b6c50289a170272b4b3f20ad200a1fa9ef3511268dbc343ce79697292a` |
| S3207 intersection approach | `east-intersection-recovery.json` | `f81c6cb767f8df47ce50da97663c38a6abe7bac680e6d113673d1194deaf7021` |
| S3323 open intersection | `clear-road-recovery.json` | `2557b7085791bdf3d404b3f99f5a47c106dc58867a91ce64f03d84d3b109668f` |

Each normal snapshot passed offline all23 chunk hashes and trailer, actual
two-instance/4411-global/19-part metadata and canonical fingerprint checks.
They were not restored again in this task. Original S2982 remained unchanged.

All recorded19 completed child PIDs were absent, board watcher stopped, slot3
released. Native supervisor and host both exited0 normally, without incoming
signal or disk/deadline trigger. Minimum sampled /home free was2182635520 bytes.
Box ID/state/expiry/stop receipt are null. Publication is documentation only;
no build was required. `result.json` is written last after publication/release.
