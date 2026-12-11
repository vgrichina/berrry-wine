# Current-thread GetWindowText custom procedures

This repairs Win98 emulator guest USER/message/callback compatibility. It
involves no real input capture, security research or external target.

Microsoft's [GetWindowTextA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtexta)
and [GetWindowTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtextw)
contracts send WM_GETTEXT to a window owned by the calling process.
[WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
passes capacity including NUL in wParam and the output address in lParam;
the result excludes NUL. The default procedure supplies the caption, but a
custom procedure can maintain its own text. These are documented contracts,
not a measured Windows VM trace or a historical numeric LastError claim.

Previously GetWindowTextA/W used `window_text_ansi`, which dispatches builtin
control text but otherwise copies a retained title or renderer caption. A
public RegisterClass/CreateWindow PE fixture proves a callable x86 procedure
can return a separately owned document while these APIs return `Cap`, or
nothing when the caption is empty. Querying the old title length cannot size
that independent document.

Only the two GetWindowText handlers change. After target admission, a real
current-thread Win32 procedure receives WM_GETTEXT through the existing
synchronous `wnd_send_message` callback machinery. Custom top-level and child
windows, same-encoding subclasses, and native DLL procedures use this route.
The original capacity is delivered without a preceding length query or
caption read. Matching A/A and W/W procedures receive the original output
pointer. Cross-encoding procedures receive an invocation-owned buffer sized
from capacity, with the existing `wide_to_ansi` or `wmsg_narrow_in` /
`wmsg_widen_out` conversions. ANSI termination is enforced at the bounded
returned count: authentic RichEdit can fill a short capacity while reporting
a truncated count. No HWND metadata is read after the procedure returns.

Admission rejects absent/destroyed handles before stale retained captions or
lingering retired renderer publications can become fallbacks. Renderer-only
windows remain supported. Empty/NULL procedure-owned content never falls
back to a nonempty caption. Existing zero-capacity and NULL-output early
returns remain. Builtin controls, default forwarding, host-only captions,
Win16 and foreign-thread fallback routes retain their implementation; this
adds no cross-thread or cross-process transport or parity claim. Shared
send, Win16, length and SetWindowText functions are unchanged by this task.

Encoding uses existing HWND creation metadata and conversion helpers. Mixed
A/W subclass replacement is not modeled by SetWindowLongA/W; the tests use
same-encoding subclasses. The change does not add Unicode/code-page tables
or claim complete DBCS behavior. Its conversion checks cover ASCII, e-acute,
and original UTF-16 units on the matching W/W path. Invalid buffer fuzzing
and malformed callbacks are outside the test and implementation scope.

`test/test-getwindowtext-custom-wndproc.js` runs the full canonical module
without added exports or WAT substitutions. Loader-resolved public imports
create A/W classes, top-level and child HWNDs and execute real x86 CALL/RET 16
procedures. Literal byte/unit assertions cover max 0/1/2/truncation/full copy,
NUL and prefix/suffix sentinels, empty/NULL owned content, empty/NULL captions,
independent SendMessage controls and non-text messages. It checks matching
and cross-encoding output pointers and exact HWND/message/capacity arguments.
Same/other-window nested reads retain outer source and output, while default
forwarding, native control chains, replacement, self/other destruction,
numeric HWND reuse and reentry during retirement check lifetime handling.
Every public call checks finite completion, ESP, nonvolatiles, continuation,
callback depth and stack perimeters. Ordinary queries also hash window,
title, paint and nonclient state and record host text/paint mutations.

Optional authentic RichEdit uses `WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll`
with the existing [recovery recipe](setwindowtext-invalid-target-20261211.md).
Its document deliberately differs from its caption; allocated input is
subsequently overwritten, then NULL clears the document. Bounded A/W reads
must still return the document and its correct terminator.

Two existing fixtures need narrow adaptations. The shared-output public
caller now permits the GetWindowText callback's lower stack activity, as it
already does for creation/destruction; ESP, nonvolatile and upper-stack checks
and every buffer/span/canary assertion remain. The sparse extraction fixture
models its retained-title window with the builtin marker rather than an
unexecuted guest address, wires admission and explicit fail-fast inactive
callback/conversion imports, and expects no host text read for an absent
handle. Its original 240 output/lifetime/neighbor assertions remain. Real
custom callbacks are tested by the new whole-module fixture.

Evidence: `scratch/runs/getwindowtext-custom-wndproc-20261211T3144/`.
The final same-fixture before/after counts, focused verification, build and
publication identity are recorded in `result.json`. Initial intermediate
failures are retained, including the discarded opaque A-to-W read route,
fixture dependency wiring and a concurrent SendMessage worker's unfinished
callback census review. Git plus the retained diffs and compiler input hashes
are the source recovery recipe; evidence and modules are not committed.
