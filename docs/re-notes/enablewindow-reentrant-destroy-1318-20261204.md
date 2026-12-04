# EnableWindow synchronous self-destruction, 2026-12-04

No production defect reproduced. Production remained read-only; no source
function was claimed or changed. This is Windows 98 emulator guest USER
callback/input compatibility, with no real user input capture.

The single authored transition enables a previously disabled window. Its real
x86 WM_ENABLE callback moves focus and capture to an unaffected sibling,
destroys its own target through public DestroyWindow, queries the resulting
state, and returns zero. EnableWindow returns 1, reporting the prior disabled
state independently of the callback's LRESULT. This matches the documented
[EnableWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablewindow).
No new notification ordering is asserted, and no Windows reference run was used.

Before writing the test, inspected:

- `test/test-enable-window.js`: prior-state BOOL, native repaint ownership,
  owner destruction and synchronous cancel/enable notifications; no self-destroy
  callback or replacement focus/capture transition.
- `test/test-destroy-main-window-recreation.js` and
  `test/test-destroywindow-invalid-window.cjs`: destroy/main/focus guards and
  continuation ownership. The latter is a mocked closure, not public x86.
- `test/test-mouse-capture.js`: synchronous real x86 capture notifications,
  replacement and destruction controls.
- `$handle_EnableWindow` in `src/09a-handlers1-user.wat`: prior disabled state
  lives in an invocation local. After sending WM_ENABLE it only publishes EAX
  and advances ESP; it does not dereference the destroyed window or restore old
  focus/capture. `$wnd_send_message_inner` restores guest register/execution
  state, not focus/capture. Its EDIT/WM_CHAR postprocessing is inapplicable here.
- `$handle_DestroyWindow` and `$wnd_destroy_recursive`: existing live-focus
  fallback guard and capture cleanup compare the dying HWND, preserving this
  sibling's replacement ownership. Active Win16 dialog functions were untouched.

`test/test-enablewindow-reentrant-destroy-1318.js` uses the ordinary full module,
the generated in-memory PE fixture, GetModuleHandleA/GetProcAddress, public USER
entry points and authored stdcall x86. It does not expose private handlers or
seed window records. Two windows are created publicly, then subclassed. The
test checks the callback's complete eight-DWORD output, 96 perimeter bytes,
caller stack/outer stack guards, ESP, EBX/EBP/ESI/EDI, synchronous depth, and
unchanged authored code. The sibling remains enabled with identical style and
procedure and accepts a subsequent SendMessage. Both HWNDs end invalid, focus
and capture end NULL, the main HWND and host window table end empty, and all
explicit guest allocations are freed. USER32 is a borrowed built-in module
handle with no FreeLibrary debt.

Evidence: `scratch/runs/20261204-refill-1318-enablewindow-reentrant-destroy/`.
The mandatory locked build passed (`build.log`). The corrected focused test
passed 42 public calls with every output DWORD asserted
(`focused-complete-output.log`, `runtime-complete-output/receipt.json`) on
module SHA-256
`421e4a5660a927ca34c60d5e26c7daf4f50258a3f04792d9bba1267ae1e2c4ae`.
Two earlier fresh process scopes failed fixture assertions, retained in
`focused.log` and `focused-final.log`: an unsupported FreeLibrary assumption,
then comparing IsWindow's BOOL with the sibling HWND. Neither was an
EnableWindow defect; both scopes exited without leaked processes. The final
test fixes those fixture mistakes and completes guest cleanup before its
behavior assertions.

Also inspected Microsoft's [DestroyWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow),
[SetFocus](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setfocus)
and [SetCapture](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcapture)
contracts: both windows belong to the calling guest thread; previous-owner
results and replacement ownership are checked without assuming notification
order. The final focused run passed on the same recorded module hash as the
earlier corrected fixture run.

Limits: one legal transition, one engine, single-thread harness; no browser,
game, Win16, shared-worker or Windows VM acceptance. No instruction-level
stale-read detector was added: the no-post-callback-window-access finding comes
from the actual handler/helper inspection, backed by public dead-target and
unaffected-sibling checks. The module hash is logged from the bytes instantiated;
compiler input hashes and relevant dirty binary diff are retained, but unrelated
concurrent WIP is not qualified. No module/media/source copies were made. The
test provides regression coverage; the requested production bug fix was not
achieved because this bounded transition already works.
