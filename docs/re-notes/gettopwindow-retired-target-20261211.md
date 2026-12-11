# GetTopWindow: retired non-NULL parent

GetTopWindow could return a retained child HWND for a parent already retired
by actual DestroyWindow. The fix adds an early `wnd_lookup_retired` guard only
inside `handle_GetTopWindow` in `src/09a5b-handlers-window-late.wat`.
It returns NULL and performs the existing one-argument stdcall cleanup.

[Microsoft's GetTopWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
selects the highest child of a supplied parent, returns NULL for no children,
and gives NULL input the separate global Z-order meaning. The guard preserves
that NULL contract, host-only/desktop authority, and local child order.
No shared traversal, host relation, global order, retirement, bridge or error
policy changes; no numerical Win98 LastError claim or Windows VM measurement.

## Public reproduction and controls

`test/test-gettopwindow-retired-target.js` uses the full production module,
a generated loaded PE, actual public USER thunks and x86 WNDPROCs. A procedure
creates a child through CreateWindowExA during WM_DESTROY or WM_NCDESTROY,
after DestroyWindow's initial child walk. Production host teardown retires the
parent and deletes its publications; production registry teardown retains the
parent row until its final release. At both actual boundaries, the original
GetTopWindow returns the late child's HWND for the retired parent.

The fixture observes the real renderer deletion with a forwarding Proxy and
the real class-retirement import with a forwarding wrapper. It reenters the
public thunk on a separate guest stack and restores the suspended registers.
It never fabricates hierarchy rows, parent fields, Z ranks or retirement flags.
The existing lifecycle retains a retired late-child row; after the query proof,
fixture cleanup uses the existing `wnd_destroy_tree` export because public
DestroyWindow correctly rejects that retired child. This is a query repair,
not a change to that separate lifecycle behavior.

Original and guard-disabled modules report **232 PASS / 14 FAIL**, including
eight stale HWND answers and six unnecessary host fallbacks. The candidate
reports **246 PASS / 0 FAIL**, over 273 public calls. Original and disabled
observations match. Standard Wasm sections of original and disabled are exact;
the candidate changes only GetTopWindow's function body (defined index 4129,
absolute function index 4440, 58 to 90 bytes). The build's extra custom metadata
section is excluded from that executable-section comparison.

Controls include normal/hidden/custom/builtin/zero-WNDPROC parents, child
parents and nested children, owned popups versus actual children, empty child
sets, local child reordering, NULL during retirement, live destruction
callbacks, slot reuse, same-numeric-HWND new lifetimes and actual same-HWND
replacement inside a SendMessage callback. Queries check stack canaries,
stdcall ESP, nonvolatiles, continuation-once behavior, hierarchy/order/heap
state, host mutations and the existing LastError sentinel preservation.

The existing full-module `test-gettopwindow-public.js` additionally checks
host-only children and NULL/desktop combined global order across two guest
instances using the production renderer and actual ProcessDesktop transport.
These are two guest contexts in one Node process, not an OS-process or
Windows-reference claim.

## Win16 and verification limits

Ten generated NE cases execute actual loader-relocated far USER.229 calls,
RegisterClass/CreateWindow/DestroyWindow, mapped narrow HWNDs, parent/child
queries, NULL global order, no-child results and a later child lifetime.
Actual child WM_DESTROY/WM_NCDESTROY far callbacks query their still-live
parent's first child. Pascal stack cleanup, registers, guards and teardown
pass on original and candidate. USER.229's existing `win16_h32` widening,
`win16_h16` narrowing and one-WORD cleanup remain unchanged. The initial
unallocated narrow-handle probe hit the existing `win16_h32` trap; that policy
is retained. No far-bridge host-teardown reentry claim is made.

Twelve relevant tracked focused suites pass, covering public top-window and
desktop behavior, public child Z order, parent/owner, SetParent, sibling walks,
enumeration callbacks/thread selection, lifetime, activation and the nearby
Win16 GetWindow bridge. Three Node 24 locked builds pass.

Supplementary existing untracked `test-gettopwindow-desktop-order.cjs` and
`test-gettopwindow-child-z-order.cjs` fail before instantiation because their
old extraction lacks `wnd_find_child_z`, including with the guard removed.
Tentative retirement wiring was fully undone; both files remain unchanged
and unpromoted. The untracked `test-desktop-child-related-order.cjs` also has
preexisting rank assertions: original Git-controlled imports report 2 PASS /
13 FAIL, current foreign enabled-popup imports report 3 PASS / 12 FAIL; its
Wasm closure is byte-identical and does not read the changed handler file.
None of these failures is presented as passing or repaired here.

Initial fixture errors (missing SetWindowPos entry, attempting public cleanup
of a retired child, and overwriting a retained NE expected handle) are retained
in the evidence. A SetParent compilation refused concurrently changed inputs;
a fresh process passes. The binary audit initially assumed identical custom
section counts; its corrected comparison checks all standard sections/bodies.

Evidence: `scratch/runs/gettopwindow-retired-target-fix-20261211T3332/`.
It retains original/candidate/disabled modules, actual compiler-input facts,
public observations, focused logs, supervision receipts, exact patches and
the generated NE input. The source commit plus relevant patches and recorded
compiler facts recover the modules. No game, browser, capture, Wine, Python,
benchmark, worker or external box was used.
