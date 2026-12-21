# Civilization II Win16 post-discovery divide, 2026-12-20

The console divide is fixed in `ea7212f8d3862be5f7c98b8811576c446c006999`.
The fresh original reached the former failure path with initialized text-cell
dimensions and no divide exception. **The requested overall route failed:**
sound and normal Quit remain unproved. The helper remained live, later menu
choices produced no dialog, and a read-only inspector error closed the scope.
Neither this closure nor the earlier fatal retirement counts as normal Quit.

Evidence: `scratch/runs/P1-civ2-win16-post-discovery-divide-20261220/`.
Read-only inspection of original code and ordinary guest input are solely for
emulator compatibility. No guest code or original media is changed.

## Original instruction and initialization path

The genuine English `CIV2.EXE` is a 1,741,824-byte NE, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
The retained exception reports linear `001018f1`. The loader maps original
segment 1 to arena base `00100000`, selector `000f`. Original segment 1 bytes:

```text
18f1  a1 36 61       mov ax,[6136]
18f4  99             cwd
18f5  f7 3e 2a 61    idiv word [612a]
```

Thus the reported block begins four bytes before the actual division. The
repaint routine starts at `1:18de`, obtains a DC through `1:10f2`, and uses
stored text-cell dimensions at DS:`612a` and DS:`612c`. These are original
module-relative observations, not production emulator addresses.

The original window procedure at `1:1d7c` dispatches WM_PAINT to this routine.
Its WM_GETMINMAXINFO (`0024`) case calls `1:1b4b`, which obtains a DC, calls
GDI ordinal 93 (GetTextMetrics) into an SS-relative 31-byte TEXTMETRIC16, and
stores `tmMaxCharWidth` (+12) in DS:`612a`. This is the runtime console
window procedure, not evidence of music-track arithmetic or a codec defect.

Before this fix, the Win16 CreateWindow continuation delivered WM_NCCREATE and
WM_CREATE, with a paired child WM_SIZE where needed, but no
WM_GETMINMAXINFO. The shared positioning sender deliberately excludes far
Win16 procedures because its temporary MINMAXINFO32 cannot outlive an
asynchronous send. Missing synchronous creation notification is therefore a
specific missing-initializer defect, confirmed below.
The existing metric narrowing test checks layout; it does not prove that the
original initializer was ever called.

## Diagnostic preparation

A bounded, task-owned host observer parses the existing native Win16 trace
inside each owning CPU Worker. It reads register getters, selector bases,
metric output and console cells, and preserves ordinary logging and the
original unhandled-exception import. It performs no guest calls, writes or
execution scheduling. Offline controls check packet framing, 31-byte metric
layout, unchanged diagnostic/exception forwarding, insertion anchors and
transformed Worker syntax. Terminal exception records bypass the ordinary
1024-record output cap. Exact command ACK, PNG identity and stale-command
negative controls precede original input.

The task acquired all three slots after the earlier UT/MGE scopes closed.
It pulled strictly, verified 434 original files/all ten tracks, and compiled
canonical source after admission. The first prelaunch-only browser was retired
to repin the newly published changes; another prelaunch scope rejected a click
on the hidden native select before sending input. The visible picker button
worked in the final fresh namespace. Only that namespace launched the game,
once. All scopes are closed; none of their endpoints may be reused.

## Generic fix and regression

Creation now supplies synchronous WM_GETMINMAXINFO to qualifying far window
procedures after the existing hook and before this implementation's existing
NCCREATE/CREATE sequence. Its ten WORDs form a packed MINMAXINFO16 on the
owning task stack. A dedicated continuation releases exactly twenty bytes;
nested creation gets a different buffer. Borderless controls retain their
existing path. This makes no claim about every historical Win16 ordering.
There is no game address, denominator substitution or guest-code change.

`test/test-win16-create-minmax.js` builds an authored NE using real USER.41,
USER.111 and GDI.93 imports. On the baseline, explicit public SendMessage
initializes metrics and permits division, while creation without that send
reaches INT_DIVIDE_BY_ZERO and fails the completion marker. With the fix,
ordinary and nested creation pass in normal and compatibility modules. The
test checks the actual metric/division, defaults, balanced Pascal stack,
preserved registers, notification counts and a nested buffer sentinel. It is
discovered in the unit tier. Thunk offsets, DefWindowProc close and all thirty
MDI-create cases also pass. An extra font-association TID1 check has four
failures identical on the published baseline and candidate; those were not
adopted or represented as a pass.

The anchored callback review and five shifted union-gate line entries belong
to this change. The ordinary shared-tree full locked build passed under Node24
without NODE_OPTIONS. MGE's completed standard build included the final hunks
before publication; this worker's own ordinary build then passed at20:29:59.
Earlier source-view builds failed a callback review, shifted line attribution,
and a scratch stream-chunking error; they are retained as failed diagnostics,
not standard-build credit. The four owned paths were committed explicitly and
immediately pulled/pushed. Foreign WIP was preserved.

## Actual original after the fix

`original/` uses published `ea7212f8d3862be5f7c98b8811576c446c006999`,
including the separately authored MGE broker fix. Its canonical 2,946,937-byte
module SHA-256 is
`2e3ca3776214b22a8a999c0cb3375b05c5e5b157219ed146f0f62af9b477e824`;
actual browser compilation matches. It excludes foreign WIP. Chrome used
default Workers, Auto slice (100000 blocks), short private disk-backed /tmp,
15-second startup/protocol and 7.5-second evaluate bounds. Only the child's
DBUS variable was omitted. The observer changes logging only.

The personally reviewed route was English, unchanged Heralds OFF, intro
Escape, unchanged shipped TUTORIAL.SAV, Washington4000BC, Barracks then
Warriors, one deliberate Enter to the advances tutorial, Bronze Working,
individual visible End-of-Turn Enters, first Warriors3920BC and ArrowUp.
The returned map shows the Warrior north of Washington and revealed terrain.
Discovery opens the original Authorware/Get_Info helper. Exit and Escape
retain its image; clicking the original parent Game menu returns the map.

Capture45 visibly offers Pick Music. The exact acknowledged selection in46
creates `C:\\CIV2.EXE`, class BCEasyWin; the taskbar can bring its blank white
console forward (49). Capture47 is **a returned map**, despite its historical
`music-dialog-ready` filename. No music list or music playback is established.

The retained read-only observer snapshot48 identifies the actual console path
in **CPU Worker slot0, Win16 current_thread_id1, CS000f, DS/SS04ef**, the main
original NE, not the helper's separate Worker slot1. USER.41 returns to
`1:1eca` with cells initially zero. Its creation notification calls GDI.93
at `1:1b61`, returns to `1:1b66` with AX1 and TEXTMETRIC16 maximum width8,
height15. The next original calls already observe DS:612a=8 and DS:612c=15;
BeginPaint returns to `1:1108`, preceding the original `1:18f5` division.
No INT_DIVIDE_BY_ZERO or fatal process exit follows. This ties the generic
notification fix to the real consumer and real metric source. The earlier
failed scope did not retain its task-register packet; its module/site and
exception remain the baseline, rather than fabricated baseline register data.

## Remaining failure and closure

Get_Info remains a visible renderer window behind the parent (capture59:
helper z3, main z382). Game Options and Quit selections dismiss their menus
without showing an options/exit dialog. A register sample56 is in original
segment50's message loop (CS0197, EIP00411509). This does not establish a
helper-return, task-routing or CD cause. No speculative fix was made for it.
In particular, the existing menu-disabled-owner regression deliberately drops
menu output for a modal-disabled owner; these images do not authorize bypassing
that rule. The actual disabled/modal state was not captured before closure.

Audio observation50 found the actual audio context suspended; there is no
positive generated-audio observation. No hidden resume or audio/codec/media
removal was used. Sound is unproved.

The final read-only inspector mistakenly called the `_audioGraphSnapshot`
property as a function. Its TypeError at20:44:26 closed the controller before
an ACK/capture for that read. This is a harness failure, not a guest exception.
The browser closed in finally, the profile was removed, native supervision
exited1 with no tracked leaks, and all runtime PIDs were checked absent.
Guest exit, memory release and render/Worker retirement were not observed
after that failure; browser pipe-EOF receipt fields are unavailable. They
must not be inferred from native cleanup. No host Stop or forced-quit command
was sent, and no normal Quit is credited. ALL3 was explicitly released at
20:44:37 for the preserved MGE queue. No second original or box was started.

The final audit verifies 165 canonical compiler inputs, 295 consumed Git
inputs, actual browser module identity, unchanged 434 media files and foreign
fourteen-file patch, and all297 tracked native PIDs absent. All59 successful
original ACK/PNG identities were reviewed; fifteen selected original images
are retained with the complete command/review/hash audit. The final failed
read has no ACK or image and was not replayed. The controller's final served
URL ledger was lost on its failure; the consumed source-view ledger survives.

The result is scoped: **divide fix passed; gameplay through discovery passed;
sound and normal Quit failed/unproved; P1 remains open.** No performance,
recording, deployment or full-release claim is made.
