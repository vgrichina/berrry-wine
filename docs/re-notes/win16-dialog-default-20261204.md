# Win16 ordinary modal Return dispatch, 2026-12-04

Run: `scratch/runs/20261204-refill-win16-dialog-default/`.
This is emulated Windows 98 guest message handling with an authored NE image;
no real input capture or original game execution is involved.

The ordinary modal route is covered and correct. No production change or
redundant maintained test was added. The run-local `probe.cjs` constructs its
NE image from the existing `test/helpers/ne-lifecycle-image.js` header pattern,
following `test/helpers/ne-modal-destroy-image.js` for genuine imported APIs,
an allocated Win16 dialog template, far DLGPROC entry and `RETF 10`.
It uses the production module without test exports or source transformations.

The template contains EDIT 10, BS_DEFPUSHBUTTON 7, and BS_PUSHBUTTON 8.
The real DLGPROC calls GetDlgItem and SetFocus, then posts ordinary
WM_KEYDOWN/VK_RETURN through USER.110. Each command changes the focus and posts
the next Return. DialogBoxIndirect's own modal pump performs preprocessing.
There are no injected commands, patched guest handles, custom window procedures
on the controls, or hardcoded API thunk addresses.

| Actual focus | WM_COMMAND wParam | LOWORD(lParam) | HIWORD(lParam) |
| --- | --- | --- | --- |
| EDIT 10 (mapped HWND16 258) | 7 | 259 (default button) | 0 (BN_CLICKED) |
| PUSHBUTTON 8 (mapped HWND16 260) | 8 | 260 (focused button) | 0 |
| EDIT 10 again | 7 | 259 (original default) | 0 |

The callback queries actual GetFocus while recording each command. Exactly
three BN_CLICKED commands arrive. Edit focus notifications are distinguished
by their nonzero notification word. EndDialog returns 42; Pascal/modal SP
returns to 65280, BP to zero, BX/SI/DI retain 5a5a/6b6b/7c7c, and CS/SS/DS/ES
are restored to 15/23/23/23. The non-IDOK default distinguishes the default
route from an unconditional IDOK fallback.

Existing coverage reviewed:

- `test/test-win16-windowpos-defproc.js`, final modal-keyboard section:
  actual far callbacks and complete continuation retirement; native IDOK,
  focused Cancel override, Tab/arrows, far WM_GETDLGCODE retention, disabled
  defaults, and checkbox focus. This is the existing maintained regression.
- `test/test-isdialogmessage-enter.js`: Win32 IsDialogMessage Enter/Escape,
  focused button override, Tab/arrows and descendant targeting.
- `test/test-dialog-button-command-queue.js`: button dialog-code flags and
  notification/command queue behavior.
- `test/test-dialog-message-descendant-routing.cjs`: shared Win32 dialog
  preprocessing and callback retirement guards.

The Win16 modal pump is distinct from Win32 IsDialogMessage. The USER.90
Win16 dispatch arm still returns FALSE unconditionally; the modal proof does
not qualify a modeless Win16 IsDialogMessage pump or fix that broader surface.
No direct modeless runtime claim is made here. Likewise this evidence does
not qualify DM_SETDEFID, custom DM_GETDEFID handling, or default-border pixels.

Microsoft primary references consulted:

- [Dialog Box Programming Considerations](https://learn.microsoft.com/en-us/windows/win32/dlgbox/dlgbox-programming-considerations):
  Return generates WM_COMMAND for IDOK/the default ID; modal dialogs receive
  preprocessing automatically, modeless dialogs require IsDialogMessage.
- [Button Types](https://learn.microsoft.com/en-us/windows/win32/controls/button-types-and-styles):
  the default pushbutton responds to Return when another pushbutton lacks focus.
- [IsDialogMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isdialogmessagea):
  processed messages must not also be translated/dispatched by the caller.
- [WM_NEXTDLGCTL](https://learn.microsoft.com/en-us/windows/win32/dlgbox/wm-nextdlgctl):
  dialog bookkeeping beyond SetFocus is a separate contract.
- [Microsoft Windows 3.1 SDK Win32 API Overview, pp. 21–22](https://www.bitsavers.org/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/30214_Windows_3.1_SDK_Win32_API_Overview_1992.pdf):
  the historical Win16 WM_COMMAND notification is HIWORD(lParam), unlike
  Win32 HIWORD(wParam). Indexed text consulted; direct PDF fetch unavailable.

Evidence retains the exact authored image/module hashes, scoped process receipts,
logs, relevant Git diff and the note patch. Initial run-local harness errors
(missing VM require, a short branch out of range, and comparing ES before the
fixture's explicit template-writing change) are recorded separately; none
established an emulator defect. Final validation details are in `result.json`.
