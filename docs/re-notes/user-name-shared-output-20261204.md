# GetUserNameA/W allocated shared outputs (2026-12-04)

This is emulator compatibility for games reading their emulated Windows account.
The configured identity is the emulator's fixed authored name `user`; the fixture
does not read the host account or collect real user input or account data.

`test/test-user-name-mapping.cjs` was inspected first. It covers direct and sparse
VirtualAlloc pages, aliasing, overlap, page phases and remapping, but does not
allocate a HEAP_SHARED name buffer and a separate HEAP_SHARED size DWORD.
`test/test-get-computer-name-w.js` covers identity contracts via internal handler
exports. Neither duplicates this public allocated-shared regression.

The new `test/test-user-name-shared-output.js` loads an authored PE process, loads
ADVAPI32 with public LoadLibraryA, resolves GetUserNameA/W with GetProcAddress,
and executes actual x86 PUSH/CALL/RET instructions through the public thunks.
No replacement handler or host API override supplies the result.

The fixture creates a HEAP_SHARED heap with HeapCreate(0x04000000), allocates a
guarded name block and a separate guarded size block with HeapAlloc, and verifies
both allocations with HeapSize and HeapValidate. Linear allocations supply the
controls. All four name/size combinations are tested independently for both A/W.
Two additional unrelated allocations, one linear and one shared, remain untouched.

The literal expected ANSI bytes are `75 73 65 72 00`; the UTF-16LE bytes are
`75 00 73 00 65 00 72 00 00 00`. Capacity and returned size count TCHARs, including
NUL: five bytes for A, five WCHARs (ten bytes) for W. Capacities 0 and 4 fail with
ERROR_INSUFFICIENT_BUFFER (122), leave the name unchanged, and report size 5.
Capacities 5 and 12 succeed and report size 5. Null name and null size controls
check failure writes and ERROR_INVALID_PARAMETER (87) for a missing size pointer.
Zero LastError on success records existing emulator behavior; Windows does not
document a meaningful LastError value following success.

Every query checks every byte of all six allocations, including 16-byte guards
on both sides of the actual name and size payloads. Every public call checks
complete stack guards, exact stdcall cleanup, EBX/EBP/ESI/EDI preservation, bounded
return, and released guest spans. Cleanup frees shared allocations, destroys the
heap, releases the DLL reference, frees all guest allocations and stops host audio.

Evidence and exact source/build provenance are retained under
`scratch/runs/20261204-refill-1046-username-shared/`. Reproduce with
`node test/test-user-name-shared-output.js [path-to-built-wasm]` under an emulator
slot and finite supervisor. This is a focused API regression, not a game route
or a Windows reference run.

Result: no shared-output defect found; production source was not edited.
All 56 queries (198 public calls including setup, controls and cleanup) passed
against module SHA-256
`e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`.
The original `test/test-get-computer-name-w.js` identity controls, test-tier check
and mandatory full build under `/tmp/wine-build.lock` also passed. All 152 saved
compiler inputs matched at validation. Fourteen relevant function/import pins
and the shared-heap authority/harness/PE fixture match committed main, so these
two new files are independent of unrelated worktree edits. Three finite native
supervision scopes exited zero with no tracked process leaks; no bench box was
created. The mapped-page test was inspected for overlap and was not rerun.
