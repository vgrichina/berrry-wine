# WriteFile shared count, 2026-12-04

No defect reproduced. Production remained read-only; no handler ownership was
claimed. This is Win98 emulator game/save-file API compatibility work.

Existing coverage inspected before authoring: `test-readfile-shared-count-output.js`
tests allocated shared ReadFile counts; `test-win32-file-seek-write-gap.js` tests
linear WriteFile counts; `test-generated-sparse-save.js` covers sparse saves;
`test-vfs-write-trace.js` tests the host bridge's linear four-byte count. None
provides this allocated HEAP_SHARED WriteFile count case.

`test/test-writefile-shared-count-output.js` loads an authored MiniPe and executes
compiled x86 calls through the loader-patched public KERNEL32 IAT. One unique
virtual file is created, written, closed and deleted for each output transport.
The source is the four literal bytes `93 00 e7 4a`. Actual public HeapCreate
(`HEAP_SHARED`) and HeapAlloc allocate 64 bytes; HeapSize and HeapValidate verify
the allocation. The linear control uses the same layout. WriteFile must return
TRUE and write exactly `04 00 00 00` at offset 16. Independent SetFilePointer,
GetFileSize and ReadFile assertions use literal 4 and literal payload bytes,
never the observed WriteFile count as an oracle.

Guards cover complete active/inactive allocations, a 73-byte decoy, source and
filename, the read buffer and independent read count, the full code allocation,
and all stack bytes outside the exact call frame. Every public call checks
stdcall cleanup, EBX/EBP/ESI/EDI preservation, bounded synchronous return and
zero span cursor. Nested cleanup closes/deletes the file, frees the shared
allocation, destroys its heap, stops host audio if present and frees guest code
and stack. No dynamic DLL is acquired. No game, browser, clock or audio route
is started.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed
(wall-time budget warning only). The new test passed 26 public calls on both
canonical and compatibility modules. Original shared ReadFile count, public
seek/write gap, host write tracing, and VFS tests passed (46 VFS cases).

Evidence: `scratch/runs/20261204-refill-1212-writefile-shared-count/` retains the
exact tested modules, compiler facts, relevant source diffs, own new-file
patches, logs, supervisor receipts and final `result.json`. Canonical SHA-256:
`131cb59975ead16540c2cecbf17adbbe9fbcf82057750c89d1cd823783ca2914`.
All 152 compiler inputs matched the retained facts when captured. The relevant
WriteFile handler, filesystem write bridge and authority DWORD writer were
identical to HEAD. This was a shared dirty-tree build; unrelated foreign WIP
remained present, and no claim of a clean-HEAD whole-runtime run is made.
The exact module and source differences are retained rather than inferred
from the later published commit. No Windows/Wine reference or benchmark box
was used; box ID, state, expiry and stop receipt are null.
