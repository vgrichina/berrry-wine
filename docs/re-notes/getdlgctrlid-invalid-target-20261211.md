# GetDlgCtrlID retired targets (2026-12-11)

Wine Assembly emulates Windows 98 USER control identity for original guest
programs. This change concerns only `handle_GetDlgCtrlID` in
`src/09a-handlers1-user.wat`.

Microsoft's [GetDlgCtrlID contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgctrlid)
defines an integer control identifier, accepts ordinary child windows, and
returns zero on failure, including an invalid HWND. Creation assigns the ID
through CreateWindow/Ex's hMenu argument. Top-level results are not documented
as meaningful control identifiers. This is a documented-contract comparison,
not a Windows 98 VM measurement; no numeric historical LastError is asserted.

The public regression creates custom, STATIC and BUTTON children and calls
actual DestroyWindow. At both renderer deletion (still published) and the
subsequent `set_window_class(hwnd,-2)` import, the HWND is already retired
while its original CONTROL_TABLE row and nonzero ID remain. The original
handler returns those stale IDs: six failures. The correction admits only a
live guest HWND before reading the ID. It leaves stdcall cleanup, LastError,
metadata helpers, WM_COMMAND routing and lifecycle retirement unchanged.
GetWindowLongA/W(GWL_ID)'s existing raw lookup policy is explicitly preserved,
including its retained-row answer; this repair does not broaden that API.

`test/test-getdlgctrlid-invalid-target.js` uses the full production module, a
loaded synthetic PE, public imports, actual x86 WNDPROCs and continuations.
Its 461 assertions / 1258 public calls cover full-width and signed IDs, valid
zero distinguished by IsWindow/GetDlgItem/GWL_ID controls, ID updates through
SetWindowLongA/W, BM_CLICK's current-ID BN_CLICKED notifications, custom and
builtin/hidden/zero-WNDPROC children, inherited owned/desktop/host-only policy,
NULL with empty/partial/full/emptied tables, unknown and retired HWNDs,
WM_DESTROY/WM_NCDESTROY live queries, slot reuse and same numeric HWND
replacement both outside and inside a guest callback. Query checks preserve
state, host silence, stack guards, nonvolatile registers and continuation count.

The same file loads a generated NE with actual USER.277 relocations. Twelve
cases preserve mapped HWND handling, zero/FFFF/ABCD/8001 WORD IDs, invalid low
handles, post-destruction results, far destruction callbacks, Pascal cleanup
and nonvolatile registers. The adapter still narrows to WORD and retains its
existing strict unallocated narrow-handle policy. This NE check does not claim
every malformed handle encoding or reenter the far bridge during host teardown;
the PE regression establishes the retired-row fault in the shared handler.

Evidence: `scratch/runs/getdlgctrlid-invalid-target-fix-20261211T3320/`.
Original and guard-disabled production modules each fail exactly the same six
ID assertions (455 pass); the candidate passes all 461 plus all twelve NE
cases. An earlier smaller matrix had 435 passes / six failures; the final
matrix adds independent notifications and retained GWL_ID controls. A scratch
negative-compiler helper initially had an incorrect relative require path;
its failed prelaunch scope/log are retained and a corrected helper compiled
the disabled control. No game, Wine reference, browser or performance run is
part of this evidence. Modules, exact source patches, compiler input hashes,
focused results and process cleanup receipts are retained in the run.

Fourteen focused suites passed: control ID, window extra bytes/tables,
DestroyWindow validity and recreation, owned-form activation, button focus
and queued command notifications, three dialog-item routing/text suites,
actual NE window-long callbacks, Win16 handle mapping and modal destruction.
Three Node 24 builds passed under `/tmp/wine-build.lock`; the final module
exactly matches the tested candidate. The concurrent GetWindow worker's
separate change is recorded in source/binary diffs: disabling only this fix
changes function 2458 (`handle_GetDlgCtrlID`), while GetWindow's function 2734
is independently accounted for. All other standard sections are identical.
