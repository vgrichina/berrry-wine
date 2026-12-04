# GetFileAttributesExA/W allocated-shared output investigation

Run: `20261204-refill-1025-fileattributesex-shared` (2026-12-04).
Purpose: emulator guest filesystem compatibility for game save/resource metadata.
Production files were read only; no Wine or Windows reference was used.

No equivalent allocated `HEAP_SHARED` coverage was found by searching JS/CJS
 tests for `GetFileAttributesEx` and related file-attribute coverage. The nearby
`test/test-file-information-shared-output.js` exercises a different API,
`GetFileInformationByHandle`. Neither requested Ex name is present in
`src/api_table.json` or production handler sources.

Two separate finite public compiled-x86 fixture executions against retained
module SHA-256 `d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`
confirmed `UNIMPLEMENTED API: GetFileAttributesExA` and, with the explicit `W`
variant, `UNIMPLEMENTED API: GetFileAttributesExW`. Both exited 1. This is a
missing-API defect, not evidence of an allocated-shared output translation
failure: even the first linear query traps.

The fixture first creates exactly one guest VFS file through public
`CreateFileA`/`WriteFile` with 13 authored bytes, verifies the write count, sets
position 5, and creates/allocates/validates a 68-byte `HEAP_SHARED` allocation.
Its desired contract covers four A/W × linear/shared queries with complete
36-byte `WIN32_FILE_ATTRIBUTE_DATA`, literal attributes `0x80`, size high 0
and low 13, agreement of all 24 opaque FILETIME bytes and all output bytes,
16-byte prefix/suffix guards, preservation of the independent allocation and
input, BOOL 1, stdcall ESP, nonvolatile registers, zero span cursor and
unchanged file position. These query assertions remain unexecuted beyond the
trap and must not be reported as passing.

Both failed executions passed their finally cleanup: public `CloseHandle`,
`DeleteFileA`, `HeapFree`, `HeapDestroy`, VFS handle closure, and freeing the
fixture's guest code/stack allocations. Native supervisor receipts report no
tracked leaks; weighted emulator flocks were released on exit. No boxes,
browsers, games or workers were launched.

The intentionally failing new test remains uncommitted at
`test/test-file-attributes-ex-shared-output.js`; its complete new-file patch is
retained in the run directory as `owned-test.patch`. No broken code was
committed. Only this independent finding note is published. An implementation
would need API-table/generated dispatch changes and filesystem integration;
those paths already contain foreign work, so this bounded task leaves them
untouched. No production claim was taken.

Reproduce after restoring the test patch from the retained run:
`node test/test-file-attributes-ex-shared-output.js MODULE [A|W]`, under a free
weighted emulator flock and finite `tools/native-supervise.cjs` scope. With no
variant it requests A then W, linear then shared. The fixture uses MiniPe and
builds its unique PE in memory; no game binaries or mounted host files are
needed. Logs, exact relevant Git diff, source HEAD and scope receipts are in
`scratch/runs/20261204-refill-1025-fileattributesex-shared/`. Module provenance
is retained as a tested binary and hash; current HEAD is not asserted to be
the source identity of that pre-existing module. No code commit was made, so
the mandatory pre-code-commit build condition was not invoked.
