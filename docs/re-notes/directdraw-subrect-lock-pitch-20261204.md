# Ordinary DirectDraw subrectangle Lock pitch — 2026-12-04

Run: `scratch/runs/20261204-directdraw-subrect-lock-pitch/`.
Purpose: the Windows API contract used by original games drawing into an
emulated DirectDraw system-memory surface. No game binary analysis, Wine
reference execution, browser, download, performance run, worker or Boat box.

Maintained assertions were inspected first. `test/test-directdraw-system-memory-blits.js`
creates real COM surfaces but locks the whole surface; its subrectangle cases
exercise Blt. `test/test-directdraw-lock-boundaries.js` already executes shipped
compiled handlers through x86 indirect calls to published COM vtables, including
allocated 7×5 RGB565 offscreen system memory, 16-byte pitch, offset pointers,
descriptor guards and full-backing comparisons. However, its valid-subrectangle
writes repeat the values written by its earlier whole-surface rectangle. The
maintained `test/test-directdraw-lock-sparse-subrect.js` has independent literal
rows, but uses caller-provided sparse backing. Neither was rerun for this task.
Those observations are source review, not fresh execution evidence.

Added one case to the existing lock-boundaries test, enabled by
`--ordinary-subrect-only` to avoid running a format/interface matrix. The case
also runs before that test's existing matrix in normal use. It creates one
5×4 offscreen SYSTEMMEMORY RGB565 surface (caps `0x840`, masks
`f800/07e0/001f`) with no caller storage or caller pitch. Public whole Lock
returns the real allocation and pitch 12: ten pixel bytes plus two padding
bytes per row. All 48 bytes are initialized to `39` while locked.

Public Surface7 Lock of `[1,1,3,3]` returns `base + 14`, pitch 12 and surface
dimensions 5×4. Writes use that returned pointer and returned pitch. The two
literal rows are `00 f8 e0 07` (red, green) and `1f 00 ff ff` (blue, white).
After public Unlock with the rectangle, a literal 48-byte expected image checks
four changed pixels and every untouched perimeter/padding byte. A subsequent
public whole Lock independently exposes the same allocation, pitch and bytes.
Descriptor canaries, HRESULTs, bounded x86 return, exact stdcall cleanup and
COM object releases are asserted. Eleven public calls include factory,
cooperative level, CreateSurface, three Lock/Unlock pairs and two releases.
Factory selection uses the existing catalog-thunk harness, not PE IAT/EAT
resolution. Surface calls use actual published vtables; no synthetic records,
handler exports or JavaScript Lock model are involved.

Production source review: `src/09a8-handlers-directx.wat` computes DWORD-aligned
pitch in CreateSurface (near line 3073), chooses owned heap storage for ordinary
system memory via `$dx_surface_storage_alloc` (near line 2789), and fills the
stored surface pitch/dimensions through `$dx_fill_surface_desc_native` and
`$dx_fill_surface_desc`. `$handle_IDirectDrawSurface_Lock` (near line 7996)
converts the backing base to a guest address before adding top times pitch and
left times bytes per pixel. `$handle_IDirectDrawSurface_Unlock` (near line 8310)
matches its lock record and notes the CPU write. These are source-only facts;
no allocator-private pointer was substituted for the public Lock result.

Executed successfully:

- `flock /tmp/wine-build.lock bash tools/build.sh` — full build and gates passed.
- `timeout 45s node test/test-directdraw-lock-boundaries.js scratch/runs/20261204-directdraw-subrect-lock-pitch/tested.wasm --ordinary-subrect-only`
  — PASS under emulator slot 1, Node v20.20.2; actual WASM SHA-256
  `356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.

The focused log records the actual 48 bytes and pointer delta. The run retains
the tested module, source commit, binary working-tree diff and review hashes;
Git archives the test and this note. Foreign WIP was not adopted. No production
defect was demonstrated or fixed. This establishes only this ordinary valid
subrectangle, positive pitch, RGB565 allocation and synchronous backing contract;
it makes no claim about invalid/empty rectangles, other formats/interfaces,
concurrent locks, sparse caller buffers, presentation or game playability.
Owned test/build processes exited; slot released; disk remained above 6 GiB.
Box ID, state, expiry and stop receipt are all null (none created).
