# GWL_USERDATA on the shared desktop

This is Win98 emulator guest USER API compatibility using normal APIs and valid
allocated metadata. Test values are independently known opaque 32-bit scalars;
no value is dereferenced across processes. There is no external target, real
input collection, Wine run or real Windows VM reference claim.

Microsoft's [GetWindowLongA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlonga)
and [GetWindowLongW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlongw)
contracts identify GWL_USERDATA (-21) as the window's application userdata,
initially zero. [SetWindowLongA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlonga)
sets that field and returns its previous 32-bit value. These support preserving
the stored bits when querying a live foreign window; they do not establish
historical Win98 LastError parity. The tests preserve existing emulator error
state without asserting a numeric Windows result.

The named getter originally called only wnd_get_userdata, which searches the
caller's table. A public full-module reproduction with two independent
Worker/socket desktop clients and a separate shared-renderer matrix reports
854 PASS / 524 FAIL before the fix, all failures foreign. Owner A/W getters,
setter old values, independent scalar constants and the existing retained
read-only getter agree. The final matrix adds publication checks and both A/W
live callback reads: original 932 PASS / 524 FAIL; locked candidate 1,456 PASS.
Restoring only the old branch or disabling only transport selector 20 each
reproduces all 524 foreign failures.

The change admits only a non-NULL HWND absent from the local window table to
read-only get_window_info selector 20. The existing early local-retired guard
and local/NULL paths are preserved. Socket publication adds only row.userData
from the owner's unchanged wnd_get_userdata_export; selector 20 returns that
scalar from a live published row. Shared-renderer lookup requires a live USER
row in a live context on the same renderer. Host-only records, unknown HWNDs,
retirement and process exit cannot supply userdata. No helper, setter, storage,
registration, conversion, lifecycle, import or export changes. Selectors 0–19,
is_child, userVisible and every other GWL branch retain their behavior. The
separate property and query hunks were edited only after the public failure
and IsWindowVisible3448's explicit board acknowledgment.

The new test/test-window-userdata-desktop.js calls literal public x86 A/W
GetWindowLong and SetWindowLong imports. Both directions, zero/nonzero/high-bit
values, overwrites, per-window isolation and extra-LONG isolation are covered.
Owner-created custom and builtin children include hidden/visible A/W, Unicode
classes, zero procedures and native USER rows without renderer surfaces.
Actual guest WM_DESTROY/WM_NCDESTROY callbacks query both A/W forms while live;
observer queries run synchronously before retirement. Retired rows before
surface removal, numeric HWND reuse, process retirement, local/NULL/unknown
and host-only policy are separate controls. Queries preserve caller/owner
metadata, callbacks, damage, existing LastError, stack guards and nonvolatile
registers. Other GWL fields remain unchanged across userdata writes.

Evidence and Git recovery recipes are retained in
scratch/runs/window-userdata-desktop-fix-20261211T3452/; result.json is written
last. The original and candidate have identical ordinary non-code sections
and differ only in function body 4628. Restoring only the old userdata branch
produces a module byte-identical to the original. All 157 original compiler
inputs match Git 7ede5c860, and that commit plus only the owned getter patch
reconstructs the candidate byte for byte. The Node 24.18.1 locked build passes
and its ordinary sections/code bodies match the candidate. No bench box was
created; frozen actions and artifacts remain untouched.

All fourteen focused suites pass: WindowLong lifetime (3,084 PE checks plus
11 actual Win16 USER.135 cases), setter lifetime (2,357 PE plus 15 USER.136
cases), extra bytes, parent/owner, SetParent popup policy, desktop child order,
class mapping, registered atoms (3,808 PE plus four USER.404 cases),
UnregisterClass A/W ownership/lifetime, Unicode validity, timer retirement,
the separate NE WindowLong callback fixture, the GWL_HWNDPARENT desktop suite
and the actual three-OS-process desktop test. Existing test oracles were not
changed. The class PE matrix ran once to completion, with no timeout/repeat.
The completed child-order scope was initially weighted one despite having two
guests; its driver weight was corrected to two. The waiting public scope had
not started guests during that run. Its original receipt is retained explicitly;
all subsequent two-guest public scopes take two locks and the process-desktop
scope takes three. No source changes depend on that resource-accounting error.
