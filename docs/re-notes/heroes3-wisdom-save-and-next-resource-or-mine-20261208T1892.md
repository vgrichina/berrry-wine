# Heroes III: Wisdom save restored; no safe new object within current movement

The sole restored session closes 1884's fresh runtime restore gate PASS, but
**earns no new object visit or saved progress**. Orrin remains at (13,20,0)
with 896 movement, 12 Pikemen and 15 Marksmen. Highcastle remains owner0 with
14 Pikemen; its entire 352-byte record and all other town records are unchanged.
Resources remain six stocks of10 and16510 gold, calendar Month1/Week1/Day3.
Normal QUIT is acknowledged, exit0, all physical/async inputs UP, queue/buttons0.

The precise local blocker is
`H31892-NO-QUALIFIED-SAFE-NEW-OBJECT-WITHIN-896-MOVEMENT`.
Fresh ordinary hovers and seven personally reviewed PNGs establish:

- **Wood (8,19)**: live hover names Wood, actual packed tile matches,
  action-1 and grid `[8,19,0,0,79,2]`; no reachable bit.
- **Sawmill footprint (10,17)**: live hover names Sawmill, action-1,
  grid `[10,17,0,0,53,2]`. A creature is visible next to its approach;
  creature tile (9,18) is type54 with cost482. No safe entrance is qualified.
- **Shipyard footprint (21,21)**: actual hover names Shipyard but action-1.
  A further hover at (21,22) names ordinary ground and preserves Orrin/path.
  No safe entrance route within the budget is established. This is not an
  exhaustive search of all Shipyard entrances or all map objects.
- **Witch Hut (14,23)**: actual hover names Witch Hut. One balanced click
  plots nine nodes, in travel order14,20→15,20→16,21→17,22→18,23→17,24→
  16,24→15,24→14,23. All are revealed land terrain2, without a monster tile
  on that path. The current grid cost1105 exceeds896 by209; the reviewed
  arrows turn red before the destination. Travel is never ordered.

There is no EndTurn, battle, guest travel, chest interaction, Fountain reward
or Scholar/Wisdom replay. No new consequence means zero original save requests,
zero reserve requests and no new snapshot. The unchanged1884 FIRST8555 remains
recovery. No emulator defect is established. The local movement/qualified-route
blocker is distinct from a claim that every possible object is unreachable.

Ordinary guest inspection and balanced input are Windows98 emulator
compatibility engineering. No forced guest calls, memory writes, teleport,
extra guest poll, queue clearing or fabricated ACK occurs. This is one fresh
single-task worker; no agents or workers are spawned. Foreign WIP and automatic
review rejected actions **and parts** remain untouched.

Evidence: `scratch/runs/heroes3-wisdom-save-and-next-resource-or-mine-20261208T1892/`.
Per-app entry:
`scratch/perf-suite/heroes3_demo/wisdom-save-and-next-resource-or-mine-20261208T1892.json`.
The unique note is the only tracked change. Run-specific helpers/evidence remain
ignored, with owned input patches and recovery instructions. No maintained code
change or new locked-build claim; CPU/FPS are null. No heavy capture,WARP,timed
benchmark,download,media/source-tree copy,foreign cleanup or deployment occurs.
No box is created: ID,state,expiry,created/deleted and stop receipt are null.

## Exact restore and native qualification

Input is [1884's Scholar/Wisdom checkpoint](heroes3-post-fountain-new-land-object-20261207T1884.md),
`original/earned-post-fountain-new-land-object.wasnap`, FIRST8555,
31967058bytes, SHA256
`97f82b207ba04b3caf84c20c1678f955e2e5a7d184a305db31a423350cfcd124`.
All309 sealed1884 artifacts authenticate before reuse and after completion.
1880 preparation and the actual controller are reused through1884's sealed
helpers, with own audit paths initialized before imports.

Earning source9e079652ff4ca1e7194c1c96a41840e3ebf44591,
canonical1815137874ffdbc226eb5262d75464a3c01aa2d695f0db2b6552c8b1f88547b1,
twin eea62113de46c09c73c12ae4c51d661677ab901d219fcb7494dd155002e93250,
Node24.22.1 and all24media remain exact. Arguments preserve200000-block batches,
cooperative threads,one thread slice,explicit batch100ms clock,800×600 software
DirectDraw,repaint50. No current-main equivalence or remint is claimed. Existing
missing shell32/ole32 PE warnings remain in stderr.

At actual onRestored AFTER ALL serializers BEFORE STEP or diagnostic reset,
every512MiB byte including zeros, all34×4415 mutable globals in actual ordered
META kind/tid identities, and all19completecanonicalJSON/everyblob match.
Memory and globals are checked again after serialization. Exactly40 neutral
advances reach8595. This closes1884's fresh actual restore gate PASS. Counts
and identities derive from input META; the output-save inspector independently
derives every new count/order from its own META, exercised by native controls.

Eleven focused native checks pass: source/module/input pins,scoped loader,
actual main FD and explicit-empty-env/execArgv Worker FD,timers,query shapes,
observer idempotence,equal-DIGS corruptRunLoopJSON negative after every serializer,
saveACK negatives,growing real-instance/global positive with omission/corruption
negatives,and bidirectional mailbox checks. No failed native scope occurs here;
1884's earlier preserved failure is unchanged.

Both actual request AND response producers publish unique pending writes with
fsync/close/atomicrename/directoryfsync. Actual delayed120ms partial1048593-byte
writes in both directions pass two concurrent reader processes, which join.
FalseACK,corrupt/incompleteJSON,closed scope and finite deadline controls reject
without resend. The SAME1796 input helper qualifies all13 planned points,
43completedWndProc edges,all13hovers,Enter/Escape,pending-after-two,bounded
160adv/45sec ordinary settling,postreleaseSTEP and allUP/queue0. Native FIRST
and BEST separately ACK,save at actual quiet points,+40 and pass complete offline
proofs. The native lifetime survives65sec across tool return. Original traces
prove ordered dequeue/dispatch entry, not unique enqueue IDs or completed
original WndProc returns.

Usage:208/1500 advances,1/24 balanced choice gestures,6cadence operations,
8explicit edges,7/12PNGs,inside30minutes. Finite900 latestONEHeroes admission
holds two weighted slots2/3,global3,both admission filenames,no preemption and
1.5GB floor,then releases in finally. Root,keeper,independent PID-qualified
finite watchdog,supervisors and board helpers join. Native and original normal
QUIT,known-process closure,EOF/gzipCRC/fsync and no-leak checks are retained.
No further admission occurs. Historical1152/1164/1176 saves are not scanned.

StrictSSH explicit-own-path commit/pull/push,exact Git,relevant excluded binary
diff,owned-new-file patches,recovery recipe,artifact seals and official own-run
checker accompany result.json LAST and matching per-app entry. Ownership is
released and the single-task worker stops.
