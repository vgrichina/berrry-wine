# GetScrollPos live target admission (2026-12-11)

This is Win98 emulator guest USER/scrollbar compatibility work. It does not
capture real input or target real systems.

Microsoft's [GetScrollPos contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getscrollpos)
requires a window/control handle, returns the current signed 32-bit position
on success and zero on failure. A successful current position can also be zero.
No numeric historical Win98 LastError value is inferred. This task retains the
existing LastError behavior; this is not a measured Windows VM parity claim.
The modern contract's custom-control SBM_GETPOS forwarding is not implemented
by this narrow change: existing non-SCROLLBAR SB_CTL storage behavior remains.

`wnd_table_find(0)` can select an unused row. More subtly, real DestroyWindow
retires a handle before deleting its still-published row and host mirror.
GetScrollPos previously read the old scroll position in that interval. The
minimal repair calls the existing `wnd_lookup_live` predicate before any row
lookup, returning zero with the same twelve-byte Win32 frame cleanup when the
target is not live. It changes only `handle_GetScrollPos`; setters, math,
clamping, rendering, threading and Win16 adapters are unchanged.

`test/test-getscrollpos-invalid-target.js` uses the full production module,
public x86 loader thunks, real registered and builtin windows, public range
and position setup, actual DestroyWindow reentry at host mirror deletion,
row reuse and numeric-handle fresh lifetimes. No window/scroll slot is poisoned.
Literal queries cover zero, negative and positions beyond 16 bits, both standard
axes, custom/builtin/zero-procedure/hidden/minimized windows and horizontal and
vertical SB_CTL controls. NULL is queried with empty, partial, full and emptied
tables; unknown and destroyed handles are checked independently. Every query
checks caller frame, ESP, nonvolatiles, guest continuation, host effects and
window/scroll/paint/callback state. Setter old positions are also checked.

The `--win16` mode generates an NE guest and executes actual loader-relocated
USER.63 far calls, with USER.41/64/62/53 setup and cleanup. It checks signed
AX results, zero, NULL/unknown/destroyed handles, both standard axes and both
control orientations, Pascal SP, nonvolatiles, data canaries and continuations.
The existing USER.65 GetScrollRange unconditional scratch-copy limitation
remains; no invalid-output oracle or bridge repair is introduced.

Evidence: `scratch/runs/getscrollpos-invalid-target-fix-20261211T3260/`.
The original public test has 139 passing cases and six failing stale returns:
37/-29/37 during real retirement and -90003 for NULL on all three bar selectors
after real table emptying. The actual original USER.63 bridge has 39 passing
steps and four failing stale returns (destroyed HWND and NULL after emptying).
Validation results and exact modules/patches are recorded in the run metadata.
An initial evidence compiler helper had a wrong relative require path and
failed before compilation; it was corrected without changing production code.

The candidate passes all 145 public cases and all 43 actual USER.63 bridge
steps. Disabling only the seven added lines reproduces the exact original
module bytes and its six Win32/four Win16 failures. The Node 24 locked build
passes; its standard Wasm sections match the tested compiler module byte for
byte (the build additionally appends its layout custom section). An initial
raw-file comparison overlooked that metadata and was corrected to compare
standard sections, with both hashes and custom-section bytes retained.

Focused checks cover shared range outputs, axis selection, page clamping,
existing Win16 controls, DestroyWindow lifetime admission, ShowScrollBar,
GetScrollInfo split outputs, SetScrollInfo split inputs, the public
GetScrollRange lifetime test and the complete shared-client scrollbar suite.
The authored new test has no dependency on retained run directories.

Validation uses Node 24.22.1 and serialized emulator slots with native
process-group supervision and a disk guard. This is API-only evidence; it
makes no new game, performance or Windows-reference claim. No benchmark box
was created (box ID/state/expiry/stop receipt are all null).

All eleven focused invocations pass, including the complete 9,904-query
shared-client test and the 1,856-query getter and setter suites. The authored
public range regression also passes all 1,890 cases. All supervised scopes
finish and report no leaked descendants. Recovery recipes, exact source and
binary differences, source hashes and bounded CI status are in the run.
