# Foreign child GetWindowPlacement coordinates (2026-12-11)

This is internal Win98 emulator guest USER/desktop compatibility work, using
ordinary API calls and valid allocated guest metadata. It involves no external
target, real input collection, fuzzing, Wine reference run or game binary.

## Contract and preserved project policy

Microsoft's [GetWindowPlacement reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement)
requires a correctly sized WINDOWPLACEMENT. Its
[WINDOWPLACEMENT coordinate remarks](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement)
describe workspace coordinates for ordinary top-level windows and screen
coordinates otherwise, including children. These current documents do **not**
establish measured Win98 child behavior. The existing emulator deliberately
uses parent-client child placement for Font Viewer's control layout, and
current screen rectangles for top-level placement. This repair preserves that
project policy across observers; it does not assert that policy is native
Win98 parity. It also retains the existing flags/showCmd and current-rectangle
behavior, rather than redesigning restore history, workspace conversion or
LastError behavior.

## Public failure and cause

`test/test-child-placement-desktop.js` loads the complete canonical module and
a generated PE, resolves public USER APIs, and creates the parent and child
explicitly. A parent at (31,47) and a child at literal local (31,47), size
(80,60), give owner placement (31,47,111,107). Owner GetWindowRect and
MapWindowPoints(parent,NULL) independently agree on screen (62,94,142,154).
The original shared-renderer foreign placement incorrectly returns that screen
rectangle. This reproduces the discrepancy disclosed by Placement3412 after
25ae6d86; the show-state fix did not cause it.

There are three connected coordinate-authority errors:

* `handle_GetWindowPlacement` selects parent-client geometry using local-only
  `wnd_get_style`/`wnd_get_parent`. A foreign child has no local row, so it
  falls through to `host_get_window_rect`, which supplies screen coordinates.
* `ProcessDesktop.rows()` publishes a rendered child's renderer x/y as
  `row.rect`. Those values are local and may be clamped independently of USER's
  signed child coordinates. Foreign public GetWindowRect therefore disagrees
  with both owner GetWindowRect and owner MapWindowPoints. The old socket path
  can accidentally make placement look correct while the screen query is wrong.
* Shared-renderer `get_window_rect` selects the querying context's exports,
  rather than the window owner's. It can fall back to the renderer cache and
  lose negative/nested child geometry.

## Bounded repair

Only the placement handler, exact host rectangle/query hunks and desktop row
publication/query hunks change. The existing get_window_info import gains
selectors 12/13/14 for the live owner's child parent, packed USER x/y, and packed width/
height. Selector 12 is zero for top-level/owned-popup/renderer-only windows;
it distinguishes a valid zero coordinate from absence. Signed coordinate and
unsigned dimension unpacking match the existing local child getters. Local
and retired targets never borrow foreign state, and exact-length rejection
still precedes all placement selectors. Selectors 7/8 remain unchanged.

Desktop publication keeps packed child placement separate from `row.rect`.
For a child with a parent, the screen rectangle comes from the owner's existing
WAT screen geometry exports. That walk adds each immediate parent's client
origin once and includes non-client offsets. Shared rectangle queries select
the window's owning exports through the existing `_windowExports` helper.
Top-level screen placement, ownership versus parentage, hidden/zero-procedure
windows and existing renderer-only/unknown/rendererless admission are retained.
No shared geometry helper, class registration/conversion, import signature,
window lifecycle or setter changes are made.

## Regression evidence

The final identical public fixture reports **1,919 PASS / 263 FAIL** with the
original full module and original host modules recovered in memory from Git
plus the recorded pre-change diff. The repaired full module reports **2,182
PASS / 0 FAIL**. Restoring just the original handler, or disabling selector 12,
provides separate negative controls, each reporting 1,886 PASS / 296 FAIL.
Original and candidate compiler input
manifests differ only in 09a5b; their decoded ABI matches and only body 4418
differs. The retained Node 24 locked-build module has identical ordinary ABI
sections and function bodies to the candidate.

Two actual ProcessDesktop Worker/socket clients and a separate shared-renderer
pair cover builtin/custom/Unicode/hidden/zero-procedure children, signed local
origins, captioned and nested parents, ancestor movement into negative screen
space, owned popups, top-level windows, independent parent show state,
minimize/maximize/hide/restore, live WM_DESTROY/WM_NCDESTROY queries, retirement
before surface deletion, rendererless native children, numeric HWND reuse,
desktop/unknown/renderer-only policy and process retirement.

All 44 output bytes, guards, inactive buffers, a spacer backing page and an
unrelated allocation are checked in normal, HEAP_SHARED and six nonaffine
split-page placements. Public rectangle/mapping observations are independent
of publisher metadata. Query guest continuations, stack/nonvolatile registers,
owner/observer USER state and callback preservation are checked. The earlier
`test-placement-desktop.js` changes only its foreign child rectangle oracle to
the preserved owner parent-client result; prior show-state assertions remain.

Run with Node 24:

```sh
flock /tmp/wine-emu-slot-1.lock flock /tmp/wine-emu-slot-2.lock node test/test-child-placement-desktop.js
CHILD_PLACEMENT_NEGATIVE=1 node test/test-child-placement-desktop.js
WINE_TEST_WASM=/path/to/module.wasm node test/test-child-placement-desktop.js
```

The Node 24 locked build passed. All nineteen focused placement, geometry,
screen mapping, minmax, desktop and class/registration/Unicode/lifetime
regressions passed after the two fixture adjustments described here. The prior
placement matrix passes all 3,928 checks. Actual NE bridge checks pass 28
minmax cases and six class-long cases. There is no implemented
Win16 GetWindowPlacement adapter; existing actual Win16 minmax/class-related
tests provide adjacent coverage, without inventing a placement bridge.

Evidence: `scratch/runs/child-placement-desktop-fix-20261211T3428/`, with exact
Git/patch/compiler-input/module hashes, full original/candidate/disabled logs,
bounded native-supervisor cleanup receipts and `result.json` written last.
The initial fixture's negative top-level creation assumption and MoveWindow
continuation-frame assumption were corrected before the accepted baseline.
An initial candidate JS constant-name error was corrected and its failed scope
retained. The prior placement fixture's obsolete screen-coordinate expectation
was retained as a failure before updating that narrow oracle. The rectangle
mapping fixture's context-only reentry spy was also attached to the child
owner, preserving all rectangle, nested allocation, canary and OOM assertions;
its corrected run passes 321 calls, 1,050 split checks and 1,162 controls.
Frozen Unicode3404
and coordinator artifacts were not touched. No separate box was created.
