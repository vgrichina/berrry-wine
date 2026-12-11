# Ordinary public child SetWindowPos z-order (2026-12-11)

Emulated Win98 guest window compatibility only. Run:
`scratch/runs/child-window-zorder-20261211T3048/`.

The retained `test/test-windowpos-sibling-destroy-callback-1406.js`
prerequisite is correct: sibling BOTTOM, target TOP, spectator TOP with
`0x41b` requests `[spectator,target,sibling]`. The flags include NOMOVE,
NOSIZE, NOREDRAW, NOACTIVATE and NOSENDCHANGING; they do not include NOZORDER.
The ordinary failure occurs before installing its destruction callback.

Microsoft's primary [SetWindowPos reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
defines TOP, BOTTOM, a preceding insertion sibling and NOZORDER.
[GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
returns the highest direct child;
[GetWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
defines FIRST/LAST/NEXT/PREV by sibling z-order and CHILD by highest direct
child. These are documented ordinary contracts; no native Win98 measurement
or Wine reference is claimed.

Current main already has rank-based `wnd_find_child_z` queries. The older
1346 note's allocation-slot query diagnosis therefore describes earlier
source. The demonstrated remaining defect is in `set_window_pos_core`:
it forwards z-order only for non-children and never updates Win32 child
ranks. Public queries retain creation order; renderer creation ranks can
incidentally match the requested initial order while subsequent TOP/BOTTOM
operations leave that mirror unchanged. There are no stale linked-list
pointers to repair in this path.

For Win32 children without NOZORDER, the core now uses existing
`wnd_z_set_after`, refreshes retained DC system clips, then publishes the
same insertion through existing `host_set_window_zorder`. A pure reorder
changes sibling occlusion even when size is unchanged. Omitting that clip
refresh makes the second opaque-overlap repaint retain the old white pixel
instead of displaying the newly topmost black rectangle. Top-level and
Win16 routing remain as before; Win16 still owns its child updates in its
existing positioning bridge. Callback mutation, target validation,
notification ordering and cancellation paths are unchanged. No new ranks,
global sort, renderer registration, or destroyed-insertion fallback is added.

The maintained `test/test-child-window-public-zorder.js` loads an authored
synthetic PE into the complete canonical module. All window operations use
loader-resolved public x86 thunks, with finite returns, exact stdcall ESP,
nonvolatile registers, caller-stack guards, output guards and unchanged
authored guest code checks. It independently checks forward/reverse walks,
all FIRST/LAST/NEXT/PREV and CHILD relations, renderer publication, repeated
TOP/BOTTOM/explicit insertion, NOZORDER (including unrelated and invalid
ignored insertion handles), direct-child membership, unrelated parents and
descendants, hidden/singleton/empty groups, unchanged geometry/styles/
visibility/enabled state/procedure/focus/capture and renderer identities,
and public teardown. Independent native STATIC black/white rectangles with
WS_CLIPSIBLINGS verify actual compositor pixels after public invalidation
and repaint: white, black, white. Both groups are explicitly ordered using
public positioning; this test does not assume creation already synchronized
the renderer's independent ranks.

The exact pre-fix core substituted into the current full closure fails 41
of 60 checks; the repaired module passes all 60. Separate whole-module
negative controls remove registry update, host publication or DC refresh
individually; they must fail their corresponding public-query, mirror or
pixel assertions. No assertion is waived.

The existing ignored tiny child-z diagnostic `.cjs` fixtures have stale
extraction dependencies and independent creation/NULL-host assumptions.
Temporary dependency-only additions were tried, their remaining failures
observed, and those additions fully withdrawn. Those diagnostic expectations
were not changed or adopted into the maintained test. They are not reported
as passing focused suites.

The retained 1406 file remains unchanged. Its later destroyed-insertion
callback is deliberately unexecuted here. This change establishes only the
ordinary valid-handle prerequisite; it makes no claim about undocumented
final Windows ordering when an insertion sibling dies. No game smoke,
real input capture, performance experiment, browser, worker, remote box or
public deployment was used. Box ID/state/expiry/stop receipt are all null.
