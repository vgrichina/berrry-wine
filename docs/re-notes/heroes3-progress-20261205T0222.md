# Heroes III: new Hut of the Magi visit

Orrin visited the Hut of the Magi beyond the completed southern obelisk and
Puzzle Map. I personally viewed the new magician dialog and the additional
terrain revealed after accepting it. This is one new useful object interaction;
neither chest, the obelisk, nor Day 2's passive income is counted again.

Evidence: `scratch/runs/heroes3-progress-20261205T0222/`. All interaction used
original guest mouse and keyboard controls solely for Windows 98 emulator
compatibility. No patch, cheat, forced guest call, WARP or CPU capture was used.

## Exact start and new action

The qualified start was S10666 from
`scratch/runs/heroes3-progress-20261205T013014/new.wasnap`, SHA-256
`b3b707ebd5ba123d61604a6c17af43c3cec730cfe477144e56143860906bcca4`.
Its `restore/command.json` supplied the execution flags. The unchanged retained
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm` has SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All 24 media hashes and the predecessor checkpoint/module/authentic-save pins
matched before execution and again at closure. No retained input was replaced,
archived or removed.

Node 20.20.2 ran cooperative threads, 800×600, 200,000-block batches, one thread
slice and explicit 100-ms ticks. Admission Git identity and the relevant binary
diff are retained; complete runtime JavaScript source-read provenance in the
changing shared checkout is unknown. Module identity is exact.

The actual normal restore first continued four batches to 10670. Hovering at
(335,141) identified **Hut of the Magi** at 10700. Two ordinary held clicks there
and 300 settling batches reached the new dialog at 11088: the magician tells
Orrin of places near and far which may aid his journey. Accepting at (400,382)
and settling 180 batches produced `game/magi-reveal.png` at 11312. Previously
hidden terrain became visible to the east and on the minimap. I personally
reviewed both the dialog and this reveal. Orrin remained on Day 2 with 23,000
gold; no additional reward, combat, or victory is claimed. The later screenshot
named `hut-visited.png` hovers Oak Trees; it is not a visited-status assertion.

## Authentic save and checkpoint

S opened Save the Current Game. SAVE, overwrite confirmation, and the actual
“NEWGAME saved successfully” dialog were recorded. The game's unmodified
`c:\games\newgame.gm1` was exported as `authentic-newgame.gm1`: **37,895 bytes**,
SHA-256 `25d4410ec26095279bb194b5a22b08dad6dd01b2db5e826e1b241c1904f31544`.
L, confirmation, the NEWGAME.GM1 row and LOAD normally reloaded it at 12838.
I personally viewed Orrin at the hut with the revealed terrain retained.

Normal snapshot-control save completed at **S12864**, done:true, no refusal.
`new.wasnap` is **52,656,895 bytes**, SHA-256
`c8645ace1d8f839b963830733b119b66044aa189517e03ba9eff946c5c92a9d1`.
Its metadata names the same module, 19 host parts and 46 instances. Metadata
inspection alone is not runtime validation. Save completion and the actual file
were observed before quit; the source continued 20 batches to S12884.

A separate actual normal `--snapshot-load` restored this new checkpoint and
continued exactly 20 batches to **S12884**. `restore/restored.png` is byte-identical
to `game/checkpoint-plus20.png`: **833,966 bytes**, SHA-256
`9b69f3a8a43f548c327ed5bac81fd36e06675a2cad059598d8244938fe7d7012`.
I personally viewed the restored map, hero, revealed terrain, Day 2 and gold.
This verifies the recorded visual continuation; no full-memory or host-state
equivalence is claimed. Resume with this run's `restore/command.json`,
`new.wasnap`, and the unchanged retained predecessor module.

## Closure

Both guests acknowledged quit, exited 0 and reached both output EOFs. Both
finite native supervisors and outer launchers exited 0, leaked:false, with all
tracked PIDs absent. Each actual runtime used one weighted slot (slot 3); losing
slot waiters were cancelled before guest execution and all slots are released.
There was no failed or unknown runtime and no failed restore retry.

The run-owned verification checks all 27 retained pins, new file identities,
paired command/ACK journals, module/checkpoint metadata, actual normal restore,
byte-exact continued PNG, process closure and the evidence cap. The global
evidence scan's unrelated legacy errors are recorded separately and are not a
global pass. Evidence remains below 100 MB (about 63 MB before finalization),
with sampled free disk at least 9,403,162,624 bytes, above the actual 6-GB floor.
No ordinary-budget lock, remote box or worker was used. Box ID, state, expiry
and stop receipt are all null. No production code changed; only this owned note
is committed, so no build is required. Publication uses immediate pinned-SSH
pull/push. Ownership and the board watcher are released before `result.json` is
written last, then this single task stops.
