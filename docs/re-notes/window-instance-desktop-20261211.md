# GetWindowLong GWL_HINSTANCE across the emulated desktop

This work implements internal Win98 guest API compatibility. Returned module
handles are opaque 32-bit values; the observer never translates or dereferences
owner addresses. It uses normal API calls with allocated guest metadata, no
input collection or external target.

Microsoft's [GetWindowLongA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlonga)
defines index -6 as the application instance handle. This is a documented API
contract, not a measured Windows 98 VM trace. No historical numeric LastError
parity is claimed.

The named HINSTANCE branch currently calls the local `wnd_get_hinstance` helper.
A real foreign HWND is absent from that table even when its live owner retains
a nonzero module handle. The proof uses two independent full-module guests with
Worker/socket ProcessDesktop clients, and separately two guests sharing a
renderer. Registered ANSI and Unicode classes and native child windows receive
actual owner GetModuleHandleA-derived image, USER32 and KERNEL32 handles through
CreateWindowExA/W. Explicit zero instances are covered separately.

The owner calls public GetWindowLongA/W and compares with its independently
recorded creation argument. The observer calls the literal public APIs with
index -6. Real guest WNDPROCs query during WM_DESTROY and WM_NCDESTROY; a
synchronous observation seam also checks the foreign result while those
callbacks are live. Retirement before surface removal, process retirement,
HWND generation reuse, hidden and zero-procedure windows, surface-free native
USER rows, unknown/desktop/host-only policy, NULL behavior, other GWL fields
(including USERDATA), stack/register guards and read-only state are covered.

SetWindowLong's HINSTANCE setter is not implemented here. This task does not
add it or fabricate a module mutation; creation and numeric HWND reuse provide
legitimate independent module changes.

Evidence: `scratch/runs/window-instance-desktop-fix-20261211T3456/`.

The fix changes only the named HINSTANCE getter branch: absent non-NULL HWNDs
query selector 21; local and known-retired behavior stays on the existing
routes. A direct export alias exposes the unchanged `wnd_get_hinstance` helper
for read-only owner authority. ProcessDesktop publishes `row.hInstance` from
live USER rows, and its selector 21 returns those bits. The shared-renderer
selector resolves a live USER owner in the same renderer. No renderer-only
record is accepted as module authority. Selectors 0–20, `is_child`,
`get_dialog_item`, registration, loader, setters, storage and lifecycle helpers
are unchanged. Registered test classes use CS_GLOBALCLASS so creation with the
owner's different actual module handles is legitimate.

Final public results:

| Full-module variant | PASS | FAIL |
| --- | ---: | ---: |
| Original, corrected final fixture | 646 | 356 |
| Candidate and Node 24 locked build | 1042 | 0 |
| HINSTANCE branch disabled, same export layout | 686 | 356 |
| Selector 21 transport disabled | 686 | 356 |

Every final failure is a foreign public GetWindowLongA/W query. Candidate and
negative variants also check forty published owner values, explaining their
higher totals. Original module recovery from its recorded Git commit and
patch matches all 157 compiler inputs and reproduces its exact bytes; the same
holds for the candidate. Disabled versus candidate has one changed code body
(function index 4941) and identical ABI. Candidate versus locked build has
identical ABI and every code body; the build adds only its custom layout stamp.

All twelve focused suites passed: WindowLong validity/lifetime (3084 PE checks
and 11 actual USER.135 NE cases), setter validity (2357 PE checks and 15 actual
USER.136 NE cases), extra bytes, control ID/local module retention, class
unregistration, actual Win16 class registration/query, ANSI/Unicode lifetime,
title lifetime, actual Win16 module queries, three-guest OS ProcessDesktop,
foreign USERDATA selector 20, and foreign parent queries. The required
`flock /tmp/wine-build.lock bash tools/build.sh` passed under Node 24.22.1.
No broad class PE timeout was repeated.

Earlier evidence is retained honestly: the first fixture assumed NULL HWND
always yielded the image base (eight incorrect assertions); its corrected
oracle preserves the existing local empty-slot/sentinel behavior and forbids
foreign consultation, without inventing Windows parity. An intermediate
original-module run against the new JS publisher also reported thirty missing
export-alias publication checks; final publication checks require that alias,
while all 356 public foreign failures remain. An initial slot queue was
canceled before guest startup to release a partial lock. A first evidence
launcher failed before startup due to its relative require path; its corrected
fresh scope succeeded. All failed scopes closed without reusing endpoints.
