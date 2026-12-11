# ANSI SendMessage WM_GETTEXT into Unicode guest procedures

This repairs Win98 emulator guest USER/message/encoding/callback compatibility,
with valid allocated buffers. It involves no host input capture or external
systems. Evidence uses documented contracts and authored x86 procedures, not
Wine or a historical Windows VM reference.

Microsoft's [SendMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagea)
and [SendMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendmessagew)
contracts deliver synchronously to a current-thread procedure. The
[automatic message translation list](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
includes WM_GETTEXT. [IsWindowUnicode](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowunicode)
describes registration encoding and translation before procedure entry.
[WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
specifies capacity including NUL and a return count excluding NUL; its ANSI
conversion warning does not establish exact full DBCS/historical Win98 parity.
The supported conversion cases here use ASCII, e-acute and pound sign with the
existing process ACP encoder. This adds no code-page tables or Unicode mapping.

Previously direct SendMessageA supplied the ANSI output address to a real
Unicode WNDPROC. The procedure correctly wrote WCHARs, so the caller saw
interleaved zero bytes and an incorrect ANSI perimeter. GetWindowTextA already
owns conversion around its internal wnd_send_message call and does not call
public SendMessageA; it must not be routed through another conversion.

The new SendMessageA WM_GETTEXT branch follows existing native/builtin/dialog
and owner-thread routing. It uses wnd_unicode_get, the same target metadata
used by IsWindowUnicode and the existing SETTEXT branch, and excludes the W
entry and Win16. Its narrow helper owns capacity WCHARs in a local heap buffer
through the existing synchronous callback. Zero capacity still calls once
with wParam zero and an owned WCHAR, without writing the caller's output.
Capacity one produces a single ANSI NUL. Allocation failure returns zero;
NULL output or a capacity whose doubling cannot be represented is rejected
without dispatch. These guards are not invalid-buffer or fuzzing tests.

The callback receives the original character capacity and the scratch guest
pointer. After completed return, wide_to_ansi supplies bounded ACP bytes,
NUL and the ANSI byte count. Each supported encoded unit consumes at least one
byte, so its capacity-minus-one byte bound also bounds reads to at most
capacity-minus-one UTF-16 units. The helper starts scratch with NUL and never
sizes or reads it from caption length or the procedure's claimed return count.
A diagnostic guest count sentinel with otherwise short valid output verifies
that independence; it is deliberately not a Windows contract claim for a
nonconforming procedure. The normative cases return exactly their copied
character count. General DBCS or arbitrary malformed callback behavior is
outside this change.

The public stdcall frame stays intact during the callback; existing invocation
child/root/depth and completed ESP guards remain authoritative. Each nested
send owns separate scratch in WAT locals. The helper checks wnd_send_completed
before conversion, free or public return. A bounded incomplete callback traps
for existing host-quiescent recovery; its runtime is retired, not resumed.
Only completed callbacks free the local allocation. No HWND/procedure metadata
is read after callback replacement or destruction. No continuation or shared
message scratch was added.

The [subclass translation contract](https://learn.microsoft.com/en-us/windows/win32/intl/subclassing-and-automatic-message-translation)
also depends on SetWindowLong spelling and saved-procedure metadata. The
existing emulator aliases SetWindowLongW to A and retains the window encoding;
these tests use same-encoding subclasses. Mixed-encoding subclass installation
and CallWindowProc redesign remain outside scope. ANSI targets, Unicode W/W,
native controls and RichEdit, existing W-to-ANSI paths, SETTEXT, GetWindowText,
GetDlgItemText, WM_GETTEXTLENGTH, list/combo and foreign-thread/process behavior
are unchanged.

`test/test-sendmessage-ansi-unicode-gettext.js` uses the full canonical source
module, real RegisterClassExA/W/CreateWindowExA/W/IsWindowUnicode, public PE
imports and x86 CALL/RET 16 procedures. Matching A/A and W/W sends independently
prove the fixture before A-to-W translation. Tests cover top/child targets,
capacity 0/1/2/truncated/full, literal ANSI/UTF16, NUL and caller perimeters,
empty/NULL owned source, independent captions, exact callback arguments/count,
unchanged public arguments, same/other-window nested sends and distinct live
scratch pointers, same-encoding subclasses, replacement, self/other destruction,
default forwarding and unrelated message/length controls. Every call checks
bounded completion, ESP, nonvolatiles, continuation and callback depth. Queries
also check unchanged window/title/paint state. All buffers are generously
allocated so the before-fix wrong-encoding writes remain inside valid storage.

An initial exploratory direct W/builtin read exposed an existing ANSI-byte
output path; those failures remain in before-initial.log. No assertion claims
that path is now wide, and the established GetWindowText/control regressions
retain their literal expectations. A first scoped callback review filename
sorted before its required SETTEXT predecessor; it was renamed after it, with
no census or predecessor edit. The reviewed producer count remains 480 and
general callback ownership remains pending.

Evidence and final paired counts/build/regression/publication receipts:
`scratch/runs/sendmessage-ansi-unicode-gettext-20261211T3160/`.
The final identical-fixture comparison is **72 PASS / 40 FAIL before**, versus
**112 PASS / 0 FAIL after**. Disabling only the new conversion route reproduces
all 40 failures. All 23 focused regressions pass, including the existing
SETTEXT 58, authentic invalid-target/RichEdit 68, GetWindowText 151 and length
97 suites. The Node 24 full build passes under the build lock. Its executable
prefix matches the canonical candidate; all 157 compiler input hashes match.
Git plus its retained source diff/new-file patches, actual input hashes and
compiler recipe recover the tested source; no source tree or media archive
was made. No bench box was created.
