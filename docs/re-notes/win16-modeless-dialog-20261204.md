# Win16 modeless IsDialogMessage Return, 2026-12-04

Run: `scratch/runs/20261204-refill-win16-modeless-dialog/`.
This investigates authored guest Windows compatibility, not real user input
capture. No game, Wine reference run, browser route or benchmark was used.
The published modal IDs 7/8/7 evidence in
`win16-dialog-default-20261204.md` remains a separate, already covered route.

## Documented contract

Microsoft's [Windows 3.1 Programmer's Reference, Volume 1, printed p. 56](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28915-0492_Programmers_Reference_Volume_1_199204.pdf#page=75)
requires modeless applications to filter retrieved messages through
IsDialogMessage before other processing. A nonzero result means the caller
must skip TranslateMessage and DispatchMessage. The indexed scan text was
available; the web tool could not fetch the complete PDF directly.

The current [IsDialogMessageA reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isdialogmessagea)
states the same processed/nonprocessed BOOL contract and describes
WM_GETDLGCODE queries. Microsoft's
[dialog programming considerations](https://learn.microsoft.com/en-us/windows/win32/dlgbox/dlgbox-programming-considerations)
specify Return as WM_COMMAND with IDOK or the default button's identifier,
and distinguish automatic modal preprocessing from explicit modeless filtering.
[Button Types](https://learn.microsoft.com/en-us/windows/win32/controls/button-types-and-styles)
explains that a default pushbutton responds to Return when another pushbutton
does not have focus. [WM_GETDLGCODE](https://learn.microsoft.com/en-us/windows/win32/dlgbox/wm-getdlgcode)
defines the control's request to retain the key. Win16 notification packing
uses the control HWND in LOWORD(lParam) and notification in HIWORD(lParam),
as documented in the historical API overview cited by the earlier modal note.

## Public reproduction and repair

The new `test/test-win16-modeless-dialog.js` constructs one finite NE executable
with real import relocations. It allocates a Win16 template and calls
CreateDialogIndirect (USER.219), GetDlgItem, SetFocus, PostMessage, GetMessage,
IsDialogMessage (USER.90), and the ordinary conditional fallback. The template
contains EDIT 10, default button 7 and plain pushbutton 8. Its actual far DLGPROC
records commands and GetFocus; callbacks execute RETF 10. No test exports,
source transformations, patched HWNDs or injected WM_COMMANDs are used.

Baseline USER.90 unconditionally returned FALSE. The three posted Return
messages all reached fallback, produced zero button commands, and completed
the finite fixture. The unrelated thread message also returned FALSE correctly.
This is a demonstrated reachable emulator defect, not an inferred game failure.

The candidate replaces that arm with a Return adapter. Its stack-owned query
frame holds MSG16/MSG32 copies and window generations above the original
BOOL/far-return continuation. A discriminator in the existing keyboard frame's
padding selects modeless completion; modal keyboard policy is unchanged.
WM_GETDLGCODE completes before button selection. Far WM_COMMAND returns to the
IsDialogMessage caller with TRUE. A control claiming DLGC_WANTALLKEYS returns
FALSE without dispatch, leaving the application's fallback responsible.
Retired window generations suppress stale command delivery.

| Case | IsDialogMessage | Observed command / fallback |
| --- | --- | --- |
| Native EDIT 10 focused | TRUE | ID 7, HWND16 259, BN_CLICKED 0 |
| Plain pushbutton 8 focused | TRUE | ID 8, HWND16 260, BN_CLICKED 0 |
| EDIT 10 focused again | TRUE | ID 7, HWND16 259, BN_CLICKED 0 |
| Far EDIT subclass declines Return | TRUE | ID 7, HWND16 259, BN_CLICKED 0 |
| Far EDIT subclass requests all keys | FALSE | One normal dispatch to subclass, no command |
| Unrelated thread WM_USER+1 | FALSE | One normal fallback, no command |

The far subclass receives two real WM_GETDLGCODE calls and reads the correct
copied MSG16 through lParam. All six PostMessage/GetMessage pairs succeed.
Exactly four commands and two fallback calls occur. DestroyWindow, IsWindow
and GlobalFree verify guest cleanup. SP returns to 65280, BP to zero,
BX/SI/DI to 5a5a/6b6b/7c7c, and CS/SS/DS/ES to 15/23/23/23.

The candidate fixture passes on retained module SHA-256
`3d55df5fe4f3d84a659fb69ccd5d773c1e30d74a4e9986ea89e3f8f83fd9d500`.
Existing Win16 windowpos/focus/modal keyboard, Win32 IsDialogMessage,
button-command queue and isolated Win16 modal timer tests pass. Mandatory
locked full build passes. The first build stopped at the callback-census
review requirement; the new feature-owned review resolves that gate. One
candidate fixture initially overwrote its own recorded query HWND with an
overlapping output buffer; moving that record resolved the harness assertion.
Both failed scopes are retained honestly and closed.

## Publication boundary

Only this note is independently committed. Production files already contain
foreign unpublished work, including GetMessage filtering and modal timer
routing; the fixture was verified against that shared candidate. The repair,
regression and callback review remain uncommitted WIP, with exact owned patches
and relevant full Git diff in the run. No foreign changes were staged or
adopted. The new test must accompany the repair when its source dependencies
can be published together; it is not a passing regression on published main.

This qualifies ordinary modeless Return routing only. Other modeless keys and
general message consumption retain their prior behavior and are not qualified;
custom DM_GETDEFID/DM_SETDEFID, border rendering, cross-task callbacks, nested
modeless queries and destruction during the query are not claimed tested.
Generation guards are implementation defenses, not separate runtime proofs.
All emulator scopes are finite and use one available weighted slot. No Boat
box was created: box ID/state/expiry/stop receipt are all null. See the run's
`result.json` for terminal receipts and exact evidence identities.
