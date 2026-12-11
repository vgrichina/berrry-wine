# Stock-control WM_SETTEXT procedure encoding

2026-12-11. Guest Win98 emulator window/control/message/encoding compatibility,
using allocated strings and buffers. Evidence:
`scratch/runs/unicode-stock-control-settext-20261211T3168/`.

Microsoft's [SendMessageW contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagew)
returns the receiving procedure's result after synchronous processing.
[WM_SETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-settext)
assigns the document to EDIT and the label to BUTTON.
[IsWindowUnicode](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowunicode)
and [automatic translation](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
describe procedure encoding and translation of WM_SETTEXT.
[SetWindowTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowtextw)
and [SetDlgItemTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setdlgitemtextw)
send WM_SETTEXT. These are normative contracts, not measurements from a
historical Windows VM; no numeric Win98 LastError claim is made.

The [3156 investigation](getdlgitemtextw-unicode-buffer-20261211.md) retained
two 193-versus-386 setter setup observations as an honest transcription in
`initial-setter-setup-observation.json`, not an original raw log. Its read
fixture correctly isolates setup using matching public CallWindowProcW. That
fixture and its supported/unsupported controls are unchanged here.

The actual fault is a disagreement between the public setter and the receiving
stock procedure. `msg_narrow_text_lparam` narrowed all unsubclassed WAT control
strings. W-created EDIT and WAT RichEdit instead consume UTF-16 in
`edit_wndproc`, despite retaining an ANSI document internally. A narrowed
386-byte string was interpreted in WCHAR pairs. `wmsg_narrow_in`, used by
CallWindowProcW, already knows this procedure contract. Ordinary stock controls
use CTRL_NATIVE, as well as the BUILTIN and saved-system-class markers; testing
only BUILTIN misses actual CreateWindowEx controls. STATIC and BUTTON consume
bytes in their stock procedures and are positive encoding controls, rather
than recipients of a new UTF-16 storage model.

SendMessageW now reuses `wmsg_narrow_in` for stock WM_SETTEXT only. W EDIT
keeps the original pointer; byte procedures get one narrowed copy. The narrow
`stock_settext_is_wide` predicate selects the existing EDIT-family contract.
SetWindowTextW and SetDlgItemTextW pass original UTF-16 to that stock family;
the dialog branch avoids a W-to-A-to-W round trip. ANSI SendMessage,
SetWindowText and SetDlgItemText widen only that family through the existing
synchronous `wnd_send_settext_ansi` helper. Its target selection now distinguishes
Unicode guest procedures and stock wide EDIT from byte-oriented stock
STATIC/BUTTON. This also repairs their already-shared SetDlgItemInt delivery;
the integer handler and decimal formatter are unchanged. ANSI-created controls
retain byte delivery. Real native DLL procedures are executable guest code,
not WAT controls, and keep their existing metadata/native routing.

No HWND encoding is rewritten. Read helpers, SendMessage GETTEXT lanes,
CallWindowProc conversion, Win16 adapters, unrelated messages and conversion
tables are unchanged. The callback review covers only the new stock SETTEXT
branch. Existing invocation-local converted storage, full LRESULT, nested
callback identity and stack restoration, completion guards and temporary
release ordering remain authoritative. Parent notification callbacks test
same/other-window nested A/W sends. An incomplete custom Unicode send traps
before release/return; disabling the existing helper guard permits continuation
and fails its negative control. Failed scopes terminate without guest resumption.

`test/test-unicode-stock-control-settext.js` uses the full canonical module,
generated PE imports, actual RegisterClassExA/W/CreateWindowExA/W,
IsWindowUnicode, and authored x86 procedures. Matching CallWindowProc GETTEXT
and public length queries read owned documents after the original input has
been overwritten. All stock controls also use GetDlgItemTextW; ANSI-created
controls and STATIC/BUTTON retain both public A/W window/dialog reads. Literal
386-character ASCII/accent documents, empty/NULL clear, truncation, termination,
output sentinels, exact stdcall ESP, nonvolatile registers, callback depth,
metadata retention and guest continuation are checked. The matrix includes
SendMessageA/W, SetWindowTextA/W, SetDlgItemTextA/W and SetDlgItemInt. Real
custom W procedures additionally retain exact original non-ANSI UTF-16 units
and noncanonical full results. A-created stock and custom A/A controls isolate
encoding from routing.

The first exploratory matrix also attempted unsupported W-created EDIT
GetWindowTextA/W and custom-W GetDlgItemTextA reads, and custom-A SendMessageW
translation. Its raw failures are retained; one GetWindowText run trapped.
Those separate read/W-to-custom-A defects are explicitly excluded from the
setter matrix, whose independent owned-document assertions remain literal.
The maintained read fixtures were not edited. A fresh scoped test makes any
runtime trap fatal. The initial candidate missed CTRL_NATIVE in the new ANSI
branch and retained four failures; recognizing actual stock procedure markers
repairs those. A later full build observed another worker's in-progress
GetDlgItemTextA/W census divergence; its log is retained separately.

Final canonical paired results and focused/build/publication receipts are
recorded in `result.json`. The fixture covers the existing supported ASCII,
e-acute and pound-sign conversion mapping. DBCS, full Unicode stock storage,
mixed-encoding subclasses, cross-process/thread transport and broader callback
ownership remain separate work.

The final full-module pair reports **192 PASS / 30 FAIL before** (including
raw **193 versus 386** independent document counts), and **222 PASS / 0 FAIL
after**, with 2,324 public calls after repair. Reverting only the W stock
input-selection function yields **216 PASS / 6 FAIL**. All 26 focused public,
stock caption, shared/sparse output, native RichEdit, Win16, callback and
lifetime suites pass. Two extra historical extraction fixtures were also
attempted: `test-edit-settext-source-pages.cjs` fails its sparse-source cases,
and `test-edit-settext-unicode-source-pages.cjs` fails compilation because its
closure omits `g2w_slow`. Neither selects any changed production function;
their source and assertions are unchanged, and their failures are retained
rather than waived as passing. No full-module result relies on those fixtures.

The first exploratory catch-all harness continued after its unsupported read
trap; that run is retained as diagnostic evidence only. The final fixture
terminates its process scope immediately on any WebAssembly runtime trap,
and all acceptance runs use fresh processes. No runtime trap occurred in the
final canonical before/after setter matrix (its before failures are assertions).
