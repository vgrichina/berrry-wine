# Ordinary public StretchBlt color scaling, 2026-12-04

Implemented one missing regression boundary for the emulated Windows graphics
API used by original games. No production defect was demonstrated or fixed.

## Maintained coverage inspected first (source evidence only)

- `test/test-stretchblt-bounds.js` already resolves GDI exports using actual
  LoadLibraryA/GetProcAddress guest thunks and checks stack cleanup, pixels and
  guards. Its previous ordinary control was 24bpp, cropped an enlarged rectangle
  against the destination, and calculated expected samples using BigInt.
  Its 32bpp cases belong to a larger format/ROP/extent matrix with the same
  calculated oracle. They did not supply this small literal whole-image case.
- `test/test-gdi-stretch-nearest-map.js` checks compiled nearest sampling at
  many ratios, but calls `test_gdi_raster_stretch_blt` with synthetic descriptors
  and computes expected coordinates in JS. It bypasses public guest dispatch.
- `test/test-gdi-stretchdibits-mapping.cjs` has public guest calls and whole-DIB
  assertions for StretchDIBits. StretchBlt presents its panels; those calls
  are not the requested independent bitmap-to-bitmap StretchBlt byte boundary.
- `test/test-gdi-dib-blit-overlap.js` also has compiled public StretchBlt calls,
  but its reviewed stretch cases use calculated sampling expectations and
  clipping/overlap/mapping configurations. Another worker subsequently edited
  that file; this task did not edit or execute it.

These tests were read, not rerun. No matrix was executed for this task.

## Added boundary and executed evidence

`test/test-stretchblt-bounds.js:64` now creates a 3x2 source and a 7x6 destination,
both 32bpp top-down DIB sections, through public CreateCompatibleDC,
CreateDIBSection and SelectObject dispatch. Destination COLORONCOLOR is set and
queried as 3. Exactly one StretchBlt uses positive source extents 3x2 and positive
destination extents 5x4 at (1,1), with SRCCOPY `0x00cc0020`.

The six literal BGRX source words are A=`00112233`, B=`00445566`, C=`00778899`,
D=`009abcde`, E=`002468ac`, F=`00e1b357`. The literal destination oracle is:

```text
U U U U U U U
U A A B B C U
U A A B B C U
U D D E E F U
U D D E E F U
U U U U U U U
```

U=`7b395173`. Encoding these literal words as little-endian bytes introduces no
sampling calculation. All 168 destination bytes are compared, including the
22 untouched border pixels and their nonzero fourth bytes. All 24 source bytes
must remain unchanged. Public selection/deletion releases both DIBs and DCs.
The existing harness checks every call's return to EIP zero, stdcall ESP,
argument preservation and stack sentinels. Both executions made 24 public calls,
including dynamic symbol resolution; each executed exactly one StretchBlt.

Executed successfully, with logs in
`scratch/runs/20261204-stretchblt-valid-color-scaling/`:

1. `node --check test/test-stretchblt-bounds.js`.
2. `flock /tmp/wine-emu-slot-1.lock timeout 120s node test/test-stretchblt-bounds.js --valid-color-only`
   (`focused.log`): fresh untransformed source compilation, one case PASS.
3. `flock /tmp/wine-build.lock bash tools/build.sh` (`build.log`): complete
   locked build and gates PASS.
4. The same focused control against a retained gzip of that build, via
   `STRETCH_BOUNDS_MODULE=scratch/runs/20261204-stretchblt-valid-color-scaling/tested.wasm.gz`,
   under slot 1 and a 90-second timeout (`pinned-focused.log`): one case PASS.
   This second execution pins the actual tested module, SHA-256
   `356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
   The first execution did not retain its in-process compiled module.

`--valid-color-only` returns before allocating or executing the previous bounds
matrix. The normal entrypoint retains that matrix and includes the new control.
The DIB helper's optional width/height default to its previous 8x6 dimensions.

## Production path inspected (source evidence only)

GetProcAddress resolves the real guest StretchBlt thunk. Entering it with EIP
runs the compiled public dispatch table, then `$handle_StretchBlt` in
`src/09a4-handlers-gdi.wat:3835`. That handler reads the source HDC, source
rectangle and ROP from the guest stack, resolves/maps both descriptors and
calls `$gdi_raster_stretch_blt` in `src/10g-gdi-raster.wat:5441`.
No internal test blit export or JS pixel model is called by the new control.

Bitmap backing is production WAT allocation: `$handle_CreateDIBSection`
(`src/09a4-handlers-gdi.wat:3732`) calls `$gdi_bitmap_create_dib_section`
(`src/10a-gdi-bitmap.wat:1428`), then `$gdi_bitmap_create_owned`, `$dib_alloc`
and `$gdi_bitmap_alloc`. It writes the translated live bits pointer to the
guest output. The harness supplies real `createHostImports`; bitmap allocation
and scaling are not replaced with JS imports. Its unrelated thread/event/COM
stubs and Canvas renderer are harness infrastructure; Canvas is not the oracle.

Scope is only this ordinary in-bounds memory-DC SRCCOPY and literal image.
There is no claim of Windows VM reference execution, browser presentation,
other stretch modes, format conversion, mirroring, clipping or other ROPs.

## Recovery and cleanup

Only this note and `test/test-stretchblt-bounds.js` are owned publication paths.
Foreign WAT/header/filesystem/audio changes remain untouched. Evidence retains
the source commit, relevant binary Git diff, owned test patch, review hashes,
exact pinned module and logs; Git supplies tracked source recovery. Production
review pins stayed unchanged; the unrelated overlap test changed under its
declared owner. `result.json` is written last after publication and cleanup.

Both finite guest processes and the full build exited successfully; the slot
was released. Free disk remained above 6 GiB. No game, browser, download,
performance route, worker or Boat box was started. Box ID, state, expiry and
stop receipt are all null.
