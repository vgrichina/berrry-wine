# GetClassNameA/W into allocated HEAP_SHARED output

Run: `20261204-refill-1046-classname-shared`.

This investigates emulator window API compatibility inside the guest. The
authored fixture captures no real-user input and loads no game binary.

The current working tree passes 24 public GetClassNameA/W queries (57 public
x86 calls including setup and cleanup). There is an existing uncommitted
repair from the `20261201-getclassname-sparse-output` worker: scalar guest
stores in `copy_control_class_name`, an early A return for nonpositive
capacity, and `gs16` for the initial W terminator.
Restoring either corresponding HEAD function independently reproduces
`ESHAREDHEAP_LINEAR_ACCESS` on the first shared query with capacity 1, after
its linear control succeeds. This task made no production-source edits.
The new test depends on that foreign repair and stays uncommitted under the
shared-tree policy; its exact new-file patch is retained in the run.

Equivalent tests were searched first. `test-getclassname-sparse-output.cjs`
exercises isolated production closures, synthetic sparse pages, registration,
controls and host fallback; it passes 464 cases. The older
`test-getclassname-controls.js` and `test-getclassname-superclass.js` use
test-only exports and direct linear buffers. None exercises actual
HeapCreate(HEAP_SHARED)/HeapAlloc output via public DLL calls on an actual
created registered-class window.

The new `test/test-class-name-shared-output.js` loads an authored PE process,
resolves USER32 exports with public GetProcAddress, registers `SharedClass_47`
with RegisterClassA, and creates one top-level window with CreateWindowExA.
Its authored x86 window procedure tail-calls public DefWindowProcA. The window
title differs from its class name. Public HeapCreate(0x04000000) and HeapAlloc
produce two distinct shared allocations, with HeapSize and HeapValidate checks.
One allocation is the output and the other is an unchanged-allocation control.

The independent class-byte oracles are:

- A: `536861726564436c6173735f3437`.
- W: `53006800610072006500640043006c006100730073005f0034003700`.

Both spell fourteen characters. For A and W, capacities 0, 1, 5, 14, 15 and 48
expect counts 0, 0, 4, 13, 14 and 14, excluding NUL. Each runs in a linear
allocation and an actual shared allocation. Positive capacities require
exactly one terminating NUL character; zero capacity requires no write.
Every query checks the entire 128-byte allocation, including at least 16 guard
bytes before and after the declared capacity, untouched capacity slack, the
other output allocation, and the unrelated shared allocation. W counts and
capacities are WCHAR units. Each call checks exact stdcall stack removal,
full stack guards for non-callback APIs, preserved EBX/EBP/ESI/EDI and empty
span state. Callback calls check the upper stack guard. Cleanup verifies
DestroyWindow/IsWindow, renderer retirement, UnregisterClassA, both HeapFree
calls, HeapDestroy, FreeLibrary with unload servicing, guest frees and audio
shutdown. Cleanup also succeeds in both intentionally failing controls.

Validation:

- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: PASS.
- Current full module: 24 queries PASS; 57 calls; complete cleanup PASS.
  SHA-256 `e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`;
  all 152 compiler-input hashes matched the checkout when retained.
- Existing sparse-output regression: 464 PASS, 0 FAIL.
- In-memory A control restoring HEAD `copy_control_class_name`: expected
  shared linear-access failure, exit 1, cleanup PASS.
- In-memory W control restoring HEAD `handle_GetClassNameW`: expected
  shared linear-access failure, exit 1, cleanup PASS.
- Reduced control retaining only scalar A copy and W terminator: fails A
  shared capacity 0 because the old A fallback still evaluates `g2w` before
  calling the host. This failed scope closed with cleanup PASS.
- Complete minimal existing repair adds the A nonpositive-capacity return to
  that reduced control: all 24 queries and 57 calls PASS, cleanup PASS.
  `complete-existing-dependency.patch` records those three small source
  changes against HEAD, omitting unrelated host-fallback span changes.

The run retains the exact relevant Git diff, minimal existing dependency patch,
owned new-file patches, source-function comparisons, compiler facts, modules,
logs, compile-control recovery scripts and finite native-supervisor receipts.
The in-memory controls never modify checkout source. No source trees or game
media were copied. Tests take one available weighted emulator flock and release
it on exit; the build takes no emulator slot. Disk monitoring enforces 6 GiB
free on /home. No Boat box was created: box ID/state/expiry/create/stop receipt
are all null. No Wine reference, browser route, deployment or worker launch.
