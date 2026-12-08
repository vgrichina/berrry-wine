# Heroes III: inspector corrected; restored Citadel siege exceeds the finite window

**No Day 5 victory save was earned.** The single original restores 1956's
Citadel FIRST exactly, but the single End Turn produces an actual **Gem attack
on Highcastle**, defended by its 14 Pikemen and Citadel. It does not reproduce
1956's Gem-versus-Orrin field battle. Ordinary guest **Auto Combat** is enabled
on the actual human Pikemen turn, after inspecting the battle and its UI.
At the 2,600-advance limit the siege remains unfinished, round counter 5:
6 Centaurs have 43 total HP and 6 defending Pikemen have 60 total HP.
`finished` is 0, the calendar remains Day 4 and current side is 3.
Normal QUIT at 13134 acknowledges true, exit 0, all input UP and queue 0.

Blocker: `H31972-UNSOLVED-CITADEL-SIEGE-AT-2600-ADVANCE-CAP`.
No victory, defeat, final casualty count, result panel, experience reward,
settled human turn or saved battle consequence is claimed. No save reservation
or save request is made. The canonical town army still says 14 while the battle
holds 6; that is an in-progress observation, not a settled garrison claim.
Orrin remains at (14,23), movement 314, 12 Pikemen, 15 Marksmen and 88 XP.
Human resources remain 15,010 gold, 10 wood and 5 ore.

Evidence: `scratch/runs/heroes3-earned-citadel-to-saved-day-five-victory-20261208T1972/`.
The successful native and sole original scopes are in `qualified/`.
Per-app entry:
`scratch/perf-suite/heroes3_demo/earned-citadel-to-saved-day-five-victory-20261208T1972.json`.
CPU/FPS are null. No temporary box is created; ID, state, expiry, creation,
deletion and stop receipt are null. No maintained code is changed or committed,
so this note makes no locked-build claim.

## Own inspector correction and preparation

The 1956 published result, `acc3df9b3332`, records a different actual battle:
Orrin's ordinary Auto Combat victory, 709 XP gained and legal losses of
3 Pikemen and 2 Marksmen. Its cached run-specific save inspector unnecessarily
requires the prebattle 12/15 counts. Before this original, the new owned
inspector replaces those fixed counts with independently decoded guest fields
and comparison against actual live values captured before a quiet save.

Demo PE disassembly retained as `demo-experience-routine.asm` grounds
experience at **hero+0x4d** and level at **hero+0x51**: 4c02c0 reads level;
4c03ee..4c03f3 adds the XP argument to the experience dword. Movement remains
+0x49. Existing game notes ground hero stride 1122/base game+0xd5a8, owner
+0x1e, name+0x1f, seven army types at +0x8d and seven counts 28 bytes later,
player/resources and town fields. The inspector compares all seven stacks,
XP, level, owner, position, movement, spell points, actual resources/calendar,
all towns and every town byte, including the Citadel bytes. It independently
requires the human player, Orrin and Highcastle to retain owner 0, and rejects
invalid stack/XP/resource data. It does not require either 12/15 or 9/13.
Full 512 MiB/zero-page, ordered globals and complete host-part checks remain.

The native fixture reads the actual unchanged input: Orrin starts at **88 XP**.
An isolated native buffer then exercises legal 9/13 survivors with a **709 XP
gain, total 797**. Wrong hero/town ownership is rejected even when the expected
fixture agrees; malformed army/XP/resources and mismatched XP/count/resource/
town bytes are rejected. No synthetic value enters the actual game or its
snapshot. The first native fixture wrongly assumed initial XP 0 and fails
before any native VM or original opens. That failed scope, logs and scripts
are preserved; its root/watchdog/board helper join and slots release. A fresh
`qualified/` scope corrects the fixture to use the actual baseline.

Both atomic mailbox directions pass 1,048,593-byte delayed partial writes,
fsync/close, rename, directory fsync and two concurrent readers. The unchanged
actual producer/client/readRequest/controller/gameReply/consumer chain passes
71 native requests, all planned controls, save ACK negatives, actual native
quiet saves +40, input tuples and ordered dequeue/dispatch, initialized timers,
queries, observer idempotence, main descriptor and explicit-empty-environment
Worker paths. The actual root/keeper/PID-qualified watchdog survives 150 seconds
idle across tool returns. Equal-DIGS corrupt JSON and real growing-instance/
globals omission/corruption negatives pass before original. An external client
wrapper's missing parent directory fails before child spawn or mailbox
publication; that wrapper is preserved and a fresh corrected external wrapper
uses the same unchanged qualified client. There is no runtime retry or live
helper mutation. All 42 qualified helper/input seals match after closure.

## Exact restore and observed original

Input: 1956 `qualified3/original/first-earned-highcastle-defense.wasnap`,
FIRST10534, 37,335,876 bytes, SHA256
`edb708278b7cb9c9a8b976580a992444c2b9bc255107faae38f05c96595056d3`.
The earning source is exactly `9e079652ff4ca1e7194c1c96a41840e3ebf44591`,
canonical `18151378`, snapshot twin `eea62113`, Node 24.22.1 and all 24 media
pins. Earning arguments retain cooperative threads, 200000-block batches,
one thread slice, batch clock 100 ms, 800×600 software DirectDraw/repaint 50.
No remint, current-head equivalence, source-tree copy or media copy is used.

At actual onRestored, after all serializers and before STEP, every byte of
512 MiB including zeros, all **48×4,415 globals in actual ordered META kind/tid
identities**, and all **19 complete canonical JSON/every-blob payloads** match.
Memory and globals are checked again after serialization. Exactly 40 neutral
advances reach 10574. This closes the formerly OPEN fresh restore of 1956's
Citadel FIRST; it does not qualify any new save.

PNG01 and queries before input confirm the existing Citadel, Day 4, resources
15,010/10 wood/5 ore, Highcastle owner 0/garrison 14 and Orrin's initial army.
Escape closes town; PNG02 is an explicitly retained black transition frame,
then PNG03 shows the actual adventure map. The one hourglass click at 710,373
opens the reviewed unused-movement warning (PNG04); Enter confirms it.
No Citadel rebuild, recruitment, movement, reward replay or new campaign occurs.

At 11328 PNG06 and the combat query show Gem's **22 Centaurs, Catapult and
First Aid Tent** attacking the Highcastle walls and **14 Pikemen**, with no
hero defending. PNG07 shows the arrow tower's actual damage. At 11758 the
human Pikemen are active: side 1, action 0, 12 survivors; the opposing Centaurs
number 19. PNG09's hover explicitly says Auto Combat. The single ordinary click
at 178,580 changes the actual flag to 1 (11770). No manual target or tactical
victory is attributed to the worker. Bounded neutral advances reach the
unfinished final battle described above. PNG14 is the terminal combat frame;
there is no result dismissal because no result panel appears.

## Closure and recovery

The sole original uses **2,600/2,600 advances, 4/40 balanced choices, one hover,
5 cadence operations and 14/20 PNGs**, plus one native PNG. Normal QUIT is at
13134 with all physical/async keys UP, buttons 0 and queue 0. Both weighted
slots 2/3 release in finally. Admission is finite 900 seconds, global three
weighted slots, latest single Heroes priority, both admission filenames,
no preemption and the 1.5 GB floor; original sampled free /home stays above
7,353,319,424 bytes. Root, keeper, exact-PID watchdog, native/client children and
board helpers join. Logs retain EOF/gzip CRC/fsync and known-PID audits.

All 2,480 prior seals from 1912/1924/1932/1948/1956 match before and after.
Own helper patches, exact source/module/media recovery references, the failed
preparation and external prelaunch wrapper, publication receipt and per-app
CPU/FPS-null evidence are retained; result.json is written last. This unique
note is the only tracked publication, using explicit own-path strict SSH
commit/pull/push. No heavy capture, WARP, timed benchmark, box, download,
source-tree snapshot, Wine reference, guest memory write, forced guest call,
fake queue ACK, second original, closed-endpoint contact, worker spawn or
foreign cleanup occurs. Foreign WIP and automatic-review rejected actions
**and parts** remain untouched. Ownership releases and this worker stops.
