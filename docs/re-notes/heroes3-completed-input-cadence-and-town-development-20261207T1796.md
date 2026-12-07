# Heroes III: completed input cadence, Day2 tower and nine Archers

**Day2 is earned, Highcastle builds an Archers’ Tower, and its garrison gains
nine Archers.** Human gold increases 17,160→18,160 on the one End Turn.
Construction costs 5 wood, 5 ore and 1,000 gold; recruitment costs 900 gold.
Final resources are 15 wood, 10 mercury, 15 ore, 10 sulfur, 10 crystal,
10 gems and **16,260 gold**. Highcastle remains owner0 at (18,17,0), with
**14 Pikemen / 9 Archers**. Visiting Orrin retains owner0, position (18,17,0),
12 Pikemen / 6 Archers, movement1560 and spell10. Calendar remains
Month1/Week1/Day2. Other recorded town owners and Valeska are retained.

Evidence: `scratch/runs/heroes3-completed-input-cadence-and-town-development-20261207T1796/`.
Per-app entry:
`scratch/perf-suite/heroes3_demo/completed-input-cadence-and-town-development-20261207T1796.json`.
Single worker, never spawned. Ordinary guest inspection and balanced guest
input are Windows98 emulator compatibility engineering. Foreign WIP,
historical seals and automatic-review rejected actions **and parts** remain
untouched. No closed original or rejected action is reopened.

## Controller repair and same-driver preflight

Read1776 successful actual-game routine, published
a7f66c8e3342e2efa0fca1479b52710043703766, and1792 failure, published
594db65a206970511af8a08f0b9d9bea2f4e856b. The latter added a queue0 assertion
immediately after the release’s fixed2 STEP. Its original had queue4 atS5326.
That assertion is removed in this task’s owned `game.cjs`. The actual1776
balanced mousemove/down/up and keydown/up cadence is retained, including two
ordinary STEP after each edge. A shared `cadence.cjs` then waits with bounded
ordinary STEP for the observed ordered dequeue and dispatch tuples, physical
and async UP, buttons0 and queue0. It records pending-after2 rather than
failing. The extra wait is bounded to160 ordinary batches and45seconds, inside
the game’s1800advance/30minute caps, with a causal timeout artifact prepared.
No queue clearing, fake ACK, extra guest poll, forced call or guest patch occurs.

Native and original sessions execute the **same actual gesture helper**.
The synthetic native PE derives from1776’s focused800×600 customWndProc fixture;
its ordinary guest loop Sleep is160ms so events genuinely remain pending after
two batches. Every message delegates to DefWindowProc. Actual client/window
rectangles are[0,0,800,600], focus matches,710,373 isHTCLIENT1 and801,373 is
HTNOWHERE0. All11 planned points and Enter13/Escape27 qualify through37 edges,
ordered dequeue/dispatch, actual completedWndProc counts, bounded STEP and
allUP/queue0 before normalQUIT0. Pending-after2 is positively observed before
the sole original is admitted to its controller callback.

The original reproduces the precise old boundary: after hourglass mouseup,
S5326 still hasqueue4 with buttons0 and physical/asyncUP. Ordinary settling
observes move dequeue/dispatch at5327 and down/up at5339, then reaches
allUP/queue0 at5342. No assertion fires merely because the queue was pending.
The same helper completes all10 actual gestures,28 explicit edges. CLI
dispatch traces record handler entry, not original WndProc return; native
completed counts are distinct evidence. Ordered tuple observations within
serialized gestures do not establish unique enqueue identities. Subsequent
ordinary STEP and actual warning, calendar, construction and army consequences
establish that the game handles these inputs.

Eight focused checks pass before original gameplay: pinned source/module/media,
scoped Git loader/refusals, actual main FD and explicit-empty-env/execArgv Worker
FD, initialized finite timers, observer idempotence, actual evaluator query
shapes, and the complete19-part negativeJSON control. Corrupted run-loopJSON
is rejected at actual onRestored beforeSTEP despite equal empty standard
digests; intact state passes. All19 serializers run before any comparison.
Audit paths, points, keys, query shapes, timers, helper and PID-qualified
independent finite watchdog are prepared before launch. The1792 wrapper’s
too-short1518000ms timeout and inherited50MB save recheck are corrected to
1818000ms and the separate30MB save threshold in this task’s owned inputs.

## Actual restore and earned route

The ONE restored original uses1752
`original/first-current-main-protected-day-two.wasnap`, actual **Day1 S5280**,
23,568,063bytes, SHA256
`ee725f728e60badc7ea322b58597093d2247be37e1f2281995628fd89d6540c1`.
Exact earning source is9e079652ff4ca1e7194c1c96a41840e3ebf44591,
canonical module SHA256
`1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1`,
snapshot twin SHA256
`eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250`.
Node24.22.1, all24 media and exact earning arguments remain unchanged:
200000-block batches, cooperative threads, one thread slice, explicit
batch100ms clock, software DirectDraw800×600 and repaint50. The scoped loader
authenticates6166 source identities and actual protected reads. No remint,
source-tree/media copy, download or installer recovery occurs.

At actual onRestored AFTER ALL serializers BEFORE STEP or diagnostic reset,
every512MiB byte including zeros, all11×4415 globals and all19complete
canonicalJSON/everyblob match. Exactly40 input-free batches reach5320.
PNG01 shows actualDay1 adventure and17160gold. PNG02 reviews the real
heroes-still-move warning before balancedEnter13. At5598 human side0 has
returned, calendar+c672/c674/c676 readsDay2/Week1/Month1 andgold18160.
The misleading input filename and invalid historical1f680 are not day evidence.

Town portrait770,225 and balancedEnter open Highcastle. PNG03 at5886 shows
Day2, separate town14Pikemen and Orrin12/6. Hall120,280 givesPNG04 at5970:
Archers’ Tower is green. Card300,389 givesPNG05 at6014, explicitly stating all
prerequisites met and5wood/5ore/1000gold. Enabled handshake279,502 constructs
the building; at6102 resources are15wood/15ore/17160gold. Tower419,163 opens
PNG06 at6218: nine Archers available at100gold each. Maximum309,345 produces
PNG07 at6248, nine selected for900gold. Purchase386,345 gives actual town
14Pikemen/9Archers and16260gold at6308; PNG08 personally corroborates it.
Raw352-byte town records before construction, after construction and after
recruitment are retained, with exact differences in `town-differences.json`.
1644/1656 are UI guides only; no historical campaign is loaded.

The separate SAVEONLY30MB reserve ACK is true at1,619,398,656bytes. One save
request completes at the first quiet loop top **S6309**, with no refusal.
Exactly40 further neutral advances reach6349 and preserve the consequences.
NormalQUIT0 follows with physical/asyncUP, buttons0 and queue0.

New checkpoint:
`original/first-actual-day-two-highcastle-tower-and-recruitment.wasnap`,
**27,523,926bytes**, SHA256
`b1b42f02f3b9ce83a5d5ab6496b6d74feb1a9fea4647ab1d8813186e8baacc76`.
Offline verification poisons then restores every512MiB byte including zeros,
roundtrips all19×4415 actual WebAssembly globals and all19 completeHOST
JSON/blob values, checks unchanged module fingerprint and actual savedDay2,
resources and town army. Saved renderer queue/buttons0, physical/asyncUP and
run-loop queue null pass. A **fresh runtime restore of this new save is OPEN**;
the one-original cap is preserved. Its future gate must compare full512,
all19×4415globals and all19completeJSON/everyblob after all serializers before
STEP, then exactly40 from6309 to6349.

## Closure and publication

Usage: one original,1069/1800 advances,10/24 balanced gestures including setup,
8/8 PNGs, inside30minutes. Finite900 latestHeroes priority holds TWOweighted
slots1/2, global3/noPreemption, then releases in finally. Driver minimum free
disk is1,591,627,776bytes; native receipt minima stay above1.5GB. Root, keeper,
PID-qualified independent finite watchdog, supervisors and board helper join.
Known processes are checked nonrunning; EOF/gzipCRC/fsync and source/media
postchecks pass. Every retained1776/1792 artifact seal is verified unchanged.
No further emulator admission occurs; priority is cleared.

Only this unique note is committed and immediately strictSSH pull/pushed by
explicit own path. The repaired run-specific controller/helper and all owned
inputs are retained with a recovery patch in ignored evidence. No maintained
code change, new locked build, emulator defect or broader release qualification
is claimed. CPU/FPS are null. No heavy capture,WARP,timed benchmark,public
deployment or box occurs; boxID/state/expiry/create/delete/stop receipt are all
null. Artifact seals and per-app entry accompany result.json LAST. Ownership
is released and this single-task worker stops.
