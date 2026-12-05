# LF2 forest blue ground is native packed fill on a 32-bit desktop

Evidence: `scratch/runs/lf2-forest-ground-rendering-20261205T224147/`.
Offline inspection establishes no emulator defect in the observed blue gaps.
The stock Lion Forest background leaves space between small grass tiles and
fills that space with numeric color 4706 (`0x1262`). The retained stock run
uses the default 32-bit desktop: that native packed value is RGB(0,18,98),
exactly the observed blue. Interpreted as RGB565 it is RGB(16,76,16), consistent
with the grass. This explains the observation without changing the artwork,
palette, transparency, allocator, blitter or desktop configuration.

## Original artwork and retained captures

Personally inspected `arena-start.png`, `movement-left.png` and
`attack-contact.png` from the authentic-stock arena/combat predecessor, then
the independently decoded grass-tile preview in this run. No original game
was started. The read-only stock `bg/sys/lf/bg.dat` decodes to:

| Layer | Size / top | Horizontal repetition | Transparency |
| --- | --- | --- | --- |
| rectangle | 794x172 at y356, native color4706 | full view | fill |
| land1.bmp | 175x74 at y356 | 520 | 0 |
| land2.bmp | 225x89 at y385 | 530 | 0 |
| land4.bmp | 206x106 at y420 | 570 | 0 |

All three BMPs are bottom-up 8-bpp BI_RGB, with DWORD pitches176,228,208
and214,113,100 palette entries respectively. Their independently decoded
pixels contain no RGB(0,18,98). `land3.bmp` exists but is not a layer in this
background. These are small opaque rectangular tiles, with substantial space
between repetitions, rather than a full-width grass sheet with missing pixels.

`asset-audit.cjs` decodes the BMP headers, palettes and padded rows independently
of production GDI. It recovers horizontal phases by matching tile pixels in
each retained screenshot, then overlays the three declared layers over the
native fill. Layer tops match screenshot y398,427,462 (inferred screenshot
origin y42; no new guest coordinate observation). Every blue pixel falls
outside tile coverage:

| Capture | Blue pixels outside tiles | Blue pixels inside tiles |
| --- | ---: | ---: |
| arena-start | 63,166 | 0 |
| movement-left | 59,872 | 0 |
| attack-contact | 55,763 | 0 |

The reconstruction also exactly matches68,500/69,850,71,894/73,759 and
76,095/77,411 tile-covered pixels respectively. Fighters and shadows overlay
the ground, so the reconstruction is not an assertion that every screenshot
pixel equals an unoccupied background. The first and third tile layers match
all sampled phase-identification pixels in all three captures. The blue has
the declared fill color and occupies the space the asset layout leaves exposed.

## Production path and fixture

The earlier surface-format investigation established DDSCL_NORMAL, no observed
SetDisplayMode/GetDisplayMode call, and offscreen descriptors without an explicit
pixel format. Its retained production census includes a32-bpp800x600 primary,
pitch3200, and a32-bpp794x550 buffer, pitch3176. The authentic arena run uses
the same retained module and no depth override. The exact module SHA-256 is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
published with049e2a5ab. This task does not claim a new arena-time surface census.

Read-only guest inspection is solely Windows98 graphics API compatibility
engineering. LF2's rectangle helper at0x42f510 copies its color argument into
DDBLTFX.dwFillColor at offset80 and calls surface Blt with COLORFILL|WAIT,
without a color conversion. Its opaque tile branch returning at0x439d5b calls
Blt with WAIT and no source-key flag. The forest explicitly declares those
ground layers opaque. No new runtime trace of those individual calls is claimed.

Production `IDirectDrawSurface_Blt` likewise stores the native fill value using
the destination bytes-per-pixel, clips against destination bounds, and respects
pitch. Equal-size copies trim paired rectangles and copy each row using separate
source/destination pitches; keyed copies have a separate branch. Host32-bit
presentation reads B,G,R bytes into opaque RGBA. Thus bytes62,12,00,00 produce
the exact observed RGB(0,18,98). The indexed GDI heap fallback only changes the
storage allocator, retains indexed pixels/palette/stride, and supplies canonical
pointers; nothing in this evidence implicates it.

A run-local adaptation of `test/test-directdraw-blt-pixels.js` executes real
published COM vtables on that exact retained production module, with a generated
harmless PE fixture and fixed512MiB memory. Native fill4706 passes300 cases
across8/16/24/32bpp, surface interfaces1/2/3/4/7, negative/oversized/empty/full
rectangles, padded pitch, and guarded caller storage:359 calls, zero failures.
No production source or tracked test was changed, so no build or code-fix
validation is claimed. The short fixture exited0 and released slot1.

## Boundary and preservation

The demonstrated cause is native packed-color interpretation on the configured
32-bit desktop, combined with intentional gaps in the stock tile layout.
Changing4706 to a guessed RGB value, treating the fill as COLORREF, forcing a
16-bit surface, or altering indexed GDI storage is not justified by this evidence.
The installed readme requires16-bit color, as recorded in the game note. A real
Windows comparison at a specified desktop depth remains unobserved; request
an owner Windows VM run if that comparison becomes necessary. No Wine reference
was used. This is a narrow no-defect boundary for these gaps, not game-wide
rendering correctness, a completed match, or performance/canonical acceptance.

All518 existing media pins verify unchanged, including the reduced installed
index. Prior stock index, snapshotsS1254/S2495, canonical0ed643c1e and foreign
DirectDraw/helpers/recorder files were not written. One small derived tile PNG,
compact audits, module/source hashes, and reproducible fixture scripts are
retained; no original/media/module copy, new snapshot, WARP, network, worker,
remote box or benchmark. Box ID/state/expiry/create/delete/stop receipt and CPU
measurements are null. Own processes/watchers and slots are closed; the
append-only game-note pointer preserves its foreign prefix and stays uncommitted.
`final.txt` precedes compact `result.json`, written last.
