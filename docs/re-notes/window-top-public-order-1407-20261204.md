# GetTopWindow control diagnosis, 2026-12-04

This task concerns Windows 98 emulator game window rendering/input compatibility.
Production stayed read-only; no GetWindow, GetTopWindow, or SetWindowPos changes.
Evidence: `scratch/runs/20261204-refill-1407-window-top-public-order/`.

The requested 1358 evidence identifies `test/test-gettopwindow-child-z-order.cjs`,
not the desktop-order suite. Running that existing test unchanged against current
source reproduced **19 passed, 2 failed**, exit 1. Both failures are named
`real Win16 positioning helper with rendered records`, once for host and once
for broker. Both stop at line 137, `assert.equal(f.related(A),C)`, reporting
65538 (B) versus expected 65539 (C). This is a host GW_CHILD fixture assertion
before `f.query(A,B)`, not a failing public GetTopWindow result. The subsequent
Win16 positioning assertions in those two cases never execute.

The stale comment says renderer creation ranks and registry child-bottom
publication differ. Current CreateWindowExA's extracted publication block
explicitly calls both `wnd_z_set_after(hwnd, HWND_BOTTOM)` and
`host_set_window_zorder(hwnd, HWND_BOTTOM)` after setting the parent.
Consequently B remains above the later-created C in both representations.
The broker fixture also publishes registry Z ranks and sorts child siblings by
those ranks. Expecting C here would require undoing consistent child-bottom
publication; changing GetTopWindow cannot fix an assertion that precedes it.

Microsoft documents [GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
as returning the highest child for a parent, NULL for no children, and the
highest window for a NULL argument. The specific
[CreateWindowExW remarks](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-createwindowexw)
place a new child at the bottom and a new top-level window at the top beneath
topmost windows. These support B at the initial checkpoint. They are modern
Win32 documentation, not a native Windows 98 reference execution.

Current GetTopWindow uses `find_window_z_first(parent)` for nonzero handles,
falling back to host GW_CHILD when that returns zero; NULL uses the host.
Its epilogue stores EAX and advances ESP by 8. The existing suite checks each
successful public query's result, ESP, six other register words, expected host
calls, and unchanged memory from the registry base onward. This is a small
verbatim-source closure with explicit lock, slot-reset, metadata, transport,
and creation-callback seams. It is not full-module public traversal, a complete
memory guard, public DestroyWindow cleanup, browser/gameplay, or callback
acceptance. No such additional passes are claimed here.

Per the unsupported-oracle stop condition, no production ownership was claimed,
no duplicate 1407 test was created, and the existing test was not edited.
The documented initial ordering contradicts its pre-query assertion; these
two failures do not establish an independent GetTopWindow regression. A future
test-owner task may update the stale assertion in place before interpreting
the previously unreachable positioning checks. No alternative defect search
or repair is included. No code commit or locked build was needed for this
documentation-only outcome; no build pass is claimed.

The finite native supervisor recorded exit 1, no leaked process, and sampled
free disk above 6,000,000,000 bytes. One emulator lock was held only for that
run. No Boat box, worker, module copy, media copy, or reference Wine run was
created. Foreign WIP remains untouched. Result JSON records final publication
and resource status after this note is committed.
