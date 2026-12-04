# GetWindowsDirectory allocated shared output, 2026-12-04

Run: `20261204-refill-1106-windowsdirectory-shared`.

This is emulator game resource-path compatibility. No game binaries, Wine,
Windows reference run, browser route or benchmark box were used.

Existing `test-get-system-directory-w.js` invokes injected WAT handlers, and
`test-system-directory-mapping.cjs` exercises synthetic VirtualAlloc mappings.
Neither supplies an allocated HEAP_SHARED output through compiled x86 CALLs.
The separate SystemDirectory and TempPath shared-output work was left alone.

`test/test-windows-directory-shared-output.js` loads the normal compiled module
and a deterministic PE, obtains a KERNEL32 reference with LoadLibraryA, resolves
GetWindowsDirectoryA/W using public GetProcAddress, verifies the named PE exports
and thunk IDs, then executes literal x86 PUSH/CALL/RET sequences. There are no
handler or host overrides. HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and
HeapValidate establish that the high output address is an actual allocation.

The independent configured path is literal `C:\WINDOWS`: ten characters plus
the NUL, encoded separately as ANSI bytes and UTF-16LE bytes. Each A/W variant
uses both a process-linear control and allocated shared output, with exact
capacity 11, larger capacity 32 and every short capacity 0 through 10: 52 queries.
Success returns 10, and short buffers return 11. Capacities count TCHARs.
The [Microsoft A contract](https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getwindowsdirectorya)
and [W contract](https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getwindowsdirectoryw)
describe success excluding the NUL and insufficient capacity reporting required
storage. Preserving short-buffer contents additionally pins current emulator
policy; those bytes are not asserted as a Windows reference observation.

Every query checks the entire 128-byte allocation, including prefix/suffix
guards, the inactive destination and an unrelated 80-byte shared allocation.
Every public call checks the full 4096-byte stack, exact CALL return address,
stdcall ESP, EBX/ESI/EDI/EBP and released guest spans. Cleanup validates and frees
both shared allocations, destroys the heap, releases the DLL reference through
the normal DLL unload service, frees guest allocations and stops harness audio.

The retained baseline passed all 52 queries / 74 public calls. Two earlier
fixture runs failed because the call driver did not service FreeLibrary's
expected yield 5; these closed process scopes are retained and are not credited
as passes. The corrected driver permits that yield only for DLL cleanup.
No WindowsDirectory defect was reproduced; its four exact helper/handler
functions match HEAD and production code remains read-only.

The first mandatory locked build failed on another worker's in-progress
GetScrollInfo call to undefined `$guest_read32`. Its owner corrected that code;
this worker did not edit it. A second build failed the A/W census while another
worker was repairing GetMenuStringA. That function also remains outside this
worker's ownership. Final build and regression receipts are retained
in the run directory with exact relevant Git diffs, owned new-file patches,
module hashes and `result.json` written last.

Final validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed. Both normal and compatibility modules passed 52 queries / 74 public
calls, including full cleanup. All 152 compiler-input hashes matched the
retained final module facts. The normal module SHA-256 is
`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`.
The regression and this note are independently ready; no production edit or
foreign uncommitted repair is included in their commit.
