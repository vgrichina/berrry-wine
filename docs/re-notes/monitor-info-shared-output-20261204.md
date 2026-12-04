# GetMonitorInfoA output into allocated HEAP_SHARED storage

Run: `20261204-refill-1036-monitorinfo-public-shared`.

This is emulator game display compatibility coverage. First inspected
`test/test-monitor-info-mapping.cjs` and `test/test-monitor-selection.js`:
the former covers public x86 thunks, literal bytes, ABI and VirtualAlloc page
mapping, but does not allocate HEAP_SHARED storage; the latter invokes test
exports that call handlers directly. Neither establishes this allocation contract.

`node test/test-monitor-info-shared-output.js` loads an authored PE into the
normal compiled module, executes x86 PUSH/CALL/RET instructions and resolves
USER32 exports through public Kernel32 entry points. It configures an 800×600
host display and selects the monitor through public MonitorFromPoint, including
an exclusive-right-edge control. HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize
and HeapValidate establish a live 72-byte shared allocation.

The independent expected MONITORINFO is ten literal DWORDs:
`[40, 0, 0, 800, 600, 0, 0, 800, 572, 1]`. It describes the configured monitor,
the supported desktop's 28-pixel taskbar reservation, and MONITORINFOF_PRIMARY.
Each query compares all 40 structure bytes, all 32 surrounding guard bytes,
and the complete other allocation. Separate linear and shared queries repeat
with different poison bytes. Every public call checks bounded return, exact
stdcall cleanup, all 4096 caller stack bytes, EBX/EBP/ESI/EDI preservation,
and zero outstanding/overflowed guest spans. Finally blocks free the shared
allocation, destroy its heap, release the USER32 reference, free all guest
allocations and stop any harness audio.

The retained baseline module `ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`
passes four queries and 27 public calls, including cleanup. Eight relevant
monitor, metric and guest DWORD helper functions match HEAD; production stays
read-only. There is no demonstrated GetMonitorInfoA defect. This fixture covers
MONITORINFO under one supported display configuration; extended structures,
other display modes, invalid arguments and page mappings retain their existing
tests.

Evidence lives in the ignored run directory: module, logs, finite-supervisor
receipts, relevant Git diffs, production function pins and owned-file patches.
An initial mandatory locked build stopped at the foreign, in-progress
GetFileAttributesExA/W export census; its failure is retained, and no gate was
bypassed or foreign file changed.

After the implementing owner repaired the export gate, the mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The focused test again
passes four queries / 27 calls against the resulting module
`fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`;
all 152 compiler input hashes matched the working tree at capture. Syntax and
test-tier checks also pass. All test/build scopes close without tracked process
leaks. A run-script selector typo caused one retained ENOENT invocation before
the final module existed; it did not instantiate an emulator, and the corrected
fresh final scope passes. No game, browser, reference Wine run or remote box was
used.
