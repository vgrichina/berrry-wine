# GetSystemTime allocated shared output, 2026-12-04

This bounded Windows guest compatibility check found no defect. Production and
clock policy were read only. Run: `20261204-refill-1025-systemtime-shared`.

Coverage search found `test-system-time-boundaries.js` (direct handler calls
and sparse page crossings), `test-file-times.js`, `test-system-filetime.js`,
and `test-set-local-time-native.js` (public APIs and calendar setting), but no
public compiled-x86 GetSystemTime query into an allocated HEAP_SHARED record.
`test-review-shared-families.js` checks structural function sharing, not shared
heap output.

`node test/test-system-time-shared-output.js [module.wasm]` loads the authored
Kernel32 PE fixture into the shipped module, resolves GetSystemTime through
GetModuleHandleA/GetProcAddress, and executes PUSH/CALL/RET x86 instructions.
HeapCreate(HEAP_SHARED) and HeapAlloc allocate the shared destination; ordinary
guest allocation supplies the linear comparison. Each 48-byte allocation has
a 16-byte SYSTEMTIME between two 16-byte guards. Every output byte, every guard,
and the entire other allocation are checked after each query.

The existing hostCtx.wallNowMs configuration supplies UTC instants
1999-06-01T12:34:56.789Z and 2000-02-29T23:58:47.321Z. Expected SYSTEMTIME fields
are independent WORD literals, including Tuesday (2), leap day and milliseconds.
The real host wall_clock implementation is used; elapsed guest time is separately
configured. There are eight queries (two repeats per storage class and instant),
one calendar sample per query, and 22 public x86 calls including setup/cleanup.
GetSystemTime has a VOID return: the test deliberately ignores EAX and makes no
BOOL/HRESULT assertion. It verifies exact stdcall cleanup, complete caller-stack
guards, preserved EBX/EBP/ESI/EDI, and no outstanding guest spans after every call.
HeapFree, HeapDestroy, all fixture allocations, and host audio cleanup run in
finally blocks.

The retained baseline module SHA-256 is
`d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`.
It passed all checks with normal exit and a supervisor receipt reporting no
tracked leak. Relevant production functions and host calendar implementations
were checked against committed HEAD; unrelated working-tree edits were preserved.
The final focused rerun also passed on module SHA-256
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`;
all 152 compiler inputs matched the current source at verification. The first
mandatory locked build failed a foreign host-file callback census change; a
retry reached compilation and failed the foreign silent-stub inventory change.
Those failures are retained honestly. After their owners repaired both gates,
the final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed; its
emitted module is byte-identical to the final focused PASS module. The run
retains compiler facts, relevant Git diff, owned-file patches and module
recovery inputs. Finite supervision and one free emulator
slot bound each fixture; no slot is held while waiting for the build lock.
No game/browser route, Wine reference, worker, remote box or deployment was used.
