# Cave Story: early jump approach blocker, 2026-12-03

**One Right+Z attempt beginning at crossing4343 did not preserve HP2.**
The run stopped at the first HP loss, parked4350→4351, after eight continuation
batches. No HP2 doorway approach was established. No emulator defect is shown.

Evidence: `scratch/runs/20261203-cavestory-health-preserved-door-approach/`.
Only this note changes in Git. Ordinary emulated input and passive original-game
health/position observations serve Windows 98 emulator compatibility engineering.
Read CLAUDE, CLI/input/tracing/build/workflow/capture guidance, Cave Story
[base execution](cave-story-current-execution-20261202.md) and
[preparation](cave-story-tier-a-preparation-20261202.md), the
[improved crossing route](cavestory-health-preserved-enemy-defeat-20261203.md),
[first-loss observation](cavestory-first-approach-health-loss-observation-20261203.md),
and [original contact contract](cavestory-original-player-contact-damage-static-20261203.md),
with their actual controllers, command ledgers and original instruction checks.

## Original identity and crossing

Original `test/binaries/candidates/cave-story/doukutsu/Doukutsu.exe` is
1,478,656 bytes, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
Before health/position readings, runtime MZ/PE headers and 12 exact original
instruction assertions passed. Original/runtime base was `0x400000`, relocation
delta zero. The recovery instruction's operand derived P=`0x49e638`; condition,
HP and x/y operands independently agreed. Samples use signed16 HP at P+`0x94`,
recovery byte P+`0x90`, condition byte P, signed x/y P+`0x1c/0x20`.
The retained prior `static-abi.json` is referenced in place and hashed in
`references.json`; `runtime-identity.json` records this run's checks.

Reused the retained 123 ordinary step/key commands through crossing4343,
including the earlier pillar attempts; initial2700 was split2000+700.
The actual opening Z schedule is in `opening-input.txt`. The complete executed
controls, parked batches and matching responses are in `commands.jsonl` and
`acks.jsonl`; no snapshot or imported save was used.

At parked **4343**, HP **2**, recovery **0**, condition **0x84**, position
**274547/298512** exactly match the prior crossing. I personally reviewed
`crossing-4343.png`: cave/pillar/water geometry and HUD are visible, but player
and enemy sprites are absent in this capture. Their absence is a visual
limitation, not player-death evidence or an explained renderer defect. The
verified passive state establishes the position; this image alone does not.

## The one changed approach

The predecessor established contact damage in executed loop4350. The trial
pressed Right and Z together at **4343**, seven loop indices before that
collision, rather than waiting through the old Right100 segment. The prior
crossing image showed airborne player/enemy geometry; pressing at the first
available post-crossing state tested an earlier ordinary jump attempt. Neither
grounded jump eligibility nor an actual upward jump was assumed or established.

Right+Z remained held through inspected requests of **1,2,2,2,1** batches.
Every request was internally subdivided into step1 with an immediate passive
sample, and each response was inspected before the next request. No shooting,
additional jump press, broad continuation, restart or second route occurred.

| Parked batch | HP / recovery | Player x / y |
| --- | --- | --- |
| 4343 | 2 / 0 | 274547 / 298512 |
| 4344 | 2 / 0 | 275374 / 299312 |
| 4345 | 2 / 0 | 275374 / 299312 |
| 4346 | 2 / 0 | 276201 / 300192 |
| 4347 | 2 / 0 | 277028 / 301152 |
| 4348 | 2 / 0 | 277855 / 302192 |
| 4349 | 2 / 0 | 278682 / 303312 |
| **4350, last HP2 sample** | **2 / 0** | **279509 / 304512** |
| **4351, first loss** | **1 / 128** | **280336 / 305792** |

Condition remained0x84. Right and Z were released at4351 without another
guest step. The final passive sample agrees. I personally reviewed
`final-state.png`: the player is visible close above an airborne enemy, with
HUD and cave geometry present. It is not a doorway approach or player death.
The stop bracket is parked4350→4351, corresponding to executed CLI loop4350
under the retained CLI next-loop-top step-ACK convention. No finer execution
time is claimed.

This trial used no armed contact observer. The predecessor's same-frame
NPC198/damage1 attribution remains that predecessor's result; neither visual
proximity nor a parked NPC slot assigns this trial's actor/lifetime. This run
independently establishes only HP2→1/recovery0→128 in the bracket above.
Sample comparison shows4345–4351 match the prior player fields;4344 differs.
This does not prove equal internal execution or explain the attempted jump.
Grounding, guest input consumption and the exact reason no bypass resulted
remain unknown. No physics/input/API correction is justified. Later doorway,
gun/combat progress and a reusable HP2 doorway route remain unqualified.

## Checks and closure

Ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed, followed
by maintained entry/ordered observer, control-session and source input checks.
The lock was released before the game. The actual CLI scheduled tick/input test
also passed under the acquired emulator slot. Qualified absolute Node24.18.1,
libuv1.52.1, current canonical module SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`,
152 verified compiler inputs and original media were referenced in place.
Admission HEAD: `dd5270d751fcb62f0e92b9b94dab9dccbc07a4ea`.
All435 media pins, actual CLI-mounted standard inputs, module and source pins
matched postflight. These are identity checks, not actual-read coverage.
Git identity, relevant binary diff, owned new-source patches and compiler facts
retain the recovery basis without source/media/module copies.

One cooperative game held weight1 slot2 throughout, with800×600 viewport,
100000-block budget, seed42, batch clock20ms and compatibility patches disabled.
Finite bounds: maxstep2000, post-crossing cap400 batches/end4743, action1200s,
ACK120s, independent TERM1300s, CLI1400s, native1460s/cleanup1480s,
slot queue1800s. Actual continuation was eight batches. Native scopes guarded
6.1GB free disk; sampled minimum **6287810560 bytes**, above6GB. Initial
validated workspace **2650439 bytes**, below50MB; only two captures retained.

All **150** commands match raw CLI ACKs. Input edges are balanced; explicit
quitACK, stdin finish, both output EOFs, CLI close0/null signal, native build/game
exit0/noLeaks and outer close0 are recorded. All recorded processes were absent;
the watcher closed, and slot2 was independently reacquired/released after exit.
No closed endpoint was contacted. Run-local validation checks samples, original
identity, controls, captures, source/media preservation and cleanup. The global
evidence checker has historical foreign errors; no global pass is claimed.

No guest writes, forced calls, patched saves, repeated combat/death attempt,
browser, WARP, performance measurement, download, Wine reference, Boat, worker,
deployment or rejected-action retry occurred. Box ID/state/expiry/create/delete/
stop receipt are all null. Only this ready note is explicitly committed, followed
immediately by strict-SSH pull/push; artifact readbacks and `result.json` are
sealed last. Ownership, processes and slots are released; STOP.
