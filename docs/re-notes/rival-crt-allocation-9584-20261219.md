# Rival Ball installer CRT allocation — 2026-12-19

Evidence: `scratch/runs/rival-crt-allocation-9584-20261219/`.
Previous original route: [Start Menu continuation 9560](rival-ball-startmenu-9560-20261219.md).
Publisher, 41-member manifest, README/licence and recovery recipe:
[Rival Ball 8800](rival-ball-demo-8800-20261219.md). The original installer is
reused in place, without downloads, module copies, guest patches or Wine.
All guest/API inspection serves Windows 98 emulator compatibility only.

## Exact import and implementation

The prior original run stopped during initialization of module `0xa86000`,
entry `0xa8d670`, on `_malloc_crt(128)`. Reading only PE headers and import
names of the retained publisher's `Games.dll` through 7-Zip stdout identifies
entry RVA `0x7670` and imports **MSVCR80.dll!_malloc_crt** and **free**.
The 61,440-byte member SHA-256 is
`32aa1f1d4f5d279950a27b45384f83027611dba24cddeafc148c7e45b6ea3954`,
matching the original publisher manifest. No DLL copy or code disassembly was
retained. `games-imports.json` records the header/import inspection.

Append-only API id 5047 names `_malloc_crt`, with one size argument and **cdecl**
convention, and explicitly selects the existing `malloc` handler. Both API
hash and dispatch generators were run. This exact-name mapping performs a
real `$heap_alloc`; it adds no unknown-symbol rule, fabricated pointer or
silent stub. Existing malloc/calloc/realloc/free implementations are unchanged.
The cdecl handler removes only the return address; the guest cleans its size
argument and receives the pointer in EAX.

The established allocator rounds block sizes to eight bytes with a four-byte
header and minimum 16-byte block; payload word alignment and zero-size behavior
match existing malloc. It clears recycled payload, returns NULL for oversized
requests, and uses the same process allocation/free domain. Legacy private
heap handles share that underlying allocator; destroying a private handle
must not retire a CRT allocation. This is the existing implementation's
ownership model, not a claim of full private-heap partitioning or eight-byte
payload alignment. No new-handler retry or errno behavior is introduced beyond
existing malloc semantics.

## Causal regression and build

`test/test-crt-malloc-crt.js` authors PE32 imports naming MSVCR80.dll and calls
the resolved IAT through real x86 instructions. Its authored DLL allocates
from its DllMain through the production loader and resolved import. Baseline
runs fail on the exact missing name, both as an ordinary import caller and
inside DLL initialization. Repaired normal and compatibility modules each
pass 32 public API calls plus the real initializer: usable sizes 1/7/8/127/128/
4097, alignment, zero-size allocation, recycled zeroing, oversized/OOM NULL,
CRT free/reuse, calloc zeroing, realloc preservation, heap-handle lifetime,
stack guards, caller cleanup and EBX/EBP/ESI/EDI preservation. The test is
discovered in the unit tier and reads no retained scratch evidence.

The required full `flock /tmp/wine-build.lock bash tools/build.sh` passes on
published base `380d3c1f568292689dd5a63785e8ad49c9d1d4c0` plus these three
owned API-table outputs. Documented `WINE_SKIP_COMBINED_WAT=1` suppresses only
the optional text intermediate; all gates and both compiles run unchanged.
Normal SHA-256:
`94478f196d7da1f076228494026b5df80fe300629f919da236291e2d4be19c9e`;
compatibility SHA-256:
`57350fee824a674523d0a49e40cc03a7fcc64da8ae087d6722d93076c9c347cf`.
Focused realloc and heap-handle neighbor evidence is retained with the run.
Compiler inputs and foreign WIP are checked against Git and explicitly owned
source, without changing peer files or copying the source tree.

## Original result and retained-state limits

A fresh original run uses ordinary default Welcome, licence, component,
installation directory and Start Menu choices. It reaches Installing and
calls `_malloc_crt(128)` from Games.dll. The call now returns a real allocation
`0x9187a4`; the initializer advances from the former failing call at
`0xa8d34a` to **unimplemented MSVCR80.dll!_encode_pointer** at `0xa8d356`,
with the allocated pointer in EAX/ESI and on its argument stack. This is a
real next blocker. Games.dll initialization, installation and gameplay remain
incomplete; no successful initializer return is claimed for the original.
The authored DLL initializer succeeds separately.

The original scope exits 1 with both output EOFs, no leaked process and no
resource-guard trigger. No endpoint is contacted after closure. The small
scratch UI controller initially misread the CLI snapshot wrapper and sent a
browser-shaped click; those commands delivered no guest input. The controller
was corrected against the maintained CLI protocol while the guest remained
healthy. Its error/correction receipts are retained; this was not a failed
runtime restart.

Maintained VFS and registry exports were armed **before launch**, reusing the
9560 output paths in place. The fatal initializer exception prevents normal
final export again. Retained VFS/registry files therefore remain the earlier
baseline generation; they are not final installation state. The original
member manifest and documentation remain at 8800. The CLI has explicit
20,000,000-batch/600-second bounds and native 610/630-second supervision with
an emulator-slot flock. Build and original minimum free disk are respectively
1,514,827,776 and 1,512,734,720 bytes, above the 1,500,000,000-byte floor.
Sequential atomic build outputs, tiny logs and existing export paths avoid
module copies and filesystem changes. Git's index peak is checked separately
before publication. No worker, deployment or external box is created; box ID,
state, expiry and stop receipt are all null. `result.json` is written last.
