# Diablo: healthy south-door passage and an interrupted melee attempt

Run `scratch/runs/diablo-healthy-south-door-and-encounter-20261206T045720/`
opened door89, crossed into the corridor at (73,63), and saved normal healthy
progress before combat. All four checkpoints have native idle mode0 and
health raw3840 (60 HP), independently checked from their sparse saved memory.

This is original-game Windows98 emulator compatibility/input engineering.
Selected read-only guest fields explain game behavior inside the emulator.
No forced methods, guest writes, dumps, media/module copies, WARP, boxes or
workers were used. No maintained emulator defect or code change was established.

The ONE strict S4972 restore used the preceding living-preparation run's
`resume-source-exact.json` argv verbatim, including max-seconds590 and
max-batches6000. Source remains the sarcophagus run's
`game2/open-sarcophagus.wasnap`, SHA-256
`cf04f1c2819c72710fdc38a1f279b531271fa8fbf888b09483df67addf46d5a4`.
Offline verification checked23 chunks,19 host parts and three sets of4411
globals. Live restore compared every byte of512MiB and all saved globals in
all three actual instances. Module SHA remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Neither low-health S5773 nor dead S5804 was used.

The first floor click reached (71,58). A second acknowledged balanced
20-held/60-settle click toward clear (71,59) left the player idle at (71,58).
No transport failed. A normal healthy first-step save was completed before
another grounded decision. Moving the pointer away and back, then balanced
20-held/25-settle clicks, reached (71,59), (71,60), and (72,60). This sequence
does not establish why the earlier click failed or prove pointer movement
was the cause of the later success.

At (72,60), fresh hover (288,192) selected closed door89 at (73,62), as the
prior documented native selection priority predicts. One balanced click
approached to (73,61) and opened it: state1, selection2, piece395/solid0.
`game2/healthy-open-door.png` visibly shows the open doorway. After saving,
fresh floor hover (256,208) and one balanced click reached (73,63). The
reviewed `game2/corridor.png` shows the corridor, approaching creatures and
CARVER label. Another healthy checkpoint completed before the attack attempt.

| Normal DONE checkpoint | Batch | Position | Door | SHA-256 |
| --- | --- | --- | --- | --- |
| `game2/healthy-first-step.wasnap` | 5143 | (71,58) | closed | `676db0d7b1a8dc82b3b4e3331b317954c780d5e8e2898c678442f0c3e0209d73` |
| `game2/healthy-approach.wasnap` | 5309 | (72,60) | closed | `1c740e0e1b417bec356de4e4c9e5cc290c422aa2a921c751c63ba041cce508b1` |
| `game2/healthy-open-door.wasnap` | 5395 | (73,61) | open | `1a932e4aa0ca910ec78b94dbb1b22a98d773ea8e98633decc1209fc4cddd84aa` |
| `game2/healthy-corridor.wasnap` | 5441 | (73,63) | open | `ce61ce43e96ac5e325bc1908bc0204fd07277f566f5b790a2d77e3a1e48df07e` |

Each save has23 verified chunks,19 decoded host parts, three instances and
4411 saved globals. Exact recovery recipes are named
`healthy-open-door-resume-exact.json` and `healthy-corridor-resume-exact.json`
(and similarly for the other saves) in the run root. Each references its
actual saved META/fingerprint, absolute source path and hashes, current
runtime/compiler pins, unchanged argv except snapshot-load, and absolute
Node24.18.1. Use the door save for the earlier approach, or corridor save
for the further position with approaching enemies. No second live restore
was performed; offline checks do not replace future strict live verification.

At S5463 the currently selected CARVER45 was adjacent at (73,64), reciprocal
occupancy46, active-list position45, deletion0, exact type/definition binding,
HP raw512; player was idle0 at (73,63), HP3840. A fresh ordinary down held2
advances, then release, produced melee mode4 at S5464..5469, frames2..6 of16.
At S5470 it changed to block mode6; S5475 returned to idle0. Every attack
advance was sampled separately. Hit frame9 was **not observed**, so this was
an interrupted attack, not a completed swing. The driver's `cycle:true`
flag merely meant attack followed by idle; `combat-summary.json` corrects
that insufficient predicate. An early commentary also overstated completion
and was corrected after this audit. Target HP512 and player HP3840 remained
unchanged throughout. No hit, damage, kill, death, or hit-resolution defect
is claimed. No held repeat or second attack was attempted.

The awaited harmless fixture passed every exact query, numeric39/16/73/49
held/released after advances, balanced mouse, PNG, read-only snapshot,
queued-save DONE and ordinary Quit. Before first transport,394 pins covered
the actual runtime/MIDI/compiler closure,153 matching compiler inputs, all
seven build files, `watx-facts.js` and `build-compile-wat.js`. All137 fixture
and139 original loaded files were pinned; postflight found no drift.
Absolute Node24 executable SHA/zstd guards covered every Node invocation,
including preparation, control clients, in-process native supervisor and
CLI preload. Limitation: the adaptive `continue.cjs` and `encounter.cjs`
callers were authored after first live transport; the former's separate hash
was retained retrospectively, the latter's before its first request. They
were not in the initial394 pins. Their imported client and all emulator
loads remained pinned, and queries/control shapes were unchanged.

Original totals:503 advances, eight balanced gameplay clicks, four saves,
one Quit and331 matched request/reply jobs; maximum five TOTAL advances per
command. Fixture:73 advances/82 jobs. Both scopes quit ordinarily with exit0,
both streams EOF, all six runtime PIDs absent, watcher stopped and slot1
released. Minimum sampled /home free:1,570,062,336 bytes. No UNKNOWN,
resend, stale contact, second original or incoming runtime signal occurred.
Signal audit instrumentation was retained without suppression; historical
incoming-signal senders remain UNKNOWN. Box ID/state/expiry/stop receipt are
null. Relevant Git/binary diffs, own-script patches, selected screenshots,
completion receipts and recovery recipes remain in the ignored run folder.
`result.json` is written last after publication and ownership release.
