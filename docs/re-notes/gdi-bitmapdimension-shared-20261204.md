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

## Subsequent implementation and completion attempt

The historical missing-export failure above is retained. The released 12:55
implementation now exposes and implements the setter in the shared worktree;
see `gdi-bitmapdimension-implementation-1255-20261204.md`.
Run `20261204-refill-1751-bitmap-dimension-complete` passed this unchanged
28-call fixture against both canonical and compatibility modules after a
successful mandatory locked build. The literal signed SIZE, independent
linear/shared allocations, full guards, ABI and cleanup checks all passed.
The dependent implementation regression also passed 55 calls on each module.
Code and both fixtures remain uncommitted together because setter ID 5010
depends on foreign unpublished API rows 5007–5009. The successor retains exact
recovery patches; no partial publication or generated-file overwrite occurred.

## Linked functional repair — 17:57 successor

Run `20261204-refill-1757-api-linked-repairs` claims the released linked
PolyPolygon 5007, GetFileAttributesExA/W 5008/5009, and SetBitmapDimensionEx
5010 repairs together. Their IDs are preserved. Generator specifications now
reproduce the exact table, hash and dispatch outputs starting from committed
5006; the projected union gate also passes with foreign changes excluded.
The original PolyPolygon fixture additionally requires the released three-line
selected-bitmap deletion guard. That guard, its dependent fixture and the
one-line original GDI-state bitmap deselection are part of this bounded chain.
The bitmap-dimension implementation fixture now checks that a refused selected
bitmap deletion preserves the literal logical SIZE. No original oracle was
weakened. Foreign font, path, text, filesystem and staged hunks are preserved.

Validation/publication details are recorded in the run result. Early build
queue and pre-runtime isolation scopes were terminated by the hard 6 GB disk
guard; those are UNKNOWN, not passes. No guest assertions ran in those scopes.
No Wine, Python, workers, game media or Boat boxes are used.

This successor did **not publish** the chain. Five mandatory-build scopes
ended UNKNOWN under the disk guard (including queued and first-sample stops);
one printed compiler completion but never completed the full command. The
isolated HEAD-plus-linked-patch module compiled and its PolyPolygon subtest
passed 44 calls and all 96 literal pixels, but the encompassing scope was
then disk-terminated as Ex started. Ex and bitmap runtime results are UNKNOWN
for this successor, including the added selected-logical-SIZE case. Historical
1747/1751 passes are not transferred. No failed assertion was retried or
weakened. Exact production, generated rows/imports/exports, required lifecycle
dependency, fixtures and notes remain together as uncommitted WIP. Recovery
uses the recorded base commit plus `reviewed.patch` in this run. Foreign
source and the ordinary index were not changed by staging or publication.

## Linked feature completion, 20261204-linked-api-complete-2318

The complete bitmap dimension feature is published together with SetBitmapDimensionEx, independent logical SIZE storage and its allocation/deletion lifecycle. The original shared-output and implementation fixtures pass on canonical and compatibility modules without changing their assertions or shared-heap authority provider.

The author ran a fresh full `flock /tmp/wine-build.lock bash tools/build.sh`
successfully after the focused and adjacent checks. Generated API, dispatch,
KERNEL32, import-signature, layout and union checks pass without renumbering.
The first adjacent projection scope failed before assertions because the
evidence loader did not intercept descriptor reads; correcting that loader
made a fresh scope pass, with production code and original assertions unchanged.
Exact Git projection, unique modules, logs and finite native scope receipts:
`scratch/runs/20261204-linked-api-complete-2318/` (`result.json` written last).
No browser/gameplay, performance, Windows reference or public deployment claim.
