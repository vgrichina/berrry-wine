# GetTopWindow desktop extraction fixture

The existing untracked `test-gettopwindow-desktop-order.cjs` failed before
instantiation, on both versions reported by EnabledPopup3328 and
GetTopWindow3332. Its explicit extraction list omitted `wnd_find_child_z`,
called by `wnd_find_first_child`, and the transitive `wnd_slot_z_above`.
It also omitted `wnd_lookup_retired`, now called by the public handler after
df11f7bbd. The compiler reported the first missing function; constructing a
module from the absent binary then obscured that diagnostic with a TypeError.

Only the fixture changes here: add those three verbatim production functions,
declare its eight-slot retirement region, and assert compilation success before
using the binary. The existing seams remain explicit: locks, slot-reset side
tables, metadata and synchronous broker transport. The retirement region starts
zeroed in each fresh miniature instance. The production handler and its retired
target guard remain unchanged.

The fixture's two local-child cases also had stale slot-order expectations.
Its direct `wnd_table_set` allocation assigns increasing native ranks, so C is
initially above B. Raising B and then C must select each in turn. Real public
CreateWindowEx inserts a child at the bottom in this implementation; that path
has separate literal expectations, including TOP, BOTTOM, insertion after a
sibling, NOZORDER and nested-child boundaries. No meaningful assertion was
removed. Other miniature fixture expectations remain unchanged.

## Independent checks before editing the fixture

`test-gettopwindow-desktop-contract.js` uses the full module, a loaded PE and
actual x86 public USER calls. Its helper supplies call mechanics and allocation,
never expected answers. All 28 named cases passed before the extraction edit.
They cover NULL and explicit desktop handles, foreign roots beating a nonempty
local registry, hidden roots, disabled owned popups, local native child order,
child mutations preserving global order, host-only fallback and teardown.
Two actual ProcessDesktop clients use the production authority, Workers and
socket transport; this is two emulator guest memories in one OS process.

The pre-edit negative controls use the same literal assertions:

- A complete-module handler mutation tries local roots first for NULL:
  19 cases pass and nine fail.
- A deliberately broken ProcessDesktop publication folds native child rank
  into the parent's global rank. Actual publishing and authority transport
  remain active: 27 cases pass and the child/global-order case fails.

The original 28 public controls also pass using the published 9dd49aeb5 host
and desktop sources loaded in memory. Later foreign-parent public child checks
exercise DesktopChildOrder3340's separately owned resolver correction. This
task does not edit its branches or its related/find fixtures. The new `.js`
entry runs the supplementary `.cjs` fixture after the independent public checks,
so normal test discovery exercises both. The miniature fixture passes 25 cases;
the Node closure audit changes from two unresolved direct callees to none and
records the transitive child comparator dependency.

## Contracts and boundaries

[Microsoft GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
specifies top child Z order for an explicit parent, global top Z order for NULL,
and NULL when there are no children.
[GetWindow GW_CHILD](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
examines direct children, excluding deeper descendants.
These are API contracts, not a measured Windows 98 reference trace or an oracle
for initial Win98 insertion policy. No runtime global-order redesign is made.

The existing retired-target full-module suite exercises actual USER.229 far
calls from generated NE guests, narrow/wide HWND mapping, Pascal cleanup and
real creation/destruction callbacks. The nearby Win16 GetWindow bridge is
checked as implemented. No new Win16 parity, invalid narrow-handle policy,
OS-process isolation or real Windows result is claimed.

Evidence: `scratch/runs/gettopwindow-desktop-fixture-fix-20261211T3344/`.
It contains the original fixture patch and failure, public module and compiler
facts, dependency graphs, negative-control recovery scripts and logs, focused
test receipts, and locked Node 24 build logs. Tracked tests read no run files.

Two Node 24 locked builds pass. Focused suites pass for public GetTopWindow
(41 cases), its retired-target guard (246 cases plus ten actual NE cases),
public child Z order, retired GetWindow, the actual nearby Win16 GetWindow
bridge, GetParent/owner and both SetParent controls. The first GetParent-owner
compile refused concurrently changing inputs; its failed receipt is retained,
and a fresh process passes. Final compiler facts match all 157 current inputs.
Baseline-to-final module comparison finds only the separately owned
`win16_SetMenu` body changing; GetTopWindow and every other body are identical.
