# Captain Claw normal-exit investigation, 2026-12-20

Two ordinary optimized-tier runs leave Claw active after normal End Game,
main-menu Quit and all six promotional pages. The original window disappears,
but the main thread continues polling PeekMessageA with no quit flag or queued
message. No emulator repair or successful normal-tier Quit is claimed.

The second reproduction used only the existing filtered API logger. It logged
DestroyWindow at original return site 0x4ac468, but no PostQuitMessage or
ExitProcess. The final read-only main-Worker inspection shows EIP 0x07501790
(PeekMessageA thunk), previous EIPs 0x4ac89b and 0x4ac88e, running true, memory
retained, the secondary thread exited, and all quit/queue diagnostics zero.
Its debug tier guard is zero and all five unarmed branch counters remain zero.
Thus API logging alone does not remove the failure.

A separate control armed five existing hit counters after returning to the
main menu. That control naturally logged DestroyWindow, PostQuitMessage(0)
at return site 0x4ac445, then ExitProcess(1) at 0x49a86e. The host stopped,
released memory and retired the guest Worker. Original code at 0x4ac8f5
explicitly returns 1 from the message loop; this exit code is legitimate.
The control wrapper nevertheless returned 1 because its obsolete harness
predicate required guest exit 0. A later attempted inspection of the already
freed instance also failed; both observer errors are retained.

This control is not a fix: set_count calls dbg_recompute, which enables
`dbg_tier_guard` and disables the optimized micro-op tier. Timing also differs.
The evidence narrows the next investigation to execution differences in the
original window procedure and synchronous destruction callback, without yet
proving which instruction or callback is wrong. The existing thread queue
reset maps zero-based worker tid to public tid+1 correctly; no queue-index
patch is justified.

The original procedure 0x4ac040 first calls a virtual message filter and then
routes WM_DESTROY to 0x4ac11e, which invokes virtual slot +0x30. Original
cleanup routine 0x4ac420 unconditionally calls PostQuitMessage after its own
virtual cleanup calls. Static callers alone cannot establish which branch
executes in the failed optimized-tier run. The generated guest test of that branch/virtual-call pattern now passes on
the published module. It runs a 4,000-iteration guest SendMessage loop, then
DestroyWindow inside its final iteration, the original 204-byte filter shape,
a virtual destruction callback that posts quit and returns zero, and the
original DefWindowProcA fallback shape. The optimized tier is explicitly
enabled, debug tier guard is zero, and counters report 4,495 tier entries and
14,372 retired blocks. WM_DESTROY runs once and the explicit quit flag is 2.
Native exit is 0 with no leaks. The bare test harness defaults to tier off;
that setting was corrected before this sole executed fixture. This is a
negative reduction result, not a reproduction or a game repair.

The next original-game observation must read the actual window procedure,
creating thread, calling Worker thread and application virtual table before
teardown. Existing get_window_thread, get_current_thread_id and
wnd_get_proc_export exports provide the metadata; no new tracing protocol or
production source change is needed. A post-destruction row lookup alone cannot
prove which thread owned the earlier live window.

Evidence: `scratch/runs/P1-claw-normal-quit-cause-20261220/`. The API-only
scope closed at 17:07:51 UTC with native exit 1, no leaks, all 30 tracked PIDs
absent and its browser profile removed. The counter control also closed with
no leaks and all tracked PIDs absent. Normal-Quit failure and forced scope
cleanup remain distinct.

Both scopes pinned published source b99259a4349078374d1edf7b7f71a8eb14e87f4b
and module 03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61;
all 163 compiler inputs match the module producer. The Git reader excludes
foreign proposals and original game assets are unchanged. This is Windows 98
emulator compatibility engineering on guest input and game code. No guest
patch, injected WM_QUIT, production-code change, performance gain, benchmark
box or deployment accompanies these findings.
