# GetCaretPos into an allocated shared POINT

Run: `20261204-refill-1105-caretpos-shared`.

This investigates emulated Windows UI/input for guest games, never real-user
capture. No Windows/Wine reference or game binary is required.

`test/test-caret-position-mapping.cjs` was inspected first. It covers direct and
synthetic sparse mappings, all seven POINT page splits, signed extremes and
caret visibility, but does not allocate a HEAP_SHARED destination or exercise
that destination through compiled x86 on an authored ordinary window. Searches
of the other caret tests found no equivalent allocated shared-heap coverage.

`test/test-caret-pos-shared-output.js` loads an authored PE into the production
module and executes x86 PUSH/CALL/RET sequences against public DLL exports.
It registers an ordinary class with an authored x86 wndproc forwarding to public
DefWindowProcA, creates a window at `(31,47)`, and calls CreateCaret and
SetCaretPos. Its independent literal client-coordinate oracle is
`(-12345,67890)`, bytes `c7cfffff32090100` (two signed little-endian LONGs).
The nonzero window position also distinguishes client coordinates from an
accidental screen-coordinate conversion.

The fixture creates a real HEAP_SHARED heap with HeapCreate and allocates
40 bytes with HeapAlloc. HeapSize and HeapValidate verify the allocation;
GetCaretPos receives its interior POINT at offset 16. Two repetitions each
compare this output and a linear control against the literal oracle. Every
byte of each allocation is checked, including all 32 outer guard bytes; the
inactive output and a separate 73-byte shared allocation must remain unchanged.
Each public call checks stdcall ESP, EBX/EBP/ESI/EDI and released guest spans.
GetCaretPos and non-callback calls check the complete 4096-byte stack; window
callback calls check its upper half because callbacks legitimately consume
lower stack space. Cleanup destroys the caret before the window, unregisters
the class, frees both shared allocations, destroys the heap, unloads user32,
frees guest allocations and stops host audio.

The initial retained production module passed four queries and 44 public calls,
including complete cleanup. No defect was reproduced, so all production code
remained read-only. GetCaretPos already writes through gs32, whose shared-heap
branch writes through authority storage rather than demanding a linear address.
The four caret handlers, gs32, shared_heap_address, six heap handlers and
lib/shared-heap.js matched HEAD when inspected.

The first existing-regression run and mandatory locked build failed during
another worker's active GetScrollInfo edit (unknown WAT function guest_read32).
Those finite process scopes closed without tracked leaks. The failure was
reported to that handler's owner without editing their files.
After that owner corrected the function names, the existing regression passed
200 public calls, 647 control checks, 504 split checks and 112 visibility checks
with no failures. A second locked build then failed the A/W consistency census
on another worker's active GetMenuString repair; that owner restored its shared
core/delegation contract. Both failed builds remain in the evidence.

Evidence, module hashes, exact relevant Git diffs, new-file patches, logs and
finite supervisor receipts are retained under
`scratch/runs/20261204-refill-1105-caretpos-shared/`.

Final verification passed:

- `flock /tmp/wine-build.lock bash tools/build.sh`, including all build gates.
- `node test/test-caret-pos-shared-output.js` against the retained final module:
  four queries, 44 public calls, all guards/ABI checks and full cleanup.
- `node test/test-caret-position-mapping.cjs`: 200 calls, 112 visibility checks,
  all sparse mapping and signed-coordinate assertions.
- JavaScript syntax and test-tier membership checks.

Final module SHA-256:
`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`.
All 152 compiler input hashes matched the working tree at capture time. The
baseline module is retained by its own hash; its exact compiler manifest was
not captured before other workers rebuilt, so it is not assigned the final
manifest retroactively. Tests consume the build by default and accept an
explicit module path for retained-module reproduction; tracked tests do not
read the evidence directory.

Only this regression and note are committed. Existing shared-tree edits are
preserved. Each fixture used a free emulator flock (the older multi-instance
regression reserved two weighted slots), finite native supervision and a 6 GiB
free-disk guard. Builds held no emulator slot. No benchmark box was created;
box ID/state/expiry/create/stop receipt are all null. Process and publication
receipts, final ownership release and the final result are retained in the run.
