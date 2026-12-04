# GetProcessAffinityMask allocated shared output cells

Run: `20261204-refill-1125-affinity-mask-shared`.

This is Windows 98 game rendering/API compatibility work on the emulator.
The fixture does not collect input or change process/thread affinity.
Production files stayed read-only; foreign work in the shared checkout was preserved.

Inspection found `test/test-thread-affinity.js`, which directly calls internal
handlers through extra WAT and manually maps sparse pages. No equivalent public
compiled-x86 test using actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` output
allocations existed, so the requested bounded fixture was added as
`test/test-affinity-mask-shared-output.js`.

The explicit machine contract is one emulated logical processor, CPU 0, with
the current process eligible to run on CPU 0. Both expected DWORD masks are
independently specified as literal `1`; neither is inferred from the other
output or the linear control. Public `GetSystemInfo` checks establish the
configured count and active mask before and after the two affinity queries.
This is the project's fixed emulator contract, not the physical host CPU count
or a Windows 98 reference measurement. The
[Microsoft API contract](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-getprocessaffinitymask)
defines process/system bit masks and requires the process mask to be a subset
of the system mask. The modern documentation's supported-OS list does not
establish historical Windows 98 availability.

The authored PE resolves the public kernel32 export and runs x86 PUSH/CALL/RET
instructions through the production compiler/dispatcher. Two queries use the
current-process pseudo-handle: separate process/system DWORD cells in linear
allocations, then separate cells in actual allocated shared-heap blocks.
Every 48-byte allocation is compared completely, including all bytes outside
its four-byte output. Both inactive allocations and an unrelated 73-byte shared
allocation must remain unchanged. The full 4096-byte call stack, exact stdcall
argument cleanup, EBX/EBP/ESI/EDI preservation, zero span cursor and zero span
overflow are checked after every public call, including cleanup calls.

Cleanup frees all three shared allocations, destroys the shared heap, releases
the acquired kernel32 DLL reference, restores the caller's last error through
public APIs, frees all guest helper allocations, and stops harness audio.
No affinity setter is called; process identity and machine topology remain
unchanged. Current-process pseudo-handles need no CloseHandle.

Validation and exact module identities are retained in the ignored run folder.
The initial focused run passed both queries and all guards in 40 public x86
calls, including cleanup. No target defect was reproduced. The affinity,
system-info, heap and DLL handler functions and the shared-heap authority path
matched HEAD even though other portions of those files contained foreign WIP.
The mandatory locked build passed (wall-time budget warning only). The final
fixture also passed both queries and all 40 calls against module SHA-256
`ce878dd0e692855a29dc94c06741457324d3709169fa6802e8d550551b7aea42`.
All 152 compiler-input hashes matched the working tree at capture. Twenty-five
relevant handler/memory/process/authority function comparisons matched baseline
HEAD; the shared-heap implementation, thread manager, harness and PE generator
also matched HEAD as complete files. This is a tested mixed-tree build, with
unrelated WIP recorded in the evidence rather than included in this change.

Scope limits: one CPU contract, one process, two valid calls, DWORD outputs,
one linear/shared pair. This does not claim invalid-handle, NULL/aliasing,
multi-CPU, cross-process, Windows-reference, browser/gameplay or performance
coverage. No Boat box was created; box ID/state/expiry/create/stop receipt are
all null. Run the fixture with `node test/test-affinity-mask-shared-output.js`
after a required `flock /tmp/wine-build.lock bash tools/build.sh`, under a free
emulator slot and finite supervision as required by the repository workflow.
