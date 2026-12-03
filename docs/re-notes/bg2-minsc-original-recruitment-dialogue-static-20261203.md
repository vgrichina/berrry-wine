# BG2 original Minsc cage dialogue: next route, 2026-12-03

The original cage conversation is **MINSCA.DLG**. Its ordinary provocation
branch ends with `Unlock("Cell02"); OpenDoor("Cell02");
StartDialogueNoSet([PC])`. A subsequent conversation can reach
`AddExperienceParty(3000); JoinParty()`. Release and membership are separate
authored transitions. **Neither has been executed or newly observed here.**

This is original-game resource analysis to learn what the Windows 98 WebAssembly
emulator must implement, never security work. No game, browser, WASM, build,
snapshot, replay, benchmark, download, Boat or worker ran. Evidence:
`scratch/runs/20261203-bg2-minsc-original-recruitment-dialogue-static/`.
Only this note is committed; foreign WIP is preserved.

## Starting evidence and identity

The current Jaheira note and retained controller establish key16311,
cage18296, third portrait18506 and her independent movement18716. Those
completed routes were read, not repeated or requalified. I personally viewed
the retained `20261203-bg2-jaheira-release-recruitment/jaheira-movement.png`:
three portraits, Jaheira selected on the central walkway, another occupied
cage to the right. The existing XP3000 message belongs to **Jaheira** and
must not be mistaken for a future Minsc award. This is a retained final image,
not a live process or a newly saved18716 snapshot.

The November7 cage-rescue/current-combat notes supply historical guidance:
anger bent the bars and recruitment followed, with Jaheira still caged.
Their run folders are absent locally. Their observations are historical,
not evidence of Minsc's current state after Jaheira recruitment.

Original media remains in `test/binaries/candidates/baldurs-gate2-demo/`.
Eight relevant installed whole files match the retained October15 inventory
by size and SHA256 (KEY, TLK, five BIFs and original Jaheira script override).
`input-pins.json` contains exact hashes. No game/media/module/snapshot copy
was made; retained JSON records decode selected original spans in place.
No necessary authentic input is missing.

All indexes and offsets below are decimal and zero based. MINSCA has no
installed override. KEY record15281 at217259 is
`4d494e5343410000f3031e05f000`: type1011, locator15729950.
`data/Dialog.bif` entry1310 at20980 is
`1e05f0006c2f2100e50e0000f3030000`.
The payload starts at2174828, length3813, SHA256
`16aa65243a363238f9005b6cb0bc34549758ed5abf8b6f7ba55fdaa9cbc1641b`.
Its signature is `DLG V1.0`, with44 states and76 transitions.

All five original creatures `MINSC7/8/9/10/12.CRE` have script name `Minsc`
and the exact dialogue bytes `4d696e7363410000` (`MinscA`) at0x2cc.
Their BIF payload offsets are631220/633396/635572/626340/628780 respectively.
This identifies the authored cage resource across the installed level variants;
which variant/object the current runtime selected was not inspected.
`MINSC.DLG` is a different resource and must not be used as this cage map.

## Original predicates and transition map

The complete decoded state/transition/text map is `MINSCA.json`; each record
has its original offset and hex, each script string its table and payload
offset, and each visible line its TLK strref/record/text offsets. `IMOENJ.json`
contains the interjection returns. `resources.json` retains KEY/BIF locators,
entry bytes, source paths, lengths and hashes for13 selected resources.

Only three MINSCA states have entry predicates:

| State / record offset | Predicate payload offset | Original predicate | Expected entry text |
|---|---:|---|---|
| 0 / 52 | 3292 | `NumTimesTalkedTo(0)` | “AHHHH!! Minsc will be free!!” (strref2306) |
| 37 / 644 | 3313 | `OpenState("Cell02",FALSE)` | “You return!” (25097) |
| 40 / 692 | 3340 | `OpenState("Cell02",TRUE)` | “The bars! They bend and twist…” (25106) |

State0 precedes37/40 in the file. Actual entry selection, talk-count
increments and priority when multiple predicates are true are engine behavior,
not proven by this table. Current talk count and Cell02 open state are UNKNOWN.

The following finite path uses response text, not unreviewed keyboard numbers.
Numbers in parentheses are the expected visible response position, since these
particular response lists have no transition predicates. `t` is the global
zero-based transition index, not the visible number. Unnumbered edges are
ordinary Continue/End Dialog opportunities whose actual UI must be inspected.

| From | Visible choice / continuation | Authored destination |
|---|---|---|
| MINSCA0 | “Minsc? Your mighty warrior spirit must find these bars unbearable!” (1), t0 | 1 |
| 1 | “I grow weary of your outbursts! If you continue I will leave you here!” (3), t6 | 8 |
| 8 | Continue, t22 | 20 |
| 20 | t39 if Imoen invalid for party dialogue | 32 |
| 20 | t40 if Imoen valid; she expresses sympathy in IMOENJ7 | IMOENJ7 → t9 → MINSCA43 → t75 → 32 |
| 32 | “Your being here shows you are weak. I will leave you where you are.” (3), t56 | 24 |
| **37 alternative entry** | “This is not worth my time. I've decided to leave you here.” (3), t65 | same24 |
| 24 | Continue, t44 | 11 |
| 11 | “You are quite clearly insane. You shall stay right here.” (1), t27 | 26 |
| 26 | End/advance, t46 | exit with release actions; start a new dialogue |
| **40 after release** | Continue, t70 | 41; `EraseJournalEntry(34106)`; journal field47518, flags0x114 |
| 41 | Continue, t71 | 42 |
| 42 | “Together we shall make our enemies answer for our fallen.” (2), t73 | 22 |
| 22 | Continue, t42 | 23 |
| 23 | Continue, t43 | 10 |
| 10 | “Ahh, I see you still have that...rodent…” (1), t25 | 29 |
| 29 | t49 if Imoen invalid | 13 |
| 29 | t50 if Imoen valid; IMOENJ8 reacts to the hiding place | IMOENJ8 → t10 → MINSCA13 |
| 13 | “Right you are, Minsc! Where e're evil dost lay its dirty feet…” (2), t31 | 15 |
| 15 | End/advance, t34 | exit with XP3000 and JoinParty |

The third Imoen-dependent pair, outside the chosen path, is MINSCA31:
t52 goes directly to14 if invalid; t53 goes to IMOENJ11 if valid, whose
t15 returns to14. All six MINSCA transition predicates test only
`IsValidForPartyDialog("Imoen")` or its negation. Membership alone does not
prove Imoen is valid: engine eligibility, distance and current availability
remain unobserved. Both branches return to the same chosen route.

The decisive original spans, relative to the MINSCA payload:

| Effect | Transition record | Action table record → payload |
|---|---|---|
| Release | t46 @2228, flags0x0c, hex `0c0000000000000000000000ffffffff02000000000000000000000000000000` | action2:3276 →3725,64 bytes |
| Recruit | t34 @1844, flags0x0c, hex `0c0000000000000000000000ffffffff01000000000000000000000000000000` | action1:3268 →3686,39 bytes |

The release payload is exactly
`Unlock("Cell02")\r\nOpenDoor("Cell02")\r\nStartDialogueNoSet([PC])\r\n`;
the recruitment payload is exactly
`AddExperienceParty(3000)\r\nJoinParty()\r\n`.
Their absolute Dialog.bif payload offsets are2178553 and2178514.
Original ACTION.IDS identifies Unlock196, OpenDoor143,
StartDialogueNoSet198, AddexperienceParty164 and JoinParty19;
TRIGGER.IDS identifies NumTimesTalkedTo0x4039, OpenState0x4076 and
IsValidForPartyDialog0x40a8. These are authored game script operations,
not emulator calls executed by this task.

**Jaheira/party-size interaction:** no MINSCA entry/transition predicate or
action mentions Jaheira, `JaheiraReleased`, a key item, or `NumInParty`.
Thus the authored Minsc route does not require Jaheira to stay imprisoned,
nor the weapons-room key. It uses Cell02; Jaheira's resource tests Cell01.
There is no authored capacity branch around this JoinParty. The retained
three portraits suggest a fourth could be added, but engine capacity handling,
the actual JoinParty result and subsequent party-dialogue reassignment are
UNKNOWN. Absence of a DLG predicate is not proof of engine behavior.
Avoid the different refusal choices leading through27→28→12: t29 there
sets `minscP`, MinscMad/KickedOut and EscapeAreaMove rather than joining.

## One bounded ordinary continuation from retained18716

This is a prospective route only, with no opening/weapons-room replay or
new recruitment claim. At the observed scene select the main hero's first
portrait (Jaheira is currently selected), approach the walkable platform beside
the occupied right cage, then click its visible occupant to talk. In the
retained800×600 image that occupant is around620,210; coordinates are a
visual landmark, not a validated future hit target. Allow at most two short
ground approaches and one ordinary talk attempt, inspecting each result.

Match entry0 or37 and follow the single converging path in the table; if40
is already displayed, begin its shared release/recruitment suffix. Advance
only a visible Continue/End Dialog and choose the matching visible response
text. Allow the optional Imoen lines shown above. Stop if the screen does
not match a listed entry/edge, the ordinary talk fails, or the release action
does not produce the expected new conversation. Do not hunt keys/switches,
force dialogue calls, choose dismissal, or loop conversations.

Use a finite ceiling of2000 further gameplay batches,24 dialogue advances/
choices and32 total deliberate interactions, stopping earlier on a blocker.
The expected longest mapped path needs at most20 dialogue selections/advances
including both Imoen interjections. These are proposed bounds, not timings or
evidence that the engine will complete them. After t46 expect changed cage-door
geometry and the bars/free line; resource text alone does not promise a
particular bending animation. After t34 expect a new **fourth Minsc portrait**
and a newly attributable XP3000 award. The old Jaheira XP message is insufficient.
If the fourth portrait appears, select it and make at most one short walkable
ground click; require Minsc displacement to establish control separately from
membership. Quit immediately after that observation or the first bound/blocker.
All these future consequences remain UNKNOWN in the current cohort.

## Verification and limits

`inspect.cjs` reuses the already retained Infinity DLG reader from
`20261203-bg2-opening-script-control-boundary-static/dialog.cjs`; it does not
rebuild that parser. `tools/dlg-dump.js` is for PE dialogs and was not used
as an Infinity decoder. Bounded original KEY/BIF reads check signatures,
full locator/type equality and spans. `verify.cjs` passed2468 direct checks:
13 resource readbacks, original whole-file pins, every decoded record/script/
TLK text span in the three scoped DLGs, all21 selected route edges, both
decisive action payloads and all five creature dialogue fields. Unrelated
cross-dialogue target bounds outside these three DLGs were not expanded.
An initial verifier unnecessarily tried to load unrelated IGOLEM2.json;
that local scope error is recorded and corrected, not a missing required
Minsc resource or a game failure.

Relevant Git identity/diff, reference hashes, own note patch and recovery
instructions remain in the run; result.json is written last. No code change
or full build is required for this note-only commit. Evidence stays below20MB;
sampled free disk stays above6GB. No source patches, guest writes, forced calls,
media/module/snapshot copies, rejected-action retries or public deployment.
No task runtime, endpoint, emulator slot or test box exists: box ID/state/
expiry/create/delete/stop receipt are all null. Ownership is released after
strict-SSH immediate publication; this single-task worker stops.
