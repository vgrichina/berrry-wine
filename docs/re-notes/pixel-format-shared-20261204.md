# DescribePixelFormat allocated shared output, 2026-12-04

Run: `20261204-refill-1125-pixel-format-shared`.

This is Windows 98 guest game rendering/API compatibility work. Production
was read-only throughout; no input capture, game binary or reference Wine run.

Inspection found `test-describe-pixel-format-mapping.cjs` (direct, adjacent and
nonadjacent sparse mappings, sizes, DCs, WGL/rendering) and
`test-wat-gdi-public-state-format.js` (direct handler pixel-format coverage).
Neither calls HeapCreate/HeapAlloc to supply a live HEAP_SHARED descriptor.

The new `test/test-pixel-format-shared-output.js` supplies that missing narrow
case: one public CreateCompatibleDC, format 1, nBytes 40. An authored PE runs
compiled x86 PUSH/CALL/RET sequences through public DLL exports. HeapCreate
uses HEAP_SHARED (0x04000000); HeapAlloc, HeapSize and HeapValidate establish
actual allocation authority. A NULL count query and one linear/shared pair
check all 112 allocation bytes, the full inactive output, an unrelated 73-byte
allocation, all 4096 stack bytes, exact stdcall ESP/EIP, EBX/EBP/ESI/EDI and
released spans. Cleanup deletes the DC, verifies a second DeleteDC fails,
frees both shared allocations, destroys the heap, unloads GDI32 and frees all
guest allocations, even when an assertion fails.

[DescribePixelFormat](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-describepixelformat)
defines the one-based index, maximum-index return, NULL query and byte bound.
[PIXELFORMATDESCRIPTOR](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-pixelformatdescriptor)
defines the independent size/version, RGBA type, flag and layer meanings.
The fixture checks those separately from complete byte equality. Exact depths,
shifts and accumulator sizes are the existing project's advertised format,
already literal in the older mapping test; Microsoft does not prescribe them
for this device. In particular cColorBits=32 is inherited policy: Microsoft
defines that field excluding alpha. This task does **not** independently
qualify that advertised value or actual rendering precision against Windows.
No partial-size, invalid-pointer, WGL alias or format matrix was added.

The corrected fixture passed 3 queries and 33 public calls on module SHA-256
`830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`.
The initial fixture failed after successful output comparisons because its
GetObjectType-after-DeleteDC check observed 3. Source inspection established
that API classifies the DC handle range without checking liveness; the fresh
corrected test verifies retirement through DeleteDC itself. The first slot
wrapper mistakenly repeated that failed fixture three times; all three ended
within the finite supervisor. The corrected wrapper distinguishes contention
from test failure and preserves the first runtime result. Initial failure logs
are retained; no initial full PASS is claimed.

The current DescribePixelFormat handler already contains foreign uncommitted
guest-span gather/writeback, whereas HEAD uses g2w. This fixture depends on
that foreign WIP. It therefore remains **uncommitted**, with its exact new-file
patch in the run folder. No production repair was authored or claimed and no
foreign file was staged. Only this independent investigation note is eligible
for publication. The mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed (wall-time budget warning only); the original mapping fixture passed
6075 queries, 6162 calls and two rendered controls. Compiler facts for the
tested module match 151/152 current source inputs; the GDI handler file changed
after the test through another worker's GetFontData edit. The initial source
diff and commit preserve tested-source recovery. Build and test receipts are
recorded in result.json.

Evidence is in `scratch/runs/20261204-refill-1125-pixel-format-shared/`:
supervision receipts/logs, tested module and compiler facts, relevant binary
Git diff, and owned new-file patches. These are non-corpus fixture results,
not evidence of visible game progress or native Windows conformance. No Boat
box was created (box ID/state/expiry/create/stop receipt are all null).
