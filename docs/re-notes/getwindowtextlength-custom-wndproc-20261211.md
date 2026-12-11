# GetWindowTextLength and same-process window procedures

This is guest Win98 window/message/callback API compatibility engineering.
The authored PE/NE procedures execute inside the emulator. No real input
capture, exploitation, Wine reference run or Windows VM observation is involved.

Microsoft's [GetWindowTextLengthA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtextlengtha)
and [GetWindowTextLengthW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtextlengthw)
contracts require sending WM_GETTEXTLENGTH to a window owned by the current
process. [WM_GETTEXTLENGTH](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettextlength)
requires zero wParam/lParam and returns a character count excluding NUL.
Empty text returns zero. Mixed ANSI/Unicode and DBCS conversions may overestimate
the actual text length; these references do not establish numeric Win98
LastError values. No new LastError value or clearing behavior is introduced.
These are published contracts, not measured historical Windows outcomes.

The old A handler called the control dispatcher for ctrl_table entries and
otherwise read the host caption. It skipped real registered procedures,
including native RichEdit DLLs, and bypassed control subclasses. W delegates
to A, so it inherited the same defect. A custom procedure could return an
independent count through SendMessage but never receive the API's query.

The repair changes only handle_GetWindowTextLengthA. Live guest procedures
below the builtin marker use the existing SendMessage dispatcher. The handler
expands its eight-byte return/HWND frame downward by twelve bytes into a
four-argument message frame, preserving the original return address and final
ESP. This supplies HWND, message 14 and two zero arguments, then returns
through the existing guest continuation. The procedure's EAX is the result;
there is no global result, nested interpreter invocation added by this handler,
or work after the callback that can overwrite text or inspect a destroyed target.
The existing dispatcher also retains its owner-thread delivery mechanism.
The public regression exercises same-thread callbacks; this task makes no new
claim about concurrent Worker scheduling or foreign-process marshalling.

Target admission uses the existing live/retired lookup and host window query.
NULL, absent and retired targets return zero without callbacks or text/paint
mutation, including retirement while a renderer publication still exists and
stale captions after actual removal. A valid zero-procedure row or renderer-only
window keeps its caption fallback. Unknown cross-process text semantics and
transport are not extended. Builtin/native markers and controls retain their
existing routes. DefWindowProcA/W, GetWindowText, SetWindowText, control text
implementations and shared callback helpers are unchanged. SetWindowTextCustom3132
confirmed that no shared default helper was needed by either task.

W continues to delegate A. This scalar message has no text pointer to convert;
registered A/W procedures and the existing default/control implementations keep
their encoding behavior. Tests check ASCII and the existing single-byte cafe
accent mapping, not UTF-8 byte counts, complete Unicode/code-page support or
DBCS overestimate fidelity. Win16 keeps its existing USER.38 caption bridge:
code16 must not receive the new redirected Win32 frame. The NE regression
explicitly distinguishes that unchanged bridge from a callable far procedure
reached through public USER.111 SendMessage. Win16 custom query-message delivery
is not implemented or claimed by this Win32 repair.

`test/test-getwindowtextlength-custom-wndproc.js` compiles the full canonical
module by default or accepts a module path. Public RegisterClassA/W and
CreateWindowExA/W establish real top-level/child WNDPROCs. Independent counters,
opaque zero/37/full-width answers, captured HWND/message/parameters and ordinary
message controls prove exactly-once delivery. Public queries verify continuation,
ESP, nonvolatile registers, callback depth and stack perimeters. Nested queries
on the same/another window retain their separate answers. Tests cover builtin
top-level/child BUTTON/STATIC/EDIT/COMBOBOX/RichEdit controls, A/W subclasses
chaining native procedures, explicit default forwarding, empty/accented captions,
NULL/unknown/zero-procedure/renderer-only targets, self/other destruction,
retirement reentry, slot reuse and actual numeric HWND reuse. Query snapshots
check window records, caption bytes, host text and paint flags for mutation.

Set WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll for the optional authentic
native DLL controls. The verified local DLL is 431133 bytes, SHA-256
1c2508fb55ddc459d0327f2017471545c87420443391567094e768fb34032da1.
Its real DllMain registers RichEdit20A with ctrl_class=0. Public WM_SETTEXT owns
a 38-character document while explicit DefWindowProc sets the separate caption
to seven characters. WM_GETTEXT checks literal owned document bytes after the
caller source is overwritten. A/W length queries must report 38, and then zero
for an empty native document despite the nonempty caption. Destruction and real
DLL detach finish before cleanup. The input is ignored, not archived in Git;
recovery is documented in [the target-admission note](setwindowtext-invalid-target-20261211.md).

Evidence: scratch/runs/getwindowtextlength-custom-wndproc-20261211T3136/.
Canonical paired modules use baseline commit 3d1ed41bc4a6721686b3a06ebdf2d660cb9a001e
and the same 157 source inputs, with only this handler changed for the candidate.
The final public fixture reports 40 PASS / 57 FAIL before and 97 PASS / 0 FAIL
after, plus four actual NE bridge cases passing in both. The initial fixture
cleanup errors and an initial helper-name compilation typo are retained and
corrected; no production failure was waived. The first candidate also exposed
the stale-host-caption result after destruction, addressed by target admission.
Full Node 24 flock-locked build and focused regression results, exact modules,
source hashes, owned Git patches, binary diff and publication receipt are in
the run. result.json is the final evidence record.
