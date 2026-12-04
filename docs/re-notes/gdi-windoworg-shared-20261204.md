# GetWindowOrgEx allocated shared output — 2026-12-04

Run: `20261204-refill-1055-gdi-windoworg-shared`.

No production defect reproduced. Added the missing public compiled-x86
allocated `HEAP_SHARED` regression in `test/test-gdi-windoworg-shared.js`.
This concerns emulated Windows rendering compatibility for original games.

The initial search found seven tests containing `GetWindowOrgEx` and no
equivalent allocated shared public API coverage. In particular,
`test-gdi-origin-validation.cjs` exercises direct dispatch and synthetic sparse
pages, including signed origins and invalid handles; it does not allocate a
shared heap or execute the caller through x86 instructions.

The new fixture loads a minimal PE, resolves GDI exports using public loader
APIs, and executes PUSH/CALL/RET x86 callers. It creates a heap with
`HeapCreate(HEAP_SHARED,4096,0)` and obtains its output and unrelated allocation
using `HeapAlloc`. `HeapSize`, `HeapValidate` and the shared address range check
establish that these are actual shared allocations.

`SetWindowOrgEx` authors `POINT(-12345,67890)` with independent viewport origin
`(37,-91)`. Both linear and allocated shared destinations must equal literal
eight-byte `c7cfffff32090100`. After `OffsetWindowOrgEx(-222,333)`, both must
equal literal `e9ceffff7f0a0100`, representing `(-12567,68223)`.
Each query compares the complete 40-byte destination, including 32 guard bytes,
the inactive destination, and all 73 bytes of an unrelated shared allocation.
Every public call checks stdcall ESP/arguments, EBX/ESI/EDI/EBP, the full stack
allocation outside the caller's argument/return-address area, and zero guest
span cursor. A finally block closes the DC, frees both shared allocations,
destroys the heap, unloads GDI, and frees every owned guest allocation.

Validation passed:

- New regression on initial module `e80c2ca5` and final module `b756ec34`:
  four queries, 36 public calls including cleanup, zero remaining guest spans.
- Existing origin validation: 228 queries, 264 calls, zero failures.
- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`, including test
  membership gates. The build issued only a wall-time budget warning.
- All 152 final compiler input hashes match the captured compiler facts;
  16 relevant handler/helper bodies match HEAD. Production files stayed
  read-only and foreign work was preserved.

Evidence is under `scratch/runs/20261204-refill-1055-gdi-windoworg-shared/`:
module files, compiler facts, relevant Git binary diff, owned file patches,
function pins, logs and finite supervisor receipts. The initial function-pin
script used the wrong file for HeapSize and was corrected before producing
pins. A redundant baseline logging attempt refused an existing receipt before
launching; the initial successful baseline scope and final successful log are
retained. Neither was an emulator failure.

All emulator fixtures used one free weighted slot. No game/browser route,
Windows/Wine reference, worker, deployment or remote box was used. Box ID,
state, expiry and stop receipt are null.
