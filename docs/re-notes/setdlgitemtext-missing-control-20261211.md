# SetDlgItemText missing and retired controls

2026-12-11. Guest Win98 dialog/control/message compatibility only.
Evidence: `scratch/runs/setdlgitemtext-missing-control-20261211T3152/`.

Microsoft's [SetDlgItemTextA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setdlgitemtexta)
and [SetDlgItemTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setdlgitemtextw)
contracts specify nonzero success, zero failure, and WM_SETTEXT delivery to the
specified control. [GetDlgItem](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitem)
defines NULL for an invalid parent or nonexistent control and allows any
parent/child pair with the creation-time hMenu control identifier.
[WM_SETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-settext)
assigns text processing to the receiving procedure and describes TRUE on
success and FALSE for edit allocation failure, with separate list/combo error
results. [Window procedures](https://learn.microsoft.com/en-us/windows/win32/winmsg/about-window-procedures)
may process a message themselves or forward it for default processing.
These are documented contracts, not measurements from a Windows VM. No exact
Win98 numeric LastError or arbitrary custom LRESULT-to-BOOL bit pattern is
inferred; tests distinguish zero/nonzero BOOL and record full EAX observations.

Before repair, public A and W calls return 1 for missing IDs, unknown parents,
deleted controls and destroyed dialogs. NULL parent with ID zero can select a
real top-level row because the shared ID lookup scans parent/ID pairs without
lifetime admission. During actual public DestroyWindow host teardown, that
lookup can still find the retired control; SetDlgItemText then changes its
caption and calls its procedure despite its lingering renderer publication.
The baseline independently creates a real DLGTEMPLATE dialog and builtin,
registered custom and authentic native RichEdit children, proves GetDlgItem's
real ID lookup, and reads back normal text successfully.

A separate public SendMessageA(WM_SETTEXT) control proves that a registered
custom child can return zero or an opaque nonzero result without changing its
caption. The former SetDlgItemTextA eagerly changed that caption before
sending and discarded the reply. The repair admits the non-NULL parent,
honors retirement ahead of host publication, looks up the existing ID, requires
a live child, and returns the message result. Synchronous registered procedures
now own their caption changes through explicit default forwarding. Existing
builtin title mirrors and the Win16 queued-send mirror remain in place; shared
message dispatch, native routing, SetWindowText guards and default procedures
are unchanged. W performs the same admission before its existing narrowing
allocation, then delegates to A for revalidation, delivery, result and stdcall
cleanup. Existing A/W conversion is preserved, not generalized.

`test/test-setdlgitemtext-missing-control.js` runs the whole canonical module,
without extra exports or source replacements. A synthetic PE resolves public
imports through GetProcAddress and executes real x86 CALL/RET, registered
WNDPROCs and guest continuations. It checks guarded stack cleanup and preserved
nonvolatile registers, repeated calls, unchanged allocated input, A/W normal
readback, NULL clear, ID zero/high IDs, separate parents with matching IDs,
deletion and replacement, numeric HWND reuse, and real retirement reentry.
Failure checks compare title/window/paint state, host effects and callback
logs; missing W targets also perform no staging allocation. A generated NE
uses loader-relocated far USER.218/92/93/88 calls for actual modal creation,
missing/valid text setting, readback, Pascal frames, nonvolatile registers and
teardown. The Win16 API's existing VOID/zero return is retained.

Set `WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll` for the optional authentic
native control. The fixture verifies ctrl_class zero, a WNDPROC in the loaded
DLL, actual ID lookup, independent WM_SETTEXT/WM_GETTEXT document behavior,
A/W SetDlgItemText and NULL clear, followed by destruction and DLL unload.
The DLL is not in Git; recover it using the existing native RichEdit recipe in
`setwindowtext-invalid-target-20261211.md` and verify the evidence's SHA-256.
No authored procedure is substituted for the native DLL.

The retained paired modules compile identical complete source inputs except
these two functions: **28 PASS / 48 FAIL before, 76 PASS / 0 FAIL after**, with
430 public x86 calls and a separate actual NE route in each run. Removing
admission produces 15 failures, forcing constant success produces 22, restoring
the eager custom caption produces 8, and removing only W's admission produces
10 staging-allocation failures. The shipped, layout-stamped module also passes.
Nineteen relevant text/control-ID/dialog/lifetime/callback/Win16 suites and the
Node 24 locked full build pass. The older control-text duplication extraction
fixture still reports 8 PASS / 40 FAIL; restoring these two handlers produces a
byte-identical extraction module with the same failures. It does not select
either changed handler. No assertion was weakened or waived. Initial focused
compiles that encountered another owner's changing or temporarily malformed
GetWindowText guard are retained; all six affected suites pass after that
owner's correction. An added test counter initially serialized Wasm i64
BigInts incorrectly; corrected numeric deltas pass without runtime changes.
Cross-thread behavior, generalized
Unicode translation, allocation-failure policy and shared WM_SETTEXT ownership
are outside this repair; no invalid input pointers were used.
