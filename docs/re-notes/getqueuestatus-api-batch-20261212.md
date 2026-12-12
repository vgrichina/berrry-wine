# GetQueueStatus supported API batch, 2026-12-12

This change fixes a reproduced USER queue-status defect in the Windows 98
emulator: the handler always returned a zero low word and omitted timer,
sent-message and hotkey readiness. It also treated retained generated input
as ordinary posts and used a process-wide nonclient paint count. This is
compatibility engineering for guest games; no real-user input capture,
external target, guest disassembly or binary patch is involved.

The contract comes from Microsoft's
[GetQueueStatus documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getqueuestatus),
[PeekMessage documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea)
and [WaitMessage documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-waitmessage).
The high word describes currently available requested work; the low word
marks requested work added since its previous observation and still queued.
A zero mask observes no category. Filtered Get/Peek clears the POSTMESSAGE
observation, while ALLPOSTMESSAGE requires both range endpoints to be zero.
Status remains a readiness hint: retrieval can internally process work.
No historical Windows behavior was inferred from Wine.

| Supported category | Actual fixture producer / retained state |
| --- | --- |
| KEY (1) | Host input FIFO, key down/up and system key down/up |
| MOUSEMOVE (2) | Host input FIFO, retained WM_MOUSEMOVE |
| MOUSEBUTTON (4) | Host input FIFO, supported button/double-click/wheel classes |
| POSTMESSAGE (8) | Public PostThreadMessageA/W, PostQuitMessage, overflow FIFO |
| TIMER (16) | Public SetTimer/KillTimer, due and PM_NOREMOVE generated WM_TIMER |
| PAINT (32) | Live public STATIC HWND, InvalidateRect/ValidateRect, actual owner |
| SENDMESSAGE (64) | Public cross-thread SendMessageA parked at the scheduler boundary |
| HOTKEY (128) | Public RegisterHotKey plus a matching hardware key, actual WM_HOTKEY |
| ALLPOSTMESSAGE (256) | Same posts, independently observed with filtered Get/Peek A/W |

Composite flags are unions of these nine supported bits. All 512 supported
masks are exercised, including zero, fresh/repeated and unselected observations.
RAWINPUT, TOUCH and POINTER are outside this Win98 batch; no unsupported API
was replaced with success. Numeric input messages already supported by this
emulator are tested without claiming every message existed in Win98.

The implementation adds independent category publication/observation state,
leaving WaitMessage's established new-work bookkeeping intact. FIFO payloads
and category epochs publish under the existing window lock. Destination rows
are prepared before that lock; overflow allocation and queue selection are
unchanged. An appended 80-byte region holds a process-generation stamp and
16 lazy aligned heap pointers. Each thread's 1,024-byte row also retains
independent timer-source snapshots, so another due timer remains new while
an older timer is unread. A same-process thread rejoin retains observations;
a loader process-generation change invalidates heap pointers before reuse.
All existing region placements are preserved.

Get/Peek observe categories without consuming additional messages. Hardware
and generated timer work moved into the FIFO after observation retains its
source class without becoming newly posted work. Explicit quit publication
is necessary for remove/repost cycles with the same quit flag value. Paint
checks use the calling thread's windows rather than a global nonclient count.
Incoming synchronous sends use the scheduler's real pending indication;
local synchronous sends do not manufacture queue work.

`test/test-getqueuestatus-api-batch.js` is an independent public x86 ABI
regression against the whole canonical module. It loads a PE using
`checkLoadPeEntry(e.load_pe(n))`, resolves public exports, executes guest calls,
and checks stdcall cleanup, continuation count, nonvolatile registers, caller
code/argument frames, stack/allocation canaries and unchanged MSG storage.
Sixteen module instances join the same process as actual TIDs 1 through 16;
another actual process memory and PID demonstrate queue isolation. The test
also checks overflow ordering, new work behind an unread backlog, filtered
Get/Peek A/W, PM_NOREMOVE retention, real parked/woken WaitMessage, actual
parked SendMessage payload/reply, thread rejoin and fresh loader heap canaries.
Input and clock seams are deterministic host boundaries, not private WAT
replacements. The send pending indication is supplied only after a real public
sender parks, followed by normal native delivery and sender completion.

The identical frozen fixture reports **80,877 passes / 1,278 semantic failures**
on baseline module `b72c4f488833c7660d76c315e75cc2ef1cc4ed14ff4d5bb2f16565d864895809`
and **82,155 passes / zero failures** on built candidate
`6e4f834e2cd1417e1990e22dd9f1d42b4a972f8cf483f451cddce02bc738ad4a`.
Five source mutations of only this change produce semantic RED:
zeroing low bits (1,181 failures), acknowledging unselected categories (772),
never acknowledging categories (788), misclassifying retained timers as posts
(16), and retaining old heap pointers on reload (13). These controls run the
same public fixture, not a mirrored model of the implementation.

Evidence and exact source/module identities are retained under ignored run
`getqueuestatus-api-batch-fix-20261212T3916`. Native scopes use finite epoch
second deadlines, actual nonblocking emulator-slot locks and resource floors.
Initial compile/allocation/alignment and fixture-development failures remain
in the run; their scopes were closed before fresh runs. An incidental
PostQuitMessage(nonzero) exit-code discrepancy existed on both baseline and
candidate. The status fixture uses exit code zero; this change does not claim
to repair nonzero quit payloads. Ambiguous historical behavior would require
an owner-provided real Windows reference, not a guessed compatibility change.

The initial focused suite has 20 passing tests and two paired baseline/candidate
failures. Passing checks include WaitMessage new work; MsgWait Ex polling,
parking and infinite timeout; GetMessage invalid HWND; Peek and Win16 message
filtering; Win16 modal timer routing; window timer retirement; foreign-thread
SetTimer and DestroyWindow; USER MSG scratch; process/DirectInput input ownership;
startup sparse boundaries; keyboard API (223,482 assertions), physical keyboard
(602), mouse API (135,431), ordinary mouse (55,070) and mouse DirectInput (21,999).
Creator enumeration has the same two callback/teardown failures on both modules.
Shared startup output raises the same ESHAREDHEAP_LINEAR_ACCESS error on both.
Normalized diagnostics are identical; assertions and existing test files are
unchanged. This is not a claim that the entire neighboring suite is green.
No stale snapshot extraction or fixture pins were refreshed.

After main advanced to `852d99043544fcb45161adab3de8aa4d76d53e8b`, a fresh
Node 24 full locked build passed. Its exact module
`f7b6c006aa74b60e3d61e312848056b8029d731e2c3811664c870044eb00e265`
again passes all 82,155 public status assertions, plus WaitMessage, window timer
retirement, foreign-thread DestroyWindow and the 602-case physical keyboard
fixture. Recompiling the same current source closure with only the five owned
WAT files restored in memory from committed HEAD produces baseline
`5f080205024a9e6f19a26f736d7713bb3dc69e997ee4331a6fe6fc40e739ec64`:
the identical fixture again reports 80,877 passes and the same 1,278 failures.
The current-source comparison excludes unrelated main changes as an explanation.
Compiler manifests, canonical input hashes and both unique modules are retained;
no checkout, branch, worktree or source-tree copy was created.
