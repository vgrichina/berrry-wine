# GetMenuItemRect shared output: contract stop, 2026-12-04

Run: `20261204-refill-1115-menuitemrect-shared`.

This bounded Windows 98 game compatibility task stopped before a runtime
reproduction because an independent exact geometry contract was not established.
No handler was edited, and no new regression test was authored. This is neither
a passing shared-heap test nor a reproduced production defect.

## Existing coverage inspected

`test/test-menu-item-rect.js` is the only JavaScript/CJS test found by searching
`test/` for `GetMenuItemRect` and `menuitemrect`. It directly invokes a test WAT
wrapper around the handler, authors internal menu records, and allocates its
RECT with `guest_alloc`. It does not use public compiled-x86 exports or actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` output storage. Its expected bar and popup
coordinates depend on exported painter geometry helpers. That is useful existing
coverage, but it does not meet this task's independent-oracle requirement.

## Independent contract examined

Microsoft's [GetMenuItemRect documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmenuitemrect)
specifies a zero-based menu position, screen-coordinate bounding RECT, nonzero
success, and that menu positions require the menu to be displayed. It does not
specify the exact item rectangle for a chosen ordinary window, label, and style.

The [Using Menus documentation](https://learn.microsoft.com/en-us/windows/win32/menurc/using-menus)
describes owner-drawn item measurement as input to system menu-size calculation.
The [WM_MEASUREITEM documentation](https://learn.microsoft.com/en-us/windows/win32/controls/wm-measureitem)
describes supplying owner-drawn dimensions. These sources do not establish an
exact screen rectangle for the requested ordinary attached menu item. Switching
to an owner-drawn case would change the requested case and still need an
independent placement/padding contract.

Literal window placement alone does not determine all four item edges. Copying
the implementation's text measurement, padding, or bar offsets into literals
would retain the same circular oracle. A screenshot or linear/shared agreement
would also not establish those expected edges. No such substitute was used.

Per the explicit task stop condition, no public compiled-x86 fixture, heap,
window, emulator route, or remote box was created. Actual allocated shared-output
behavior remains untested by this task. A real Windows 98 reference with exact
fixture parameters and recorded rectangle, or independent documentation of that
geometry, is needed before writing this particular regression. Wine was not used
as a reference.

## Validation and evidence

`flock /tmp/wine-build.lock bash tools/build.sh` passed (exit 0). Its output is
retained in the run's `build.log`; it is not API runtime evidence. Evidence also retains
the exact existing menu-source Git diff, this owned note's new-file patch, and
the inspected test hash. Foreign WIP remains untouched. Final resource and box
fields are recorded in `result.json` (no box was created).
