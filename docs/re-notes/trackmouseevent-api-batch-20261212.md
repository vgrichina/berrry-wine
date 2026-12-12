# TrackMouseEvent supported API batch, 2026-12-12

This implements mouse tracking inside emulated guest windows. Synthetic PE
procedures and renderer inputs do not monitor host windows or a real user's input.

Microsoft's [TRACKMOUSEEVENT contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-trackmouseevent)
defines the four fields, hover/leave requests, cancellation, query, nonclient
tracking and HOVER_DEFAULT. Query reports the resolved timeout; requesting hover
again resets its timer. [WM_MOUSEHOVER](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-mousehover)
is posted with MK_* state and client coordinates;
[WM_NCMOUSEHOVER](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-ncmousehover)
uses a hit code and screen coordinates. These documented contracts guide the
supported emulator checks, without claiming measured Windows 98 parity.

The proven generic defect was registration lifetime. Recursive DestroyWindow
cleared tracking, but direct dialog-frame removal and host publication retirement
did not. TME_QUERY exposed the dead registration immediately, and deliberate
numeric HWND reuse inherited hover/leave tracking. Registration also retained
stale state across host geometry calls: nested cancellation, completed hover,
or target destruction/reuse could be overwritten by the returning outer call.

The common window removal and host retirement paths now clear matching tracking
records. A revision in previously unused record space changes when registration
is armed, canceled, cleared or completes hover. Registration snapshots that
revision, the target generation and input timeout before host calls; it commits
only if the record and live target still match afterward. The clock is sampled
before publication. Completed nested operations survive. No locks surround host
calls, and the renderer, host input adapters and capture policies are unchanged.

`test/test-trackmouseevent-api-batch.js` loads an authored PE through
`checkLoadPeEntry(e.load_pe(...))`, resolves user32 TrackMouseEvent and comctl32
_TrackMouseEvent, and executes public x86 PUSH/CALL stdcall thunks with a real
continuation. Allocated input/output/code/stack canaries, exact cleanup and
nonvolatile registers are checked. Actual x86 WNDPROCs record callback messages,
creator/current thread IDs and liveness. Renderer motion/button/keyboard input
runs through ordinary host input and public PeekMessage/DispatchMessage; no
invented tracking adapter or input FIFO is used.

| Audit | Coverage |
|---|---|
| Window kinds | Custom A/W, builtin BUTTON A/W, subclass A/W; top, child, grandchild and owned; visible, hidden, iconic and disabled |
| Structure and flags | cbSize bounds/NULL pointer; all four fields; HOVER/LEAVE, combined requests, QUERY/CANCEL/NONCLIENT, unsupported bits, explicit/default/extreme times and query output bounds |
| State and delivery | Immediate outside leave, ignored outside hover, partial/wrong-window/wrong-area cancellation, reset/additive deadlines, hover rectangle, MK_* payload, NC hit/screen payload, no duplicate notifications |
| Queue lifetime | PM_NOREMOVE, pending messages retained after cancellation, destruction/frame teardown purges before numeric reuse |
| Reentry | Geometry cancellation, replacement and destroy/reuse; empty-record target reuse; reentrant hover completion; callback rearm and callback destroy/reuse; unrelated teardown-time registration preserved |
| Identity | NULL/desktop/unknown/retired/reused, known foreign ProcessDesktop/shared renderer publications, real executing TIDs 1–16 and independent per-thread records |

Local-other-creator admission is an explicitly preserved existing behavior;
no inter-thread notification authority or AttachThreadInput parity is inferred.
Hidden/disabled/iconic eligibility follows the current public WindowFromPoint
policy. Return/input preservation is tested without inventing undocumented
LastError expectations. Retirement/reentry controls are deterministic emulator
lifecycle tests, not arbitrary concurrent-race or real-Windows reference claims.

The default whole command is `TRACK_MODE=all node test/test-trackmouseevent-api-batch.js`.
`TRACK_MODE=local` and `threads` are narrower debugging modes. The final matched
baseline has 4,858 passes and 61 failures; the candidate has 4,919 passes and no
failures. The final compiler closure includes 157 pinned inputs. Candidate module
SHA-256 is `80fabb1ff18be988bd127beaac000f736a0c52178cf8f3ee7f7eb3cce2810ae6`;
the matched baseline is `f5b0a97391a98ac10baf40c61041d10aa6e884b80f094e914977e1a37d5d3065`.

Causal negatives use the same public fixture: removing retirement cleanup gives
14 failures, removing revision validation gives eight, removing the exact
registration generation check gives two, and suppressing tracking notifications
gives 323. An initial generation mutation targeted an unrelated comparison and
stayed green; it is retained as an invalid negative. Earlier baseline runs had
14 additional cascading next-thread assertions; draining before each thread
isolates the final 61 failures. Neither preparation result is used as final proof.

Twelve neighboring full batches pass all 377,189 checks and cover ReleaseCapture,
SetCapture, foreground,
active, focus, destroy, enable, show, placement, Long, Pos and Parent. Long's
whole count comes from its top-level JSON (36,480); the field-zero count of
1,040 is bounded. Focused controls include the original TrackMouseEvent test,
capture routing/retirement, held input, Turok187 DirectInput, actual NE focus and
destruction, PE/NE callback bridges, window-timer retirement and host lifetime.
The original renderer tracking fixture fails on both baseline and candidate:
it expects tracking-publication observations absent from current production.
That supplemental failure is preserved and is not this task's RED.

ReleaseCapture 50da/7d1 retained-input routing, SetCapture 38f and the existing
foreground/active/focus/destroy/enable/show/placement/Long/Pos/Parent behavior
remain intact. WM_NCACTIVATE, foreign authority, undocumented LastError,
AttachThreadInput, full Win98 parity and parked 4439/4352 remain outside scope.
No games, performance runs, exact captures, Wine or Windows VM runs were used.

Evidence: `scratch/runs/trackmouseevent-api-batch-fix-20261212T3800/`.
It retains source/new-file patches, exact compiler inputs, module hashes and
binary diffs, small logs, finite native receipts and honest preparation/gate
failures. A concurrent main update changed idle message readiness; premerge
results retain their own identity, and final verification uses refreshed inputs.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.

Final verification uses Node 24.18.1 and the locked full build. Two preparation
builds accidentally inherited Node 20 in shell children and exceeded the RSS
budget; those failures are retained, and the corrected whole-process Node 24
build passes the unchanged budget. Incoming DOS-only code/docs leave every
core compiler input and the tested module unchanged.
