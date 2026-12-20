# Claw original window ownership and failed Quit, 2026-12-20

The fresh original still fails normal Quit on published 14fe7b5517f6553d1384c2e636e7bb05c4ddb769. Single
Player reaches La Roca; original End Game, main-menu Quit and six promotional
pages remove the window, but the main thread remains active polling
PeekMessageA with no quit flag or post-queue entry. No repair is claimed.

Read-only queries on the actual main Worker before play, before Quit and on
the final promotional page agree: current thread1, window owner1, procedure
0x4ac040, application object138357584, virtual table0x4fc3d4, filter0x42cdc0,
and destruction slot0x4ac420. The secondary Worker reports public thread2
and the same window owner1. Both debug tier guards are zero; main uops remain
enabled, and no hit counters are armed. These are separate snapshots, not
an atomic observation of the eventual DestroyWindow caller.

After the last ordinary Space, the log records DestroyWindow at original
return site0x4ac468 but no PostQuitMessage or ExitProcess. The secondary
thread has exited. The row's owner and procedure queries return0 after
removal; the application pointer and virtual table remain unchanged. Main
EIP is0x07501790, previous original EIPs0x4ac89b/0x4ac88e, with memory retained
and all quit/queue diagnostics zero. A missing window is not process exit.

The actual API calling thread and WM_DESTROY entry were not directly
observed. Accordingly, the evidence does not establish a creating-thread
rejection, a particular interpreter instruction defect, or which synchronous
notification branch failed. The earlier generated callback reduction passes
with uops active; see [that negative reduction](claw-normal-quit-cause-20261220.md).
A future causal test must preserve optimized execution and distinguish the
real notification entry/return, rather than inject quit or auto-exit a
windowless process. Existing NULL diagnostics have trap/count-limit behavior
and must be reviewed before considering them for this purpose.

The module is03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61;
all163 compiler inputs match its producer. All119 served source/module records
verify against the pinned source. Original media and fourteen protected
foreign diffs remain unchanged; LF2's separately owned changes landed in
7c9cab35d. Only the Chrome child omits DBUS_SESSION_BUS_ADDRESS; startup and
protocol bounds remain15000ms. The optional Git-absent build-info.js error is
retained and did not prevent launch or the route.

The scope closed at2026-12-20T17:50:04.526Z, before its480-second control bound,
with native/scope exit1 for missing natural exit, no leaks, all28 tracked
PIDs absent and profile removed. The close command has no reply by design;
its closed-before-ack observer error is retained, and no input was replayed.
Evidence: scratch/runs/P1-claw-window-owner-quit-20261220/. Guest input and
read-only game inspection are Windows98 emulator compatibility engineering.
No production code, CPU gain, quiet benchmark box or deployment accompanies
this report.
