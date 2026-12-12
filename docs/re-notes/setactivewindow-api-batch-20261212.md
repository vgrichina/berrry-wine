# SetActiveWindow supported API lifetime batch, 2026-12-12

This batch operates on emulated Win98 guest windows and input queues only.
It uses no host windows, real-user capture, external targets, game runs,
Wine reference behavior, performance measurements or screenshots.

Microsoft's [SetActiveWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setactivewindow)
requires a top-level window attached to the caller's message queue and returns
the previously active HWND on success. Its creator-thread remark distinguishes
changing the caller's active status from transferring ownership to another
thread. [WM_ACTIVATE](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-activate)
documents synchronous same-queue deactivation before activation, WA_ACTIVE,
the minimized high WORD, the opposite HWND in lParam, and default focus for
nonminimized activation. These contracts support the public checks; they do
not establish complete Win98 behavior for every unusual target or reentry.

The generic defect was an inconsistent lifetime boundary. A host-retired HWND
could retain its USER row even though public IsWindow returned FALSE.
SetActiveWindow admitted that row and sent the old window WA_INACTIVE before
the shared transition finally rejected the target. A retired previous active
row could also be returned and notified. Retirement inside a real activation
or closing-focus callback left the outer transaction's active HWND pointing
at the dead target and sent a renderer activation. Public DestroyWindow and
CreateWindowExA could reuse the requested numeric HWND inside a callback; if
the callback explicitly activated that new generation, the outer handler
published an extra renderer activation for a generation it had never admitted.

`handle_SetActiveWindow` now validates non-NULL targets with the existing live
lookup and retains their generation across callbacks before renderer
publication. `active_window_transition_reason` validates the previous active
HWND with the live lookup. After activation and closing focus callbacks it
clears an invalidated publication only while its original serial and target
still own the transition. A nested winner, including an independently activated
replacement under the same numeric HWND, retains its publication. The shared
helper signatures and actual Win16 continuation paths are unchanged.

The supported-behavior audit separates the repaired lifetime boundary from
existing policies retained by the public controls:

| Target or transition | Return / calling queue | Notifications and publication |
|---|---|---|
| Local A/W custom, builtin or subclass top-level, including owned popup | Previous active HWND; target becomes active | Actual deactivation/activation pair; renderer request for the admitted generation |
| Hidden / disabled / iconic local top-level | Existing activation admission retained | Hidden focus allowed; disabled/iconic focus refused; minimized high WORD checked |
| WS_CHILD | Zero; active queue unchanged | No activation callbacks or renderer request |
| NULL, including repeated NULL | Previous HWND, then zero; clears caller's active queue | Deactivation and existing focus release; no renderer activation |
| Unknown, desktop or destroyed HWND | Zero; active queue unchanged | No activation callbacks or renderer request |
| Retired target with retained USER row | Zero; queue unchanged (repaired) | No premature old-window deactivation (repaired) |
| Retired previous active row | Treated as no previous active HWND (repaired) | No activation notification to that retired row (repaired) |
| Fresh numeric reuse outside a callback | New live generation independently admitted | Ordinary activation and renderer publication |
| Known local HWND created by another real TID | Existing previous-HWND return and caller-queue clearing retained | Owner queue untouched; no activation request sent to its renderer |
| Known foreign process publication | Existing zero return and caller state retained | No new foreign activation authority |
| Target retires inside activation / closing focus callback | Original return retained; abandoned publication cleared (repaired) | No dead renderer publication; nested winner preserved |
| Callback destroys, reuses and activates target HWND | Original return retained; nested generation wins | Only nested activation reaches renderer (repaired) |
| WM_NCACTIVATE | Existing missing pair explicitly observed | Public explicit sends prove callbacks are instrumented; semantic repair deferred |

The public matrix covers A/W registered custom procedures, native builtins and
subclasses, top-level/child/owned targets, hidden/visible/iconic/disabled state,
NULL and repeated calls, desktop/unknown/destroyed/retired/reused HWNDs,
previous-HWND returns, actual callback parameters and TIDs, focus and renderer
publication, including the actual renderer record and public foreground query.
The existing foreground query filters hidden/iconic surfaces to the desktop;
the socket publication wrapper performs that query during activation itself.
These visibility controls are observed emulator policy, not new Windows parity
assertions. Real guest TIDs 1..16 share process memory. Independent processes
exercise both a shared renderer and socket-backed ProcessDesktop publication.
Every public call uses a loader-resolved PE x86 thunk, allocated guarded guest
code/data/stacks, actual PUSH/CALL stdcall frames, nonvolatile registers and a
real caller continuation. Callback actions execute guest API calls and RET 16;
host retirement is the existing deterministic lifecycle seam, not an invented
Win16 adapter or a measured concurrent Windows race.

The notification audit deliberately distinguishes observed behavior from API
parity. This path sends WM_ACTIVATE but currently emits no WM_NCACTIVATE pair.
Explicit public SendMessageA/W controls prove the journal receives actual
WM_NCACTIVATE callbacks. Microsoft's
[WM_NCACTIVATE reference](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-ncactivate)
describes the active-state notification and a deactivation veto. This lifetime
repair does not add an unverified Win98 veto or nested ordering policy; that
remaining notification gap needs an actual Windows VM reference before a
separate semantic repair. Existing child rejection, NULL clearing, hidden,
disabled and iconic behavior, and known-local-other-thread versus known-foreign
admission remain compatibility controls. No AttachThreadInput, foreign authority,
undocumented LastError or full Win98 parity is claimed. Parked requests 4439
(mixed-style SetParent) and 4352 (extra bytes) are unchanged.

The SetFocus 65f6cefcd/f9b41fd90, DestroyWindow b71dc6c51, EnableWindow
fe10b54d5 and SetParent e767645d8 repairs, and earlier ShowWindow, placement,
SetWindowLong and SetWindowPos changes are preserved. The foreign untracked
DirectInput first-Unacquire-after-loss test is unchanged; its existing identical
baseline/candidate 16 failures are not this batch's RED.

Validation completed with Node 24.22.1 and finite native supervision. The
isolated published f9b41fd90 baseline has 114 public lifetime failures; the
candidate has 7,778 passing checks and zero failures. Removing only admission,
previous-HWND validation, callback lifetime checks or publication generation
validation produces respectively 48, 12, 18 and 18 failures. These causal
negatives preserve the other repairs; the combined baseline also exposes
interactions between transition and renderer guards.

A separate locked full build includes incoming main 3b86701fc and the concurrent
Turok DirectInput WIP, with its exact source identity retained. That integration
module passes the same 7,778 public checks and all eight full neighboring
suites: SetFocus 6,579; DestroyWindow 41,357; EnableWindow 87,785; ShowWindow
28,246; placement 16,140; SetWindowLong 36,480; SetWindowPos 135,732; SetParent
253 (352,572 total). Original activation, actual NE dialog/destroy/focus,
callback continuation, timer retirement, held keyboard state, foreground
DirectInput, worker input and host shutdown controls pass. The separate
supplemental public DirectInput first-Unacquire test has exactly the same 16
failures on both isolated modules; the comparison and original file hash are
retained. All completed native scopes close with no leaked processes. No Boat
box was created.

Evidence, exact sources and module hashes, public baseline/candidate results,
causal negatives, full neighboring suites, original activation/input/actual
NE/lifetime controls, failed-scope classifications and native closure receipts
are retained in `scratch/runs/setactivewindow-api-batch-fix-20261212T3748/`.
The initial NULL, thread-creation and foreground-query fixture assumptions are
retained as harness mistakes and excluded from acceptance. `result.json` is
written last.
