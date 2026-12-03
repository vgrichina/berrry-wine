# BG2 opening: static control handoff, 2026-12-03

The final subtitle maps exactly to **`NEWGAME.BCS`, action offset 8066,
`DisplayStringWait(Myself,2834)`**. The authored continuation reaches Imoen
opening the cell, restoring the GUI and initiating `Dialog(Player1)`.
**An explicit `EndCutSceneMode()` is absent from this script.** Therefore the
resources establish a dialogue handoff, but do not by themselves prove the
engine's cutscene-mode clearing or the current runtime's return of control.

This is original-resource analysis for Windows 98 emulator compatibility.
No game, browser, native guest, snapshot, replay, build or benchmark ran.
Evidence: `scratch/runs/20261203-bg2-opening-script-control-boundary-static/`.
Only this note is committed. Dashboard parent: T-c2cdfca7; no promotion.

## Historical observation, not a live endpoint

Read `2da205689`'s qualified-run command, logs, qualification, final validation
and capture summaries. Its absolute Node24.18.1/libuv1.52.1/procfs qualification
passed. One ordinary original route reached batch10200 with the stated subtitle;
the fixed340s controller guard quit cleanly. The command used batch clock,
10ms/batch, batch size100000. That guard measures the host observation allowance,
not authored script time, a script stall or CPU performance. Player HUD, cage
exit and Minsc recruitment remain unevidenced for that cohort. All endpoints
remain closed; no contact was attempted.

`bg2-clean-record-20261202.md` describes a separate historical character,
Imoen dialogue, movement and snapshot verification. Its batch17701 and clock
change are not predictions for the qualified run, nor current acceptance.

## Local originals and exact lookup

The registered path is `test/binaries/candidates/baldurs-gate2-demo/` and exists.
Eight relevant whole original files match the retained inventory by size and
SHA256: BGMain, Chitin.key, dialog.tlk, Default.bif, Scripts.bif, Creature.bif,
Dialog.bif and Areas.bif. The manifest also exists. Exact full hashes are in
`input-pins.json` / `validation.json`; selected resource identities follow.
All indexes and offsets below are decimal, zero based, in original files.

`dialog.tlk` has one exact matching text, **strref2834**, sound `DPJON162`.
Its 26-byte record is at73702; the47 text bytes begin at1846739:

```text
record: 030044504a4f4e313632000000000000000087d203002f000000
text:   4e6f206d61747465722c20746865792077696c6c206f6e6c792070726f7665206120736c696768742064656c61792e
```

| Resource | KEY index | BIF / entry index | Payload offset | SHA256 |
|---|---:|---|---:|---|
| NEWGAME.BCS | 23800 | Scripts.bif / 2405 | 4992921 | d72f5bdee7ca31a72e0a08298061274b1754a5051f0c76a7a679993c0a141cd1 |
| AR0602.BCS | 22207 | Scripts.bif / 812 | 1357217 | 88f035088007117b5df597a1b650a62ae22c5d9705cdfc8744ab60c744411b2c |
| IMOEN10.DLG | 15226 | Dialog.bif / 1255 | 1838501 | 4d3ae40d0a4d27378e64d5969d1bf5fc85a31c0d1eaff754520c675f397b8470 |

`resources.json` pins all nine selected resources, including original KEY
14-byte records, BIF16-byte entries, locators, types, lengths, offsets and
payload hashes. Retained small payloads preserve original bytes; recovery is
`read.cjs ACTION TRIGGER OBJECT NewGame AR0602 IMOEN10 CSJON` against the
registered originals. No container or executable copies were made.

`tools/dlg-dump.js` is a PE RT_DIALOG reader, not an Infinity DLG reader.
The existing fetcher contains KEY/compressed-BIF handling, not a BCS decoder.
Task-local bounded offset readers use the original uncompressed BIFF indexes;
they check signatures, bounds, resource type and full locator equality. The
first exploratory suffix map was corrected against original signatures before
validation; incorrectly named and unused exploratory payloads were removed.
No unknown format was guessed into a production parser.

## Authored opening and remaining sequence

`AR0602.BCS` creates `CSJON` at5357, waits at5609, fades in at5728,
starts cutscene mode at5849 and starts `NewGame` at5969. `NEWGAME.BCS`'s first
response is guarded by original trigger16419 = `0x4023 True()`, and chooses
`CSJon` as cutscene actor. Original ACTION/OBJECT tables identify opcode311
as `DisplayStringWait`, 63 as `Wait`, 83 as `SmallWait`, 287 as `UnhideGUI`,
8 as `Dialog`, 122 as `EndCutSceneMode`, object1 as Myself and21 as Player1.
The subtitle is an action reference, not a DLG state. At7943 the preceding
string2833 is “They act sooner than we had anticipated.”

The first response's remaining original action order is retained without
abbreviation in `actions.json` and `actions.txt`. Its significant boundaries:

| NEWGAME offset(s) | Authored actions after string2834 |
|---|---|
| 8189–8567 | Wait(1); golem MoveToPoint(3349,3220), DestroySelf; Wait(3) |
| 8686–9174 | ForceSpellPoint(2402,[3036,3443]); Wait(2); FadeToColor([30,0],0); Wait(3); FadeFromColor([30,0],0) |
| 9295–10319 | CreateCreature(ISHADDUD,[3269,3264],2); ICSPAIN effect, EFF_M38 sound; SmallWait(7); actor move, SmallWait(8), Face(2), SmallWait(8); string54407 (“AHHHHHHHHHH!”) |
| 10451–11853 | TUTHH04; spell3794 at[3510,3100], EFF_M36B, SmallWait(7), SPFEARE2, SmallWait(7), EFF_M18E; spell2056 on ishaddud; MultiPlayerSync; ICFIRSDI, EFF_M20; Wait(2) |
| 11972–12602 | SPFIREPI, EFF_M13, ScreenShake([30,30],20); Wait(1), EFF_P18, Wait(3) |
| 12721–13742 | Imoen opens DOOR11; moves to[3405,2924]; Face(0), SmallWait(5), MultiPlayerSync; MoveToObject(Player1); Unlock(Cell03), OpenDoor(Cell03), MultiPlayerSync |
| **13867 / 13992 / 14116** | **Imoen UnhideGUI / Imoen Dialog(Player1) / scene actor DestroySelf** |

After2834, this response has **Wait operands totaling15** and **SmallWait
operands totaling42**, with no conditional script trigger between those actions.
These are guest action parameters, not wall seconds, batch counts or a remaining
time estimate. The original IDS only says `I:Time`; seconds/ticks conversion
and exact blocking behavior were not established from the engine here. Movement,
spell completion, multiplayer synchronization and `DisplayStringWait` depend on
engine/actor/audio state; they are not unconditional fixed-duration delays.
Other True-guarded responses animate party actors concurrently; their waits
must not be added serially to this response's total. The final visible subtitle
alone cannot identify the live action cursor or remaining sound wait.

## Dialogue exit and precise unresolved boundary

`IMOEN10.CRE`'s default dialogue resref at0x2cc is `Imoen10`. Its corresponding
DLG has entry state0, strref19752 (“Wake up, you! Wake up! Come on, we have to
get out of here!”). State13 at260 has strref19929, ending “Now let's go!”,
and one transition, index27. At DLG offset1364 that transition is:

```text
0c0000000000000000000000ffffffff03000000000000000000000000000000
```

Under DLG V1 interpretation flags0x0c mean action-present plus dialogue-exit;
action index3 points through table offset2036 to payload2274 length13:
`JoinParty()\r\n` (`4a6f696e506172747928290d0a`). The next-resource field is
empty. All DLG action strings were checked: none calls `EndCutSceneMode`.
This is a candidate authored conversation exit, **not proof that the live
object named Imoen in the qualified run uses this creature/dialogue**. The
initial party/GAM selection and runtime identity were not established here.

The exact missing evidence is the original engine's **action8 Dialog execution
and dialogue-exit handling of cutscene/player-input mode**, plus the resolved
runtime Imoen dialogue identity. There is no missing installed resource claim.
Opcode122 exists in ACTION.IDS but is absent from NEWGAME's complete action
list. GUI restoration, dialogue initiation, dialogue termination and actual
player control must remain separate claims. Resource parsing cannot prove
that implicit engine transition; this investigation stops at that limit,
without broad executable scans or an invented explicit end opcode.

## One future bounded observation/checkpoint plan

In one separately authorized fresh, exactly qualified ordinary CLI route,
complete character creation and observe only through the first Imoen conversation
and its ordinary visible completion. Use a predeclared finite command/ACK,
batch and host guard; inspect current captures before ordinary choices and
stop at the first stable dungeon HUD with conversation closed. A visible
selection response to the ordinary hero portrait identifies selectable player
state; one normal ground-click displacement, if authorized in that task,
would establish movement. Neither is asserted now. If the bound expires,
close normally and report the last observed boundary; do not extend the guard
from these numeric script operands, guess a skip gesture or force script calls.

Arm `--snapshot-control` at launch. At that one observed gameplay boundary,
request `snapshot-save` through the maintained control command, then allow
at most50 further batches inside the same finite guard; require
`snapshot-status` to report `done` and its saved batch. Close if it does not.
This is a prospective checkpoint avoiding repeated character creation, not
permission to load an old capsule or run a snapshot now. `test/run.js` dispatch
and `lib/snapshot/run-wiring.js` implement the next-quiet-loop-top request;
`docs/snapshot.md` also supports bounded `B+N` scheduled saves once B is known.
A queued save is not proof of completion. Restore requires matching app,
execution flags and module; exact restore verification belongs to that future
scope. Browser entry is unsupported. Real ticks, VLAN peers, external guarded
control leases, external named-event/network waits and wall-clock observers
can refuse hermetic saves. This future boundary's actual saveability remains
UNKNOWN; historical clean-record verification does not qualify it.

## Verification and limits

Nine original resource extractions, KEY/BIF records, all decoded action offsets
and payload hashes passed direct reread. Eight original whole-file pins match
the inventory;28 relevant media/source/historical input pins are retained.
Three tiny DLG framing controls (empty table, bad signature, out-of-bounds)
pass; these are synthetic parser checks, not runtime correctness tests.
Relevant Git identity/diff and this new note's patch preserve source context.
No shared code, tests, media, TODOS or configuration changed. No build is
required for this docs-only change. Evidence stays below10MB and sampled
/home free space above6GB. No boxes: ID/state/expiry/create/delete/stop receipt
are all null. Runtime correctness, returned control and recruitment stay unknown.
