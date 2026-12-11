# GetTopWindow desktop authority, 2026-12-11

`handle_GetTopWindow` previously asked `wnd_find_first_child(arg0)` first.
For NULL, that helper returns the highest process-local top-level WND record.
Any such record suppressed `host_get_window_related(0, GW_CHILD)`, hiding a
higher window in another guest context or an authority order that differs
from the caller's WAT ranks.

[Microsoft GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
defines the highest Z-order child for an explicit parent and the highest
Z-order window for NULL, returning NULL when there are no children. The
contract does not specify a visibility/activation filter. This is documented
API evidence, not a measured Windows 98 VM reference; no numeric LastError or
undocumented invalid-handle outcome is inferred.

The repair only skips local lookup for NULL. The existing host import owns
that result, including zero. `lib/host-window.js` resolves the shared renderer's
top-level Z order, including hidden/disabled and owned windows, excluding
WS_CHILD. When attached, `ProcessDesktop.attach` replaces that import with its
existing `snapshot()` relation resolver: live local rows are published, the
actual authority returns all sessions' rows, and its `order` then `z` selects
the top. No host resolver, enumeration, IPC, registry or lifetime code changes.
Non-NULL parents retain `wnd_find_first_child` and its actual child/sibling Z
order, followed by the supported host fallback if there is no local child.
The desktop phantom handle continues through that fallback. ABI cleanup stays
eight bytes for the return address and one argument.

`test/test-gettopwindow-public.js` loads a generated PE into the whole canonical
module, resolves USER exports through GetProcAddress, executes actual x86 CALLs,
and registers a guest WNDPROC forwarding to DefWindowProcA. All ordinary windows
come from public CreateWindowExA, SetWindowPos and DestroyWindow calls. Two
owned guest contexts have separate memories and disjoint HWND ranges. One mode
shares the real renderer; the other uses two actual ProcessDesktop clients,
real authority/client workers and socket transport, with unmodified publication,
metadata, rows, snapshots and order handling. This is not a two-OS-process
proof. There is no transport mock or source substitution in the runtime test.

Controls cover NULL/desktop handle, local plus peer, no-local fallback, empty
desktop, hidden/disabled owned popup inclusion, owned-popup exclusion from
children, child creation at bottom, TOP/BOTTOM/sibling insertion/NOZORDER,
direct children versus grandchildren, creation/destruction/new lifetimes,
query preservation of order/visibility/foreground, stdcall stack guards and
nonvolatile registers. The renderer-only fallback control intentionally creates
a host parent/child using the production renderer API rather than guest
CreateWindowExA; this is explicitly separate from the real-created guest cases.

An additional authority control invokes the installed production host
`show_window(ah, 4)` callback on an actual created window. That raises/publishes
its renderer record while leaving its lower WAT rank unchanged; a real snapshot
and independent public FindWindowExA confirm the authority's order before the
GetTopWindow queries. This host-boundary control is not a guest ShowWindow or
Windows activation-parity claim.

Existing ProcessDesktop publication stamps changed records in row iteration
order. A SetWindowPos operation can renumber several renderer records, so the
last published stamp can differ from renderer Z; top-level WAT ranks also need
not be updated by that positioning path. The test records the real snapshots
and follows authority order rather than inventing a globally correct raise
policy. These broader ordering behaviors are unchanged by this narrow repair.

The two pre-existing untracked GetTopWindow closure fixtures are leads only:
they omit current registry helper dependencies and model transport/metadata;
one additionally expects the old child-slot proxy. They are not adopted or
used as public integration proof.

Evidence: `scratch/runs/gettopwindow-desktop-order-20261211T3128/`.
The same-input canonical pair reports 22 PASS / 19 FAIL (378 public calls)
before and 41 PASS / 0 FAIL (494 calls) after. The shipped layout-stamped
artifact also passes all 41 cases. Ten focused child/sibling Z-order,
parent/owner, Win16 positioning, timer lifetime and desktop regressions pass,
as does the Node 24 build under `/tmp/wine-build.lock`.
