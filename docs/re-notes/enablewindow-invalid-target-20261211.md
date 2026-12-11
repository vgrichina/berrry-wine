# EnableWindow / IsWindowEnabled target admission

Both APIs now require `wnd_lookup_live` before reading style or sending messages.
`wnd_table_find(0)` intentionally finds an empty record; it is not public HWND
validation. A row retired during real DestroyWindow teardown is also inadmissible.
The existing local-row requirement remains, including live zero-WNDPROC rows.
No renderer-only fallback, creator-thread restriction or LastError write was added.

Microsoft's [EnableWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablewindow)
specifies the prior disabled-state BOOL, synchronous WM_CANCELMODE on disable,
and WM_ENABLE when the state changes. [IsWindowEnabled](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowenabled)
tests the specified window. These sources establish no special NULL target and
are not a measured Win98 numeric-error or cross-thread oracle. The guard preserves
the existing invalid-target zero result and stdcall cleanup. The valid path,
including repeated-disable cancellation and normalized notification BOOL, is unchanged.

`test/test-enablewindow-invalid-target.js` uses the full canonical module, a
generated PE, loader-resolved public x86 thunks, actual registered WNDPROCs and
RET 16. The same test records 28 passes / 8 failures before and 36 passes after,
with 716 public calls each. NULL with empty, partial and emptied tables falsely
reports enabled or mutates an empty record before the fix; NULL with a full
table already rejects. During actual DestroyWindow host-retirement reentry,
the old row similarly reports enabled and accepts a style mutation. These runs
do not establish a guest WM_CANCELMODE callback for NULL. Unknown and fully
removed handles already reject. Real live custom, builtin and zero-proc windows,
prior-state returns, notification messages/parameters/order, default capture
release, cached lookup retirement, slot reuse and numeric HWND reuse are positive
controls. Every tested EnableWindow/IsWindowEnabled call checks its whole caller
frame, exact ESP, nonvolatiles, stack perimeter and completed callback depth.

`test/test-enablewindow-win16.js` executes generated NE code through actual
RegisterClass/CreateWindow and far USER.34/35 imports. It records 10 passes /
4 failures before and 14 passes after, covering NULL, unknown and destroyed mapped
handles, live prior-state returns, nonzero BOOL, Pascal cleanup and nonvolatiles.
This is bridge coverage, without extending Win16 callback-delivery policy.

The existing tracked EnableWindow test and untracked
`test/test-enablewindow-reentrant-destroy-1318.js` were run unchanged; the latter
passes before and after with actual nested guest destruction, sibling focus and
capture replacement, output guards and prior-state return preservation. It was
not promoted into this commit. Other focused tests cover DestroyWindow invalid
and foreign-thread admission, synchronous callback ownership, Win16 handle
retirement, window positioning and the NE window-long callback bridge. Node 24
locked full build passes. No Windows VM or Wine reference run was used.

Evidence: `scratch/runs/enablewindow-null-target-20261211T3108/`. The paired
canonical modules use the same Git baseline and differ only in these two
handlers; separate final-tree checks include the concurrently published enum fix.
Initial setup-frame harness failure and a first after-module compiled against
the concurrent enum commit are retained separately; neither substitutes for the
paired reproduction.
