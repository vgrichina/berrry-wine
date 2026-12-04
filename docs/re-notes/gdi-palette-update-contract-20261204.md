# Software GDI palette update contract (2026-12-04)

No concrete reachable palette-update defect was established. Production and
maintained tests were read only; this task publishes this note only. Evidence:
`scratch/runs/20261204-gdi-palette-update-contract/`.

## Ownership and update callers

- `lib/gdi-surface.js` owns pixel-format access. Indexed `readPixel` resolves
  the current palette; `rgbaRect` rebuilds its indexed RGB lookup on every call.
  Only nearest-color RGB writes retain a color-to-index `_paletteCache`.
- `lib/host-imports.js` is the production constructor of `GdiSurface`.
  `gdi_surface_create` receives canonical pixel/palette addresses and decodes
  RGBQUADs as B,G,R,unused; DirectDraw IDs instead use R,G,B,flags entries.
  A compatible create reuses the presentation and updates its palette address
  and count. `_refreshGdiSurfacePalette` replaces decoded tuples from canonical
  memory and clears `_paletteCache`, including on a null attachment.
- A dirty presentation flush refreshes the palette before RGBA expansion.
  A clean canvas read does not poll canonical palette memory: callers must
  notify changed pixels/colors. `gdi_surface_upload` marks the supplied bounds
  dirty and advances the presentation version used by screen-readback caching.
  Renderer `_copyCanonicalCanvasToMemory` refreshes indexed palettes before
  decoding directly to BGRA memory, independently of Canvas readback.
- Read-only WAT mapping: `gdi_bitmap_alloc` constructs bitmap presentations;
  `gdi_window_surface_ensure` constructs 8bpp window presentations sharing the
  process system palette when the desktop is indexed. `gdi_palette_present`
  explicitly uploads each allocated indexed window after realized changes.
  `gdi_set_dib_color_table` changes the owned RGBQUAD span and uploads the whole
  bitmap. DIB_PAL_COLORS creation resolves logical entries into bitmap-owned
  RGBQUADs; later logical palette changes do not imply shared bitmap ownership.
- DirectDraw `SetPalette` presents changed primary attachments (including
  detach), while offscreen/same-object attachment remains idle. `SetEntries`
  updates canonical entries and re-presents an affected primary;
  `dx_sync_indexed_desktop_palette` also updates realized desktop colors.
  `dx_present` binds current storage/palette and uploads the displayed area.

## Existing coverage and nearest writes

Inspected, not executed here: `test-directdraw-palette-rebind.js` already
checks populated retained canvases under replacement, partial nonzero updates,
detach, independent offscreen attachments, references and unchanged index bytes.
`test-wat-gdi-palette.js` checks SetDIBColorTable recoloring and owned resolution
of DIB_PAL_COLORS, plus logical nearest lookup after mutation.
`test-animate-palette-input-mapping.cjs` checks realized animation recoloring
without changing indices. `test-wat-gdi-screen-readback.js` covers canonical
indexed DirectDraw capture. These require guest/WASM execution and were not run.
No duplicate authored replacement/detach/animation cases were added.

`test/test-gdi-surface.js` already checks packed 1/4bpp writes, initial indexed
nearest-color quantization, and RGBA expansion. The library's nearest-write
cache is not a promise to observe arbitrary mutations of caller-owned arrays.
The host refresh path explicitly clears it. Ordinary guest GDI indexed writes
are implemented by the WAT rasterizer, not these JS write methods.
The reviewed JS renderer has a `writeRgbaRect` use in
`mergeGpuLayerIntoBackCanvas`, reached through pending GL readback resolution;
no active production caller establishing indexed nearest-write use was found
(the assignment was software GDI, not GL execution). No unsupported indexed
write sequence was manufactured, and no correctness claim about that GL path
is made. Native nearest-color behavior was not executed or proved here.

## Executed evidence

One tiny authored Node case in `shared-palette.cjs` exercises the real host
adapter and renderer decoder. Two 2x1 8bpp GDI presentations share canonical
RGBQUAD memory; a third uses an independent table. All presentation/expansion
caches are first read. Updating shared entry 1 and explicitly uploading both
shared surfaces produces literal RGBA `[201,31,41,255,44,55,66,255]` on each;
the independent surface remains `[7,8,9,255,4,5,6,255]`. Existing canvases are
reused. Every index/padding byte stays `[1,2,165,90]`. The actual renderer copy
method produces literal BGRA `[41,31,201,0,66,55,44,0]`. All assertions passed;
`shared-palette.json` and the log retain observations. This adds shared-window
fanout coverage without redoing the existing replacement cases.

`node test/test-gdi-surface.js`: **9/9 passed**. No tracked tests or production
files changed, so no build was needed. No parser/fuzz, lifecycle repetition,
DIB decoder redo, emulator, guest WASM, browser, game, captures, downloads,
benchmarks, workers or Boat boxes. Canvas bytes are host-adapter evidence only;
native pixels and original-game rendering remain **unknown**.

## Recovery and cleanup

`baseline.json` records exact Git HEAD, Node version and relevant file hashes;
`relevant-before.patch` / `relevant-after.patch` retain relevant foreign binary
diffs. `verification.json` checks those bytes did not change. The owned note is
archived by Git and `owned-note.patch`; no source tree/media copies were made.
The authored case deleted all three presentations and created no timers or
child processes. The board watcher is retired before final publication.
Free disk remained above 6 GB. No box was created: box ID/state/expiry/create
time/stop receipt are all null. `result.json` is written last after publication
and scoped evidence verification. Stop after this assignment.
