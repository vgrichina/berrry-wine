# Attached DirectDraw palettes in GDI conversion (5368)

The source surface's attached palette now supplies indexed DirectDraw GetDC
uploads and GDI raster conversion. Previously all three paths consulted the
display palette. An offscreen surface with an attachment and no display palette
therefore became index-gray when copied into a truecolor window or bitmap.
This is Windows 98 emulator graphics compatibility work, using only authored
fixtures. No original game was run.

## Independent reproduction and repair

`test/test-directdraw-attached-palette-gdi.cjs` generates its own PE, resolves
public DLL exports, calls published DirectDraw COM vtables and interprets real
x86 stdcall frames. Its literal PALETTEENTRY RGB triples include (17,34,203),
(61,177,29), (219,43,91), with a second independent palette (231,19,57),
(37,83,191), (107,211,13). Literal indices 17–19 in padded 5×3 surfaces define
the expected RGB independently of the 5356 game observations or screenshots.
Expected BGRA destination bytes include bottom-up addressing and unchanged
sentinels around the clipped/scaled destination rectangle.

The final fixture has 95 named checks. On baseline module
`786854dd0259909854a0081eaeaa36cd497234a7a3cff757b6c5756b4f003d81`, 35
checks fail: attached-source uploads and conversion become gray or use the
wrong display palette. Ordinary DIB, explicit logical palette, native truecolor,
index/padding and lifetime controls pass. Candidate module
`d73c05c5f3dc9164b39a0dc3d59e59fc6a008965593287d59281eaf8e13fc626`
passes all 95.

The new `$gdi_dx_surface_palette(hdc)` resolves a live DX surface entry and
uses its current attachment. Only an unattached surface takes the existing
`dx_present_pal_get` fallback, retaining indexed-desktop realization mapping.
`gdi_dx_dc_bind`, `gdi_raster_palette_color` and `gdi_raster_palette_base` use
that resolver. No cached palette, new reference, global palette mutation, DC
layout, geometry, clip, bitmap selection or host JavaScript change is added.
The existing surface attachment owns the palette across caller Release, COM
views and DC reacquisition. SetEntries remains immediately visible through the
same live palette storage.

The fixture covers two simultaneous held source DCs, live partial SetEntries,
GetPalette/reference release, COM-view locking/replacement/detachment, original
surface survival after view Release, independently selected top-down/bottom-up
DIBs, and native 16/24/32-bit DirectDraw sources. A distinct primary palette
checks attachment precedence and unattached display fallback. Public outputs
cross a VirtualAlloc guest-page boundary with surrounding guards.

Real Node Workers execute public blits at TIDs 2–16 over the loader's shared
memory (TID 1). A separate production `guest-worker.js` and `GuestThreadHost` /
GuestRpc broker execute GetDC, BitBlt, SetEntries and ReleaseDC/reacquisition;
the actual host upload cache and native destination bytes are checked. Its
Worker is joined through production stop/retirement. No palette-only mock,
source replacement or added WAT export participates in acceptance.

## Logical palettes and limits

Microsoft documents [SetPalette](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-setpalette)
as attaching the surface palette for subsequent operations, with attachment
reference ownership. [GetDC](https://learn.microsoft.com/en-us/previous-versions/ms785082(v=vs.85))
provides a GDI-compatible DC and internal lock until ReleaseDC.
[BitBlt](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-bitblt)
converts differing source/destination color formats.

[SelectPalette](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-selectpalette)
selects a logical palette; [RealizePalette](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-realizepalette)
maps it to the device palette and distinguishes memory/display DCs. The repair
does not substitute a selected logical palette for a surface's physical index
table. Tests preserve SelectPalette return/selection, PALETTEINDEX resolution,
source colors after selection alone and existing truecolor realization behavior.
Driver-specific DirectDraw DC realization precedence, arbitrary simultaneous
detach/blit races, browser/GPU presentation and historical Win98 edge behavior
remain unqualified. A real Windows VM is required before extending those
claims; Wine was not used.

One extra caller-mapping probe found existing GetDC rejects a HEAP_SHARED output
pointer with INVALIDPARAMS. That separate defect is retained, unrepaired, and
excluded from this palette qualification. Earlier fixture failures from double
selecting a bitmap and assuming a total rather than interface-local Release
count are also retained honestly.

## Validation and source identity

Exact whole-function reversions of each of the three changed functions, and
their combined reversion, fail the final fixture. Six additional controls fail
for wrong-surface palette, stale entry update, global alias/mutation, missing
attachment reference, wrong stride and missing display fallback. The reference
mutant reaches the intended reference assertions before a later attachment
assertion; it is not represented as a clean full-fixture completion.

Seventeen focused DirectDraw palette/DC/reference/clip, GDI blit/DIB/selected
palette, truecolor/client, Stop and snapshot regressions pass. Node 24.18.1
`flock /tmp/wine-build.lock bash tools/build.sh` and
`node tools/check-load-pe-callers.js` pass. Compiler inputs and tested modules,
all negative/harness failures, native/outer closure receipts, patches and final
publication identities are retained under
`scratch/runs/directdraw-attached-palette-gdi-conversion-20261213T5368/`.

The physical build includes preserved foreign frozen WIP in 09a4/10-helpers;
its module identity is not a clean published-main identity. The uncommitted
5356 `_presentBestDxOffscreen` guard and authority fixture are outside this
change and commit. Both original 5356 scopes remain consumed/parked. These
authored checks make no game-fidelity, overlay or postfix claim. No remote box,
Wine, Telegram, deployment, agent or Codex worker was used.
