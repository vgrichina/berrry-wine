# AdjustWindowRectEx allocated shared RECT (2026-12-04)

Run: `20261204-refill-1115-adjwindowrect-shared`.
This is Windows 98 emulator game compatibility engineering. The fixture runs
authored x86 calls through public DLL exports; it uses no game binary, Wine,
real user input, or Windows reference run.

## Independent contract and prior coverage

The initial test search found `test/test-adjust-client-roundtrip.js` and
`test/test-child-cbt-native-scrollbar.js`, both calling handlers from injected
WAT. Neither covers a public compiled-x86 call with an actual allocated shared
heap RECT. No equivalent public allocated HEAP_SHARED test was found.

The single ordinary style is `WS_OVERLAPPED | WS_THICKFRAME` (`0x00040000`),
a top-level sizing window without caption, menu, or extended style.
`test/test-system-metrics.js` independently pins SM_CXFRAME and SM_CYFRAME to
four pixels. `test/test-wat-window-frame.js` records the existing real-Win98
reference contract: WS_THICKFRAME has four pixels on every side. These existing
contracts establish margins `(4,4,4,4)` without using AdjustWindowRectEx output,
its source arithmetic, or a copied implementation as the oracle.

The authored asymmetric input RECT `(37,59,613,431)` must therefore become
`(33,55,617,435)`. The fixture also asserts public GetSystemMetrics(32/33)
against literal 4; those results do not generate its expected bytes. No claim
is made here about caption, menu, fixed-frame, or extended-style margins.

## Reproduction and bounded repair

`test/test-adjustwindowrect-shared-output.js` loads an authored PE, resolves
USER32 exports with public GetProcAddress, and executes x86 PUSH/CALL/RET.
Public HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize, and HeapValidate establish
an actual 48-byte allocation in the authority-backed shared address range.
A linear allocation is the control. Both use a RECT at offset 16 and compare
all 48 allocation bytes, the entire inactive allocation, a separate 73-byte
shared allocation, all stack bytes outside CALL/argument scratch, stdcall ESP,
EBX/ESI/EDI/EBP, and zero remaining guest spans.

Baseline module SHA-256:
`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`.
The linear call passed the independent literal result. The shared call raised
`ESHAREDHEAP_LINEAR_ACCESS` in the authority host. The fixture's finally block
freed both shared allocations, destroyed the heap, unloaded USER32, freed all
37 fixture guest allocations, and confirmed zero guest spans. The baseline
native scope exited 1 with `leaked:false`. Its observation file explicitly
identifies the console transcript as transcribed, not a retained raw log.

After reproduction, the board claim expanded to only
`src/09a5b-handlers-window-late.wat`'s `handle_AdjustWindowRectEx`.
The narrow repair replaces the initial g2w with guest_span_in for one 16-byte
RECT and adds guest_span_writeback before the existing success/stdcall epilog.
The helper releases its temporary span. Geometry arithmetic and other handlers
are preserved. The initial adapter used the incorrect spelling `sizeof`;
compilation rejected it, and it was immediately corrected to WATX `size-of`.
Both failed scopes are retained honestly in the run.

## Validation and delivery

The final public fixture passes both queries and all guards/ABI checks, with
27 compiled-x86 calls including cleanup. Both shared allocations, the heap,
USER32, all 39 guest allocations, and all guest spans close successfully.
The tested candidate SHA-256 is
`5f7e63a30612f5174e93594f8b7004e66d7efac3c857184bde185e1585c0a90f`.
Its compiler facts match the artifact and all 152 compiler input hashes match
the checkout at capture. The existing geometry roundtrip regression passes
all 30 cases. The mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passes after the spelling correction; the earlier failed build remains
recorded. All six native scopes exit with `leaked:false`.

The shared source file already contains foreign uncommitted changes. The
repair and its dependent new test remain uncommitted in the shared main
checkout; the run preserves a minimal reverse-checkable `repair.patch`, the
exact relevant Git diff, and an owned new-file test patch. This independent
note may be committed without publishing foreign work or claiming that the
repair was committed.

All native scopes use finite supervision and a 6 GiB free-disk guard. Short
fixtures acquire a free emulator slot; the build waits without a slot.
No Boat box is needed: box ID/state/expiry/create/stop receipt are null.

## Completion of both public APIs, 20261204-next-adjustwindowrect-shared-repair-1749

The successor disk-prerequisite stops (1541, 1553, 1557, 1608) did not
publish the repair. This task adopts the released Ex span hunk and applies
the same bounded 16-byte in/out span to the separately implemented
AdjustWindowRect handler. Geometry arithmetic and the three/four-argument
stdcall epilogues remain unchanged. No scroll or other window handler is
part of this change.

The existing fixture now checks both public APIs with positive WS_THICKFRAME
(0x00040000) and WS_THICKFRAME|WS_VISIBLE (0x10040000), on linear and actual
allocated HEAP_SHARED memory: eight literal queries, 34 public calls including
cleanup. The literal input/output and four-pixel oracle above are unchanged.
[Microsoft's window style documentation](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-styles)
defines WS_THICKFRAME as a sizing border and WS_VISIBLE as visibility. The
[AdjustWindowRect](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-adjustwindowrect)
and [AdjustWindowRectEx](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-adjustwindowrectex)
contracts define an in/out RECT that expands the requested client area. These
modern documents establish API/style meaning; the existing real-Win98 frame
reference supplies the numeric four-pixel contract, not a new native run.
Neither WS_OVERLAPPED alone nor undocumented caption/menu/extended margins
are used as a new oracle.

The mandatory locked build and canonical/compatibility public fixtures pass,
including full allocation, inactive allocation and decoy guards, stack guards,
nonvolatile registers, stdcall cleanup, and zero remaining spans. All 152
compiler-input hashes matched the checkout when provenance was recorded.
This validates the shared working tree; it does not claim an isolated HEAD
module. No source/module/media copies or Wine reference run were made.

The first adjacent tab test launch failed before guest startup because the
Chromium Unix socket path under the long evidence directory exceeded the
platform limit. Its supervised scope exited 1 without leaked processes;
browser transients were removed. The fresh scope changes only disposable
browser state to a short disk-backed /tmp path. The original test and all
geometry/pixel assertions remain unchanged. Evidence retains the first
failure; it is not an assertion retry.

The fresh adjacent test passes all 19 stages: exact RECT bytes/canaries,
signed translations/inverse, unchanged tab state and literal pixels across
backing, canonical GDI, compositor and native desktop surfaces. Only selected
initial/final screenshots are retained. The test's redundant compressed module
write is suppressed by the run wrapper; the canonical build is referenced by
SHA-256 and Git plus recorded working-tree diff. No Boat box was created;
box ID/state/expiry/create/stop receipt are all null.
