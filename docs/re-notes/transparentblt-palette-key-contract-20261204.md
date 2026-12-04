# Public TransparentBlt palette/color-key contract (2026-12-04)

One tiny actual compiled public-handler fixture passed. No concrete production
defect was found; production and maintained tests remain unchanged. This is
rendering compatibility for original games inside the Windows 98 emulator.
Evidence: `scratch/runs/20261204-transparentblt-palette-key-contract/`.

## Coverage reviewed first

`test/test-gdi-transparentblt-public.js:38-49,70-84,132-181` discovers public
thunks and tests literal destination grids with 24/32-bpp sources, including
keyed preservation and guarded source bytes. It neither creates an indexed
source nor calls SetDIBColorTable. `test/test-wat-gdi-palette.js:188-203`
changes an indexed DIB palette entry and verifies presentation recoloring and
unchanged indexes, but does not call public TransparentBlt. The raster-handler
suite has no TransparentBlt call. These are complementary tests, not exact
coverage of this boundary; none were redundantly executed here.

## Executed boundary

The retained `public-palette-key.cjs` uses the real render harness without extra
WAT or substituted raster helpers. Only GetProcAddress is bootstrapped; GDI
setup, mutation, three TransparentBlt transfers and cleanup use public thunks
discovered by GetProcAddress and entered through `e.run(1)`. Assertions cover
API results, return EIP, stdcall ESP, preserved registers and guarded stack.

Source: top-down 3x1 8-bpp CreateDIBSection, bytes `[1,2,3,165]` (last byte is
row padding). Palette entries 1 and 3 initially contain RGBQUAD `00c527e3`;
entry 2 contains `00375b9d`. SetDIBColorTable changes only entry 1 to `0025a76b`.
Destination: top-down 3x1 32-bpp DIB, reset to `6a284e72` before each transfer.
All transfers use ordinary positive equal dimensions, origin zero, no clipping.
The following expected raw destination DWORDs are independent literals, not a
copied raster model or values computed from emulator output:

| State and COLORREF key | Exact destination DWORDs |
| --- | --- |
| Before mutation, future key `006ba725` | `00c527e3 00375b9d 00c527e3` |
| After mutation, current key `006ba725` | `6a284e72 00375b9d 00c527e3` |
| After mutation, old key `00e327c5` | `0025a76b 00375b9d 6a284e72` |

All three transfers passed, as did all 23 public calls and every complete
source-byte/padding assertion. This establishes current palette resolution,
COLORREF channel order, keyed destination preservation (including alpha),
literal non-keyed color copy and unchanged source indices for this fixture.
It does not establish a broad format/scaling matrix or original-game/native
Windows behavior. No Wine or Windows reference run was used.

Source review agrees: `src/09a4-handlers-gdi.wat:3822` routes the public handler
to `$gdi_hdc_transparent_stretch_blt`; `src/10g-gdi-raster.wat:6458` resolves each
source pixel with `$gdi_raster_read` before comparing against the converted
COLORREF key. The indexed read resolves `$gdi_raster_palette_color`, which reads
the bitmap's current palette record (`:4105`). SetDIBColorTable updates that
owned table in `$gdi_set_dib_color_table` (`:7354`). No source fix is justified.

## Provenance and recovery

`baseline.json` records exact Git HEAD, Node version and relevant file hashes;
`relevant-before.patch` and `relevant-after.patch` retain relevant foreign binary
diffs. `compiler-source-before.patch` records uncommitted compiler/source WIP.
`public.wasm.json` seals all compiler input hashes and the exact loaded module
SHA-256; consumption checks these against live inputs before instantiation.
The unique 2.6-MB module is retained with its receipt; no source tree or media
copy was made. `verification.json` records preservation and publication checks.

Preparation only (no emulation): set `WINE_RENDER_ARTIFACT_PREPARE` to the
absolute `public.wasm` path and run the fixture under `/tmp/wine-build.lock`.
The actual fixture ran once with `WINE_RENDER_ARTIFACT` pointing to that sealed
artifact, a 60-second timeout and emulator slot 1 held by flock. Logs:
`prepare.log`, `fixture.log`; literal results: `observations.json`.
To repeat after source changes, prepare a fresh artifact; the old receipt
deliberately refuses different compiler inputs. The fixture lives only in this
run directory and no tracked test reads scratch evidence.

No production/test code changed, so no full build or broad regression run was
needed for this note-only commit. Existing foreign handler/host WIP was neither
edited nor adopted. The note is recoverable from Git and `owned-note.patch`.
`result.json` is written last after verification and publication. The fixture
deleted both DCs/bitmaps and exited; the board watcher is retired before close.
Free disk stayed above 6 GB. No game, browser, download, long/performance run,
worker or Boat box was used. Box ID/state/expiry/create/stop receipt are null.
