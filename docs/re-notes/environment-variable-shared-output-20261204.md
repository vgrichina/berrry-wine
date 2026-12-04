# GetEnvironmentVariable A/W shared output — 2026-12-04

Run: `20261204-refill-1046-environment-shared`.

This is emulated game configuration compatibility using one authored variable;
the fixture never reads the host environment. Existing
`test-get-environment-variable-w.js` exercises direct handlers with linear
buffers, including hidden drive variables. `test-expand-environment-strings.js`
covers ANSI expansion, sizing and aliasing. Neither provides equivalent public
GetEnvironmentVariable A/W output into an allocated shared heap.

`test/test-environment-variable-shared-output.js` loads the deterministic
Kernel32 PE fixture and resolves public APIs with GetProcAddress. Compiled x86
CALL instructions invoke the production exports without handler overrides.
HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate establish actual
shared allocations; a guest_alloc buffer supplies the linear control.

The single authored value is `Mode=fast_7;Music=on;Data=cfg%X%!` (33 characters).
For A and W, each memory class tests capacities 34 (exact), 42 (larger) and 33
(short). Exact/larger calls return 33, excluding NUL, and match literal ANSI or
UTF-16LE bytes including NUL. Short calls return 34, including NUL, and leave the
buffer untouched (an emulator regression invariant). NULL/zero size queries
also return 34. Capacities and returns are characters, including for W.

Every output check compares the entire 160-byte allocation: 32 leading guard
bytes, literal output and all trailing bytes. A separate shared allocation must
remain unchanged. Every public call checks the complete stack image, argument
cleanup, exact CALL return address, EBX/ESI/EDI/EBP and empty span state. Cleanup
restores the original variable (or removes it when absent), verifies restoration,
frees both shared blocks, destroys the shared heap and frees all guest fixture
allocations. GetModuleHandleA borrows the Kernel32 handle without acquiring a
library reference. Nested finally blocks also perform resource cleanup on
assertion failure.

Result: no shared-output defect reproduced; no production edits. The existing
env_get copy path uses store_char, which dispatches through gs8/gs16 and already
supports shared memory. The relevant environment helpers and public handlers
match HEAD despite unrelated shared-tree changes. The first run failed an
incorrect fixture oracle-length assertion before any output case; that log is
retained, and the corrected fixture passed all twelve cases (40 public calls).

Validation: new regression, existing GetEnvironmentVariableW and expansion
controls, test-tier membership and mandatory locked build. Exact module hashes,
logs, supervised process receipts, relevant Git diff and owned-file patches are
retained under the run directory; result.json records final publication and
cleanup status. No game/browser route, Windows/Wine reference or Boat box.
