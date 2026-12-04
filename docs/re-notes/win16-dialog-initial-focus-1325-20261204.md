# Win16 modeless dialog focus after nested creation

This is Windows98 emulator guest callback/input compatibility, never real user
input capture. Run: `20261204-refill-1325-win16-dialog-initial-focus`.

The retained 1308 public NE now completes its outer creation, but initially
reported `GetFocus() == 0` after its outer callback explicitly selected edit
HWND 258. The return repair from 1317 is preserved; this task did not repeat
that investigation or edit either Win16 API/dialog source file.

## Contract and cause

[Microsoft's WM_INITDIALOG contract](https://learn.microsoft.com/en-us/windows/win32/dlgbox/wm-initdialog)
says TRUE requests default focus on the eligible tabstop; FALSE preserves
focus selected explicitly by the dialog procedure. The same rule appears in
Microsoft's [Windows 3.0 Programmer's Reference, WM_INITDIALOG](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.0/Windows_Programmers_Reference_1990.pdf#page=730).
[SetFocus](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setfocus)
sends kill/set notifications and returns the previous focus HWND.

The failure is in `$edit_wndproc`, not the modeless return continuation.
Ancestor activation selects the edit before the outer SetFocus transfer.
The existing focus policy deliberately sends a self kill/set pair when this
happens. The native edit's WM_KILLFOCUS branch cleared `$focus_hwnd`, so
`focus_transfer_current` rejected the pending WM_SETFOCUS. The public call
returned previous HWND 258 but left GetFocus NULL. A finite run(1) trace
retained in the run confirms focus 65538 immediately before it becomes zero.

The minimal repair removes only that WM_KILLFOCUS publication. USER owns
the focus transfer; the edit still stops its caret, updates its flags,
sends EN_KILLFOCUS, and invalidates itself. WM_SETFOCUS, destruction, target
validation, callback supersession guards, continuations and ABI are unchanged.
There are no edits to invocation-owned creation mode or foreign query/timer WIP.

## Verification and publication boundary

The pre-repair original-image baseline fails at focus 0 versus 258 after
return, with guest cleanup completed. The new regression derives that NE route
and covers nested and ordinary explicit selection with FALSE, plus ordinary
TRUE default focus, all on the same module. Its inner callback returns TRUE
in the final legal-contract fixture; the recorded initial baseline predates
that fixture refinement and has the exact original 1308 image hash.

The focused suite passes the new regression, the unchanged original 1308,
ordinary modeless routing, the retained 1317 nested mode controls, and
Win16 window positioning/DefWindowProc controls. The new regression verifies
all 972 non-output data bytes, SP/BP, BX/SI/DI, CS/SS/DS/ES, live dialog/control
handles, destruction/IsWindow, and GlobalFree. Cleanup runs before assertions.
`suite.json` records the exact module and per-test outcomes; `build.log` records
the passing mandatory locked build. A first focused scope expired waiting for
the build lock, before any emulator ran; the fresh second scope passed.

Only this note is published. The shared edit source contains foreign WIP;
its minimal repair and dependent regression remain uncommitted. Evidence
retains `own-source.patch`, `own-replacement.json`, `own-test.patch`, the
relevant binary Git diff, and hashes. Reversing the owned replacement restores
the pre-edit source hash exactly, proving foreign source preservation at that
check. No source or module copy is retained. Recovery uses the recorded Git
HEAD plus relevant diff and the authored test patch.

This is a focused authored NE check, not a game/browser or real Windows VM
reference run. It does not repair or qualify WM_INITDIALOG's currently zero
wParam, all initial-focus variants, or broader Win32 edit behavior. No Wine
reference, media, downloads, workers, or Boat boxes were used. Final exact
hashes, build identity limitations, resource receipts and publication status
are in the run's `result.json`.
