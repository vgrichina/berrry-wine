# SendDlgItemMessage child procedure delivery

2026-12-11. Guest Win98 emulator dialog/control/message/callback compatibility,
using valid allocated strings and buffers. Evidence:
`scratch/runs/senddlgitemmessage-custom-routing-20261211T3192/`.

Microsoft's [SendDlgItemMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-senddlgitemmessagea)
and [SendDlgItemMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-senddlgitemmessagew)
contracts equate this operation with retrieving the child handle and calling
SendMessage. [SendMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagea)
delivers synchronously and returns the procedure's message-dependent LRESULT.
[GetDlgItem](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitem)
also accepts ordinary parent/child windows with unique creation IDs; a missing
control returns NULL. Duplicate IDs have no selection guarantee in that contract.
[WM_SETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-settext)
uses terminated input; [WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
uses a character capacity including NUL and returns the copied count excluding
NUL. These are normative contracts, not historical Windows VM measurements.

The old A wrapper resolved a real child but called only the WAT stock-control
procedure dispatcher, bypassing executable custom, subclass and native DLL
procedures. W delegated to that same wrapper. Missing IDs additionally sent
progress messages to a fabricated HWND. Real registered A/W child procedures
and independent public SendMessage controls reproduce the lost delivery.
Real `msctls_progress32` controls already retain their range/position through
both wrappers; removing synthetic delivery preserves this established path.

The scoped selector checks parent publication/retirement, resolves the existing
parent/ID lookup, and requires a live guest child row. NULL, missing and retired
targets return zero without callbacks, output writes or synthetic host messages.
Ambiguous IDs retain the selector used by GetDlgItem; no duplicate-ID Windows
ordering is asserted. Renderer-only live parents keep their existing admission.

On Win32 success, the helper turns the six-word frame
`ret,parent,id,msg,wParam,lParam` into the five-word SendMessage frame
`ret,child,msg,wParam,lParam` by advancing ESP four bytes and moving the return
address and child handle. The A/W wrapper then calls its existing matching
SendMessage handler. That handler owns the remaining twenty bytes and any
guest continuation, including an ordinary x86 WNDPROC returning directly to
the caller. There is no cleanup after an installed callback frame. The total
stdcall cleanup remains twenty-four bytes. Message, wParam, lParam and LRESULT
remain full-width, including scalar user messages whose payload is opaque.

The existing Win16 USER.101 bridge is kept on its stock native-control route;
its message renumbering, far Pascal return and DX:AX result remain authoritative.
The repair adds no far custom-procedure implementation.

## Scoped callback review

Only `handle_SendDlgItemMessageA`, `handle_SendDlgItemMessageW` and the new
`send_dlg_item_prepare` helper change. The helper does not enter a guest callback
or hold pointers across delivery. The wrappers do not retain shared scratch,
look up the recipient after delivery, or redispatch a replaced/destroyed target.
They transfer frame ownership to the established sender exactly once. Native,
dialog/default and subclass routes consequently remain owned by that sender.

The existing ANSI-to-Unicode text helpers retain conversion allocations and
invocation identity/root/depth/ESP checks. Their completed-send guard still
runs before copying output or freeing conversion storage. Public wrapper tests
exercise refused invocation acquisition and an incomplete converted callback:
neither reaches the caller continuation or writes output. Each expected trap
ends that VM process scope. No recovery or stale VM reuse is attempted.
The callback ownership census remains unchanged; this is a scoped delegation
review, not general ownership certification.

The stock read/setter helpers, SendMessage A/W functions, conversion tables,
GetDlgItemInt parser and shared child selector are unchanged. Matching custom
A/A and W/W text and established ANSI-to-Unicode conversion have literal
oracles. Stock EDIT/BUTTON/STATIC/WAT RichEdit use the published procedure
encoding boundaries. Existing W-to-custom-A behavior and native ANSI DLL W
output are compared to independent direct sends, without claiming improved
mixed-encoding or native Unicode behavior. See the existing
[stock read contract](re-notes/unicode-stock-control-gettext-20261211.md) and
[setter contract](re-notes/sendmessage-ansi-unicode-settext-20261211.md).

`test/test-senddlgitemmessage-custom-routing.js` loads the whole canonical
module and a generated PE with public imports, actual RegisterClassEx/CreateWindowEx,
child IDs, GetDlgItem, x86 CALL/RET 16 procedures and a guest continuation.
It checks exact callback counts, full-width results/arguments, stack perimeters,
ESP, nonvolatile registers, callback depth, capacity/NUL/output perimeters,
nested scalar and text sends to the same/other child, subclasses, procedure
replacement, self/sibling destruction and retirement during host teardown.
An optional authentic riched20.dll lane proves an executable DLL procedure,
owned document independent of caption, direct controls and unload. Recover that
ignored input via the [native RichEdit recipe](re-notes/setwindowtext-invalid-target-20261211.md).
`--win16` uses an actual generated NE and public far USER.101 calls to a native
BUTTON, checking renumbered set/get messages, Pascal frames, DX:AX and teardown.
`--acquire-refusal` and `--incomplete` are separate terminal guard scopes.

Full-module original-wrapper, repaired, route-disabled-negative and shipped
runs use the same test. The negative retains lookup/frame handling while
replacing only the two sender calls with stock dispatch. Existing dialog,
control, progress, text, callback ownership, reentry/lifetime and Win16 tests
also run unchanged. Exact outcomes and module/source identities are in the
run's result record; the Node 24 flocked full build passes.

Final totals are original **16 PASS / 64 FAIL**, repaired and shipped each
**80 PASS / 0 FAIL**, and route-disabled **22 PASS / 58 FAIL**. All three
additional shipped Win16/terminal guard scopes pass. Twenty-four focused
entrypoints pass. An extra `test-callback-preflight-order.cjs` fails its source
ordering assertion before guest execution; the unchanged Git HEAD dispatch
source reproduces that same failure. That unrelated fixture and dispatch code
remain untouched. Source auditing verifies the existing senders, text helpers
and every other function in the two owned files are unchanged.

No cross-process/thread fidelity, full Unicode/codepage support, mixed subclass
translation, Win98 LastError parity, general message-pump rewrite or application
playability claim is made. No Wine, real input capture, invalid-pointer tests,
fuzzing, exploitation, game/media changes or performance measurement is involved.
