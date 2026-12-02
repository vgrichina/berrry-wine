# Elasto Mania: apple collected; return ridge failed, 2026-12-02

Evidence: `scratch/runs/20261202-elasto-apple-flower-return/`.
**Flower completion was not achieved.** One fresh original Warm Up ride
collected the apple, landed upright after a braked descent, crossed the middle
ridge, then tipped forward and reached the explicit **You Failed to Finish!**
menu. I personally reviewed the apple before/after and the failure response.
No flower contact or successful finish response was observed. Failed riding
does not establish an emulator defect; no source fix was made.

This is compatibility engineering for the Windows 98 WebAssembly emulator.
The original manual (`Elma/Readme.txt`) specifies Up acceleration, Down wheel
braking, Left/Right rotation and Space reversal; food disappears on contact,
and the flower works only after all food is collected. Only ordinary controls
and maintained between-batch CLI stepping were used. No guest patch, cheat,
foreign save, stale process, historical module, snapshot, WARP or browser was
used. The original registered media and `state.dat` remain byte-identical.

## Fresh build and admission

Read `CLAUDE.md`, current `AGENTS.md`, Dashboard requests, game notes and
`elasto-first-flower-20261202.md`, plus the original manual. Only new task
paths were claimed; foreign WIP was preserved. The full flock build and
maintained control-session test passed before gameplay. The build native
receipt reports exit 0, no leaks, sampled minimum free 1,541,832,704 bytes.

Initial admission had 1,545,703,424 bytes free against 1,539,000,000 required:
1,520,000,000 guard + 4,000,000 total selected evidence + 3,000,000 module
reserve + 12,000,000 build workspace reserve. Launch and immediate pre-spawn
checks passed again at 1,541,132,288 and 1,541,111,808 bytes. The build writes
combined WAT in place and publishes modules through temporary files; the
workspace reserve is additional to the evidence/module reservation.

Preparation HEAD: `d2e995563a4a2a0d345b160abf63e355651a42bd`.
Fresh explicitly executed module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
2,624,624 bytes. Allowed DirectX source remained
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Git plus compressed binary/new-file patches, compiler facts and media pins
provide recovery; no source-tree or media copy was retained. This records
the shared dirty checkout, not an audit of every concurrent runtime read.

## Actual route

`commands.ndjson`, `queue.ndjson`, `game.log` and the selected PNGs retain the
actual route. All 183 requests have successful CLI acknowledgements; key
edges balance. `command.json` records registered `elasto_mania`, explicit
fresh module, 200000-block batches, tick 16, copy-superops, seed 42, 640×480,
cooperative scheduling, frozen control stdin, 880-second/20000-batch bounds.

Enter at 120/121, 260/261 and 400/401 selects player san and Play. Fifteen
one-batch Up pulses starting 540 select **1 Warm Up** at 690. Enter 690/691
loads the level; batch 1050 shows the original flower and starting bike.

Outbound: Space 1050/1051; Up 1060..1165; Right 1165..1171; coast to 1240;
Up 1240..1280 and 1280..1310; Right 1310..1314; Up 1314..1334 and
1334..1349. The apple is visible at 1334 (`03-before-apple.png`) and gone
at 1349 (`04-apple.png`), personally reviewed.

Return uses ride 4's brake schedule: Down 1349..1465; Space 1349/1350;
Right 1350..1356 and 1370..1373; Left 1425..1431. At 1465 the bike is
upright (`05-land.png`). Up 1465..1480 and coast to 1495 reproduce the
upright return slope. Left 1495..1499 lowers the front wheel; coast to 1510.
Up 1510..1525, 1525..1550, 1550..1570 and 1570..1585, then coast to 1595,
cross the ridge upright (`11-ridge-crest.png`). This is farther along the
return than the predecessor's final moving capture.

Left 1595..1598, Down 1598..1615, Right 1615..1620, coast to 1628,
Right 1628..1638, coast to 1648, Right 1648..1654 and coast to 1664 fail
to stabilize the forward tip. `15-recover-valley.png` shows the last new
riding scene at 1664; the 1676 capture after Right 1664..1676 is identical.
At 1756, `17-outcome.png` explicitly says **You Failed to Finish!**
The precise failure contact is not established by these discrete captures.
The crest correction/braking sequence is not a proven safe return recipe.

## Terminal closure and limitations

The single native scope ran 17:49:59.799..17:53:05.600 UTC, holding slot 1.
The integrated native-supervise monitor fired at 1,518,678,016 bytes free,
above the 1.5 GB hard floor, and terminated the driver/game group. Its receipt
reports SIGTERM, `terminated: disk low space`, `leaked:false`, 742 disk
samples. Its disk monitor stopped when termination began, before the final
native receipt; it does not prove continuous sampling through the last close.

The outer exec closed 143; its launcher-close and driver/game-close JSONs are
missing. Their exact exit/EOF details remain unknown. Offline PID checks
confirm the recorded runtime/build processes absent. No ordinary quit is
claimed. The last retained ACK is the batch-1756 failure capture.

A proposed ordinary Play Again was refused locally because the native
terminal receipt already existed: it appended no packet and sent no guest
request. There was no second ride, restart or post-terminal endpoint contact.
Selected personally viewed milestones are retained; intermediate image hashes
and the selection decision are recorded separately. Total evidence is below
4,000,000 bytes excluding the fresh module. `result.json` is written last.

The immutable nested
`scratch/perf-suite/elasto_mania/apple-flower-return-20261202/elasto_mania/recipe.json`
is PREPARATION only. Default measurement loading refuses it; explicit
preparation loading passes. Prior canonical files remain unchanged. No new
qualified recording, inherited timing, CPU/FPS claim or support promotion
exists. No workers, Wine reference, deployment, rejected-action retry or
benchmark box occurred. Box ID/state/expiry/create/delete/stop receipt are
all null. Ownership is released after publication of this note.
