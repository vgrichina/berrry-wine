# GetDlgItemTextW child procedure output encoding

2026-12-11. Windows 98 emulator guest dialog/window/message/callback
compatibility only. Evidence:
`scratch/runs/getdlgitemtextw-unicode-buffer-20261211T3156/`.

Microsoft's [GetDlgItemTextW contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitemtextw)
sends WM_GETTEXT to the selected child and returns the copied character count
excluding NUL. The capacity includes the terminator, and truncation retains a
terminator. [WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
assigns document text to the receiving procedure and defines wParam as the
character capacity and lParam as the output buffer.
[Automatic message translation](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
includes WM_GETTEXT among the messages whose text encoding follows the
receiving procedure. These are documented contracts, not observations from
a Windows VM or numeric Win98 LastError claims.

The old W handler always allocated cchMax **bytes**, passed that allocation
through `dlg_item_text_ansi` to the actual child procedure, then widened its
output. A real Unicode procedure writes UTF-16 according to WM_GETTEXT;
the scratch allocation and subsequent ANSI decoding were both wrong. Its
owned text need not resemble the retained short caption. Increasing scratch
size alone does not repair the encoding error.

The W path now resolves the real parent/child ID and admits their lifetimes
before conversion or callback dispatch. NULL parents cannot select unrelated
top-level ID-zero rows, and retirement outranks lingering host publication.
It passes the caller's original UTF-16 output to Unicode guest procedures,
including native DLL procedures and same-encoding subclasses. ANSI procedures
receive the existing invocation-owned `wmsg_narrow_in` storage sized from the
caller capacity. The existing stock-control convention is preserved: W-created
EDIT/RichEdit text messages use UTF-16, while BUTTON/STATIC use ANSI storage.
After completed delivery, converted output is terminated at the bounded
returned count, widened with `wmsg_widen_out`, and released. No HWND metadata
is consulted after the callback, allowing replacement and destruction during
delivery. An incomplete bounded send traps before copying, freeing scratch,
or returning to the public caller; existing host quiescent recovery owns it.

The A/W census requires a common entry path. Both thin public handlers call
`dlg_item_text_encoded`; its ANSI branch immediately calls the unchanged
`dlg_item_text_ansi`, before any new admission, allocation, or conversion.
This retains the shared ANSI and Win16 behavior. GetWindowText, text lengths,
SetWindowText, SetDlgItemText, shared SendMessage, and the conversion and
callback implementations are unchanged by this repair.

`test/test-getdlgitemtextw-unicode-buffer.js` loads the whole canonical module
without extra exports or source substitutions. A generated PE uses public
RegisterClassExA/W, CreateWindowExA/W with actual child identifiers,
GetDlgItem/GetDlgCtrlID, IsWindowUnicode, and GetDlgItemTextA/W. Actual x86
WNDPROCs maintain independent allocated documents longer than their captions.
Matching public SendMessage WM_GETTEXT calls establish an independent encoding
control before the repair. Literal bytes and UTF-16 units, capacity 0/1/2/7/full,
count, NUL, output perimeter, callback HWND/message/capacity/pointer, exact ESP,
nonvolatile registers, guest continuation, and stack perimeters are checked.
The test covers empty owned content, empty/NULL captions, repeated scratch
allocation/free balance, same/other-child nested reads, default forwarding,
procedure replacement, self/sibling destruction, numeric HWND reuse, missing
IDs, unknown/NULL parents, high IDs, and real host-teardown retirement reentry.
All caller buffers are valid allocations; this is not invalid-pointer fuzzing.

Builtin A/W EDIT, BUTTON, STATIC and RichEdit checks accompany the custom
procedures. Independently set W-created EDIT/RichEdit documents are seeded
through their matching public CallWindowProcW: an initial SendMessageW setter
setup exposed its separate existing narrowing mismatch. Those two assertion
failures are transcribed in the run observations (their original log filename
was reused); the document read assertions were preserved. Optional
`WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll` uses the authentic native
RichEdit DLL, verifies a guest procedure rather than a WAT control, sets a
document different from the caption, overwrites the original input, reads
truncation/full output and NULL-cleared text, then destroys and unloads it.
Recover that ignored DLL using the recipe in
[the native RichEdit note](setwindowtext-invalid-target-20261211.md).

The final canonical pair reports **73 PASS / 27 FAIL before, 100 PASS / 0 FAIL
after**, with 284 public x86 calls after repair. Disabling the encoding
selection produces 25 failures. The shipped module and an isolated module
containing only this task's changes also pass all 100 checks. Four fresh
incomplete-send/disabled-guard controls distinguish trapping before output
copy/free/continuation from the unsafe continuation and live ANSI scratch free.
All 21 focused dialog/control/text/shared-output/sparse-output/RichEdit/Win16/
lifetime suites pass, as does the Node 24 build under `/tmp/wine-build.lock`.
Exact input/module hashes, publication and bounded CI observations are recorded
in the run's `result.json`. The initial independent W-handler implementation passed its
public tests but failed the A/W census; the common selector fixes that build
requirement without changing ANSI routing. A focused STATIC compilation
initially refused concurrently changing source inputs; that refusal is retained
and the affected suite is rerun against stable inputs.

Encoding follows existing HWND metadata and converters. This adds no complete
Unicode/code-page tables, mixed-encoding subclass metadata, cross-process or
cross-thread transport, allocation-failure policy, or historical Windows
fidelity claim. The matching W path preserves original UTF-16 units; converted
checks cover the emulator's existing supported ASCII/accent mapping.
