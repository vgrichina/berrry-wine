# Empty ExtTextOutA opaque rectangle, 2026-12-04

This implements the guest Windows graphics API for original game UI rendering.
The ordinary public path passes without a production fix. Evidence:
`scratch/runs/20261204-exttextout-opaque-empty-fill/` (`result.json` published last).

## Maintained assertions inspected first

`test/test-gdi-exttextout-clipping.js` already called empty/null-text
`ExtTextOutA(..., ETO_OPAQUE, rect, 0, 0, 0)`, but used
`test_gdi_dc_set_field` for the background color and sampled only one interior
pixel. Its other drawing makes it unsuitable as an exact whole-image oracle.
`test/test-gdi-exttextout-spacing.cjs` covers zero counts with no opaque rectangle;
its layout/font matrix does not establish this contract. Those legacy assertions
were reviewed as source, not rerun for this task.

## Added and executed control

The new `publicOpaqueEmpty` control in the existing clipping test loads the
ordinary compiled production module, instantiates real `createHostImports` via
`bootRenderHarness`, and loads the small deterministic PE from
`tools/kernel32-native-fixture.js`. `LoadLibraryA`/`GetProcAddress` resolve public
GDI entrypoints; execution enters their x86 thunks with `set_eip`/`run`.
There are no added WAT exports, internal DC setters, host rendering overrides,
or copied JavaScript raster models. Each of the 16 calls also checks stdcall ESP,
argument preservation, and stack guards.

Public `CreateCompatibleDC`, `CreateDIBSection`, and `SelectObject` prepare a
5-by-4 top-down 32bpp BI_RGB memory DIB. All 20 pixels start as the literal word
`0x7b395173`. Public `SetBkColor(dc, 0x00563412)` returns the original white.
Exactly one `ExtTextOutA(dc, 0, 0, 2, rect, 0, 0, 0)` with RECT `(1,1,4,3)`
returns 1. A literal four-row expectation compares all 80 backing bytes: six
pixels become BGRX `56 34 12 00`, and all fourteen surrounding pixels retain
their original four bytes, including the nonzero high byte. Right/bottom edges
are excluded. The selected bitmap and DC are then publicly released.

Focused command (with an ordinary compiled module retained in the run):

```sh
EXTTEXT_OPAQUE_MODULE=<module.wasm> node test/test-gdi-exttextout-clipping.js --opaque-empty-only
```

The successful control held one `/tmp/wine-emu-slot-{1,2,3}.lock`, ran under a
90-second timeout and exited normally. `focused.log` records one case, 16 calls,
80 compared bytes, six filled and fourteen preserved pixels. The required
`flock /tmp/wine-build.lock bash tools/build.sh` passed (`build.log`).

The first attempt deliberately omitted bundled font mounts and returned 0 at
ExtTextOutA before the byte assertion. That fixture setup was corrected to the
normal harness font mounts; its log is retained as
`fixture-missing-font-mount.log`. It does not demonstrate a defect in the ordinary
host configuration. No font variant, encoding, flag or clipping matrix was run.

## Semantics and source-only boundaries

[Microsoft ExtTextOutA documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-exttextouta)
defines ETO_OPAQUE as filling the supplied rectangle with the current background
color; [SetBkColor documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbkcolor)
connects that public setter to ExtTextOut background color and specifies the
previous-color return. These pages were checked on 2026-12-04. The documented
fill rule supplies the expectation; no Wine or Windows reference run was used.

Source reviewed: public `$handle_SetBkColor` and `$handle_ExtTextOutA` in
`src/09a4-handlers-gdi.wat`; generated public dispatch in
`src/09b2-dispatch-table.generated.wat`; `$gdi_native_ext_text_out` in
`src/10f-gdi-dc.wat`; `$gdi_bitmap_text_out` and `$gdi_bitmap_text_fill` in
`src/10b-gdi-font.wat`; DIB record/backing in `src/10a-gdi-bitmap.wat` and
guest DIB translation in `src/10-helpers.wat`. The fill precedes the zero-count
character loop. These source observations do not extend runtime acceptance
beyond the one fixture above.

The tested module and `watx-facts.json` are retained with SHA-256 in `module.json`.
Exact Git identity and relevant binary diffs are retained alongside the owned
test patch; Git is the recovery source. Foreign WAT/host/audio WIP was compiled
as present but neither edited nor committed. Reviewed production/harness/test
pins remained unchanged during the control (`source-check.json`).

No game, browser, download, performance run, worker or Boat box was used. No
Windows VM or physical display was exercised. The byte assertion includes X-byte
behavior of this implementation, not a claim that Win32 specifies that byte.
Box ID, state, expiry and stop receipt are all null. Free `/home` space remained
above 6 GiB; the bounded test/build processes exited and released their locks.
