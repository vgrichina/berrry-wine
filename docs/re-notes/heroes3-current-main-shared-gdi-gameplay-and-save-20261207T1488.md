# Heroes III: fresh published GDI gameplay and strict earned checkpoint

Fresh committed main `914260515b63875313647b26e0fb391da93cb5de`, including the
published BG SystemMemoryLock and CP932/GDI changes, successfully builds owned
Highcastle's **Town Hall**. Income rises **500 → 1,000 gold/day**, with the
ordinary **2,500-gold debit: 20,500 → 18,000**. Orrin retains **12 Pikemen and
6 Archers**, owner0, position(18,17,0), movement1560. Other resources stay
20 wood,10 mercury,20 ore,10 sulfur,10 crystal,10 gems. Day1 is unchanged.
Town and adventure UI agree with canonical ownership/resource/army reads.
No End Turn, chest reward, movement, recruitment or combat is claimed.

Run: `scratch/runs/heroes3-current-main-shared-gdi-gameplay-and-save-20261207T1488/`.
This is Windows98 emulator compatibility engineering through read-only guest
inspection and balanced ordinary input. The1240 fresh-main route,1260 town
income,1204 view-consistency,1348 published CP932 notes and1472 result were
read alongside the applicable game/input/snapshot/workflow docs. No original
guest memory, game executable, save contents or production code was patched.
No causal emulator defect was found, so no generic fix or new locked-build
claim is made. Publication changes only this unique note.

## Exact current source and media

The Git-only in-memory compilation produces **2,706,851 bytes**, base SHA256
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`;
actual snapshot twin **2,763,747 bytes**, SHA256
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
Actual layout is `725fd2443a247ddf`. Base mutable globals are4,415; the twin
has4,416 including its added run-depth global. Saves record4,415 per instance.
Node `/opt/actions-runner/externals/node24/bin/node` is **v24.22.1**, SHA256
`e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`.
The task-entry commit remains the tested identity as shared main advances.

The published low-resident scoped Git loader authenticates all **6,165**
source identities, isolates compiler/runtime/helpers and passes native FD,
descriptor, refusal and explicit-empty-Worker checks. Actual source reads
match their recorded Git OID/bytes/SHA256. Foreign WIP is excluded and retained
as a binary diff; there is no mutable fallback or source-tree copy. Run-local
controls have separate patches and recovery instructions. All **24 authentic
media files / 101,967,886 bytes** match the unchanged pre/post hashes.
Recovery remains the registered commercial demo installer, Archive.org
`HeroesOfMightAndMagicIiiTheRestorationOfErathia/h3demo.exe`, SHA1
`8d44f794a3fe80bea524f90b38fed3325ca3d1cb`, established extraction recipe,
and the exact `media-pins.json`. No media was copied or downloaded.

Historical campaigns were **never loaded, converted or reminted**. The12
retained snapshots across1392/1416/1428/1448/1460/1472 match before/after hashes,
sizes and mtimes. Historical46144a11/c8965cc3 receives no current-module credit.
The1416 loss and all foreign/rejected actions **and parts**, including LF20320
and Disciples1380 closeout, remain preserved. No old finalizer or1400 endpoint
is used.

## Actual UI route and the sole earned save

One fresh original uses cooperative threads,200,000-block batches,one thread
slice, explicit100ms batch clock,800×600 software DirectDraw,repaint50.
The retained ordinary intro/New Game route reaches the demo objective and
Orrin at owned Highcastle. The native fixture first qualifies every used
mouse point plus Enter/Escape, dequeue AND dispatch, and safe ownership reads
including selected-ID255. The authored finite timer is initialized before
original STEP. Actual observer reinstallation preserves wrapper identities.

Six PNGs were personally reviewed:01 menu(S3050),02 objective/adventure with
20,500 gold and12/6 troops(S4054),03 Highcastle income500 and the same troops
(S4826),04 enabled Town Hall proposal with met prerequisites and2,500 cost
(S4914),05 built Town Hall/income1,000/gold18,000/troops12/6(S5039),06 final
adventure with the same resources and troops(S5123). Ordinary town portrait,
Enter, Village Hall, Town Hall card and Enter execute the purchase. AtS4998
canonical gold is18,000, other observed town/resource fields are intact and
queue/buttons0. FIRST is requested immediately, before further gameplay input.

The **only new save**, at the next quiet batch **S4999**, is:

`original/first-current-published-gdi-highcastle-town-hall.wasnap`

**23,167,300 bytes**, SHA256
`9c2839d2acc0f7997694a3e8118b42d54c55f703ef70dc5603b6aadb85bcaf14`.
The actual save reports no refusal. Exactly40 input-free batches reachS5039;
then ordinary Escape returns to adventure and the original normally QUITs.
Independent sparse saved-memory reads confirm the resource debit, owner,
Orrin army/movement, full512MiB framing,11×4,415 globals,all19 parts and saved
renderer queue/buttons0. No full-memory dump or WARP is retained.

A **fresh strict restore** of this new save passes at actual `onRestored`,
**after all serializers and before STEP**: every512MiB byte including zero
pages, every saved global in **all11 instances**, and **all19 complete canonical
JSON values plus every byte of every blob**. The negative control exercises
actual published registry/codec/armRunLoop/onRestored: corrupted run-loop JSON
with unchanged empty standard DIGS fails before STEP; intact data passes;
all19 serializers complete in each case. No1440 shortcut is used. The restored
game then advances **exactly40,4999→5039**, matches the original's observed
owner/resource/town state at5039, and normally QUITs. This is a strict usable
current-module checkpoint, not full A/C/R continuation equivalence.

## Custody and remaining gates

Original usage is **5,123/5,200 advances,12/16 choices,6/6 PNGs**, approximately
three minutes of game scope, within40minutes. All24 explicit input edges are
balanced and consumed in order; final queue/buttons0. Native fixture,original
and restore all normally QUIT0. Root,keeper,tested independent finite detached
watchdog,supervisors and board watcher join; EOF/gzipCRC/fsync checks pass;
recorded owned PIDs are nonrunning. Two weighted slots1/2 release, with a
finite900-second admission, dynamic latest-Heroes priority,global3 slots and
no preemption. Minimum game-sampled free/home is1,656,565,760 bytes; closure
checks retain later disk observations above1.5GB. No foreign cleanup occurs.

Three offline preparation errors are retained: the compiler scope correctly
refused a runtime-module read; one invocation named a nonexistent script; one
assertion confused base and twin global counts. Corrected offline checks pass
before the native game fixture. No game/restore failure, UNKNOWN, retry or
closed-endpoint contact occurs.

**CPU/FPS are null.** A/C/R, input-bearing strict FULL WARP with complete END
and presentation/guest-time denominators, quiet repeated V8/SpiderMonkey CPU
receipts/native disassembly, browser/default-Worker input/audio, renderer parity,
broad correctness and distribution/package gates remain **OPEN**. Local
readable Latin UI under the published CP932 module is not Japanese-language
or Windows pixel-equivalence qualification. No heavy capture,timed benchmark,
agent/worker spawn,public deployment or temporary box occurs. Box ID,state,
expiry,create/delete times and stop receipt are all null.

Unique per-app entry:
`scratch/perf-suite/heroes3_demo/current-main-shared-gdi-gameplay-and-save-20261207T1488.json`.
Exact Git/diffs,owned-input recovery,publication receipts and artifact seals
are retained; `result.json` is last. Release ownership and stop this one-game task.
