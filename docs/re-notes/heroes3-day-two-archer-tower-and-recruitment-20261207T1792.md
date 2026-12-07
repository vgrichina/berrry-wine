# Heroes III: Day2 and town development blocked by premature controller assertion

**No new Day2, construction, or recruitment consequence was earned.** The sole
restored original ends at S5326 when this worker's added release check asserts
queue-empty after two ordinary batches. Its last ACK is queue4, buttons0,
physical keys UP and async keys UP. The underlying error is `4 !== 0` in owned
`game.cjs` line13, inside `edge()`. The synthetic fixture drains within two
batches; the original game has not drained. This is a controller preparation
failure, not evidence of an emulator defect.

The controller submits one balanced hourglass sequence at710,373. Its three
edges have enqueue ACKs and ordinary STEP, but no original dequeue or dispatch
trace establishes delivery. No warning PNG is reached, no Enter is sent, and
no Day2 calendar or income is observed. No town portrait, construction,
recruitment, reserve ACK, save request, new snapshot, or second original occurs.
The failed scope is closed permanently without endpoint retry. The driver sends
SIGTERM; the game exits0, but **normal QUIT is false** and final queue-empty is
false. Terminal calendar, ownership and army state after input are UNKNOWN.

Evidence: `scratch/runs/heroes3-day-two-archer-tower-and-recruitment-20261207T1792/`.
Per-app entry:
`scratch/perf-suite/heroes3_demo/day-two-archer-tower-and-recruitment-20261207T1792.json`.
Single worker, never spawned. Ordinary read-only guest inspection and balanced
guest input are Windows98 emulator compatibility engineering. No forced guest
calls or guest memory writes occur. Foreign WIP, historical campaigns and
all automatic-review rejected actions **and parts** remain untouched.

The 1776 note, published a7f66c8e3342e2efa0fca1479b52710043703766, is the
native geometry/cadence guide. Its earned Day2 income was UNSAVED; it is not
persisted progress. The1752 note establishes the exact Day1 input. The1644/1656
notes supply historical town UI guidance only, with no historical campaign
load or artifact replay. All controller points and read-only views are prepared
before admission and before the original.

Eight focused checks pass before gameplay: pinned source/module/media, scoped
Git loader/refusals, actual main FD and explicit-empty-env/execArgv Worker FD,
initialized finite timers, observer idempotence, actual evaluator query shapes,
and the full19-part negativeJSON control. The latter uses actual registry,
codec and armRunLoop/onRestored: corrupted run-loop JSON is rejected before
STEP despite equal empty standard digests; intact state passes. All19
serializers run before comparison. Native qualification does not prove the
original game has drained its input after the same fixed number of batches.

The unchanged1776 synthetic PE creates a focused customWndProc800×600 popup,
delegates every message to DefWindowProc and reports both client/window rects
[0,0,800,600]. Positive710,373 yieldsHTCLIENT1; outside801,373 yieldsHTNOWHERE0.
All11 planned points and Enter13/Escape27 qualify through37 ordered edges,
actual dequeue and dispatch, completedWndProc counts, bounded STEP and queue0.
The native fixture normally QUITs0 with all keys UP and queue/buttons0. Its
points include the hourglass, town portrait, Hall, tower card/construction,
tower recruitment and maximum/purchase controls. No fake hit-test return is
introduced. The faulty original post-release assertion is an extra check added
by this worker; it is not a failure of1776's completedWndProc native proof.

The sole original loads1752 `original/first-current-main-protected-day-two.wasnap`,
actual **Day1 S5280**, **23,568,063bytes**, SHA256
`ee725f728e60badc7ea322b58597093d2247be37e1f2281995628fd89d6540c1`.
The misleading day-two filename does not establish Day2. At actual onRestored,
AFTER ALL serializers and BEFORE STEP or diagnostic reset, every512MiB byte
including zeros, all11×4,415 globals and all19complete canonicalJSON/everyblob
match. Exactly40 input-free batches reach5320. PNG01 is personally reviewed:
Day1 adventure,17,160gold, Orrin at owned Highcastle, real hourglass visible.
Read-only game+c672/c674/c676 confirms Day1/Week1/Month1. Highcastle owner0 at
18,17 has14Pikemen; Orrin owner0 there has12Pikemen/6Archers,1560movement and
10spell points. Other resources are20wood,10mercury,20ore,10sulfur,10crystal,
10gems. These are initial values, not terminal or new-consequence claims.

Exact earning source remains9e079652ff4ca1e7194c1c96a41840e3ebf44591,
canonical module SHA256
`1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1`,
snapshot twin SHA256
`eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250`.
Node24.22.1 and all24media remain unchanged. Exact earning args retain
200000-block batches, one thread slice, cooperative threads, explicit
batch100ms clock, software DirectDraw800×600, repaint50 and exact media.
The published scoped Git helper authenticates6166 source identities and actual
protected reads. Own audit paths exist BEFORE imports, including FD reads and
an empty-env/execArgv Worker. Existing module, fixture and media paths are
referenced without remint, module change, download or source-tree copy.

Actual usage is **46/1800 advances,1/20 balanced gestures including setup,
1/8PNGs**, inside30minutes. Two weighted slots are held under finite900
latest-Heroes priority, global3/noPreemption and the1.5GB floor, then released
in withAdmission's finally. Driver sampled minimum1524957184bytes; native
receipt samples remain above the floor, without disk termination. No arbitrary
reserve gates gameplay. The separate30MB save decision is never reached.
Offline review also identifies two unexecuted setup discrepancies: wrapper
1518000ms timeout is narrower than30minutes; the save branch still has an
inherited50MB recheck despite30MB reserve ACK configuration. Neither caused
this failure; no snapshot request occurred. The exact executed inputs remain
preserved, without silently rewriting them as repaired.

Root, keeper, independent finite watchdog, supervisors and board helper join.
The1776 EEXIST issue does not recur: both watchdog readiness and completion
receipts use the actual watchdog PID. The root runtime is correctly recorded
FAILED because its game controller failed; watchdog completion0 and custody
closure are distinct facts. KnownPID nonrunning, EOF/gzipCRC/fsync, unchanged
snapshot/media and source audits pass. No further admission or stale endpoint
contact occurs. A future separately authorized original would need bounded
ordinary settling before asserting queue0; this task does not reopen the game.

Only this unique note is published with explicit-ownpath strictSSH
commit/pull/push. No maintained code changed; no new locked build or runtime
fix is claimed. Evidence includes exact entry Git/foreign binary diff,
owned input/note patches, failure logs, custody audit and recovery recipe.
CPU/FPS null. No heavy capture,WARP,timed benchmark,public deployment or box;
box ID/state/expiry/create/delete/stop receipt are all null. Full A/C/R,
new-save restore, browser/defaultWorker, renderer parity, performance and
general release qualification remain OPEN. Result.json is written last;
ownership is released and this single-task worker stops.
