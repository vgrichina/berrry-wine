# DestroyWindow supported guest API batch

This work concerns the Win98 emulator's guest windows, allocated memory and
queues. It uses no host windows, real input capture, game binary, Wine reference,
performance measurement or public deployment. The existing invalid-HWND,
creator-thread, UT wizard descendant publication and Win16 timer-retirement
repairs remain distinct and are exercised as controls.

Microsoft's [DestroyWindow reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow)
specifies a success BOOL, destruction of child and owned windows and timers,
creator-thread restriction, and parent notification unless WS_EX_NOPARENTNOTIFY
is present. Its broad description of destruction does not specify the ordering
of all callbacks. The more specific
[WM_DESTROY reference](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-destroy)
says a parent's children still exist during that callback;
[WM_NCDESTROY](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-ncdestroy)
follows their destruction.
[WM_PARENTNOTIFY](https://learn.microsoft.com/en-us/windows/win32/inputmsg/wm-parentnotify)
documents notification before child destruction, child ID in HIWORD(wParam),
WM_DESTROY in LOWORD and child HWND in lParam, including ancestor delivery.
These are API documentation expectations, not measured historical Win98 results.
No undocumented sibling/owned callback ordering or foreign-thread numeric
last-error value is inferred.

The original recursive helper destroyed children before WM_DESTROY, scanned only
parent links and omitted WM_PARENTNOTIFY. Owner-linked popup rows, timers,
messages and renderer/input publications could survive. An actual x86 callback
could recursively destroy a source or its parent, create a new top-level with
the same numeric HWND, then return to the stale outer teardown. The outer call
sent notifications to or removed the replacement, canceled its timer and purged
its post/input lifetime. These failures reach public guest assertions.

`wnd_destroy_recursive` now retains the generation and far-notification decision
in invocation locals, delivers parent notifications and WM_DESTROY, scans both
parent and owner relationships, and sends WM_NCDESTROY after descendants.
It rechecks its source generation after each callback, recursion and host
teardown. Restarting the scan covers a new descendant in an earlier freed slot.
`handle_DestroyWindow` retains source/activation-owner generations, refuses a
known foreign process publication without granting authority from missing local
TID metadata, and reconciles a promoted main that belonged to the removed owned
tree before the existing focus continuation. Unknown-owner renderer-only
lifetimes keep their existing supported path. Same-process foreign creators are
still rejected by the existing guest-thread guard.

The batch loads a generated PE through checked load_pe, resolves actual public
x86 API thunks, allocates guarded guest code/data/stacks, checks nonvolatile
registers, exact final stdcall ESP, one actual caller continuation and synchronous
callback-depth cleanup. The focus continuation legitimately reuses consumed
stack space, so consumed DestroyWindow arguments are not asserted immutable.
Actual guest WNDPROCs test A/W custom, native and subclassed builtin targets,
top-level/child/grandchild/owned hierarchies, hidden/visible/iconic/disabled state,
userdata/parent/owner/TID during notifications, recursive owned popup trees,
timers/posts and retained unrelated input. Guest callbacks destroy/reuse source,
parent or sibling from WM_DESTROY/WM_NCDESTROY and parent notification. A host
publication observer queues only a fixture input record for the new guest
lifetime to verify stale destruction cannot purge it. Shared-memory instances
use real init_thread TIDs 1..16 and public creation without rewriting creators.
Separate process memories cover shared renderer and socket desktop publication.
No guest HWND or control ownership metadata is fabricated.

Evidence and final validation: `scratch/runs/destroywindow-api-batch-fix-20261212T3728/`.

The final candidate module is SHA-256
`9d56c02c9ab0e117e10eba67dfbc22c7cb21c1bb285398164ffacff5a9998af9`.
Baseline is the canonical `fe10b54d5` module
`dbd3bf2735dbbb27ad9414005ff542cee6f8db0c7e196f8c1a1947d6ceb2fe0f`;
all 157 baseline compiler inputs were checked against Git. The candidate's
157 compiler inputs and relevant runtime helpers are recorded separately.
An exact source audit confirms only `handle_DestroyWindow` and
`wnd_destroy_recursive` changed in the two WAT files.

The complete paired run reached 22,138 baseline passes and **19,219 baseline
public failures**, against **41,357 candidate passes and zero failures**.
Both entered every scope and ended normally (baseline exit one for assertions,
candidate zero), with finite native cleanup and no leaked processes. The
local paired scope reached 13,022 candidate passes against 6,958 baseline passes
and 6,064 baseline failures. Five one-component negatives reached respectively
202 generation, 5,560 owner-tree, 288 notification-order, 20 parent-notification
and two activation-owner generation failures. Each negative entered the guest
and failed public assertions with an ordinary exit; lock admission is not RED.

The original invalid-window and foreign-thread controls, real Win16 destroy,
modal destroy, icon, position/DefWindowProc controls, synchronous ownership,
callback invocation cleanup, main recreation, UT wizard and EndDialog controls
pass. The small existing Win16 timer closure needed only dependency signatures
for the new calls; its original nine timer/lifetime cases pass. Its no-callback
generation seam is supplementary to the full public callback/reuse batch.
The invalid-window success-tree notification total includes the six documented
ancestor notifications; none of its rejection assertions was weakened.

Initial overstrict consumed-stack fixture failures, initial callback-review
build rejection, failed lock admissions and the baseline's original class
cleanup stop are retained. The corrected fixture cleans surviving failed rows
after public observations so the complete baseline can proceed. All native
scopes are finite and their receipts/PID audit distinguish failures from
normal closure. No separate acceptance task or historical Windows oracle is
claimed.

Final Node 24.22.1 locked full build passes. Full original regression suites
pass: ShowWindow 28,246; placement 16,140; SetWindowLong 36,480; SetWindowPos
135,732; SetParent lifetime 253; EnableWindow 87,785. The actual full-module
PE/NE timer-retirement control passes, including two real modal Win16 lifetimes
with timer rearming and narrow-handle reuse. The existing native Win16 paint
destroy/replacement control passes all 622 checks. No Win16 notification,
position, timer or synchronous-thunk implementation was replaced. All 65
recorded finite scopes have closed without leaked processes; every recorded
target and supervisor PID is absent at the final validation audit. Lock-admission
failures, exploratory assertions and build/fixture failures remain separate
from the final successful controls in the retained receipt audit.
