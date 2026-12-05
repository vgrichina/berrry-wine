# Heroes III: Shipyard boat purchase

Orrin visited the Shipyard and bought one new boat through the original game's
Build A New Ship dialog. I personally viewed the boat appear beside the hero,
with wood falling from 20 to 10 and gold from 23,500 to 22,500, exactly the
shown price. This is the one new useful object interaction. Neither chest,
the obelisk/Puzzle Map, the Hut of the Magi reveal nor passive income is
counted again. Embarkation, combat and victory are not claimed.

Evidence: `scratch/runs/heroes3-progress-20261205T0231/`. Original guest controls
were used solely for Windows 98 emulator compatibility, with no patch, cheat,
forced guest call, WARP or CPU capture.

## Exact continuation

The initial normal restore used the qualified S12864
`scratch/runs/heroes3-progress-20261205T0222/new.wasnap`, SHA-256
`c8645ace1d8f839b963830733b119b66044aa189517e03ba9eff946c5c92a9d1`,
and that run's `restore/command.json`. The unchanged retained
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm` has SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The 30 exact predecessor/media/recipe pins are listed in `pins.json` and were
checked before launch. All qualified/open inputs remain retained; none was
archived, replaced or deleted.

The native CLI used Node 20.20.2, cooperative threads, 800×600, 200,000-block
batches, one thread slice and explicit 100-ms ticks. Admission Git identity
and relevant binary diff are retained. The module is exact; full runtime
JavaScript source-read provenance in the changing shared checkout is unknown.

The before view at S12868 retained Orrin at the visited hut. Hovering the
nearby wooden building identified Shipyard. Ordinary held clicks plotted the
route, but Orrin's Day 2 movement was exhausted. E normally ended the turn;
finite settling advanced through the AI turns to Day 3, with 23,500 gold.
That passive 500 gold is not new progress. Clicking the plotted Shipyard at
(365,180) reached Build A New Ship. Its price was 1,000 gold and 10 wood.
Clicking the purchase button at (308,433) created the visible boat and deducted
that price. Selected captures preserve the dialog and outcome; I personally
viewed both.

## Authentic save and checkpoint

S opened Save the Current Game. SAVE, overwrite confirmation and the actual
“NEWGAME saved successfully” dialog were recorded. The game's unmodified
`c:\games\newgame.gm1` was exported as `authentic-newgame.gm1`, 34,917 bytes,
SHA-256 `52f9a56845958282d216ee75cc9d09f6f33f4396012a242d574a857c4c10e935`.
L, confirmation, the NEWGAME.GM1 row and LOAD normally reloaded it. I personally
viewed the new boat, Orrin at the Shipyard, wood 10, gold 22,500 and Day 3.

The normal snapshot-control save completed at **S16662**, done:true, with no
refusal, and the actual file was observed before quit. `new.wasnap` is
63,547,669 bytes, SHA-256
`3edd88a5f9e74fd950ad1d2692ca8a8a5acc14cf57322dec4d3fb7887ab8ae05`.
Metadata records the same module, 19 host parts and 60 instances. The source
continued 20 batches to S16682. Metadata alone does not establish a successful
restore. A separate actual normal `--snapshot-load` restored S16662 and
continued 20 batches to **S16682**. I personally viewed the restored boat,
hero, wood 10, gold 22,500 and Day 3. `restore/restored.png` is byte-identical
to `game/checkpoint-plus20.png`: 830,904 bytes, SHA-256
`3707ea9b955ad9d2a4cd52eb94c26b8239ca79c0526cd590601ced0558412371`.
This verifies the recorded visual continuation; full memory/host equivalence
is not claimed. Resume with this run’s `restore/command.json`, `new.wasnap`
and the unchanged retained module.

## Closure

The source guest and finite native supervisor exited 0 with output EOF,
quit acknowledgement, no tracked leaks and its weighted slot released.
The separate restore also closed with guest/native/outer exit 0, output EOF,
quit acknowledgement and no tracked leaks. All tracked PIDs are absent.
Actual runs used one weighted slot each (source 2, restore 3); losing waiters
were cancelled and both slots released. Admission was bounded to 900 seconds.
There was no failed/unknown runtime, failed restore retry or automatic-review
rejection. A mistaken metadata-tool filename failed before inspection; the
correct metadata tool succeeded, without retrying any runtime.
The local evidence cap is 100 MB including finalization, with a 95-MB
before-write guard reserving space. The initial controller’s guard covered
its own synchronous writes; guest write preloading was added for the restore,
so complete pre-write coverage of the original guest is not claimed. The
compact closure check verifies all actual retained bytes including finalization.
No cap was exceeded. Actual free disk remains above 6 GB;
whole-fleet 2,455 MB was reserved above that floor before launch. No ordinary
budget lock, worker or remote box is used. Box ID/state/expiry/stop receipt
are null. No production code changed, so documentation-only publication
requires no build. Verification passed for all 30 pins, new identities, paired command/ACK
journals, normal restore and byte-exact PNG, process closure and cap. The
global evidence scanner retains unrelated legacy errors; this is not a global
pass. Sampled disk minimum was 9,103,437,824 bytes and evidence was about
81 MB before finalization. Ownership and the board watcher are released
before `result.json` is written last, then this single task stops.
