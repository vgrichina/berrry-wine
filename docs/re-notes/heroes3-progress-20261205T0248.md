# Heroes III: Orrin sails south to the flotsam tile

Orrin sailed from the purchased boat's Shipyard berth to the flotsam tile
beside the wreck. I personally viewed the restored before frame, the pending
route, the changed boat position and the settled after frame. The debris is
absent afterward. This is one new useful sailing action; no resource award,
combat, town capture or victory is claimed. Previous chest, obelisk, Hut and
passive-income progress is not recounted.

Evidence: `scratch/runs/heroes3-progress-20261205T0248/`. Original guest
controls were used solely for Windows 98 emulator compatibility, without
patches, cheats, forced calls, WARP or CPU capture.

## Continuation and normal controls

The initial normal restore used the exact S18506
`scratch/runs/heroes3-progress-20261205T0243/new.wasnap`, SHA-256
`22b40aa4a7611431b17c0da604fe80cb55ed387115444085ea0e6f54c2fa5da2`,
and its `restore/command.json`, unchanged. The retained module remains
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The recipe uses Node 20.20.2, 800×600, cooperative threads, 200,000-block
batches, one thread slice and explicit 100-ms ticks. Git identity and the
relevant binary diff are retained; complete runtime JavaScript source-read
provenance in this changing shared checkout is unknown.

At S18510 Orrin was aboard the boat beside the Shipyard, wood 10, gold
22,500, Day 3. Two normal held clicks at (334,377) plotted the flotsam route
but did not move him: embarkation had consumed his movement. E ended the
turn normally. After 1,750 settling batches, S20556 showed Day 4 and gold
23,000. That passive 500 gold is not new progress. A held click at (334,377)
then sailed south. S20850 showed the changed boat position and recentered
map; S21100 confirmed the settled position and absent debris, wood 10 and
gold 23,000. No resource increase occurred from the flotsam interaction.

## Authentic save and checkpoint

S opened Save the Current Game. SAVE, overwrite confirmation and the actual
“NEWGAME saved successfully” dialog completed. The exported unmodified
`c:\games\newgame.gm1` is 35,821 bytes, SHA-256
`9e73dfd2a7dd1180c4aedcb1cad114796cd45e3531a49611f3950f9ab6b883f7`.
L, confirmation, the NEWGAME.GM1 row and LOAD reloaded it normally. I
personally viewed the sailed position, wood 10, gold 23,000 and Day 4 after
that reload.

Normal snapshot-control save completed at **S22577**, done:true with no
refusal; both the actual file and completion ACK were observed before quit.
`new.wasnap` is 83,306,532 bytes, SHA-256
`4101ade4c8784be045a10d5fed84b88d973056e5e51c20edc5a38d5d268ca014`,
with the same module, 19 host parts and 84 instances. The source continued
20 batches to S22597 and closed with guest/native/outer exit 0, output EOF,
quit acknowledgement, no tracked leaks and all tracked PIDs absent.

The separate actual normal `--snapshot-load` restored S22577 and advanced
20 batches to **S22597**. I personally viewed Orrin's sailed position, wood 10,
gold 23,000 and Day 4. `restore/restored.png` is byte-identical to the source
`game/checkpoint-plus20.png`: 882,844 bytes, SHA-256
`f0db64b5256b729725e1157749d9b8f5de2a00a5dedebc124428feb085e4aa2d`.
This verifies the visual continuation; full memory/host equivalence is not
claimed. Continue with this run's `restore/command.json`, `new.wasnap` and
the unchanged retained module.

Both scopes closed with guest/native/outer exit 0, output EOF, quit ACK,
no tracked leaks and all tracked PIDs absent. Each acquired one weighted
emulator slot (slot 1), with finite 900-second blocking admission and finite
native supervision; losing waiters were cancelled and all slots released.
There was no failed/unknown runtime, failed restore retry or automatic-review
rejection. A local size-count command had a syntax typo and was corrected;
it did not affect a guest process.

## Storage and scope

All 36 retained input pins matched before launch and after closure. Qualified and open-comparison
inputs remain retained; none was archived or removed. No media, module or
checkpoint was copied. Selected before, Day 4 baseline, settled sailing,
save-success and reload screenshots are retained. Eight intermediate output
screenshots were pruned to reserve space; their identities and reasons are
recorded in `intermediate-output-pruning.json`. No input or peer asset was
pruned, and prior rejected temporary cleanup was untouched.

The hard local cap is 100 MB including finalization. A 95.5-MB synchronous
before-write guard reserves 4.5 MB for finalization; its oversized-write
negative check passed without creating a file. It guards synchronous writes,
including snapshot chunks, rather than every stream write. The compact final
checker accounts for all retained bytes: about 90.6 MB before finalization.
Admission had 8,750,911,488 bytes free:
the full 2,455-MB fleet reservation left more than 6 GB. Native disk monitoring
kept the 6-GB floor, with sampled minimum 8,505,909,248 bytes. No obsolete ordinary-budget lock, worker, subagent or
remote box was used; box ID/state/expiry/stop receipt are all null.

The global evidence scan reports 201 existing reference errors, 25,799 missing
references and 1,283 invalid records across 1,920 runs; this is not a global
pass. Own references and schema are checked separately before publication.
No production code changed, so documentation-only publication needs no build.
Evidence includes exact Git identity and relevant binary diffs, the owned
new-note patch, commands/ACKs, metadata, input/output hashes and native receipts.
The owned board watcher and ownership are released before `result.json` is
written last, then this single task stops.
