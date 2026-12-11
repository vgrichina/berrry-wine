# Stock-control WM_GETTEXT procedure encoding

2026-12-11. Guest Win98 emulator window/control/message/encoding compatibility,
with valid generously allocated guest strings and output buffers. Evidence:
`scratch/runs/unicode-stock-control-gettext-20261211T3180/`.

Microsoft's [SendMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagea)
and [SendMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagew)
contracts deliver a message to its procedure synchronously.
[WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
defines capacity in characters including NUL and the returned copied count
excluding NUL. [Automatic message translation](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
and [IsWindowUnicode](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowunicode)
establish the encoding boundary. [CallWindowProcW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-callwindowprocw)
also performs encoding conversion. These are normative contracts, not a
historical Windows VM measurement or a numeric Win98 LastError rule.

The retained observations needed procedure-specific reproduction. Public
CreateWindowExW, IsWindowUnicode and matching CallWindowProc setup prove that
W-created EDIT and WAT RichEdit already write UTF-16 through direct SendMessageW.
STATIC and BUTTON instead write bytes in their stock procedures, even on a
Unicode HWND. A-created EDIT also writes bytes. The public W send previously
left all those byte output buffers untranslated. Conversely, public ANSI
SendMessage/GetWindowText/GetDlgItemText paths accepted UTF-16 from W EDIT
as bytes; GetWindowTextW's fallback then widened those bytes again. Long owned
documents differ from their short captions. The exploratory before run eventually
trapped in this faulty read scope; it ended immediately and was never resumed.

The repair retains the stock procedures and their literal existing read
oracles. It reuses the setter repair's unchanged `stock_settext_is_wide`
predicate, which describes the actual EDIT-family procedure contract despite
its byte document storage. The ANSI window-text helper, ANSI dialog reader
and ANSI stock SendMessage use the unchanged `wnd_send_gettext_ansi` helper
for that family. The public W stock GETTEXT boundary uses existing
`wmsg_narrow_in`/`wmsg_widen_out`, exactly as independent CallWindowProcW:
wide EDIT keeps the original output; byte procedures receive temporary bytes
which are widened once. Native DLL and executable guest procedures retain
their routing, as do Win16 and foreign-thread paths.

There are no new helpers, global scratch, callback frames or continuations.
Converted output is invocation-owned, sized from capacity, and released only
after the existing completed-send guard. The new W branch also checks completion
before copying/freeing. No metadata is reread after delivery. Existing custom
nested/replacement/destruction/completion/lifetime tests cover the reused
helpers; stock GETTEXT itself does not call application notification procedures.
No setter, GetDlgItemInt parser, shared dialog selector, conversion table,
CallWindowProc implementation or API guard is changed.

`test/test-unicode-stock-control-gettext.js` uses the full canonical module,
loader-resolved public imports, actual A/W registration and creation, authored
x86 procedures, and literal output oracles. Stock EDIT/STATIC/BUTTON/WAT
RichEdit and custom A/W procedures cover SendMessage, GetWindowText and
GetDlgItemText; direct CallWindowProcW and default procedure reads are independent
controls. Capacities 0/1/2/7/full, empty/NULL clear, long accented owned text,
counts, NUL, untouched output perimeter, exact stdcall ESP, nonvolatile registers,
guest continuation, callback depth and cleanup are checked. Setup text is
overwritten before retrieval. The optional authentic riched20.dll lane proves
an executable native ANSI procedure, independent owned document, full direct
A read, truncated A/W wrapper reads and unload. Its direct truncated ANSI
procedure behavior is separate from the wrapper termination contract. No
native-W parity is inferred. Recover the ignored DLL using the recipe in
[the native RichEdit note](setwindowtext-invalid-target-20261211.md).

The final canonical comparison, encoding negative, focused tests and publication
receipts are recorded in the run's `result.json`. The first full build failed
because this task's callback review sorted before the setter review on which
it depends; naming the new scoped review after it fixes the chain, with no
prior review changed. The subsequent Node 24 locked build passes.

This scope adds no GetWindowTextLength, DBCS, full Unicode stock storage,
mixed-encoding subclass, CallWindowProc redesign, cross-process/thread fidelity,
allocation-failure or historical Windows parity claim. No Wine, real input
capture, exploit, invalid-pointer or fuzzing work was performed.

Final full-module and shipped public runs each pass **1,035 checks**. Reverting
only the new W stock output boundary yields **963 PASS / 72 FAIL**, without a
runtime trap. The canonical before run records 114 passing checks, 17 failed
assertions and then a runtime trap; it ends there, so no complete before total
is claimed. Only four code bodies differ between paired modules, all other
sections match, and the paired shipped module has identical bodies (plus its layout
stamp). Fourteen retained setter/parser/selector/conversion/CallWindowProc
functions are byte-identical in source. Custom A procedures use matching
SendMessageA as their direct control; the existing W-to-custom-A SendMessage
translation limitation remains outside this stock-target repair.

The sparse-output fixture initially could not extract `is_wndproc_marker`
from its fixed source list. Adding the real `09a5b-handlers-window-late.wat`
file repairs that closure; both entrypoints pass all 240 original checks.
No literal, assertion or seam changes. A metadata-only Git hashing helper
also hit its default output-buffer limit and was corrected to admit the
largest existing source file; compiled modules were already complete.
Queued lock waits were cancelled to allow browser work, and one empty queued
lock wait timed out before any VM started. Those operational receipts are
retained separately from fresh completed runtime tests.

Twenty-nine focused entrypoints pass, including the original setter (222),
GetDlgItemTextA (94), GetDlgItemTextW (100), GetWindowText (151), length (97),
ANSI SendMessage read (112), SetDlgItemInt (47), SetDlgItemText (76), controls,
Win16, shared/sparse output and callback/lifetime checks. Three additional
partial-control fixtures still fail: EDIT 99 PASS/24 FAIL, BUTTON 24 PASS/10 FAIL,
STATIC 58 PASS/12 FAIL. Their extracted modules are byte-identical with this
repair reverted to `d37b087d2`; these existing sparse-copy failures are retained,
not waived or repaired here. All original assertions are unchanged.

After unrelated upstream interpreter/host commits arrived in shared main, a
fresh Node 24 locked full build and its exact module pass the public 1,035
checks and all 29 focused entrypoints again. The final fixture uses
creation-matching CallWindowProcA/W setup, including W STATIC/BUTTON; rerunning
the original canonical pair and negative preserves the counts above.
