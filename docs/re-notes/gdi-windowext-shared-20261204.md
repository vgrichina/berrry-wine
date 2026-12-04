# GetWindowExtEx allocated shared SIZE output

Run: `20261204-refill-1036-gdi-windowext-shared`.

This is emulator game rendering compatibility coverage. Equivalent-coverage
search found `test-gdi-extent-validation.cjs`, `test-gdi-fixed-extents.cjs`,
`test-gdi-fixed-scale.cjs`, and drawing tests that mention GetWindowExtEx.
Those do not exercise an allocated HEAP_SHARED SIZE through compiled x86.

`test/test-gdi-windowext-shared.js` loads the public GDI DLL and resolves APIs
with GetProcAddress. Authored x86 PUSH/CALL/RET sequences execute each call
through the emulator. A live compatible DC uses MM_ANISOTROPIC, window extents
(-12345, 67890), and independent viewport extents (37, -91). No private DC state
is written. GetWindowExtEx writes the literal little-endian SIZE
`c7cfffff32090100` to both a linear allocation and an interior output in a
40-byte allocation from HeapCreate(HEAP_SHARED). Both must return TRUE and
match the literal independently; agreement alone is insufficient.

The test checks all 32 surrounding guard bytes, the other allocation, stack
guards, argument bytes, stdcall ESP, EBX/ESI/EDI/EBP, bounded return, and zero
outstanding guest spans after every public call. Finally it deletes the DC,
frees the shared allocation, destroys its heap, unloads GDI, and releases all
guest allocations. The passing baseline executed 30 public compiled-x86 calls,
including two output queries, with full cleanup.

Baseline module SHA-256:
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`.
No GetWindowExtEx defect was found. Production sources remain read-only,
including the parallel worker's viewport extent handlers. Relevant GDI
handler hashes match HEAD; the run preserves exact relevant working-tree
diffs, compiler facts, module bytes, logs, and finite supervisor receipts.

An initial extra GetObjectType assertion stopped before the extent query:
the emulator reported OBJ_DC (3) for CreateCompatibleDC instead of OBJ_MEMDC
(10). Its cleanup passed. This unrelated discrepancy remains unresolved;
the focused test removes that assertion and uses the public DC directly.
The failed scope was closed before a fresh passing scope was launched.

The first mandatory locked build stopped at kernel32-gen because concurrently
added GetFileAttributesExA/W lacked generated exports. This failure is retained
in the run; no foreign files or gates were changed by this task.

After that owner repaired their gates, the mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` retry passed. The same focused
test then passed against the exact module retained under the build lock,
again with 30 public calls and complete cleanup. Test-tier membership,
JavaScript syntax, whitespace, and the tracked-test scratch dependency check
also passed. The run's `final-focused.log` records the tested module hash;
`watx-facts.json` records its actual compiler inputs. No production fix is
needed for this extent output.
