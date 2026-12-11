# GetWindowPlacement structure length

Run: `getwindowplacement-length-fix-20261211T3276`.

This implements guest Win98 USER compatibility for original programs in the
emulator. It involves authored guest calls, with no real input collection,
game binary investigation, Wine reference run or security research.

Microsoft's [GetWindowPlacement contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement)
requires an initialized structure length and FALSE for an incorrect value.
The official [WinUser.h](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/WinUser.h)
defines the Windows structure as three UINTs, two POINTs and a RECT: 44 bytes.
Its additional `rcDevice` is conditional on `_MAC`.

Historical Microsoft MSDN's [Parameter Validation Differences](https://techshelps.github.io/MSDN/WINBASE/devdoc/live/pdwbase/win95/verdiff_5pdf.htm)
(preserved mirror) explicitly distinguishes Windows 95 version-4.0 applications,
whose placement lengths are validated, from version-3.x applications, whose
lengths are not validated. The Microsoft Press *Programmer's Guide to Microsoft
Windows 95* (1995), printed page 70, is the corresponding historical reference.
The new fixture explicitly selects subsystem version 4.0. No application-version
exception dispatch is implemented or claimed; this guard consistently requires
44, matching the separately implemented setter policy. No numeric Win98
LastError is inferred.

The production change is six lines in `handle_GetWindowPlacement`, immediately
after the existing target admission and before the first output store. It reads
the supplied length with `gl32`; values other than 44 return EAX=0 with the
existing 12-byte stdcall cleanup. Everything else in the getter is unchanged.
In particular, the exact live/nonretired, permanent-desktop and independently
valid renderer-only admission from `a023553e9` remains ahead of this guard.
That keeps existing target precedence and avoids introducing a buffer read on
the rejected-target path. Renderer-only admission can make its existing
read-only validity lookup; rejection makes no geometry or mutating host call.
The separately owned setter, NULL-buffer behavior, coordinate policy and
allocation-failure path are unchanged. LastError remains untouched by this
new rejection path.

`test/test-getwindowplacement-length.js` loads an authored PE into the complete
production module and resolves public USER32 exports. All targets are valid
and all buffers have 44 readable/writable bytes, even when their length field
is 0, 28, 43 or 45. Correct 44 controls use independent expected output fields.
Transports include four alignments each in ordinary and public HEAP_SHARED
allocations, plus every one of the 43 possible crossings across nonadjacent
backing pages, including all three splits inside the length DWORD.

Controls cover custom and builtin procedures, a zero procedure, hidden windows,
owned popups, child parent-client coordinates, normal/minimized/maximized and
restore-to-maximized states, the desktop and independently valid renderer-only
windows. Wrong lengths preserve the entire structure, allocation headers and
surrounding guards, complete split backing pages and an unrelated buffer. The
test compares native window/client/paint state, callback logs, renderer state,
input queue, foreground publication, heap statistics and allocation pointers.
Import tracing permits only target admission and the one shared-authority
length read where needed. It rejects allocation, geometry and callback effects.
Each public call checks bounded return, ESP, nonvolatile registers, continuation
count, caller frame, stack canaries and released guest spans.

An actual guest WNDPROC calls both a wrong-length and a valid query through
public thunks and resumes through SendMessageA. Host geometry reentry likewise
checks invalid and valid nested calls while the outer RECT remains live and
unchanged. Caller code and output perimeter bytes remain intact. Cleanup frees
windows, class, shared heap, sparse mappings, guest allocations and audio.

The guarded public test passes all 11,779 assertions over 7,733 public calls.
The original and disabled-fix modules each fail 7,802 assertions: wrong lengths
return success, overwrite output and reach the successful geometry/allocation
path. The disabled source restores the exact original getter while preserving
all other functions. Binary checks show only one defined function body changes
between candidate and disabled modules; other standard sections match. All
standard sections and all code bodies of disabled and original modules match.
Their custom compiler provenance sections differ, so whole-module byte identity
is explicitly not claimed.

Thirteen focused tests pass: placement client geometry, complete placement
notifications/reentry/destruction/state transitions, all 43 placement mappings,
min/max transactions, mutable WINDOWPOS transactions, sparse client/screen
conversion, public roundtrip and shared output, existing getter target admission,
reentrant ShowWindow destruction, Win16 positioning, Win16 timer/window lifetime
and the separately published setter length regression. Two mandatory Node 24
locked builds pass. The final shared build also passes all 11,779 public
assertions; its separately owned GetWindowRect retirement change is recorded
in its source patch and excluded from this commit. All 157 compiler inputs of
each original/candidate/shared closure recover from recorded Git plus patches.
Fixtures were inspected first; no legacy browser/capture,
gameplay route or performance measurement was used.

USER ordinal names 370/371 exist, but `win16_user` has no placement dispatch or
bridge to these Win32 handlers. The ordinal-370 implementation in `win16_gdi`
is GetNearestPaletteIndex. Existing Win16 positioning/lifetime coverage is not
a placement parity claim.

Two preliminary candidate runs reported one fixture failure: a nested output's
oversized prefix included an uninitialized tail of the separately allocated
test stack; the call helper then filled that stack with its normal 0xa5 canary.
The fixture now initializes it before taking the snapshot, retaining the entire
prefix assertion. Exact byte differences and closed failed scopes are retained.
The fixture also releases sparse mappings before freeing its own call stack
and continuation, keeping all cleanup call storage live.
An initial module-comparison helper incorrectly demanded whole-module identity
despite custom provenance; its corrected proof compares every standard section
and code body. A patch-context mismatch made no edit. These are disclosed
fixture/evidence errors, not additional production changes.

Evidence, module hashes, compiler inputs, exact Git recovery patches, supervised
scope receipts, focused logs and publication records remain in the ignored run
directory. No boxes, browser endpoints, workers or deployments were created.
