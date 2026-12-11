# SetMenu invalid HMENU admission

SetMenu validated its HWND after 43248824a but never validated its nonzero
HMENU. Whole-module public guest calls established a concrete mismatch:
IsMenu returned FALSE for unknown values, destroyed dynamic menus and ordinary
nonmenu allocations, while SetMenu returned TRUE and entered host/layout work.
The invalid calls also succeeded with an existing menu attached. The HWND
admission guard is retained verbatim ahead of the new menu guard.

Microsoft's [SetMenu contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setmenu)
accepts a menu handle, removes the current menu for NULL, returns zero on
failure, and replaces without destroying the previous menu.
[IsMenu](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-ismenu)
distinguishes menu handles, while
[DestroyMenu](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroymenu)
recursively destroys a menu and its submenus.
[LoadMenu](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-loadmenua)
loads ordinal or named resources. These are documented contracts, not
measurements from Wine or a Windows VM; no numeric last-error policy is inferred.

SetMenu now checks the existing menu_handle_is_valid helper before alias,
resource, attachment, host or layout work. Rejection returns FALSE and pops
the twelve-byte stdcall frame. NULL still detaches. The existing helper's
permissive tagged/encoded/legacy ranges remain unchanged; this is a repair of
demonstrated rejected identities, not a complete redesign of resource handles.

A bare helper check would reject genuine heap-backed resource names and raw
GetMenu resource identities. Resource-key provenance now occupies the spare
word at MENU_TRACKING+44, within the existing region. Immutable eight-byte
nodes are published with compare-exchange and shared by guest instances.
LoadMenu A/W records a key only after its ordinary typed resource lookup finds
it; successful menu_load records class/GetMenu keys too. SetMenu and IsMenu
compare against this metadata without interpreting unknown candidates as
resource-name strings. The detached alias registry and its lifecycle functions
are unchanged. Existing missing-resource placeholder returns and permissive
resource destruction are left as compatibility limitations; no dangling-resource
behavior is inferred. No allocator, arena classification, HWND, browser resolver,
timer or clock policy implementation changes are included.

The tracked test/test-setmenu-invalid-menu.js loads an authored resource-bearing
PE into the entire canonical module, resolves public API thunks through the
loader and executes real x86 stdcall frames. Two initialized instances share
memory and create actual windows. Independent controls establish dynamic and
resource menus, named A/W loads, old GetMenu identities, class-owned heap names,
cross-instance names, nested trees, detached edited aliases, zero-ID item data,
NULL detach, foreign-thread targets, local zero-procedure targets and registered
renderer-only windows. Zero IDs are independently checked before attachment
through GetMenuItemInfo; the unrelated existing GetMenuItemID zero-ID limitation
is not used as an oracle or changed.

Only after valid controls pass do rejection assertions run. They cover unknown
values, a destroyed menu, a recursively destroyed child, an ordinary nonmenu
allocation and an unresolved named LoadMenu result, with attached/detached and
visible/hidden targets. Snapshots compare window/menu/paint regions, blobs,
published resource-key nodes, live independent trees, heap cursors, renderer and
host state, guest notifications and canvas bytes. Every call checks return,
stdcall cleanup, caller guard, nonvolatile registers, guest thread and callback
depth. This is sequential runtime evidence, not concurrent teardown qualification.

The supplementary extracted test/test-setmenu-invalid-menu.cjs runs only after
the public suite passes. All 74 checks remain. Two old FALSE-positive fallback
expectations (77 and 0x10000) now require rejection and no effects, following
exact public controls. Valid named/raw fixtures receive the provenance those
public controls establish. Stale closure wiring needed the target-lifetime region,
host query, actual i64 declaration types and explicit allocator-notification, inactive
owner-transition and codepage seams. The HWND companion receives only a menu-validity seam and retains
all 105 assertions. Neither extraction is presented as whole-module execution.

Evidence and final counts: scratch/runs/setmenu-invalid-hmenu-20261211T3088/.
Initial whole-module reproduction was 3 valid PASS / 6 invalid FAIL. The expanded
controlled original compile preserves the valid controls and fails the invalid
cases; final results, module hashes, compiler-input hashes and CI observations
are recorded there. Early fixture checks used GetMenuItemID for zero-ID items,
assumed a NULL DestroyMenu failure, and expected renderer-only dynamic publication;
these setup errors were replaced by independently passing public controls before
any legacy promotion. Closure dependency/type errors occurred before extraction
execution. One adjacent run stopped before instantiation because another worker
changed compiler inputs; a fresh run was required. No rejected action, game,
Arcanum2928 fixture, timer3004 deletion, capture, performance, deployment, external
box or child worker was used.

Final controlled original compile: 10 PASS / 28 FAIL. Final candidate: 38 public
PASS, 74 extracted PASS; existing HWND suite: 31 public and 105 extracted PASS.
All fourteen adjacent menu/resource/attachment/teardown suites and the Node 24
locked full build pass. The isolated candidate excludes the separate DrawMenuBar
change; the final shared build includes its independently published 779e22795.
