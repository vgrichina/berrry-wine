# Diablo adjacent attack gate and actual player death

Run `scratch/runs/diablo-melee-action-dispatch-and-outcome-20261206T042705/`
obtained an actual combat outcome: **the player entered death mode8 at S5803**.
The terminal normal S5804 checkpoint has player health raw0. Stop-on-death
ended gameplay immediately; only mouse release, checkpoint completion and
ordinary Quit followed. No second original or recovery attempt occurred.

This is Windows98 emulator compatibility engineering on original game
software. Bounded native disassembly and read-only selected fields explain
emulated guest input and game behavior. No guest writes, forced game methods,
monster census, full memory dumps, WARP, media/module copies or workers were
used. No maintained emulator defect was established or changed.

The sole original restored the prior `resume-exact.json` argv unchanged:
S5773 `game2/bounded-fight.wasnap` from the prospective-sender run, SHA-256
`2da463d6c941f6120fd8bfcb74d35ad5d51c5546b43e533b8dfd781ff88957ae`.
The module remained
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Strict live restore compared every byte of 512MiB and all 4411 saved globals
in each of three actual instances. Nineteen host parts restored. Absolute
Node24 v24.18.1 SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and zstd guards covered launcher/native supervisor (same process), controller
and CLI preload. Admission was bounded separately from startup readiness;
ACK timeout remained 55 seconds after readiness.

Fresh hover (280,160) at S5775 selected CARVER43 at (73,63), HP640,
active-list position43, deletion0, exact type-table/definition binding and
reciprocal occupancy44. Player and future coordinates were (73,62); monster
future coordinates (73,63). Native command9 range tests at
`0x4917a3..0x4918dc` require each future-coordinate distance below2, which
these satisfy. Door tile395 was nonsolid; there was no movement attempt.
Known CARVER44 at (74,63) retained HP384 and occupancy45. Only these known
identities, current selection and eight previously grounded local cells were
read. No broad census was taken.

Crucially, `0x60b800` is a queued target parameter, **not player mode**.
Native mode is at `0x60b3a0`; animation frame/length are
`0x60b840/0x60b83c`, and melee hit frame is `0x60bb48`.
Selected offline reads of the source and terminal checkpoints, using the
current generated region mapping rather than a copied emulator base, found:

| Field | S5773 source | S5804 terminal |
| --- | --- | --- |
| Player index / position | 0 / (73,62) | 0 / (73,62) |
| Native mode | 6 | 8 |
| Weapon branch `0x60b8a0` | 0 | 0 |
| Health raw `0x60b960` | 658 | 0 |
| Animation frame / length | 1 / 2 | 1 / 21 |
| Melee hit frame | 9 | 9 |

Each offline checkpoint required only36 selected scalar bytes. Its sparse
MEMM was decoded in RAM; no expanded512MiB image was output. The native death
initializer stores mode8 at `0x48cc7e` and zeros health at `0x48cd8f`.
Mode6 is the block initializer at `0x48c23a`; mode7 is the damage reaction
initializer at `0x48c9fd`. Melee initialization stores mode4 at `0x48bdc3`.

One ordinary attack was planned for held60/released30, with a read after
**every single advance**. It stopped early at held28 on death. The actual
observed progression was:

- S5773/S5775: mode6, block frame1/2.
- S5776..5777: mode6, frame2/2; S5778..5779: idle0.
- S5780..5787: mode7 reaction, frames1..6; S5788..5802: idle0.
- S5803: death8, frame1/21; selection cleared to−1.

Every sampled action queue (25 bytes), target and pending flag remained
zero. No mode1/2/3 walking or mode4 melee animation was sampled; position
and camera stayed (73,62). CARVER43 HP640 and CARVER44 HP384 remained unchanged
in all observations. The physical left button was held at each held sample.
One down/up pair was consumed and entered DispatchMessage. The release was
consumed/dispatched at S5803 before the S5804 save. A capture taken immediately
after queuing release still reports physical held1, because frozen input is
consumed on the next advance; it is not evidence of an unbalanced controller.

**Source-consistent explanation:** adjacent weapon-branch0 selected-monster
clicks at `0x445016..0x445132` issue pending command9 only in idle mode0 or
mode4 after its attack-frame threshold. The mode6 value present at the down
edge fails both mode comparisons (`0x44505e`, `0x445082`) and skips this
attack-command call. Unlike the previously inspected distant target path,
this adjacent path does not queue command9 as a fallback for mode6. Native
hit processing `0x48f1c5` gates resolution on animation frame equal to the
hit frame, then checks the directional neighboring occupancy and calls
`0x48e958`. An unchanged enemy HP sample therefore cannot by itself diagnose
hit-resolution failure when no attack animation/command has been established.

This run shows the click arriving during block, no sampled resulting attack,
then enemy-inflicted player death. It does **not** prove completed WndProc,
execution of that exact static branch, zero transient execution between batch
samples, or why every earlier short sample was unchanged. Holding produced
no sampled repeat after idle returned; no separate repeat-input mechanism was
traced. No full melee cycle reached the hit frame before death, so a failed
hit test or emulator collision defect is not claimed. A screenshot at the
first death frame still resembles the upright prior pose; death is established
by the verified native mode and zero health, not that image alone.

The awaited harmless fixture compiled and executed every exact query
(state, cells, selected monsters, input and action), checked numeric
39/16/73/49 held/released **after advances**, balanced all three planned mouse
coordinates, read `action:snapshot`, observed queued save DONE, then quit0
with both EOFs. This passed before the one original. Source admission pinned
393 files before any transport: complete actual runtime closure, MIDI,
153 matching compiler inputs, all seven build files, `watx-facts.js` and
`build-compile-wat.js`, module/build facts and owned runtime scripts. Actual
137 fixture and141 original loads all match; postflight found no source drift.
Prospective sender instrumentation remained enabled without signal suppression.
Neither scope received an incoming signal; historical sender remains UNKNOWN.

**Normal terminal checkpoint:**
`game2/melee-outcome.wasnap`, S5804, SHA-256
`5b3b59da317888163c00342e4e3393d774876ef5d93521b32aeccb3dd1f9600e`.
It saved DONE before ordinary Quit. Offline verification checked all23 chunks
and trailer, decoded19 host parts, and confirmed512MiB/3instances/4411globals.
The run's `resume-exact.json` is its exact restore recipe;
`resume-source-exact.json` preserves the unchanged living S5773 recipe.
The new save preserves the terminal diagnostic state, **not a living recovery**.
No ordinary recovery UI was established before stopping, and none was guessed.

Totals:31 original advances,2 gameplay choices (hover and attack),4 including
save/Quit;71 matched original requests (max2 advances; limit5),52 fixture
requests (max5). Both native and CLI scopes closed0 with both EOFs, no
UNKNOWN/resend/stale contact, and no leaks. All six runtime PIDs and the owned
board watcher are absent. One weighted slot per scope released after native
closure; minimum sampled /home free space2060230656bytes. No remote box was
created: box ID/state/expiry/stop receipt are null. Exact Git identity,
relevant binary diff, owned-script patches, selected captures, source pins,
observations and recovery recipes remain in the ignored run. Evidence
`result.json` is written last after documentation publication and cleanup.
