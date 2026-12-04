# SetWindowPos changing callback resizes a sibling (2026-12-04)

Windows98 guest USER window/message compatibility. Production stayed read-only;
no defect reproduced. Foreign window-handler work was neither edited nor staged.
Run: `20261204-refill-1337-windowpos-reentrant-sibling`.

## Coverage and contract

Inspected `test-windowpos-changing.js` (mutable proposal and consumed CHANGED),
`test-window-placement-notify.js` (same-HWND nested placement),
`test-windowpos-minmax.js` (nested MINMAXINFO),
`test-win16-windowpos-defproc.js` (far Win16 nesting),
`test-movewindow-child-size.js` (sequential sibling sizes), and
`test-showwindow-secondary-top-size.js` (first-show secondary size queue).
None supplies this Win32 same-parent cross-HWND changing-callback transition.

Microsoft documents [SetWindowPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
as returning nonzero on success; NOSIZE preserves dimensions, NOMOVE preserves
position, NOZORDER preserves stacking, and NOACTIVATE avoids activation.
[WM_WINDOWPOSCHANGING](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-windowposchanging)
precedes the geometry change, exposes a WINDOWPOS pointer, and returns zero
when processed. The test consumes notifications without default processing;
it imposes no extra notification ordering, counts no nested message sequence,
and does not infer a Windows98 reference trace from this emulator.
[GetWindowRect](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect)
uses screen coordinates; [GetClientRect](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclientrect)
uses a zero origin. Both RECT lower-right bounds are exclusive. Current Learn
minimum-support labels do not establish Windows98-specific notification order.

## One legal sequence

The authored PE initializes imports only; its entry point never executes.
All window setup, positioning, observations, and destruction enter public
USER32 exports resolved by GetProcAddress, using real guest x86 stdcall frames.
The renderer and normal host imports provide geometry, without host overrides
or private window-table insertion.

A borderless visible popup parent begins at `(100,80)` with size `320x240`.
Three visible borderless child STATIC windows use a quiet guest wndproc.
The outer child begins at `(10,12)` with size `40x30`; its SetWindowPos requests
`(31,37)` with flags `0x1d` (NOSIZE, NOZORDER, NOREDRAW, NOACTIVATE).
Its WM_WINDOWPOSCHANGING procedure invokes SetWindowPos on the sibling, initially
`(70,20,50,25)`, requesting `83x47` with flags `0x1e` (NOMOVE, NOZORDER,
NOREDRAW, NOACTIVATE). The callback returns zero.

Inside that callback, after the nested call returns, public GetWindowRect sees
the outer child still at `[110,92,150,122]` and the resized sibling already at
`[170,100,253,147]`. After the outer call returns:

| Window | Window RECT (screen) | Client RECT |
|---|---|---|
| Parent | `[100,80,420,320]` | `[0,0,320,240]` |
| Resized sibling | `[170,100,253,147]` | `[0,0,83,47]` |
| Moved outer child | `[131,117,171,147]` | `[0,0,40,30]` |
| Spectator child | `[105,180,124,197]` | `[0,0,19,17]` |

Both SetWindowPos calls return nonzero independently of callback zero. The full
outer 28-byte proposal remains identical across nesting. Parent, sibling, and
spectator retain live/visible/enabled state, style, wndproc, userdata, parent,
and adjacent sibling handles. Focus and capture remain on the resized sibling;
its procedure still responds to a public SendMessageA.

Every host-driven public call checks exact stdcall ESP, EBX/EBP/ESI/EDI,
the entire caller/upper 4096-byte stack span, a lower 4096-byte perimeter,
and zero synchronous callback depth. The nested SetWindowPos additionally
records and compares ESP and all four nonvolatile registers, checks all four
upper guard words, and verifies the entire callback argument frame survives.
Every output allocation has complete 32-byte prefix/suffix guards; all record
words including unused tail and every returned rectangle are asserted. All
authored x86 code bytes remain unchanged.

Cleanup restores the outer subclass, releases capture and focus, destroys all
four windows through public APIs, verifies IsWindow false for each, empty
renderer windows, zero main HWND/focus/capture, then frees every test-owned guest
allocation. USER32 was borrowed with GetModuleHandleA and incurs no FreeLibrary
debt. The emulator's process-lifetime notification ring is not test-owned.

## Validation and limits

`node test/test-windowpos-reentrant-sibling-1337.js` passed against a module
compiled in memory from the shared source tree; its SHA-256 and complete
observations are in `focused.log`. The test also accepts a module path as its
sole argument for checking the normal build artifact. Build and final validation
status are recorded in the run's `result.json` (written last). The required
`flock /tmp/wine-build.lock bash tools/build.sh` passed, and the same test passed
again with `build/wine-assembly.wasm` as its argument. The in-memory compilation
hash begins `f4b1dbfe`; the normal build hash begins `23af1837`. Both were actually
executed; no byte identity or native reference equivalence is claimed. The
global evidence checker reports foreign archive containment failures; this is
not a global evidence-check pass.

This is one emulator transition, not a game route or native Windows reference.
It covers neither top-level frame metrics, default-procedure derived messages,
cross-thread positioning, deferred transactions, nor destruction during this
callback. No Wine reference, media/module/source copies, browser, worker, remote
box, or deployment was used. Exact HEAD, relevant foreign WIP binary diff,
inspection hashes, owned new-file patch, and commands remain in the run directory;
the source archive is Git.
