# GetDlgItem: retired parent and returned-control admission

Win98 emulator guest USER dialog/control compatibility. This work runs generated
PE/NE guests in the production emulator; it does not capture real input or target
real systems. No Wine or Windows VM reference run was used.

Microsoft's [GetDlgItem contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitem)
specifies a valid child HWND on success and NULL for an invalid parent or missing
control. The [Windows 3.0 SDK GetDlgItem entry](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getdlgitem)
also documents ordinary parent/child pairs and NULL for a missing ID. Neither
source establishes native duplicate-ID ordering or a numeric Win98 LastError
for these retirement intervals.

`ctrl_find_by_id` scans current parent/ID records without retirement admission.
Public CreateWindowExA/DestroyWindow reproduced stale custom, STATIC and BUTTON
returns both while the renderer still published a retired child and before its
control record was unlinked. A real x86 parent WM_DESTROY procedure also creates
a late child, after the recursive child sweep: the parent retires before that
child, so public GetDlgItem could return a still-live child of a retired parent.
A second observation sees both rows retired. A duplicate-ID test also proves
that the first retired match must not escape.

Only `handle_GetDlgItem` changes: reject known retired parents along with the
existing NULL case, then reject a known retired result from the unchanged
helper. No host validity probe, publication mutation or callback is added.
Current helper ordering is retained: a retired first duplicate produces NULL;
it does not skip to another duplicate. After unlink, the next match is returned.
Existing unknown/desktop/host-only parent policy is unchanged.

`test/test-getdlgitem-retired-target.js` uses the full module, loaded PE, public
USER thunks, actual x86 WNDPROCs and guarded guest frames. The final matrix gives
719 assertions PASS, with exact ESP/nonvolatiles/continuation, unchanged state
and no host effects on queries. It covers hidden/custom/builtin/zero-WNDPROC
controls, zero and full signed-width IDs, SetWindowLongA/W current IDs,
GetDlgCtrlID/GWL_ID existing policy, owned-popup exclusion, duplicate ordering,
BN_CLICKED current-ID delivery, slot and same-HWND lifetime replacement, opposite
IDs, live WM_DESTROY/WM_NCDESTROY queries, and replacement inside an actual callback.
Normal recursive parent teardown already unlinks its children first; that case
is retained as a passing control. The late-child retained row is removed only
for cleanup through the production tree export after all public observations.

On identical final compiler inputs the original handler gives 710 PASS / 9 FAIL;
disabling parent admission gives 718 PASS / 1 FAIL, and disabling result admission
712 PASS / 7 FAIL. Each negative differs only in function body 2461; all ABI
sections match. The initial standalone baseline also fails the nine target
assertions. Initial new-fixture oracle/cleanup mistakes and an attempted run
before its module existed are preserved honestly in the run logs.

Actual loader-relocated Win16 USER.91 far calls pass 13 cases, including zero,
0xABCD/0xFFFF/0x8001 IDs, missing/dead controls, live far destruction callbacks,
Pascal cleanup, nonvolatiles and output guards. The existing bridge reads the ID
as an unsigned WORD, maps the incoming HWND with win16_h32, and narrows/maps the
result with win16_h16. Those policies and the bridge source are unchanged. This
does not establish signed-ID Win16/native parity beyond the tested WORD policy,
or claim a far-frame retirement callback test.

Eleven focused tests pass: GetDlgCtrlID validity (including its actual NE cases),
window control IDs/window-long policy, SendDlgItemMessage routing, GetDlgItemInt,
ANSI and Unicode GetDlgItemText, missing-control SetDlgItemText, control commands,
DestroyWindow validity, owned-form activation, and actual NE window-long callbacks.
Optional authentic RichEdit coverage is skipped unless WINE_TEST_RICHED20 is set.

Evidence: `scratch/runs/getdlgitem-retired-target-fix-20261211T3360/` contains
module/input hashes, same-input negatives, exact binary differences, focused
logs, Node 24 locked build receipts and final `result.json`. Runtime scope is
one handler; shared lookup helpers, text APIs, lifecycle metadata, ID/window-long
policy and Win16 sources are unchanged.
