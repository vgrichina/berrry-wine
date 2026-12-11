# Top-level SetWindowPos ordering, 2026-12-11

The public SetWindowPos transaction in `set_window_pos_core` reads back the
callback-mutated WINDOWPOS, validates the surviving target, commits geometry,
and calls `host_set_window_zorder` unless SWP_NOZORDER is set. Its child branch
also updates the WAT sibling ranks and retained DC clips. The top-level branch
previously updated only renderer ranks. Public GetWindow top-level relations
and GetTopWindow(NULL) use the host/desktop order, while WAT window walks can
still observe those stale local ranks.

The second cause is `ProcessDesktop` publication. The renderer compacts sibling
z values after insertion, and the authority formerly gave every changed row a
new order stamp in WND slot iteration order. Those stamps can reverse the
intended insertion and promote untouched local siblings above windows in other
processes. Sorting just the changed request rows would still lose the existing
global interleaving; a per-request raise stamp cannot express BOTTOM or insertion
below a globally ordered sibling.

The repair uses the existing exported `wnd_z_set_after` helper at the
renderer zcommit to project the target's actual resulting position into its
own WND table, skipping windows in other guest memories. No WAT handlers,
child clip transactions, WINDOWPOS callback frames, activation or retirement
routines change. The GetTopWindow authority fix `3d1ed41bc` remains intact.

For an ordinary top-level TOP/BOTTOM/explicit sibling request, the desktop
adapter includes the target's live generation and insertion anchor in the
same synchronous publication. The authority retains existing lifetime order
stamps while accepting the renderer metadata, then removes/inserts that one
target in its current global list. Other contexts' siblings keep their relative
order and position around the requested anchor. The authority processes this
as one transaction; the client never reads and replaces a global list. The
response projects the resulting order back into the publishing process's
renderer and WAT ranks, including insertion behind a foreign HWND that has no
local renderer record. Returned renderer z metadata also becomes the stored
metadata, so subsequent ordinary publication cannot undo the insertion.

The existing child and special TOPMOST/NOTOPMOST publication paths remain
separate. This repair does not introduce a new topmost-band model or owner-group
policy; the existing renderer owner-group activation behavior and desktop-plane
comparator are unchanged. Public regression expectations concern ordinary,
unowned non-topmost windows. Existing parent/owner and owner-group tests are
supplementary controls, not proof of complete Windows topmost/owner parity.

The contracts used are Microsoft's
[SetWindowPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos),
[GetWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
and [GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow).
The first defines TOP, BOTTOM, insertion behind a named window and NOZORDER;
the others expose the resulting first/last/next/previous relationships. The
regression uses NOACTIVATE and establishes order through explicit calls rather
than an assumed creation/activation sequence. These are documented API
contracts, not measurements from a Windows 98 VM; no undocumented error-order
or numeric LastError claim is made.

`test/test-top-level-windowpos-order.js` reuses the full canonical-module PE
harness from `test/test-gettopwindow-public.js`. Every ordinary window is made
by actual x86 CreateWindowExA, and all queries/positioning use resolved public
USER thunks with stdcall stack/register guards. It checks local mode, two
contexts sharing the actual renderer, and two real ProcessDesktop clients with
real authority/client workers and socket transport. Those contexts occupy one
OS process; this is explicitly not an OS multi-process race proof. The existing
forked ProcessDesktop suite supplies additional cross-process controls.

The test asserts explicit interleaving of windows from both contexts, TOP,
BOTTOM from a former top, local/foreign sibling insertion, self insertion,
NOZORDER rank/publication preservation, geometry/visibility/enabled/foreground
preservation, callback replacement of the insertion target and NOZORDER flag,
and callback destruction of the target before zcommit. It compares public
relations against independent expected lists and checks renderer, authority
and WAT projections. The older GetTopWindow authority-divergence control now
explicitly positions its window at BOTTOM before its host-only raise; its
existing assertions and expected query values are preserved.

Evidence and final verification: `scratch/runs/top-level-windowpos-order-20261211T3140/`.

The final same-module, same-test pair reports 7 PASS / 36 FAIL before and
43 PASS / 0 FAIL after (1,720 public calls after). Local public top-level
relations already followed the renderer before; the local failures expose
stale WAT ranks. Desktop failures additionally expose incorrect public
relations. Removing only host rank projection yields 22 failures; removing
only atomic authority insertion yields 14 failures. The shipped build passes
all 43 cases and the existing GetTopWindow suite passes all 41 cases.

Fifteen focused suites pass, including actual forked OS-process desktop
lookup/lifetime/post/foreground controls and the Win16/child/sibling/WINDOWPOS
suites; the renderer owner-group suite also passes. Three pre-existing
untracked extraction leads fail before runtime because they omit the
GetTopWindow helper `wnd_find_first_child`; their failure logs are byte-identical
under baseline and repaired host sources. They are reported separately and
remain unmodified. The Node 24 full build under `/tmp/wine-build.lock` passes.
