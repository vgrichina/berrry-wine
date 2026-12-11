# GetDlgItemTextA output for Unicode child procedures

This repairs Win98 emulator guest dialog/message/encoding/callback compatibility
using valid, generously allocated guest buffers. No real input capture, external
system, invalid-pointer testing, fuzzing or Wine reference run is involved.

Microsoft's [GetDlgItemTextA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitemtexta)
requires WM_GETTEXT, capacity including the terminating NUL, truncated text
with NUL, and a copied-character count excluding NUL.
[WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
and [automatic message translation](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
establish the encoding boundary;
[IsWindowUnicode](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindowunicode)
describes registration encoding and translation. These are documented contracts,
not measured historical Win98 results. No numeric Win98 LastError rule is added.

The original ANSI helper forwarded the caller's byte pointer directly to a
Unicode child, which correctly wrote WCHARs. The W dialog repair c96fca8c1 kept
that helper intact for its existing consumers. Public SendMessageA b1828a9b5
and GetWindowTextA already convert this case, independently of dialog reads.

Only handle_GetDlgItemTextA changes. Win16 retains the original byte helper.
The Win32 entry rejects absent/retired parents and children before sending,
without confusing NULL parent with a top-level ID-zero row. Zero capacity
returns zero without a send or output write; capacity one supplies a NUL.
For a current-thread Unicode executable guest procedure, including a same
encoding subclass or supported native DLL procedure, it reuses the unchanged
wnd_send_gettext_ansi helper. This allocates capacity WCHARs, dispatches once,
checks completion before conversion/free, and returns bounded existing ACP
bytes plus NUL and their byte count. Allocation and conversion depend on
capacity, not caption length or callback-reported length. Nested sends own
distinct allocations. No target/procedure metadata is reread after callback
replacement or destruction. Incomplete bounded sends trap for existing
host-quiescent recovery; their runtime is retired.

ANSI executable procedures still receive the byte pointer. Their completed
result is bounded and terminated as in GetWindowTextA, which is necessary for
the authentic ANSI RichEdit procedure's truncated response. Stock byte controls,
host-shadow sends, foreign-thread routing, the W entry, the shared dialog
selector and shared Win16 byte helper keep their dispatch implementations.
This adds no Unicode/codepage tables, cross-process/thread fidelity or mixed
encoding subclass support.

The full-module public x86 fixture registers actual A/W classes, creates child
IDs, verifies GetDlgItem/GetDlgCtrlID/IsWindowUnicode and calls loader-resolved
GetDlgItemTextA. The child owns a long document unlike its short/empty/NULL
caption. Independent matching A/W sends and GetWindowTextA/SendMessageA controls
work before the repair. Tests cover capacities 0/1/2/7/full, empty/NULL owned
source, exact callback arguments/count, source and caller perimeters, nested
same/other child calls, same encoding subclasses, replacement/destruction,
HWND generation reuse, missing/retired targets, parent/ID separation, registers,
ESP, continuation, callback depth and balanced temporary allocation/free.
The optional authentic riched20.dll lane proves an executable native ANSI
procedure, its owned text and truncated termination, then unloads the DLL.

Initial exploratory failures in before-initial.log include W-created stock
EDIT/RichEdit direct read encoding. Those separate stock read lanes remain
outside this change; their existing GetDlgItemTextW/control tests are unchanged.
The exploratory native RichEdit20W lane also did not establish a matching
UTF-16 read contract on this Win98 DLL and is retained in after-native.log;
no native-W fidelity claim is made from it. The final native control lane uses
the supported ANSI procedure. The source-race module validation failure is retained in after-native-final.log;
a local parenthesis error was corrected before this pair (the initial error
was observed in tool output and its raw log was overwritten).

Evidence: scratch/runs/getdlgitemtexta-unicode-output-20261211T3176/.

The identical-fixture full-module comparison is 67 PASS / 27 FAIL before and
94 PASS / 0 FAIL after (including authentic ANSI RichEdit). Disabling only the
new output conversion produces 19 failures. A real nonreturning WM_GETTEXT
triggers the completed-send trap before copying/freeing/public return; removing
that guard makes the negative fail. ABI comparison retains all sections and
finds exactly one changed code body, the public ANSI dialog-text handler.
All 25 focused regressions pass after rerunning one compilation input-race
failure. The Node 24 full build passes under /tmp/wine-build.lock, and its
shipped artifact passes the new fixture and the affected public dialog/text
suites. An initial A/W census failure was fixed by retaining the original
Win16 delegation through dlg_item_text_encoded; no census baseline was changed.
A separate concurrent GetDlgItemInt raw-literal gate failure was reported to
its owner and corrected before the passing build.
