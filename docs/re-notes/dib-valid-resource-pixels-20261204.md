# Valid resource bitmap pixels — 2026-12-04

No concrete reachable pixel defect was established in production `lib/dib.js`
`parseDIB`. No source or tracked tests changed. This concerns ordinary guest
bitmap rendering compatibility in the Windows emulator; original game rendering
remains **UNKNOWN** because no emulator, browser, game or WASM was executed.

Evidence: `scratch/runs/20261204-dib-valid-resource-pixels/`; reproduce the finite
Node checks with `node scratch/runs/20261204-dib-valid-resource-pixels/check.cjs`.
The run-local script retains authored fixture construction, hand-derived display
rows, exact expected RGBA, fixture hashes and caller checks. No external decoder
or Wine reference was used.

## Reachability and existing coverage

- `lib/dib.js`'s introductory RT_BITMAP comment describes an older route.
  Current guest resource materialization is WAT:
  `src/10a-gdi-bitmap.wat` `$gdi_bitmap_create_resource` calls
  `$gdi_bitmap_parse_dib`; `$gdi_bitmap_load_resource` resolves type 2 bytes.
  `lib/process-boot.js` retains raw DLL bitmap slices with `extractBitmapBytes`,
  without calling `parseDIB`. This investigation does not claim JS tests execute
  the WAT resource path.
- Active production JS callers found by repository search are
  `lib/host-imports.js` `_applyWallpaper` (BMP header stripped) and
  `lib/resources-icon.js` `iconImageRgba` (real icon height patched before
  decoding, then AND mask applied). Desktop PE/NE and ICO extraction converge
  on the latter. CORE icons are rejected there; compressed-icon layout is not
  asserted as supported. RLE fixtures exercise the actual wallpaper caller.
- Maintained `test/test-gdi-surface.js` directly checks RGB555/RGB565 conversion;
  its stride/index tests concern `GdiSurface`, a different implementation.
  `test/test-icon-extract.js` checks media-backed icons and broad color/opacity
  properties, rather than tiny hand-authored CORE/RLE pixel contracts.
  `test/test-mspaint-file-roundtrip.js` decodes a runtime-produced BMP and counts
  ink; it is not an independent fixture oracle. The latter two were read only,
  not run, to avoid media/runtime scope.
- Related WAT tests were read only, never executed:
  `test/test-wat-gdi-bitmap.js` declares CORE RGBTRIPLE normalization, bounded
  matching-depth RLE, packed bottom-up RLE4 and palette-colored RLE8;
  `test/test-wat-dib-rle.js` declares alternating RLE4 nibbles, RLE8 absolute
  runs and zero-index delta holes. It refuses compressed top-down input.
  Those declarations guide valid fixture selection; they are not Windows
  runtime evidence or an independent decoder oracle.

## Compact selected contract

Seven authored color planes (all at most 9×3; eight DIB forms counting the
icon's doubled-height wrapper) were checked, below the 16-fixture limit:

| Fixture | Independent expected display rows / purpose |
|---|---|
| CORE12 8bpp 3×2 | RGBTRIPLE full palette; top red/green/blue, bottom yellow/cyan/magenta; DWORD padding |
| INFO40 8bpp 3×2 bottom-up | RGBQUAD seven-entry palette, same pixels and padding |
| INFO40 8bpp 3×2 top-down | Reversed storage order, identical expected pixels |
| INFO40 RLE4 5×2 | Bottom absolute `1,2,3,4,5` occupies three bytes plus pad; top encoded `6,2,6,2,6` |
| INFO40 RLE8 5×3 | Delta right 2/up 1 leaves index-zero holes; top absolute three plus pad followed by encoded two |
| CORE12 1bpp 9×2 | Alternating bits across byte boundary; odd-width padding; nonblack palette-zero `monoFg` |
| INFO40 8bpp 3×2 full palette | Same primary-color rows through actual ICO extraction with zero AND mask |

All seven direct decodes and seven `host.set_wallpaper` calls passed exact RGBA
checks. The ICO extraction also passed exact dimensions and RGBA. All indexed
8bpp cases preserved exact top-first `indices` and BGRA palette bytes with zero
reserved byte. Other depths returned null index/palette side channels; mono
foreground and null mask fields matched the existing documented return policy.
Index zero deliberately has RGB `(9,17,33)`, so RLE holes cannot pass by merely
producing black. Padding bytes and unused bits/nibbles have distinct values.

The maintained finite Node `test/test-gdi-surface.js` suite also passed. No
format matrix, alpha policy extension, compressed top-down requirement,
malformed input, presentation audit, GPU-copy work, build, benchmark or box was
needed. Fixture buffers are in-process only and retire on finite script exit;
the recovery recipe is the retained script. All box fields are null.
