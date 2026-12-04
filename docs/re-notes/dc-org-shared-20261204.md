# GetDCOrgEx: actual Win9x shared-heap POINT

Run: `20261204-refill-1139-dc-org-shared` (2026-12-04).
Windows 98 game rendering/API compatibility; input, if any, is emulated guest
input, never real-user capture. This fixture injects no input.

## Coverage and independent oracle

Inspected `test/test-gdi-dc-origin-pixels.js` first. It exercises viewport
origin setters, SaveDC/RestoreDC and pixels with linear guest allocations,
not GetDCOrgEx or HeapCreate/HeapAlloc. Repository search found GetDCOrgEx
coverage only in `test/test-wat-gdi-window-surface.js`, through test-only
wrappers and synthetic window records. No equivalent public compiled-x86
actual HEAP_SHARED allocation coverage was present.

The new `test/test-dc-org-shared-output.js` creates one ordinary top-level
WS_OVERLAPPEDWINDOW at outer position (31,47), size 237 by 139, with no menu.
It acquires its client DC with GetDC and compares GetDCOrgEx against a separate
ClientToScreen(hwnd, {0,0}) observation. It does not derive nonclient sizes,
assume caption/border metrics, or use one GetDCOrgEx result to predict another.
The observed client origin here is (35,71); that pair is evidence, not a
hardcoded test expectation.

The oracle follows Microsoft's documented contracts:

- [GetDC](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdc)
  returns a DC for the window's client area.
- [ClientToScreen](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clienttoscreen)
  converts client device coordinates to screen coordinates.
- [GetDCOrgEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getdcorgex)
  reports a final translation origin relative to the physical screen origin.

This is an API-consistency oracle, not an independent Windows VM measurement.
No Wine reference was used; modern Microsoft documentation does not itself
establish every historical Windows 98 behavior.

## Reproduction and narrow repair

The baseline linear destination passed with (35,71). An actual allocation
from HeapCreate(HEAP_SHARED)/HeapAlloc threw ESHAREDHEAP_LINEAR_ACCESS in
GetDCOrgEx's g2w destination conversion. The fixture's finally block still
reported successful resource cleanup. The failed native scope exited 1,
with no tracked process leaks.

After the exact handler-only board claim, the repair removes that linear
conversion and writes the two POINT DWORDs through existing gs32 authority
operations. Origin calculation, DC validation, null rejection and stdcall
cleanup are unchanged. No helper or other handler was edited.

The fixture checks the entire 40-byte active allocation, all 40 inactive
bytes, a separate 73-byte shared allocation, and the guarded oracle. Both
POINT fields start poisoned. It checks all 4096 stack bytes for ordinary
public calls, stdcall ESP and all four nonvolatile registers. Window creation
and destruction may legitimately use the lower callback stack; those calls
check the upper stack instead. Every completed call checks span cursor and
overflow counters. Cleanup releases the client DC, destroys the window,
unregisters its class, frees shared blocks and heap, releases both loaded
DLL references, frees guest allocations, and stops host audio.

## Publication boundary

Validation passed:

- Compiled all WAT inputs from Git HEAD
  `6ac627a20dab4c3330e5c7afce545e7763e8747e` plus only the handler repair.
  The new fixture passed two queries and 46 public compiled-x86 calls with
  the checks and cleanup above. The existing pixel-origin fixture passed
  36 calls, four draws and 168 pixel checks. Host JavaScript remained the
  current shared tree, so this is WAT isolation, not a fully clean checkout.
- Required `flock /tmp/wine-build.lock bash tools/build.sh` passed after the
  active string-type worker corrected its temporary undefined-helper typo.
  The initial failed build log and closed native scope are retained.
- The final shared-tree module passed both fixtures with the same counts.
  Its SHA-256 is
  `5213f20195b3f8f0caa955d405f53d2286785d4262947a22d6b72ed7733a2b91`;
  all 152 compiler-input hashes matched the captured source state at test
  time. The module hash also matched its compiler artifact facts.

The handler's source file already contains foreign uncommitted work. That
file and the dependent new fixture remain uncommitted. The run directory
retains a reverse-checked minimal `repair.patch`, `test.patch`, exact relevant
Git diffs, compiler facts, unique tested modules, binary module diff, logs
and finite supervision receipts. Only this independently reviewable note is
committed. Recover the isolated WAT module with `compile-isolated.cjs` and
the recorded Git HEAD/handler patch; no source-tree snapshot is required.

All native scopes closed with no tracked process leaks. Sampled /home free
space stayed above 6 GiB and retained task evidence stayed below 64 MiB.
No Boat box was created: box ID/state/expiry/create/stop receipt are all null.
This is one narrow output-pointer fixture, not a game-playability claim,
performance result, broad origin matrix or proof of arbitrary sparse spans.
