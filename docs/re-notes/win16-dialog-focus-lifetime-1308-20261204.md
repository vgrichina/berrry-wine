# Win16 nested modeless callback lifetime, 2026-12-04

Run: `scratch/runs/20261204-refill-1308-win16-dialog-focus-lifetime/`.
Windows 98 emulator compatibility using authored NE guest callbacks; this
does not capture real user input. Production remained read-only.

## Contract and existing coverage

The historical Microsoft Windows 3.1 SDK reference describes
[CreateDialogIndirect](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28916-0492_Programmers_Reference_Volume_2_199204.pdf#page=94)
as modeless creation with WM_INITDIALOG before returning the HWND, and requires
DestroyWindow for destruction. The current Microsoft
[CreateDialogIndirectParam reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-createdialogindirectparama)
also specifies the initialization callback and subsequent return to the caller.
The historical source was available as indexed text, not a local PDF capture.

Read actual current `src/09e2-win16-dialog.wat` and
`src/09e-win16-api.wat` WIP before choosing this case. Existing
`test-win16-modeless-dialog.js` covers ordinary public USER.219 creation,
Return filtering, far WM_GETDLGCODE and ordinary destruction. Its note explicitly
excludes nested modeless queries. `test-win16-windowpos-defproc.js` covers far
focus reentry, nested modal queries and query target destruction through test
exports. `test-win16-modal-destroy-notify.js` and its authored NE helper cover
modal destruction/handle reuse. These do not reproduce nested USER.219 creation
and destruction inside the outer modeless initialization callback.

## Reproduction

New uncommitted `test/test-win16-dialog-focus-lifetime-1308.js` authors one
finite NE executable with actual USER/KERNEL import relocations. It allocates
a 128-byte global template containing EDIT 10. The outer WM_INITDIALOG creates
an inner modeless dialog from that template, waits for USER.219 to return,
destroys the inner dialog using USER.53, checks IsWindow, checks the outer
dialog/edit still exist, calls SetFocus on the outer edit and returns FALSE
through its ordinary RETF 10 epilogue. No production exports or host-injected
window state are used.

Both observed runs completed 200 bounded calls to `run(200)` without the outer
CreateDialogIndirect returning. Inner initialization and creation returned;
DestroyWindow returned 1 and IsWindow(inner) returned 0. The confirmed fixture
also proved IsWindow(outer) and IsWindow(edit) both returned 1 immediately
after inner destruction. The outer callback reached its epilogue marker.
All 896 data-image bytes outside the output record area remained unchanged.
The final expected-completion assertion fails, as intended for a regression.

Confirmed handles: outer 257, edit 258, inner 259. The inner returned HWND
matches its initialization HWND. Outer return marker and completion word stay
zero. The guest remains at the Win16 thunk selector (31), while SS/DS/ES remain
23. Initial SP is 65280; final SP/BP, preserved-register assertions and guest
outer/template cleanup are **not reached**, and are not claimed passed.
Focus observed after SetFocus is 0 (previous-focus result 258); that observation
is retained but is not separately diagnosed or repaired here.

First loaded module SHA-256:
`687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`.
Confirmed module SHA-256:
`4e70f7c32f4f965424459c5315891578e31b0ae2c6267a41a21fe3ebfb1ca4ca`.
Another worker rebuilt between the runs. Each test hashes the bytes it actually
loads. No module was copied, and exact source reconstruction of those shared
builds is not asserted. Relevant Git diffs, input NE bytes, hashes, failing logs
and terminal supervisor receipts are retained in the run.

## Specific repair prerequisite

`$win16_DialogBoxIndirect` overwrites `$win16_dlg_modeless_pending` with the
inner HWND. `$win16_dlg_pump` clears that global when the inner creation
returns. `$win16_dlg_init_complete` then cannot recognize the outer creation as
modeless; `$win16_dlg_pump` misses its modeless-return arm and parks in the
modal loop. The per-call outer HWND/return address still exist on the stack;
the mode identifying their lifetime does not. This is a demonstrated reachable
creation-continuation defect across guest callbacks, not a game-playability claim.

A general repair needs invocation-owned modeless creation state shared by
`$win16_DialogBox` / `$win16_DialogBoxIndirect`, `$win16_dlg_run`,
`$win16_dlg_init_complete` and `$win16_dlg_pump`, with modal stack consumers
kept consistent. Merely retaining the global after inner return would identify
the inner window, and would not restore the outer invocation. The pump already
contains foreign unpublished modeless-query and modal-timer work. There is no
isolated disjoint function repair identified under this task's ownership limit.
Prerequisite: coordinate ownership of the creation frame and its pump/init
consumers, preserving that WIP, before implementing the stack-scoped mode.

No production changes, passing regression, mandatory build or code commit are
claimed. The failing test remains uncommitted. Only this diagnostic note may
be published. The existing ordinary modeless fixture was also run in a fresh
finite scope and passed its four commands, two fallback cases, ABI and cleanup
checks on module
`fb5165c2ca378d9da7c8c2d8a64d719d0d31079ce9976d5944d84434f5446e61`;
this third shared build is not a same-module control for the nested failure.
A supervisor invocation initially rejected relative deadlines
before launching any guest; its error is retained. All launched processes
exited with supervisor `leaked:false`; locks were released. No workers,
browser routes, downloads, Wine reference runs or Boat boxes were created.
Boat ID/state/expiry/stop receipt are null. See `result.json` for final resource,
storage and test receipts.
