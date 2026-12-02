# Heroes III map-object inspection, 2026-12-02

One fresh original run reached the adventure map, collected 1,000 gold,
and identified three visible objects through the game's rollover bar.
**No neutral creature was identified and no encounter or combat consequence
was reached.** This is an incomplete combat objective, not evidence of an
emulator defect or a reason to promote the game.

Evidence: `scratch/runs/20261202-heroes3-map-creature-encounter/`.
Task T-c2; app `heroes3_demo`; candidate `heroes-3-demo-installer`.
Controls were ordinary guest input inside the Windows 98 emulator.

Before launch, I read the game notes, the earned-chest-to-combat note,
Dashboard requests, workflow and CLI documentation, and the original
Readme and HEROES3.HLP. I personally viewed the retained chest4913 and
southernmap6184 captures. The original manual distinguishes the horse
movement cursor from the sword cursor and says rollover text identifies
objects; right-click information can identify wandering creature types
and approximate numbers. This run used rollover inspection, not cursor
shape, for its object conclusions.

The original adventure map was personally inspected at batch 4700.
Two held clicks on the visible chest at (368,312) reached its actual
reward dialog at 4968. Selecting gold at (336,365) and accepting at
(400,477) produced **21,500 gold**, visible at 5211. Subsequent pointer
inspection established these labels:

| Batch | Guest coordinate | Observed rollover |
|---|---|---|
| 5211 | (350,100) | Griffin Tower (Not visited) |
| 5236 | (160,289) | Fountain of Youth (Not visited) |
| 5311 | (400,375) | Shipyard |

The tower is a dwelling, the prominent figure is a Fountain of Youth,
and the wooden structure is a Shipyard. None establishes a neutral
creature stack. The southern canopy probe at (367,443), batch 5261,
read **Oak Trees**; probing below it at (367,465), batch 5286, produced
no identifying label. Its building-like appearance remains insufficient
to identify another object. No attack, joining, fleeing, damage or victory
is claimed. No further travel was chosen without an identified target.

All seven full-size temporary captures were personally viewed and then
removed. Two selected 320×240 full-image RGB332 reductions remain:
`figure.png` and `wooden-object.png`. I also personally viewed the selected
reductions. They show scene context; their tiny text is not retained
full-resolution text evidence or a pixel-parity reference. Capture hashes,
command/ACK records and the discarded-image identities remain available.

The single supervised 2400-second build-lock request began at
21:20:36.876Z and retained its queue place until admission at
21:36:39.147Z. Its sole measurement was **9,058,893,824 bytes free**, above
1,519,451,024 required: the actual 1,500,000,000-byte floor, 19,201,024 bytes
of build/transient workspace and 250,000 bytes of retained evidence.
The stable lock covered the full build, maintained provenance checks and
the one original game. One default-memory slot was held; bigMemory was
not used.

The build passed with 152 compiler inputs. Recorded source is main
`3c5cff53d27ef4baec9681491cd6a110ec760f77` plus the retained compressed
binary diff and new-source patch. The actually compiled module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 345 runtime file observations matched postflight; the observer does
not cover callback-style `fs.readFile`, so this is not every media read.
All 24 original-media pins and seven canonical performance pins matched.
No module, facts or media was copied.

The prepared limits were CLI600/native660, at most eight inspections,
three travel segments and three combat actions, with decisions stopping
before the reserved quit window. Before every command the controller
checked actual native ancestry, child process state and terminal receipts;
request publication also checked the actual process state. All **92
commands received matching ACKs** and held buttons were balanced. Explicit
quit was acknowledged at batch 5311. At 21:43:58.434Z the child closed
with code 0 and both stdout/stderr EOF recorded; stdin end is recorded.
Build, game and queue exited 0 with noLeaks, and all tracked processes are
nonrunning. The sampled 100 ms game disk minimum was 8,855,511,040 bytes,
without a floor trigger or monitor failure. Build and slot locks released.

Source-only production-input and control-session checks passed, as did
the focused provenance, media/perf, ACK, containment and closure checks.
The repository-wide evidence scan reports 97 foreign containment errors
and 61 foreign missing references; those unrelated records were not edited.
Only this note is published; run metadata is written last. There was no
restart, imported state, snapshot/WARP creation, performance measurement,
download, speculative patch, guest-state edit, worker or Boat box.
Box ID/state/expiry, creation/deletion times and stop receipt are all null.
