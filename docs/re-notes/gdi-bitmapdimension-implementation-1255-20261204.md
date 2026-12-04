# Bitmap logical dimensions implementation — 2026-12-04

Implemented and tested in the shared worktree. Production changes and their
dependent regressions remain **uncommitted WIP**, as required for mixed files
containing foreign changes. Only this independent note is published. Evidence:
`scratch/runs/20261204-refill-1255-gdi-bitmapdimension-implementation/`.

This is Windows 98 emulator compatibility work on guest bitmap objects. No
native raster reference, game media, Wine, browser route or benchmark box was
needed. Microsoft's [setter contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbitmapdimensionex)
specifies an optional previous SIZE and rejects DIB sections; the
[getter contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getbitmapdimensionex)
specifies zero logical dimensions until assigned. Values are retained as signed
32-bit integers independently of raster geometry.

## Implementation

Inspected the exact existing `handle_GetBitmapDimensionEx`,
`gdi_object_record`, `gdi_object_adopt_locked`, `gdi_object_alloc_locked`,
`gdi_bitmap_alloc`, `gdi_bitmap_record_init`, `gdi_object_delete_locked` and
`gdi_object_delete_full` bodies before expanding ownership. The original getter
explicitly wrote zeroes, and the setter was absent from the public API table.

The GdiBitmap variant's unused word at offset 44 now owns an optional guest-heap
SIZE pointer, `logical_size`. Zero means logical (0,0). The record remains 48
bytes; no existing field moves. Bitmap creation initializes the pointer and
`gdi_object_delete_locked` releases the allocation before clearing the record.
The full deletion path's selected-bitmap refusal still precedes that cleanup.

The getter reads that SIZE and the new setter returns its old values when
requested. Both use `gs32` at guest output boundaries, including allocated
HEAP_SHARED memory. Validation rejects invalid/deleted handles and public DIB
sections. The existing getter's default-stock-bitmap zero fallback remains.
`SetBitmapDimensionEx` was appended at working-tree ID 5010 with four stdcall
arguments; both `gen_dispatch.js` and `gen_api_table.js` were run. The union gate
has explicit bitmap-function attributions, existing deletion-site line pins
were relocated, and the generated layout record reflects the field rename.

## Verification

The retained `test/test-gdi-bitmapdimension-shared.js` baseline failed public
setter resolution with address zero after both default-output cases passed;
its cleanup passed (25 calls). Baseline module SHA-256:
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.
An earlier slot-1-only acquisition produced no test output; the actual baseline
used an available slot among the three global locks.

`test/test-gdi-bitmapdimension-implementation-1255.js` reuses that regression
through a small exported hook instead of copying its harness/matrix. It passed
55 public x86 calls: literal cx=-12345/cy=67890, default/readback outputs in
linear and actual HeapCreate(HEAP_SHARED)/HeapAlloc memory, optional NULL old
SIZE, old-SIZE output through both memory classes, all 32 surrounding guard
bytes, independent second bitmap, deletion rejection, slot-reuse zero default,
surviving-bitmap isolation, and DIB-section rejection. Every call checks stdcall
cleanup, argument/stack guards, nonvolatile registers and zero span cursor.
The cleanup-specific observer additionally confirms that deletion clears the
record's ownership pointer and returns the logical-SIZE block to the allocator
free list. All added bitmaps, the shared heap, DLL and 71 guest allocations close.

Existing `test/test-gdi-selected-bitmap-lifetime.js` also passed against the
same module (48 calls, 18 pixel reads, 12 writes). The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed after regenerating the
layout record. The first build compiled successfully but failed the stale
layout gate; `build.log` retains that failure and `build-final.log` the pass.
Tested module SHA-256:
`d31b95040fad886c2be2b8cb19afd1a35687586c3d22b6d1f00460cab591d920`.
Finite supervised test scopes exited zero with no tracked survivors.

## Retention and limits

`own-implementation.patch` is the minimal task delta against the starting
working-tree state; `foreign-before.diff` preserves the initial relevant mixed
changes, `retained-regression.patch` preserves the preexisting untracked test,
and `tested-tree.diff` records relevant tracked build/host differences. Recover
from `source-commit.txt` plus those diffs and build normally; no source tree or
module was copied. The new regression remains uncommitted alongside the
production patch because it depends on that patch and the retained test.

Whole mixed-source commits would absorb foreign PolyPolygon, file-attribute,
GDI output and selected-object work. No such commit was made. Production is
therefore implemented and verified locally, **not published as code**. Tests do
not establish native Windows 98 behavior, stock-bitmap setter behavior,
allocation-failure handling or simultaneous deletion/setter thread races.
No deployment or workers were started. Box ID/state/expiry/stop receipt are all
null. Evidence stays below 8 MiB; observed free space remained above the owner
floor of 6000000000 bytes. The fleet reservation is 80 MiB.
