# GetAncestor on a live foreign desktop HWND

This is internal Windows 98 emulator guest API compatibility. All fixtures use
ordinary public APIs and allocated guest metadata; there is no real input
collection, external target, Wine reference run or Windows LastError parity claim.

The named `handle_GetAncestor` previously required a local live USER row. An
observer therefore returned NULL for a live foreign overlapped root, owned popup
or nested child, although the shared desktop already published its parent, owner
and style. The local owner's public queries and the literal creation hierarchy
agreed; no new publication fields were needed.

Only the absent-target branch now asks the existing `get_window_info` transport:
16 is GA_PARENT, 17 GA_ROOT, and 18 GA_ROOTOWNER. Shared-renderer queries read
live USER exports from eligible contexts. Worker/socket desktop queries use one
authoritative snapshot for the complete walk. Both keep raw parent separate from
owner, reach the child root before following owners, and repeat the parent walk
after each owner. They retain the existing 256-link guard. The original local
walk is unchanged. NULL, local retirement and invalid flags cannot consult the
foreign authority; unknown and renderer-only handles still return NULL.

Selector allocation was coordinated with ChildPlacement3428 (12–14) and
GetParent3432 (15). No shared hierarchy helpers, class registration, conversion,
SetParent, GetParent, publisher or lifecycle behavior changed. The existing
invalid-target test now permits only the exact read-only query on an absent
non-NULL target with a valid flag; all result, state and LastError checks remain.

`test/test-getancestor-desktop.js` loads the complete production module and a
generated PE, calls public USER imports through x86 stdcall frames, and creates
two independent Worker/socket desktop clients. A separate overlapped owner,
two owned popups, a child and nested child have literal expectations for all
three flags. Independent owner GetAncestor/GetParent/GW_OWNER, creation and
published metadata checks accompany observer calls. Coverage includes ANSI and
Unicode custom classes, builtins, hidden/visible/native/zero-procedure windows,
missing surfaces and absent renderer contexts, both client directions, public
child SetParent mutation, live WM_DESTROY/WM_NCDESTROY queries, recursive
retirement, numeric HWND reuse, process retirement, unknown handles and invalid
flags. Query state hashes, guest stack/register guards and callback counters
check read-only behavior. Tests do not read retained run files.

Evidence: `scratch/runs/getancestor-desktop-fix-20261211T3436/`.
The final public original reports 2,049 PASS / 224 FAIL. Candidate and locked
built modules each pass all 2,273 checks; disabled-handler and disabled-transport
controls each reproduce all 224 foreign failures. Focused
regressions, module hashes, exact Git/patch recovery and cleanup receipts are
recorded in that run. Before adding explicit absent-renderer cases the matrix
was 2,025 PASS / 218 FAIL before and 2,243 PASS after; those earlier scopes remain
honestly retained. The paired original module equals the initial baseline byte
for byte; the candidate differs in exactly `handle_GetAncestor` (body #2736),
with matching module ABI. Node 24 runs the locked build.

There is no GetAncestor Win16 bridge in this tree. Nearby actual USER GetParent
and GetWindow NE tests cover the existing bridges without inventing one.
