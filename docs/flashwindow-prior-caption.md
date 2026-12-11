# FlashWindow prior caption result

Microsoft's [FlashWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-flashwindow)
defines the return as the caption's active appearance before the call. Flashing
does not transfer activation. FALSE restores normal active or inactive appearance;
it does not universally make the caption inactive.
[WM_NCACTIVATE](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-ncactivate)
describes nonclient appearance, including default drawing and the -1 repaint
suppression parameter. This differs from
[SetActiveWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setactivewindow)
and [WM_ACTIVATE](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-activate),
which transfer active ownership and can cause default focus processing.

The existing default painter selects active appearance for a foreground top-level
window or a child caption, then reverses it when that window's flash byte is
nonzero. `caption_drawn_active` factors exactly that existing predicate, shared by
the painter and FlashWindow's prior result. The stored byte remains an inversion
bit: toggling it must not use the derived return value. No activation, focus,
notification or caption drawing policy changes here. This does not add custom
caption pixel tracking or general WM_NCACTIVATE handling.

NULL must be rejected before lookup: `wnd_table_find(0)` intentionally locates an
empty slot, not a live window. Previously FlashWindow could toggle that unowned
slot (including a retired window's leftover flash byte) and invalidate HWND zero.
Unknown and retired nonzero HWNDs retain their existing zero result with no
mutation. No historical Win98 numeric LastError is inferred.

`test/test-flashwindow-prior-caption.js` loads the whole canonical module and a
generated PE. Public x86 imports register real default and custom forwarding
WNDPROCs, create visible top-level and child windows, activate them, flash them,
and paint through the real NC message pump. GetWindowDC/GetPixel check actual
caption gradient pixels independently of the flash byte. A registered class brush
also paints the client through WM_ERASEBKGND, and default WM_PAINT validates it.
WM_NCACTIVATE is an independent ownership control, preserving the existing
emulator behavior without claiming full Windows message parity.

Cases cover initially active/inactive captions, repeated TRUE, FALSE restoration,
noncanonical even and negative BOOLs, independently flashed siblings, both
activation directions while flashed, cleared guest activation with retained renderer
foreground, Unicode default painting,
child captions, NULL/unknown/retired HWNDs and actual table-slot reuse. Each public
call checks finite return, stdcall ESP, guest continuation, four nonvolatile
registers and stack perimeter guards. Flash checks also preserve active/foreground/
focus queries, style and geometry, callback counts and frame invalidation target;
invalid handles preserve all live damage flags and the entire flash table.

Evidence: `scratch/runs/flashwindow-prior-caption-result-20261211T3196/`.
The final baseline fixture reports 365 PASS / 15 FAIL: eleven prior-result
failures and four NULL result/mutation/invalidation failures. Early fixture runs
also contained an incorrect assumption that SetActiveWindow(NULL) clears the
renderer foreground; the preserved renderer main-window selection is checked
separately from cleared guest active ownership in the final fixture. The repaired
canonical and shipped modules pass all 380 checks across 1,021 public calls. A
negative control returning only the raw flash byte, while retaining the fixed
NULL guard and unchanged painter, fails eleven prior-result checks (369 pass).

The Node 24 locked build and fifteen focused activation, caption, erase-paint,
window/timer lifetime, Win16 message/default-procedure and callback suites pass.
Two additional existing fixtures remain unsuccessful: `test-ncpaint-message-filter.cjs`
fails its `nc_flags_set` extraction-import assertion before compiling, and
`test-paint-work-counts.js` traps at its direct PeekMessage setup (line 159).
Both failures reproduce with original Git source, independently of this repair.
The authored test above separately exercises actual NC message-pump paint.
An inadvertently selected historical browser caption-read test stopped before
browser launch because its default Git runtime overlaid only the working 09a5
file, omitting the new shared helper in 09c4. Its empty default temporary directory
was removed; no browser capture or acceptance is claimed for that invocation.

All executions
are emulator compatibility tests, not Windows VM parity measurements. Arbitrary
application-drawn captions, minimized taskbar flashing and FlashWindowEx are
outside this repair.
