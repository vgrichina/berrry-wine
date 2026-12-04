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
recorded. All five native scopes exit with `leaked:false`.

The shared source file already contains foreign uncommitted changes. The
repair and its dependent new test remain uncommitted in the shared main
checkout; the run preserves a minimal reverse-checkable `repair.patch`, the
exact relevant Git diff, and an owned new-file test patch. This independent
note may be committed without publishing foreign work or claiming that the
repair was committed.

All native scopes use finite supervision and a 6 GiB free-disk guard. Short
fixtures acquire a free emulator slot; the build waits without a slot.
No Boat box is needed: box ID/state/expiry/create/stop receipt are null.
