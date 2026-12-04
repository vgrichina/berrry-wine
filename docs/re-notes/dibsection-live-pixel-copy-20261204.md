# Live CreateDIBSection pixel copy — 2026-12-04

This implements emulated Windows graphics for original game rendering. The
bounded regression passed; no production defect or production edit was needed.

## Existing coverage reviewed (source only)

- `test/test-loadimage-dibsection.js` checks loaded section geometry, returned
  bits and loaded bytes, not a direct-write/BitBlt/mutate/recopy sequence.
- `test/test-gdi-bitmap-bits-span.cjs` exercises Get/SetBitmapBits and copies
  into DIB destinations, not this source-pointer mutation boundary.
- `test/test-gdi-dib-blit-overlap.js` already uses the shipped compiled module's
  public x86 stdcall thunks and real host imports, but its source repainting
  and snapshot oracle do not isolate one literal pixel mutation and recopy.
- `test/test-dib-dirty-sync.js` checks canonical bytes with raster helper
  exports. `test/test-wing-bitmap.js` has a live indexed WinG recopy. Neither
  is the requested ordinary 32bpp public CreateDIBSection/BitBlt boundary.

Production source review: `handle_CreateDIBSection` returns the guest address
of the owned bitmap record's bits; `gdi_bitmap_create_dib_section` creates its
canonical backing. `gdi_surface_descriptor` resolves the selected bitmap's
current backing, and `handle_BitBlt` invokes `gdi_raster_bitblt` using that
descriptor. Host surface creation wraps shared memory; Canvas presentation is
derived. See `src/09a4-handlers-gdi.wat`, `src/10a-gdi-bitmap.wat`,
`src/10f-gdi-dc.wat`, `src/10g-gdi-raster.wat`, `lib/host-imports.js`,
`lib/gdi-surface.js` and `docs/software-gdi-design.md`. These are source-only
observations, not browser/cache execution evidence.

## Executed evidence

Added one case to the existing public-thunk test, also run by its default
entry point. `--live-pixel-copy` selects only this bounded case:

```sh
flock /tmp/wine-build.lock bash tools/build.sh
flock -w 30 /tmp/wine-emu-slot-1.lock timeout 30s node test/test-gdi-dib-blit-overlap.js scratch/runs/20261204-dibsection-live-pixel-copy/tested.wasm --live-pixel-copy
```

Both passed. The focused run used module SHA-256
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`,
real production imports and compiled public dispatch: 14 stdcall calls and
nine actual x86 `MOV DWORD PTR [address], immediate` stores. It checks bounded
returns and stack cleanup. The initial 2×2 top-down BI_RGB 32bpp source is
literally `[00112233,00445566,00778899,00aabbcc]`; destination starts poisoned.
First public SRCCOPY must produce all four literal values. A store at the
same returned source bits pointer plus four changes only the second pixel to
`000102f3`. Destination must retain its prior values until the second copy,
then equal `[00112233,000102f3,00778899,00aabbcc]`. Source values must survive
both copies. Both bitmaps and DCs are released through public APIs.

Limits: only this ordinary memory-DC, top-down 32bpp BI_RGB SRCCOPY boundary;
no orientation/format/ROP matrix, browser presentation, game, threads,
Windows-reference run or performance claim. Pixel expectations are literals,
not a JS replacement for rasterization. JS emits guest instructions, invokes
the production emulator, and reads destination bytes for assertions. The
existing overlap matrix was not executed in this task. Shared foreign WIP,
including the active StretchBlt worker's test, was neither edited nor adopted.

Evidence: `scratch/runs/20261204-dibsection-live-pixel-copy/`, including build
and focused logs, retained tested module, relevant foreign binary diff,
Git identity and recovery patch. `result.json` is written last. No Boat box
was created: box ID/state/expiry/stop receipt are all null.
