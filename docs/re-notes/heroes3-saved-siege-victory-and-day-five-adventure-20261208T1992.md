# Heroes III: restored settled siege victory, new Day 5 chest reward saved

**Orrin earns one new 1,000-gold land chest reward on Day 5, saves it and
quits normally.** Gold changes 16,010→17,010. The actual chest at (16,26,0)
changes tile type 101→3. Orrin ends adjacent at (16,25,0), movement 1,178,
with the original 12 Pikemen, 15 Marksmen and 88 XP. Highcastle remains owner 0
with 6 Pikemen. All three 352-byte town records, other owners, Valeska,
secondary skills, wood 10, ore 5 and the rest of the resources/calendar remain
unchanged. This task does not replay the siege or credit its casualties or XP.

Evidence: `scratch/runs/heroes3-saved-siege-victory-and-day-five-adventure-20261208T1992/`.
Per-app entry:
`scratch/perf-suite/heroes3_demo/saved-siege-victory-and-day-five-adventure-20261208T1992.json`.
The worker read published 1984 (`3db1f610efe24a978b661cacd4290e5404dd04f8`),
1956/1912 guides, the game notes, input, snapshot and evidence docs.
Ordinary read-only guest inspection and balanced guest input here are Windows 98
emulator compatibility engineering. No forced guest call, guest memory write,
teleport, queue clearing, End Turn, battle, recruitment or town change occurs.

## Exact restore and native qualification

The sole original loads 1984
`original/best-earned-settled-outcome.wasnap`, BEST 13834, 41,342,673 bytes,
SHA256 `15e1f113e3ba384b83ea4df8cb84e604aa572d77fd706a86c9c6645610a85404`.
Earning source remains `9e079652ff4ca1e7194c1c96a41840e3ebf44591`, canonical
module `1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1`,
snapshot twin `eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250`,
Node 24.22.1 and all 24 pinned media. Earning arguments retain cooperative
threads, 200000-block batches, one thread slice, batch clock 100 ms,
800×600 software DirectDraw/repaint 50. No current-main equivalence,
module substitution or reminted provenance is used.

At actual onRestored, after live run-loop binding and every serializer and
before STEP, every 512 MiB byte including zero pages matches. All **66×4,415**
globals match the input's own ordered META kind/tid identities. All **19**
complete canonical JSON payloads and every blob match. Memory/globals are
checked again after serialization. Exactly +40 reaches 13874. The input's
previous fresh-restore OPEN gate is therefore closed PASS here.

All focused native checks finish before the original. The actual external
client→atomic request→readRequest→controller→atomic response→gameReply/consumer
chain completes **85 native requests**: every prepared click/hover/right-click,
Enter/Escape, all query names, PNG/status, both separate ACK-gated save paths,
exact +40 continuations and normal Quit. Gesture checks cover ordinary STEP
after release, completed fixture WndProc tuples, ordered dequeue/dispatch,
all-UP and queue 0. Both actual mailbox directions pass 1,048,593-byte delayed
partial writes, pending-file fsync/close, rename/directory fsync and two
concurrent readers. False ACK, malformed/incomplete JSON, closed-scope and
finite-deadline guards pass without resend. Main FD and explicit-empty-env/
execArgv Worker custody paths precede imports. Production VM query shapes need
no require, Buffer or global. Initialized timers, observer idempotence,
equal-DIGS corrupt JSON after serialization and growing real-instance/global
omission/corruption negatives pass. The same root/keeper/PID-qualified finite
watchdog survives **150,008 ms** idle across tool returns.

The proven 1984 dynamic inspector retains no-hero castle-defense, actual
army/XP/resources/owner validation. A new read-only object inspector is checked
against the exact initial snapshot before original, using the exact saved
native guest_to_wasm export and restored globals, without executing a guest
batch. Its object types, terrain, path flags and costs agree with the grid
query, repeated reads are identical and every memory byte remains unchanged.
The saved path grid is initially uncomputed; no reachability claim comes from
those zero flags. Live hover computes the actual cost before target selection.

Two pre-original native preparation failures are preserved: affine-only
translation failed for a sparse map pointer; then an 8,312-byte diagnostic
line exceeded the inherited control-session line bound. Fresh native processes
correct the translator and concise diagnostics. Both scopes close/join;
neither opens an original. After normal Quit, two additional offline proof
scripts fail locally (a reserved CommonJS variable and an overbroad rename of
an import descriptor property). Their scripts/logs/receipts are preserved;
a fresh corrected offline decoder passes without any runtime contact or game
replay. No automatic-review rejected action or part is retried or changed.

## Reviewed new chest route and saved reward

All seven original PNGs are personally reviewed. PNG1 confirms Day 5,
16,010 gold and the original army. Hover (376,376) maps to (16,26), says
**Treasure Chest** in PNG2, and produces action 1, flags 3 and cost **382**,
within Orrin's **1,560** movement. The still-present type-101 object supplies
the target identity; no previously credited removed chest is replayed.

The first balanced click plots exactly three nodes:
(15,24)→(16,25)→(16,26). The retained `pretravel-review.json` precedes travel.
Every node has reachable bit 0 and land terrain 2; intermediate types are 3,
destination 101, with no hostile type 54 on the route. PNG3 shows green arrows.
Only after this review does the second click order travel. By 14036 Orrin is
at (16,25), movement 1178; PNG4 shows the actual Chest dialog offering
**1,000 gold or 525 experience**. The previously native-qualified (309,345)
point lies inside the visible gold option. PNG5 confirms its selection;
ordinary balanced Enter accepts it. By 14070 actual human gold is **17,010**,
XP stays **88**, and PNG6 shows ordinary adventure again.

A separate **60 MB SAVEONLY reservation ACK is true before the request**.
FIRST saves at the first quiet batch **14071**, one advance and no refusal,
then exactly +40 reaches **14111**. File:
`original/first-earned-day-five-progress.wasnap`, **41,568,445 bytes**, SHA256
`44b4722f884fceb1e30e2a74cefa235ab0412ec70509c9e476f55ada14726b1a`.
Offline verification poisons/restores the full 512 MiB including zeros,
roundtrips every global using this save's own **68×4,415** ordered META
identities, and checks all 19 complete JSON payloads/every blob and actual
saved guest fields. The new save's **fresh runtime restore remains OPEN**.
No BEST reservation/request occurs; the requested one new reward is complete.

After +40, actual tile type at (16,26) is **3**, gold is still 17,010, and
PNG7 shows the chest gone. A separate offline exact-native decoder proves
these values in FIRST itself and compares every town byte, both hero armies,
XP, secondary skills and calendar against the unchanged input. All pass.
The three old path nodes remain cached, destination is [-1,-1] and manager 1;
no empty-path claim is made.

## Closure, custody and publication

Normal QUIT14111 acknowledges true, exit 0, physical/async keys UP, buttons 0
and queue 0. Usage is **277/2400 advances, 4/36 balanced choices, one hover,
7/18 original PNGs**, plus one native PNG. No further admission is permitted.
Finite900 admission holds TWO weighted slots 1/2, honors global3/latestONEHeroes,
both admission filenames and no preemption, then releases in finally. The
inherited board admission caption is corrected immediately; the enforced
limits are 30 minutes/2400/36/18. Original sampled free minimum is
19,477,663,744 bytes, above the 1.5 GB floor.

Root, keeper, exact-PID watchdog, clients and board helpers join. Native and
original both exit through normal Quit; all retained log pipes close with
EOF/gzip finish/fsync, gzip CRCs validate and known owned PID identities are
nonrunning. All **3,818** previous sealed artifacts match before and after.
Foreign WIP, old failures/seals and automatic-review rejected actions **and
parts** remain untouched. No source-tree copy, media copy/download, heavy
capture, WARP, timed benchmark, Wine reference, foreign cleanup or agent/worker
spawn occurs. CPU/FPS are null. No temporary box is created: ID, state, expiry,
create/delete times and stop receipt are all null.

Only this unique note is committed locally. No maintained emulator code is changed,
so there is no new locked-build claim. Recovery records exact Git, relevant
excluded foreign WIP binary diff, owned helper/input patches, pinned modules/
media, literal original arguments, ordered requests/ACKs and proofs. The own-note commit f57c32a06 succeeds, but strict SSH pull refuses to merge
because foreign WIP in lib/gpu-stream-webgl.js, lib/host-audio.js,
lib/host-imports.js and tools/snapshot-coverage.json would be overwritten.
Publication remains BLOCKED; no foreign resolve, stash, reset or bypass occurs.
The coordinator owner-drain relay dated 02:08:26 is observed on the board after
the original had already quit at 02:06:34. The worker acknowledges it and
performs only this small truthful closeout, with no further guest actions or
admissions. The official evidence checker and matching per-app entry accompany
result.json LAST. Ownership releases and this single-task worker stops.
