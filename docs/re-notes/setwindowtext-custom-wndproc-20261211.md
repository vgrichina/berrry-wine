# SetWindowText custom top-level delivery (2026-12-11)

Guest Win98 window/message/callback compatibility only. The generated public
x86 WNDPROCs run inside the emulator. No real input capture, exploitation,
Wine reference run, Windows VM observation or numeric Win98 LastError claim.

Microsoft's [SetWindowTextA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowtexta)
and [SetWindowTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowtextw)
contracts require WM_SETTEXT delivery for a current-process target and a
nonzero success / zero failure BOOL.
[WM_SETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-settext)
identifies lParam as the terminated text, leaves wParam unused, describes
control-specific failures and assigns default caption setting/display to
DefWindowProc. [DefWindowProcA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-defwindowproca)
processes messages the application forwards and returns the message result.
These are published contracts, not measured historical Windows outcomes.

The two SetWindowText handlers previously delivered to native children and
controls, but directly changed USER/host captions for custom top-level
windows without entering their procedures. An application could neither
observe nor refuse the change. The repair inserts a synchronous WM_SETTEXT
send for a custom top-level procedure belonging to the current thread. It
returns the procedure's result and does no caption, host or paint work after
the callback. A handled message can keep the caption unchanged; a refusal
returns zero; explicit default forwarding updates the caption once. A
callback may instead set a different caption, replace its procedure, nest
another SetWindowText or destroy its target without a sender-side overwrite.

The published `7bb9eaa03` target admission expressions and rejection cleanup
are unchanged. Builtin/native controls, native children (including authentic
RichEdit), dialog markers, zero-procedure and renderer-only windows keep
their existing routes. The existing Win16 and foreign-thread paths are also
retained; this scoped repair does not claim synchronous callback parity for
those paths or change cross-process/thread send machinery.

The existing `wnd_send_message` implementation owns the nested invocation,
bounded interpreter execution and full guest-context restoration. The new
handlers keep their payload/result in WAT invocation locals, perform exact
12-byte API cleanup, and do not call their own handlers through DefWindowProc.
DefWindowProcA/W remain unchanged. The callback census remains at its existing
480 boundaries; no review-chain entry or callback-core change is needed.

SetWindowTextW passes the original UTF-16 pointer to a Unicode procedure. For
an ANSI procedure it uses the existing `wmsg_narrow_in` conversion, retains
that heap buffer until the synchronous send returns, then frees it. NULL is
delivered as NULL. Conversion allocation failure returns zero before delivery
or publication. Caption storage and code-page conversion retain the existing
implementation; this is not full Unicode support. SendMessageA currently
passes an opaque ANSI payload even to a Unicode custom procedure. The new A
route preserves that separate limitation, explicitly compared with public
SendMessageA in the test. Default caption parity for that mismatched A-to-W
combination is not claimed or silently extended.

Follow-up: the A-to-Unicode WM_SETTEXT input limitation above describes this
original repair. The [current-thread ANSI input conversion repair](sendmessage-ansi-unicode-settext-20261211.md)
now translates SendMessageA and SetWindowTextA input for real Unicode guest
procedures, with independent public proof. Its retained BEFORE evidence keeps
the original opaque control; the maintained test now requires exact translated
UTF-16. Other scope limits above remain unchanged.

`test/test-setwindowtext-custom-wndproc.js` compiles the complete canonical
source by default, or accepts an explicit module. It loads a generated PE,
resolves public USER exports, calls actual RegisterClassA/W and CreateWindowExA/W,
then executes authored x86 WNDPROCs and subclasses through real CALL/RET 16.
Independent literal GetWindowTextA/W caption bytes, the host caption recorder,
and callback-time caption reads establish actual state and ordering. The
matrix covers matched A/A and W/W procedures and the W-to-ANSI route, accept
and refusal, no premature mutation, one default publication, copied caption
ownership, NULL clearing/consumption/refusal, same/other-window nested sends,
outer pointer survival, consumed/chained subclasses, procedure replacement,
caption changes followed by refusal, and destruction without later text/paint.
Every public call checks continuation, ESP, nonvolatile registers, callback
depth and stack guards. Direct SendMessage accept/refuse/default and ordinary
non-text message controls run independently of the repaired API.

The existing invalid-target test's authored positive-control procedure now
explicitly forwards WM_SETTEXT to DefWindowProcA. Its old accept-only body
expected a caption change without requesting default processing, which was
an assumption specific to the bypass being repaired. All admission, state,
control and authentic RichEdit assertions remain intact. The optional ignored
DLL and recovery recipe remain documented in
[the target-admission note](setwindowtext-invalid-target-20261211.md).

Evidence and final verification:
`scratch/runs/setwindowtext-custom-wndproc-20261211T3132/`.
The paired compiler inputs differ only in the two text-handler files:
**3 PASS / 37 FAIL before, 40 PASS / 0 FAIL after**, with 241 public calls
after. The corrected invalid-target fixture passes **68 / 0** on both modules
with authentic RichEdit (256 calls each). Both suites also pass against the
stamped shipped module. All 157 shipped compiler inputs match the candidate;
its executable bytes are identical, with only the inert region-layout custom
section appended by the build. Fifteen existing focused suites and the Node
24 locked full build pass. An initial helper named a nonexistent dialog test;
its MODULE_NOT_FOUND log is retained, and the intended existing dialog
subclass erase test was run separately and passed. Git is the source archive;
retained modules, input hashes, source diff and test patches identify the exact
tested code. The published commit is recorded in that run's `result.json`.

The three baseline-identical extraction failures disclosed by task 3120
(control text duplication, Edit ANSI source pages and missing `g2w_slow` in
the Unicode extraction) are unchanged and are not used as Windows oracles.
No assertion, test-tier policy or failure allowlist is relaxed for this repair.
