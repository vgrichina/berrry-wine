# Heroes III: Puzzle Map confirmed; chest route grounded, unsafe next day retained separately

The sole restored original visibly opens the **Puzzle Map**, and its visible
checkmark returns to the adventure map with arrival action cleared. The
nearby **Treasure Chest at (16,26)** is grounded by its actual hover label
and four-node offered route. **The chest is not reached or collected.**
Ending Day 4 allows AI Gem to capture undefended Highcastle; the Day 5
seven-day town-loss warning is real. That continuation is diagnostic only.
The preferred new earned save is FIRST, still on Day 4 with owned Highcastle
and the Puzzle Map open. The predecessor BEST remains unchanged.

Evidence: `scratch/runs/heroes3-obelisk-map-settle-and-next-land-object-20261207T1332/`.
This is Windows 98 emulator compatibility engineering through ordinary guest
inspection and balanced mouse/keyboard input. No production code changes,
guest patching, right-button input, heavy captures, WARP or timed benchmarks.
Predecessor: [1328 earning and unresolved UI](heroes3-western-shore-renewed-turn-and-land-route-20261207T1328.md).

## Exact input and restore

Input is 1328's `original/best-earned-day-four-obelisk-visit.wasnap`, S8723,
25,767,619 bytes, SHA-256
`89cca47c53dc44a4c4d9090b7e3372dff7d9bb4bc25613b46f493272c9288ae3`,
earned by `29a15bd0fdadf012ee2c4fc82448b834df97b54a`, also entry HEAD.
Historical runtime base remains `18f0750df965492f16adc0e9cef29d26ae1d0cc5`,
original compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Git runtime/compiler changes to entry HEAD are only the published scoped
loader and its test. Foreign WIP is excluded, never adopted.

Retained base wasm SHA-256:
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
snapshot twin:
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Both exact modules and all 24 media pins match. The published scoped Git
helper hash `8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
passes actual Node 24 focused CJS/sync/callback/promise, refusal, empty Worker
inheritance and scope-isolation checks. Sequential one-blob-at-a-time audit
matches all 6,152 original OID/size/SHA pins. Inventories hold metadata only;
there is no eager source archive, inherited unrestricted helper scope,
mutable fallback or source-tree copy. Runtime reads are individually audited.

The unchanged predecessor observer explicitly imports `node:crypto`, hash
`7f963ce2f5b896d70004d4a4cc633e00ecec8cab3b8ec2762116c3c44150691d`.
Before STEP it proves every saved and zero page across **512 MiB**, all
**41 instances × 4,415 globals**, and every canonical digest of all **19 host
parts**. Native fixture proofs are reused, not rerun or relabelled as new.
Initial 40 advances reach S8763; 120 more reach the actual Puzzle Map at
S8883. PNG02 explicitly shows its title and puzzle artwork. Cached obelisk
hover text is not a refreshed visited-state proof.

## Earned UI and continuation limits

FIRST saves at **S8884**, then execution continues through S8923 and onward
to S9027, more than 40 advances after the save. Balanced left input at the
visible checkmark (702,554) closes the map. At S9027 action is **-1**, queue
zero; old nine-node path storage remains, so it is not claimed cleared.

At camera (11,20), hover/click (176,216) identifies **Treasure Chest** at
(16,26). S9073 offers `16,26 ← 17,26 ← 18,27 ← 19,28`, cost **482**, against
455 movement. Intermediate cells are ordinary path decoration (type 3).
PNG04 shows the chest label and next-day path marker. No guard is attacked.

The visible End Turn button produces the actual unused-movement warning
(PNG05), accepted with balanced Enter. During the AI turn Gem approaches
Highcastle; by S9741 its owner changes from 0 to 3. Player 0 returns by
S9781 with 1,560 movement, unchanged 21,500 gold and intact 12/6 army. PNG06
shows Day 5's actual seven-day town-loss warning. A chest click and balanced
M during that modal do not move Orrin; their consumed input is not gameplay
progress. Balanced Enter dismisses the warning. PNG07 shows the adventure
map with the chest route still pending, Orrin still (20,28).

This End Turn was unsafe in outcome. It must not be repeated from the
preferred save without accounting for Gem and the undefended town. The task
does not claim a new land-object interaction, collection, safe next day,
Day 5 income, refreshed obelisk visited label or complete goal fulfillment.
No new BEST replaces the safer Day 4 FIRST/predecessor BEST.

| Save | Batch | Bytes | SHA-256 | Role |
| --- | ---: | ---: | --- | --- |
| `original/first-earned-obelisk-puzzle-map.wasnap` | 8884 | 26,213,121 | `f64493dbf722d10fae0dea6c355265d2e03ac6e24e4e964ba7a89668703563e4` | Preferred earned Day 4 UI progress; Highcastle owner 0 |
| `original/diagnostic-day-five-town-loss.wasnap` | 9880 | See `saved-literals.json` | See `saved-literals.json` | Diagnostic only; Highcastle owner 3; continued exactly 40 to S9920 |

Independent sparse-container checks cover framing, all 19 host parts,
all globals and canonical hero/resources/army/town literals for both saves.
Fresh strict restores of these new saves remain OPEN; no second original
is started. Future restore must prove full memory, globals and host parts
before STEP, using the exact modules and scoped source helper.

## Closure and evidence

Two weighted slots 1/2 are admitted with finite 900-second queue, no
preemption and explicit priority clearing once no further admission is
needed. Detached root/keeper and independent finite watchdog are ready
before admission; process identity and exit gates precede all requests.
The sole original uses **1,197/1,200 advances**, four counted move/key choices,
seven reviewed PNGs and seven balanced button/key pairs. Fifteen acknowledged
input commands comprise 14 edges and one explicit move. Eighteen non-hit-test
messages are consumed and dispatched in order, including three renderer
generated moves; four hit tests are separately counted. Final queue is zero.

Normal QUIT returns native exit 0. Root, keeper, launcher, supervisors,
watchdog and board watcher join; BOTH EOF, gzip CRC/finish/fsync and
`leaked:false` receipts pass. All known task processes are nonrunning and both
slots close. Actual minimum free /home is recorded in `admission-complete.json`,
above 1.5 GB. Exact Git identity, foreign observational diff, own note/input
patches and recovery checks are retained, with `result.json` written last.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push. No production code change or new locked-build claim is
made. Shared Heroes app notes, Cave1308, BG1320, rejected LF actions **and
parts**, and all other foreign WIP remain untouched. No workers are spawned.
Per-app entry:
`scratch/perf-suite/heroes3_demo/obelisk-map-settle-and-next-land-object-20261207T1332.json`.

CPU/FPS are null; promotion and broader release gates remain OPEN, including
new-save strict restores, actual next land interaction, visited-state proof,
A/C/R, input-bearing strict FULL WARP, browser/Worker input/audio, renderer
parity, quiet CPU measurement and package/distribution. No temporary box is
created: box ID/state/expiry/create/delete/stop receipt are all null.
