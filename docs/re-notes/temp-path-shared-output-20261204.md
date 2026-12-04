# GetTempPathA/W shared output — 2026-12-04

Run: `20261204-refill-1046-temppath-shared`.

This is Windows API compatibility for games creating temporary resources inside
the emulator. No game binaries, host temporary files, Wine reference runs, or
external services are involved.

Coverage search found no GetTempPathA/W test. The existing current-directory
and full-path shared-output fixtures exercise different imports and do not
cover this defect.

`test/test-temp-path-shared-output.js` loads an authored PE and executes actual
x86 PUSH/CALL/RET sequences through public Kernel32 GetModuleHandleA and
GetProcAddress. HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize, and HeapValidate
establish real shared allocations; a guest_alloc buffer supplies the linear
control. The isolated VFS instance's getTempPath provider returns the authored
literal `C:\TaskTemp\Odd_47\`; the provider descriptor is restored afterward.
Guest APIs and host imports are not mocked.

Both A and W must return 19 TCHARs for a capacity of 20, with respectively
20 Latin-1 bytes and 40 UTF-16LE bytes including NUL. The literal expected
bytes are independent of the provider result. This checks the documented
[GetTempPath success count](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-gettemppatha).
Each query compares all 160 allocation bytes, including 32 prefix guard bytes
and the complete suffix, and an unrelated shared allocation. Every public
call checks the whole guarded stack, exact CALL return address, stdcall ESP,
EBX/ESI/EDI/EBP, and zero span cursor/overflow. Finally blocks free both shared
allocations, destroy the heap, free all guest allocations, and restore VFS state.
This task covers successful sufficient-buffer output; environment-variable
selection and insufficient-buffer semantics are outside this regression.

Before repair, the linear A/W assertions passed; the first shared A call threw
`ESHAREDHEAP_LINEAR_ACCESS` in writeStrA's notifyGuestWrite path. The finite
supervisor recorded exit 1 and no leaked tracked processes. This failed scope
was closed. The original fixture already had finally cleanup, though it did
not print a cleanup receipt before propagating the exception.

The repair changes only `lib/filesystem.js`'s `fs_get_temp_path`: when the guest
byte writer exists, it writes encoded A bytes or UTF-16LE W bytes and the NUL
through guest_write8. This handles shared memory without requesting a linear
view or its invalidation path. The existing fallback remains for lightweight
contexts without the authority. Neither WAT handler changes.

The repaired fixture passes all four queries and 23 public x86 calls, with
guards, counts, ABI and full cleanup. Existing filesystem output-boundary and
ANSI/OEM codepage controls pass. Mandatory locked build and final-module
validation are recorded in the run evidence.

The implementation and dependent new test remain uncommitted because
lib/filesystem.js contains substantial foreign changes. The run retains an
isolated `implementation.patch` whose reverse application check passes, the
exact relevant Git diff, and new-file patches. Only this independent note is
published; no foreign filesystem changes are staged or committed.
