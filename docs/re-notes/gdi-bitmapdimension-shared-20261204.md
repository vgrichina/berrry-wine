# Bitmap logical dimensions: missing public setter

Run: `20261204-refill-1025-gdi-bitmapdimension-shared`.

This bounded emulator guest Windows compatibility probe found no equivalent
public compiled-x86 signed SIZE round-trip test. GetBitmapBits (`45643e557`)
checks pixel bytes and GetObject BITMAP (`1740b6e55`) checks physical bitmap
metadata; neither establishes logical dimensions. The existing private
`test/test-wat-gdi-public-bitmap-region.js` checks only default `(0,0)`.
`docs/gdi-public-api-status.json` already lists SetBitmapDimensionEx as
unexposed, so the availability limitation is previously documented.

The new focused fixture creates one unselected 1x1 monochrome bitmap and
resolves GDI exports through public compiled-x86 loader calls. Default
GetBitmapDimensionEx returns BOOL TRUE and literal eight zero bytes in both
independent process-linear and publicly allocated HEAP_SHARED buffers. All
32 surrounding guard bytes and the other allocation remain unchanged.
Every public call checks stdcall stack/argument guards, EBX/ESI/EDI/EBP and
zero outstanding guest spans.

The requested authoring step cannot execute: public GetProcAddress for
SetBitmapDimensionEx returns NULL. The retained regression fails there;
it does not call NULL or replace the setter with private state manipulation.
The authored case specifies cx=-12345, cy=67890 and literal little-endian
SIZE `c7cfffff32090100`, but neither its setter BOOL nor its two output
queries has been exercised. Source inspection also shows that the current
GetBitmapDimensionEx handler writes constant zero dimensions rather than
stored logical dimensions. There is no evidence here of a shared-output
translation defect.

The failed run completed 25 public x86 calls including finally cleanup:
DeleteObject, HeapFree, HeapDestroy, FreeLibrary and all 40 guest allocations;
the final span cursor is zero. Its finite supervisor receipt reports exit 1
and no leaked tracked processes. The exact module, logs, relevant dirty diff
and new-file patches are retained under the run ID. The retained module is
SHA-256 `d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`.
The mandatory locked build failed before compilation: callback-census
reported a changed foreign-owned `lib/host-imports.js:host-file` producer.
Its supervisor also closed without leaked tracked processes. No fresh
module or successful build is claimed.

Production files remain read-only and foreign edits are preserved. The
fixture `test/test-gdi-bitmapdimension-shared.js` remains **uncommitted WIP**,
with an evidence patch: committing a known failing default-unit test would
break main. Only this independent finding note is published. Completing
this contract requires exposing SetBitmapDimensionEx and implementing
per-bitmap logical dimension storage/readback; this task makes no partial
production repair and makes no signed round-trip success claim.
