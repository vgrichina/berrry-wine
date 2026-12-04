# SetWindowPos insertion-sibling destruction prerequisite (2026-12-04)

Stopped before exercising the requested callback: the public sibling-order
prerequisite is inconsistent. Production remained read-only; no defect in the
requested destruction transition was reproduced and no regression test is added.
Run: `20261204-refill-1346-windowpos-reentrant-sibling-destroy`.

This investigates emulated Windows98 guest window messaging, not real user input.
The requested case is a surviving target whose WM_WINDOWPOSCHANGING callback
destroys its same-parent hWndInsertAfter sibling.

Inspected the z-order suites `test-setwindowpos-child-z-order.cjs`,
`test-setwindowpos-child-z-after-dependencies.cjs`,
`test-windowpos-changing.js`, and `test-desktop-child-related-order.cjs`;
callback lifetime/token suites `test-callback-invocation-lifecycle.js` and
`test-callback-invocation-tokens.js`; nested/destruction suites
`test-window-placement-notify.js`, `test-windowpos-minmax.js`,
`test-win16-windowpos-defproc.js`, and the adjacent public
`test-windowpos-reentrant-sibling-1337.js`. The adjacent public test resizes a
sibling with NOZORDER; the destruction seams retire the original target. None
supplies this surviving-target/insertion-sibling-destruction transition.

Microsoft's [SetWindowPos contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
defines hWndInsertAfter as a window handle or positioning constant and reports
success as nonzero. Its [WM_WINDOWPOSCHANGING contract](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-windowposchanging)
allows WINDOWPOS mutation and specifies a zero handled result. Neither specifies
the final order or failure result when that insertion sibling is destroyed
during the callback. A native Windows VM observation would be needed to claim
that exact Win98 behavior; no Wine reference was used.

The authored probe uses public x86 thunks, a borderless parent at (100,80), and
three same-parent children created as sibling, target, spectator. Their literal
initial screen rectangles are respectively [170,100,220,125],
[110,92,150,122], and [105,180,124,197]. Before installing the destruction
callback, its corrected setup explicitly sends sibling to BOTTOM, target to
TOP, then spectator to TOP, using NOSENDCHANGING, NOMOVE, NOSIZE, NOREDRAW,
NOACTIVATE. The required initial top-to-bottom order is therefore
[spectator,target,sibling]. GetTopWindow(parent) returns spectator, but
GetWindow(spectator,GW_HWNDNEXT) returns zero. The initial-order assertion fails
before callback installation and before any destruction operation.

Current source explains this prerequisite failure: handle_GetTopWindow calls
find_window_z_first, which compares wnd_z_get ranks; handle_GetWindow's child
GW_HWNDNEXT path calls wnd_find_next_sibling, which scans later WndRecord slots.
The last-created spectator has no later sibling slot. This means the proposed
public order walk cannot establish a full literal surviving order even before
the requested lifetime transition. Per task instructions, investigation stops
here rather than repairing this prerequisite or substituting private queries.

Static inspection also found a possible later inconsistency, not runtime proof:
wnd_z_set_after raises a child when the insertion handle has a different parent
(including a retired handle returning parent zero), while host set_window_zorder
returns when that handle is no longer live. No source function ownership was
claimed and neither branch was changed or reached by this probe.

The first setup incorrectly assumed creation supplied the desired z-order; it
failed with [sibling,target,spectator]. Its slot-selection wrapper also confused
test exit 1 with lock contention and executed that same failed setup three times.
That mistake is retained in `probe.log` and the supervisor receipt. The corrected
fresh scope uses distinct flock conflict status 75 and executed once; its failure
is retained in `corrected-probe.log`. Both scopes exited 1 with leaked:false.
No stale endpoints were used. There were four short emulator processes in total,
sequential, each under one weighted emulator lock.

The archived probe contains finite-call bounds, stdcall ESP/nonvolatile checks,
caller-frame and stack-perimeter guards, guarded outputs, authored code checks,
nested DestroyWindow frame checks, and public resource cleanup. Only setup calls
reached the outer ABI checks. The callback, final rectangle checks, nested ABI,
full output guards, and guest resource cleanup were NOT reached and are not
reported as passes. Process-scope cleanup succeeded according to the supervisor;
that is distinct from completing guest cleanup assertions.

The unready probe is retained only as an owned new-file patch in the ignored run
folder. It is absent from test/ and is not committed. Notes-only publication does
not assert a build or focused-test pass. The tested module SHA-256 is
23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de;
its identity with current foreign source WIP is not established. Relevant Git
diffs and source hashes are retained for inspection, not as a source snapshot.
No production changes, module/media copies, browser, worker, remote box, or
performance claims. Box ID/state/expiry/stop receipt are all null.
