# Current-thread ANSI WM_SETTEXT into Unicode guest procedures

This repairs guest Win98 USER window/message/encoding/callback compatibility.
It does not capture host input or target external systems.

Microsoft's [SendMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagea)
and [SendMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagew)
contracts call the recipient synchronously and return its result.
[IsWindowUnicode](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowunicode)
describes registration encoding and ANSI-to-Unicode translation before entry;
[automatic message translation](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
explicitly includes WM_SETTEXT. [WM_SETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-settext)
passes terminated input text, and default processing owns caption changes.
These are normative API contracts, not measurements from a historical Windows
98 VM. No numeric LastError or foreign-thread behavior is inferred.

The existing dispatcher metadata is `wnd_unicode_get`, backed by the per-window
Unicode table populated by wide registration/creation. `IsWindowUnicode` reads
that metadata. Native/builtin/dialog markers are resolved before the new
SendMessageA branch. SetWindowTextA retains its existing admitted custom
current-thread top-level target guard. Both call `wnd_send_settext_ansi`;
SendMessageW retains its existing native narrowing and dispatcher flag.
The helper sizes a private heap allocation from ANSI byte length, calls the
existing `ansi_to_wide` converter, and holds the guest pointer in WAT locals
through `wnd_send_message`. Each nested send owns its own copy. The public
argument frame stays intact, and the callback's full result is retained.
NULL stays NULL; empty input gets an allocated UTF-16 terminator. Allocation
failure returns zero without dispatching raw ANSI to the Unicode procedure.

Default forwarding alone changes real caption storage; the helper does not
publish text, redispatch a replaced procedure, or inspect a destroyed window
after the callback. It frees only its own allocation after completed return.
The existing synchronous invocation identity/stack checks remain unchanged.
If the bounded sender returns incomplete with converted input, the helper
traps before releasing it or returning a partial LRESULT. Such a failed run
requires the existing host-quiescent reset/recovery; it is not resumable.
No global text scratch or callback continuation was added.

[Microsoft's subclass translation contract](https://learn.microsoft.com/en-us/windows/win32/intl/subclassing-and-automatic-message-translation)
also depends on the spelling of SetWindowLong and translation at CallWindowProc.
The emulator currently aliases SetWindowLongW to A and retains the window's
encoding flag. This repair supports the existing same-encoding subclasses and
procedure replacement using that retained metadata. It does not claim support
for mixed-encoding subclass installation, saved-procedure encoding metadata,
or new CallWindowProc A/W translation. The new fixture installs Unicode
subclasses with SetWindowLongW and ANSI subclasses with SetWindowLongA.

The converter's current ACP1252 path uses byte identity, including 0x80..0x9f;
this repair does not replace it with a universal code-page or Unicode mapping.
Literal ASCII, e-acute and pound-sign expectations exercise supported conversion.
An exploratory test incorrectly expected 0x80 to become U+20AC; that failed log
is retained and the unsupported claim was removed. A native Unicode-created
EDIT probe also exposed an existing W/native mismatch. The scoped native
Wide-to-ANSI controls use ANSI-created EDIT/STATIC and retain exact valid text
assertions. No native W-to-A implementation or guard changed.

`test/test-sendmessage-ansi-unicode-settext.js` uses the full canonical source
and generated PE, public RegisterClassExA/W, CreateWindowExA/W, IsWindowUnicode,
loader-resolved imports and real x86 CALL/RET 16 WNDPROCs. Guest code copies
complete short input strings before/after nested APIs. Independent W/W and
ANSI-class controls separate encoding from routing; direct SendMessageA and
SetWindowTextA cases cover default forwarding, accept/refuse and noncanonical
BOOL, NULL/empty, same/other-window reentry, outer payload survival, original
public arguments, subclasses, procedure replacement, destruction, actual stored
text, host publication ordering, registers, stack guards and continuation.
Native ANSI EDIT/STATIC A/W sends independently preserve the existing conversion.

The original valid A-to-W opaque exploratory control remains in the retained
BEFORE run. Only after independent public proof was its maintained expectation
changed to exact translated UTF-16. No valid-text assertion was weakened.
No WM_GETTEXT/WM_GETTEXTLENGTH, list/combo, cross-process/thread or Win16
translation expansion is included. The length and SetWindowText target/routing
repairs remain intact. Three previously documented extraction fixture failures
are not used as Windows oracles or waived here.

Evidence: `scratch/runs/sendmessage-ansi-to-unicode-settext-20261211T3148/`.
The final paired canonical test reports **43 PASS / 15 FAIL before**, versus
**58 PASS / 0 FAIL after** (443 public calls after). A conversion-disabled
control retains synchronous routing and reproduces **43 PASS / 15 FAIL**.
The result record contains final build, focused regression, publication and
cleanup receipts. Git plus the retained diffs and compiler-input hashes identify
the tested source; no source tree or game-media archive was made.
