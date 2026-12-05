# Heroes III: Orrin embarks in the purchased boat

Orrin boarded the boat purchased at the Shipyard in the preceding qualified
run. I personally viewed the before screen with the hero on land beside the
boat, then the after screen with the land sprite gone and Orrin's red flag on
the boat. Hovering the boat identifies “Orrin the Knight.” This is one new
useful embarkation. Wood remains 10, gold 22,500 and the date Day 3. No sailing,
combat, victory or repeated chest/obelisk/Hut/passive-income progress is claimed.

Evidence: `scratch/runs/heroes3-progress-20261205T0243/`. All guest actions
used original controls solely for Windows 98 emulator compatibility. There
were no patches, cheats, forced guest calls, WARP or CPU captures.

## Exact continuation and normal controls

The initial normal restore used S16662 from
`scratch/runs/heroes3-progress-20261205T0231/new.wasnap`, SHA-256
`3edd88a5f9e74fd950ad1d2692ca8a8a5acc14cf57322dec4d3fb7887ab8ae05`,
using that run's `restore/command.json`. The unchanged retained
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm` has SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All 33 media, recipe and predecessor pins matched before launch and after
closure. Qualified and open-comparison inputs remain retained unchanged;
no input was archived or removed, and no media/module/checkpoint was copied.

The CLI used Node 20.20.2, cooperative threads, 800×600, 200,000-block batches,
one thread slice and explicit 100-ms ticks. Only the non-execution batch limit
was raised from 20,000 to 30,000 to leave room for normal save/reload controls.
Admission Git identity and relevant binary diff are retained. The module is
exact; full runtime JavaScript source-read provenance in the changing shared
checkout is unknown.

The before view at S16666 showed Orrin on land beside the purchased boat.
Two ordinary held clicks at (375,270), followed by 250 settling batches,
embarked him by S17004. The map recentered, his land sprite disappeared and
the red flag appeared on the boat. Hover at (306,267) identified Orrin.
Selected captures preserve both states and the hover identification.

## Authentic save, reload and new checkpoint

S opened Save the Current Game. SAVE, overwrite confirmation and the actual
“NEWGAME saved successfully” dialog were recorded and personally viewed.
The game's unmodified `c:\games\newgame.gm1` was exported as
`authentic-newgame.gm1`, 34,963 bytes, SHA-256
`0bc2a0fabb33014732483476ed3637c8046de283202f89c347e5e2924e5a84e6`.
L, confirmation, the NEWGAME.GM1 row and LOAD normally reloaded it. I personally
viewed Orrin aboard the boat with wood 10, gold 22,500 and Day 3 after reload.

The normal snapshot-control save completed at **S18506**, done:true, without
refusal; the actual file and completion ACK were observed before quit.
`new.wasnap` is 72,668,586 bytes, SHA-256
`22b40aa4a7611431b17c0da604fe80cb55ed387115444085ea0e6f54c2fa5da2`,
with the same module, 19 host parts and 71 instances. The source continued
20 batches to S18526. A separate actual normal `--snapshot-load` restored
S18506 and advanced 20 batches to **S18526**. I personally viewed the restored
embarked Orrin and unchanged resources/date. `restore/restored.png` is
byte-identical to `game/checkpoint-plus20.png`: 840,945 bytes, SHA-256
`770aafdf7467cdecdd8feaf18df2f0c85fe42fe587ce675eaa60efbaf4fdd613`.
This verifies the visual continuation; full memory/host equivalence is not
claimed. Continue with this run's `restore/command.json`, `new.wasnap` and
the unchanged retained module.

## Closure and storage

Both source and restore closed with guest/native/outer exit 0, output EOF,
quit acknowledgement, no tracked leaks and all tracked PIDs absent. Each
used one weighted emulator slot (source 2, restore 3); losing waiters were
cancelled and slots released. Admission was finite at 900 seconds, with
finite native supervision. There was no failed/unknown runtime, failed
restore retry or automatic-review rejection. One early image inspection
preceded file creation and was corrected after completion; the global checker
also initially threw for its existing unrelated errors, then its output was
reduced in memory to compact counts. Neither involved another guest run.

Local evidence is about 82.5 MB before finalization, under the hard 100-MB
cap. The 95-MB before-write guard is preloaded into the controller and guest;
its oversized-write negative check passed without creating a file. It guards
synchronous writes, including snapshot chunks, rather than every stream write.
The compact final checker covers all retained bytes and reserves finalization
space. No rejected temporary cleanup was touched. Actual disk remained above
6 GB (sampled minimum 8,846,389,248 bytes), and the full 2,455-MB fleet
reservation passed above that floor before launch. The global evidence scan
reports 201 historical reference errors; this is not a global pass. Own
references and schema are checked separately before result publication.

No production code changed, so publication is documentation-only without a
build. No workers, obsolete ordinary-budget lock, remote box or additional
watcher fleet was used. Box ID/state/expiry/stop receipt are all null. The
owned board watcher and ownership are released before `result.json` is written
last, then this single task stops. Evidence includes exact input/new-output
hashes, commands/ACKs, metadata, native receipts, Git diffs and own-note patch.
