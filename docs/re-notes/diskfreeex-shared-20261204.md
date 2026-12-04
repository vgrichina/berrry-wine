# GetDiskFreeSpaceEx allocated shared outputs — 2026-12-04

Run: `20261204-refill-1125-diskfreeex-shared`.

Wine Assembly Windows98 game API compatibility. The fixture executes authored
x86 public kernel32 IAT calls against the production compiled module. No real
user input, host filesystem capacity, media, Wine reference or game is involved.

Inspection found `test-file-information-boundaries.js` calling the internal ExA
handler with sparse-boundary outputs, and `test-disk-free-space-shared-output.js`
covering actual shared allocations for the older four-DWORD API. Neither covers
public compiled-x86 ExA/W calls with allocated HEAP_SHARED ULARGE_INTEGERs.

The new fixture explicitly configures only R: as a read-only virtual CD containing
seven 2048-byte logical blocks. Its independent byte-capacity contract is 14,336
total bytes, zero available bytes and zero free bytes. Expected eight-byte values
are literals, including zero high DWORDs; they are not derived from the control
API result or by querying GetDiskFreeSpace. This tiny configuration deliberately
does not establish arithmetic above 4 GiB, writable media, quotas, invalid paths,
optional NULL outputs, shared input paths or arbitrary pointer alignment.

`node test/test-diskfreeex-shared-output.js [module.wasm]` runs four queries:
A and W, each using three separate linear cells then three actual public
HeapCreate(HEAP_SHARED)/HeapAlloc cells. Every query checks all 40 bytes of all
six cells (16-byte guards around each eight-byte result), the unrelated 73-byte
shared allocation, both input strings, all 4096 stack bytes, exact stdcall ESP,
EBX/EBP/ESI/EDI, and released spans. HeapSize/HeapValidate confirm allocation
authority. Cleanup attempts every shared free, heap destruction, guest free and
VFS/audio close even if a check fails. The fixture acquires no DLL reference:
kernel32 IAT bindings belong to its authored PE process, whose instance dies on
exit. No FreeLibrary is owed for those imports.

Initial focused execution passed four queries and 26 public calls, including
cleanup, against module SHA-256
`830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`.
The relevant ExA/W handlers and disk geometry/path helpers match HEAD despite
unrelated foreign changes in their source file. Production stayed read-only.
Evidence retains the exact relevant Git diff, owned file patches, tested module,
compiler facts and finite supervisor receipts. Final build and publication status
are recorded in the run's `result.json`.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The new ExA/W
fixture and unchanged older DWORD fixture both passed against the final module
`8b8e939a50ca10445c21c9611f4b252f5bc0c930e1e48b3b345d68d332e3d937`.
At post-build inspection 151/152 compiler inputs matched current files; foreign
`09a4-handlers-gdi.wat` had changed. The relevant base handlers, register access
and shared-heap entry points matched HEAD, so no foreign repair is required by
this test. The complete checkout still contains unrelated uncommitted work;
these focused results do not qualify that work or establish gameplay behavior.
