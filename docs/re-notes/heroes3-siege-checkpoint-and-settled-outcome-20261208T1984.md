# Heroes III: active siege checkpoint, then saved Highcastle defense victory

**Both requested saves were earned.** One restored 1956 Citadel FIRST and one
End Turn produced Gem's actual attack on Highcastle. Ordinary guest **Auto
Combat** was enabled on the human Pikemen turn. FIRST preserves the unfinished
siege after one completed round. The same battle then ended in a defense victory:
the reviewed result panel says Gem defeated, Pikeman victorious, with **22
Centaur and 8 Pikeman casualties**. After ordinary result dismissal, Day 5
returned to human side 0. Highcastle remains owner 0 with **6 Pikemen**.
Orrin remains at (14,23), with 12 Pikemen, 15 Marksmen, 88 XP, movement 1,560,
Basic Wisdom and Learning retained. Gold is 16,010, wood 10 and ore 5. There is
no defending hero in this siege; Orrin gains **0 XP**. The different 1956
field victory and its 709 XP are not this outcome.

Evidence: `scratch/runs/heroes3-siege-checkpoint-and-settled-outcome-20261208T1984/`.
Per-app entry:
`scratch/perf-suite/heroes3_demo/siege-checkpoint-and-settled-outcome-20261208T1984.json`.
The worker read published 1972 (`1b54cb1c2b40`) before preparing this attempt.
That earlier original stays closed and unchanged. Ordinary guest inspection
and input here are Windows 98 emulator compatibility engineering.

## Earned checkpoints

Both files are under this run's `original/` directory, each with a separate
60 MB reservation ACK **before** its save-only request. Each saves at its first
quiet batch, then receives exactly 40 neutral advances. Offline verification
checks every 512 MiB page including zeros, every saved instance/global from its
**own ordered META kind/tid identities**, and all 19 complete canonical JSON
payloads and every blob. Independently decoded actual guest fields match the
live expectations; these include armies, XP, owner, human resources, calendar,
all town bytes and battle finished/round/hero/stack fields. Neither new save
has been opened in a fresh runtime; **fresh restore remains OPEN**.

| Save | Actual state | Batch / +40 | Bytes | META instances × globals |
| --- | --- | --- | --- | --- |
| FIRST `first-earned-active-battle.wasnap` | ACTIVEBATTLE, unfinished round 1, Auto Combat 1; 16 Centaurs/121 HP vs 12 Pikemen/120 HP; Day 4 side 3 | 11953 / 11993 | 40,609,692 | 52 × 4,415 |
| BEST `best-earned-settled-outcome.wasnap` | Settled Day 5 human turn after reviewed siege victory and dismissal; Highcastle owner 0, garrison 6 | 13834 / 13874 | 41,342,673 | 66 × 4,415 |

FIRST SHA256:
`f0d16cee785a2d9a087c2d9c94b148311ac5f17853b8726f0bc1c8de121c968c`.
BEST SHA256:
`15e1f113e3ba384b83ea4df8cb84e604aa572d77fd706a86c9c6645610a85404`.
FIRST is requested immediately after observing round counter 0→1, before the
long continuation. It is an active battle checkpoint, without a victory claim.
The finished panel appears at 13643, round 6; the last live defending stack has
6 Pikemen and 56 HP. Canonical settled garrison count is separately read after
dismissal. Dead Centaur residual `totalHP=-3` is retained literally, not normalized.

## Inspector and qualification

The new owned run-scoped inspector fixes the inherited settled-side-only
assumption before the original. It reads actual current side/player identity
and separately reads human resources. It supports a castle defense with no
hero or XP award, initial town army 14, and legal intermediate 6 Pikemen/60 HP
versus 6 Centaurs/43 HP. It retains the 1972 dynamic army/XP checks, grounded in
the demo's hero+0x4d XP / +0x51 level and documented hero, player, town and
combat layouts. There are no immutable 12/15, 9/13 or 709-XP expectations for
actual game outcomes. Ownership and malformed-state negatives remain strict.

Before the original, isolated native buffers exercise actual initial 12/15
and XP88, legal changed 9/13 and XP797 (+709), and no-hero castle defense.
Wrong ownership, corrupt army/XP/resources/town bytes, invalid finished flag,
round and battle count are rejected. Synthetic values exist only in the native
fixture buffer; none enters an actual game or gameplay snapshot. Full snapshot
checks are unchanged. No native runtime fails in this task. One image-read
request was made before its pending PNG completed; it returned ENOENT locally,
then the completed image was reviewed. This did not contact or close a guest.

The actual producer/client/readRequest/controller/gameReply/consumer chain
passes **72 native requests**, every prepared click/hover/right-click/key/query,
both actual FIRST/BEST save paths and exact +40 continuations, save-ACK negatives,
PNG/status and normal quit. Balanced input checks ordered dequeue/dispatch,
fixture WndProc tuples and final all-UP/queue 0. Both actual mailbox directions
pass 1,048,593-byte delayed partial writes, pending fsync/close, rename/directory
fsync and two concurrent readers. False ACK, malformed/incomplete JSON and
closed/deadline guards pass. Initialized timers, query shapes, idempotent
observers, main descriptors and explicit-empty-environment Worker own paths
pass before original. The actual joined root/keeper/PID-qualified finite
watchdog survives 150 seconds idle across tool returns. Equal-DIGS corrupt JSON
and growing actual instance/global omission/corruption negatives pass.
All prepared point/action allowlists are checked before admission; runtime
helpers are sealed and never mutated live.

## Exact input and observed route

Input remains 1956 `qualified3/original/first-earned-highcastle-defense.wasnap`,
FIRST10534, 37,335,876 bytes, SHA256
`edb708278b7cb9c9a8b976580a992444c2b9bc255107faae38f05c96595056d3`.
Exact earning source is `9e079652ff4ca1e7194c1c96a41840e3ebf44591`, canonical
module `18151378`, snapshot twin `eea62113`, Node 24.22.1 and all 24 pinned
media. Cooperative threads, 200000-block batches, one thread slice, batch
clock 100 ms, 800×600 software DirectDraw/repaint 50 retain the earning args.
No current-head equivalence, remint or new-campaign substitute is used.
At actual onRestored, **after all serializers and before STEP**, full512 zeros,
all 48×4,415 ordered META globals and all19 complete JSON/every-blob payloads
match. Memory/globals are checked again after serialization. Exactly40 reaches10574.

PNG01 and pre-input queries confirm existing Citadel, Day4, resources15010gold,
10wood/5ore and garrison14. Escape closes town; the one hourglass710,373 opens
the reviewed warning; balanced Enter confirms. No rebuild or reward replay.
PNG06 identifies the actual walls, Gem22Centaurs/Catapult/FirstAidTent and14Pike.
At11760 human Pikemen12 are active. PNG09 explicitly labels Auto Combat;
the ordinary178,580 click sets the actual flag1. No manual target or tactical
credit is claimed. PNG10 records the advanced active siege; PNG11/12 show
continued combat; PNG13 is the reviewed victory/casualty panel. Ordinary582,541
dismisses. PNG14 and actual fields prove Day5 side0 and settled town/hero/resources.
BEST follows immediately. No extra End Turn, movement, recruitment or army grind.

## Closure and recovery

Normal QUIT13874 acknowledges true, exit0, physical/async keys UP, buttons0 and
queue0. Usage is **3340/4800 advances, 5/40 balanced choices, one hover and
14/22 original PNGs**, plus one native PNG. Two weighted slots2/3 are held
through qualification and the sole original, then released in finally.
Finite900 admission honors global3/latestONEHeroes/both admission filenames,
no preemption and the1.5GB floor; sampled free minimum is7,408,640,000 bytes.
Root, keeper, exact-PID watchdog, clients and board helpers join. Logs retain
EOF/gzipCRC/fsync and known-PID audits. All **3,201 prior artifact seals** match.
Foreign WIP and automatic-review rejected actions **and parts** remain untouched.

Recovery uses the exact Git source/module/media references in `recovery.json`,
run-owned helper/input patch, literal `original-command.json`, ordered requests
and ACKs, full boundary/save proofs and retained screenshots. No source-tree
snapshot, media copy, download, heavy capture, WARP, timed benchmark, Wine
reference, guest write, forced guest call, fake ACK, second original, closed
endpoint retry, foreign cleanup or agent spawn occurs. CPU/FPS are null.
Temporary box ID/state/expiry/create/delete/stop receipt are all null.
No maintained emulator code is changed; only this unique note is committed,
so there is no new locked-build claim. Publication uses explicit own-path
strict-SSH commit/pull/push; result.json is written last, ownership releases
and this single-task worker stops.
