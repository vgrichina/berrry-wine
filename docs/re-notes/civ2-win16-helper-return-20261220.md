# Civilization II Win16: helper return and parent dialogs (2026-12-20)

Run: `scratch/runs/P1-civ2-win16-helper-return-20261220/`.
Guest input and read-only inspection of the original NE programs serve Windows
98 emulator compatibility. Original media is not patched. The earlier
`ea7212f8d` creation/metrics fix remains in place.

## Retained predecessor evidence

Read `civ2-win16-post-discovery-divide-20261220.md` and its retained original
scope first. The predecessor's helper EXIT click was actually delivered to
Get_Info, with the correct visible coordinate mapping. Its subsequent menu
images do not establish that a music dialog opened. Its terminal inspector
TypeError (`_audioGraphSnapshot` treated as a function) is a controller failure,
not evidence of a guest crash or ordinary Quit.

The menu's disabled-owner check is intentional. In particular,
`test/test-menu-post-disabled-owner.js` requires discarding tagged menu
commands while their owning window is disabled. Historical multitask design
notes are context, not proof of this defect.

## First fresh ordinary scope

After MGE released all three emulator slots, this worker pulled current main,
verified 434 original files and all ten CD audio tracks, and compiled the
canonical module under the build lock. The module was 2,946,937 bytes, SHA-256
`2e3ca3776214b22a8a999c0cb3375b05c5e5b157219ed146f0f62af9b477e824`.
Foreign WIP was excluded using Git-backed source reads.

The visible route used the original tutorial save, founded Washington,
selected Barracks and then Warriors, advanced to Bronze Working, moved the
Warrior north, acknowledged discovery, and opened the original Civilopedia
helper. Every input had an exact command/id acknowledgement and a personally
reviewed named PNG. Inspectors were checked against absent fields, object
audio snapshots, and both Map and object device collections before use.

Before helper entry, parent HWND 65547 belonged to Win16 task 1, was enabled
(`0x12cf0000`), had focus, and had no capture or reported modal/dialog handle.
Its procedure was `0207:70a4`. After helper entry it was subclassed to
`13f7:1a58`; Get_Info HWND 98305 belonged to task 2 and used `13f7:189d`.
Read-only disassembly identifies both wrappers in the original CIVJUMP.DLL.
The parent wrapper chains to its retained old procedure with USER.122
CallWindowProc. This is observed original behavior, not itself a defect.

In this scope, visible EXIT did hide Get_Info and create the next research
dialog. Several labels were blank. A BCEasyWin `C:\CIV2.EXE` console was
created at that point, before any Pick Music command. During the research
dialog the parent correctly had WS_DISABLED (`0x1acf0000`). Enter dismissed
the research dialog and returned to the map. Opening the Game menu then
preceded this exact host runtime error:

    [ThreadManager] worker thread 1 slice: Process send callback cannot resume

The scope retired before the proposed Game Options click could be sent.
The controller's `natural-exit.json` reports exit code 0, unforced retirement,
released memory, no guest Worker and no windows. That is **not normal Quit**:
the scheduler error is retained immediately before retirement. Browser and
native supervision both closed with exit 0, both browser output streams ended,
the profile was removed, and native supervision reported no leaks. The closed
endpoint was not reused.

## Demonstrated cause and generic repair

A separately admitted original trace reproduced the fault at 21:33:19 UTC.
Frame 79 (trace sequence 89) dispatched WM_TIMER (275), wParam 1 to MrTimer
HWND 65582 on endpoint 1. Its incoming process-send request 36 was between
the original sibling Win16 tasks. The callback returned blocked at yield 17,
with no wait epoch. The next frame result threw the exact cannot-resume error.
This establishes the unsupported branch in the original; historical multitask
architecture and the earlier protocol probe alone did not establish it.

A small authored NE program independently calls public USER.109 PeekMessage
inside its callback. Before the fix it reaches the same yield and error and
never writes its completion marker. With the fix it resumes and writes
0xcafe. The original programs and their data remain unmodified.

Published code commit: 898a6dc8e. Three existing host bridge files now give
callback yield 17 an owned scope and epoch, route it through the scoped
resolver, and expose its wait to the existing process broker. Completion
clears the incoming-send flag before clearing the exact current yield.
Stale epochs, nested frames, completed points and root message-point release
remain fenced; no menu command is admitted to a disabled owner.

The new discovered unit test covers those controls on both the local endpoint
and an actual Node Worker, including nested admission and restoration,
idempotent completion, and driver enter/leave. It fails on unchanged main for
the missing epoch and passes with the fix. Existing frame ownership, scoped
yield, reservation, identity, process broker/runtime, retirement/ownership and
Win16 creation checks pass. The disabled-owner menu regression also passes.
The broader worker-scheduler test reports the same two timeout failures
(66 passed, 2 failed) with both unchanged main and the fix; these are retained
as existing failures, not counted as GREEN. The ordinary no-preload locked
full build passed with exit 0 and no native leaks. Its first attempt correctly
stopped for the required callback lifetime review; the anchored review was
then added and the complete build rerun.

The trace also corrects one weak inference from the first scope: the unusual
40.6 status glyphs already appeared before helper entry. They do not prove
helper-return corruption. The first helper EXIT click in the traced scope
was an activation click (mouse-up without mouse-down); the second ordinary
visible click hid the helper and opened research.

## Post-fix original validation

The requested complete route remains **unresolved**. The demonstrated repair
fixes the exact unsupported callback branch, but this task does not establish
that it fixes all helper-return or parent-menu behavior.

One fresh shell-only attempt ended before launching the original because the
controller selected the hidden `#app-select` element. It was closed rather
than retried on its endpoint. The subsequent ordinary original scope used
the working visible picker, a strict pull and canonical compile after
admission, default Workers, and an unmodified guest-worker source. Only the
bounded existing host frame observer was attached. It again completed the
tutorial, Washington/Barracks/Warriors, Bronze Working and original helper
entry. Visible helper EXIT hid Get_Info and opened the next research selector.
That selector remained after finite ordinary OK clicks, Enter, Space and
Escape. No cannot-resume exception was recorded. The scope was explicitly
closed by host stop at 21:52:49 UTC, with forced retirement, released memory,
removed profile and native exit 0/no leaks. This was **not normal Quit**.

Read-only worker observations prevent two tempting but unsupported diagnoses.
The renderer proxy reported parent focus while the actual owner Worker
reported focus on the research OK button (65647). Capture was eventually zero
while the selector still remained. Thus proxy focus and persistent capture
alone do not establish the cause. The disabled parent was legitimate while
the research popup was open. No focus, capture, guest code or queue was
manually repaired.

The final separately admitted diagnostic scope queued behind Claw and began
only after Claw's healthy original had closed. After its own strict pull,
canonical compile and media verification, it repeated the same tutorial and
discovery route with the bounded read-only Win16 observer. The Bronze Working
helper rendered completely but remained visible after bounded EXIT clicks.
The first two clicks used an unrecognized `holdMs` field and therefore the
existing controller's default 100 ms hold; a final click used its correct
`ms: 300` field. The retained helper observation contains WM_LBUTTONDOWN and
WM_LBUTTONUP records. This does not establish why the original helper failed
to transition. No further input loop or speculative source change followed.
Its explicit host stop completed at 22:03:55 UTC with native exit 0/no leaks,
released memory and removed browser profile, again **not normal Quit**.

The prevalidated analyser ran without the predecessor's object-as-function
TypeError. The final helper sample reported a suspended audio context and
zero peak/RMS; this is not successful music/audio validation. Game Options,
Pick Music, audible playback and ordinary Quit after helper return remain
unproved. There was no hidden WM_COMMAND injection, disabled-owner bypass,
guest/media patch, skipped helper or reference run under Wine. No benchmark
box was created (box ID/state/expiry/stop receipt are all null).

Neither post-fix original scope observed callback yield 17, so they do not
provide original GREEN coverage of that particular branch. That coverage is
the authored NE regression and local/real-Worker tests. All four canonical
original-run modules have the identical SHA-256 stated above; the repair is
in the host bridges, not in guest instructions or the earlier metrics fix.
The final audit found all 192 recorded task PIDs absent, no members in the
owned launcher/watcher groups, and the protected fourteen foreign diffs
byte-identical to their initial capture.

Evidence is retained in this task's run directory: `original-callback17-cause.json`,
the authored NE RED/GREEN receipts, focused test logs, ordinary build receipt,
and the closed original scopes `trace/`, `validation/` and `final-trace/`.
