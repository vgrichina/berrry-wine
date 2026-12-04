# ClientToScreen / ScreenToClient on an allocated shared POINT

Run: `20261204-refill-1115-clienttoscreen-shared`.

This is Windows 98 guest UI/input compatibility engineering for games. No real
user input is captured. No game binary, Wine reference, browser route or benchmark
box is used.

Existing tests were inspected first. `test-client-screen-point-sparse.cjs` uses
small production-source closures, synthetic mappings and direct handler calls.
Other coordinate consumers use linear POINTs. No equivalent public compiled-x86
actual HeapCreate/HeapAlloc HEAP_SHARED fixture was found.

Independent contracts are Microsoft's [ClientToScreen documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clienttoscreen)
and [ScreenToClient documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-screentoclient):
they replace an in/out POINT with coordinates relative to the screen or the
window's client origin, returning nonzero on success. Signed device coordinates
are allowed. An authored ordinary WS_POPUP window without border/title/menu at
`(31,47)`, size `(237,139)`, has that literal client origin. GetWindowRect checks
the authored placement `(31,47,268,186)` before conversion; conversion APIs do
not supply the oracle.

The new `test/test-clienttoscreen-shared-output.js` loads an authored PE in the
production module and executes x86 PUSH/CALL/RET sequences through public DLL
exports resolved with GetProcAddress. Its x86 wndproc forwards to public
DefWindowProcA. A real HeapCreate(HEAP_SHARED) heap supplies HeapAlloc buffers,
verified by HeapSize, HeapValidate and the shared address range. A linear
control and a 40-byte shared allocation each contain an interior POINT at +16.
A separate 73-byte shared allocation is a decoy.

The bounded regression checks these independent signed literals:

- ClientToScreen: `(-12345,67890)` becomes `(-12314,67937)`, then ScreenToClient
  restores the complete original POINT.
- ScreenToClient: `(23456,-34567)` becomes `(23425,-34614)`, then ClientToScreen
  restores the complete original POINT.

Each direction runs on linear and shared storage, eight conversions total.
Each query checks all 40 allocation bytes (32 guard bytes), the entire inactive
allocation, the decoy, BOOL success, exact stdcall stack restoration,
EBX/EBP/ESI/EDI and zero retained/overflowed spans. Every non-callback API call
checks all 4096 stack bytes; window callbacks check the upper half because they
legitimately use the lower stack. Cleanup destroys the window, verifies its
registry/renderer retirement, unregisters the class, frees every shared block,
destroys the heap, unloads user32, frees guest allocations and stops host audio.

The first run requested x=-211 for CreateWindowExA, but its placement assertion
observed x=0. It stopped before coordinate queries and completed cleanup. That
failed finite scope is retained. The bounded coordinate fixture was corrected
to the supported positive asymmetric placement above; negative POINT values
remain tested. No investigation or repair of window placement was attempted.

The retained initial module passed all eight coordinate queries, 45 public
calls and cleanup. Both production coordinate handlers already contain foreign
uncommitted gl32/gs32 changes relative to HEAD; their origin helpers and gl32/
gs32 themselves matched HEAD. Thus this result is a PASS of the existing mixed
working tree, not proof that committed HEAD passes or an authored repair.
Production handlers remained read-only. The dependent new test stays
uncommitted as requested; its exact new-file patch and relevant foreign Git
diffs are retained in the run. Only this independent explanatory note is
eligible for an explicit-path commit.

The first mandatory locked build failed during another worker's active
AdjustWindowRectEx edit: the compiler rejected its sizeof form. That owner was
notified through the board; this worker did not change their handler. The failed
finite build scope exited 1 without tracked leaks.

A second queued build also consumed the old invalid AdjustWindowRectEx form;
that failure is retained too. After its owner changed it to size-of, the third
mandatory locked `bash tools/build.sh` passed all gates. Its warning about
shared-box wall time is not a performance result. The final module was copied
with its compiler facts while still holding the build lock. All 152 input
hashes matched the working tree at capture, and the facts' artifact hash matched
the retained module.

Final verification: the new focused regression passed eight queries and 45
public calls on the retained final module, including complete cleanup. Syntax
and test-tier checks passed. No additional handler edit or broad matrix was
needed. Final module SHA-256:
`5f7e63a30612f5174e93594f8b7004e66d7efac3c857184bde185e1585c0a90f`.
The earlier successful retained module has SHA-256
`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`;
its compiler-input manifest was not captured at the time and is not inferred
from the final facts.

Evidence under the named run includes exact relevant Git diffs, the new-test
and note patches, module binary diff, both retained modules, compiler facts,
logs and finite native-supervisor receipts. All six process scopes closed
without tracked leaks; the initial placement failure and two foreign build
failures are reported honestly. Emulator fixtures took a free single weighted
flock slot, builds held no emulator slot, and disk monitoring kept sampled free
space above 6 GiB. No benchmark box was created: final box ID, state, expiry,
create time and stop receipt are null. The final result is published last.
