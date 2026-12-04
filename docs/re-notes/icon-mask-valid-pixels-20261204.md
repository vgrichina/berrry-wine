# Desktop icon AND-mask and alpha review — 2026-12-04

No concrete reachable defect established in valid original icon transparency.
No production or maintained-test change. Evidence:
`scratch/runs/20261204-icon-mask-valid-pixels/` (`check.cjs`, `check.log`,
`checks.json`, source pins and relevant binary diffs; `result.json` written last).

## Actual caller contract

In this checkout the requested `decodeIconDIB` equivalent is the private
`iconImageRgba` in `lib/resources-icon.js`. `extractIconRgba` reads the first
PE/NE RT_GROUP_ICON, chooses an image with its historical desktop size/depth
score, obtains RT_ICON and calls that decoder. `extractIcoFileRgba` applies
the corresponding desktop selection to a loose ICO and uses the same decoder.
It accepts INFO headers of at least 40 bytes, halves the doubled height and
delegates color decoding to `lib/dib.js:parseDIB`, then applies transparency.

`index.html` calls `loadAppIcon`: manifest/pre-extracted PNG first, executable
fallback through `fetchIconDataURL` → `extractIconRgba` → canvas data URL.
`lib/media-import-ui.js` uses `iconDataURLFromBytes` for imported executables;
`lib/browser-shell.js` uses that helper or `icoDataURLFromBytes` for shortcut
icons. `tools/extract-app-icons.js` uses the PE/NE extractor and optionally the
loose ICO extractor to generate checked-in desktop artwork.

The guest shell import in `lib/host-imports.js` instead uses
`createIconResourceExtractor`. That returns packed DIB bytes from PE/NE/ICO;
WAT materializes and owns HICON. It does **not** call this RGBA decoder. These
checks do not establish guest DrawIcon/DrawIconEx behavior.

## Coverage and finite checks

Existing `test/test-icon-extract.js` checks real PE/NE dimensions, opacity and
color-count sanity, compares desktop PNG pixels to extraction, and stubs loader
routing. `test/test-app-icon-assets.js` checks generator/manifest staleness.
Those asset comparisons use the same decoder as their oracle and do not supply
an independent mask/alpha matrix. They were inspected, not run: this task does
not need corpus reads or generated captures. Guest icon suites were inspected
only; no WASM or game execution. The prior DIB conversion fixtures and active
GDI palette-update work were not rerun or edited.

Six tiny authored, uncompressed INFO icon images were checked with literal,
independent complete top-to-bottom RGBA expectations:

| Image | Content checked |
| --- | --- |
| 9×2, 1-bit | All four XOR/AND combinations; byte crossing, padded AND rows, distinct bottom-up rows |
| 9×2, 4-bit | Full 16-entry palette, indexed RGB plus AND transparency |
| 9×2, 8-bit | Full 256-entry palette, indexed RGB plus AND transparency |
| 3×2, 24-bit | Padded color rows and AND rows; distinct colors/orientation |
| 3×2, 32-bit, all alpha zero | Mask fallback restores opaque pixels and clears masked pixels |
| 3×2, 32-bit, mixed alpha | Any nonzero alpha preserves the entire alpha plane, including 0/1/128/255; AND is ignored |

Each image passed through the public PE, NE and ICO extraction functions:
18 complete RGBA results PASS, with dimensions, raw resource selection and
input immutability also asserted. PE/NE wrappers are authored resource containers,
not executed applications. The actual `loadAppIcon` missing-PNG fallback was
also exercised with authored PE bytes and a stub canvas observing exact RGBA.
This verifies the buffer handed to canvas, not browser compositing or PNG encoding.

## Limits and rejected hypothesis

For monochrome pixels, AND=0 produces opaque XOR black/white; AND=1/XOR=0
preserves the destination and is representable as transparency. AND=1/XOR=1
requires destination inversion, which a standalone RGBA image cannot express.
The extractor emits transparent white there. This is a desktop extraction
limitation, not evidence that guest drawing regressed. Colored nonzero XOR
with AND=1 similarly requires destination-dependent logic; the host emits a
transparent pixel. RGB under alpha zero is retained in these byte expectations.

The mixed-alpha check documents the supported host extraction policy. It does
not claim Win98 supported alpha blending or validate it against Windows.
No real Windows reference run was used; no Wine reference behavior was used.

An initial code-reading hypothesis concerned mask offsets with a shortened
`biClrUsed` palette: `parseDIB` honors it, while this mask locator assumes a full
palette. It was excluded **before authoring or running such an image** because
the period [Microsoft Icons specification](https://learn.microsoft.com/en-us/previous-versions/ms997538(v=msdn.10))
lists the usable ICONIMAGE header fields and requires the others to be zero.
That source also describes the doubled height and destination AND then XOR
operations. This task does not broaden the accepted original format or fix
an unproven extension. Static documentation was consulted on the web; no media,
game binary or tool was downloaded.

## Closure

Only this note is published. Source and existing-test pins and relevant foreign
diffs were preserved. No build was required for this note-only result. Authored
fixtures exist as the retained finite Node generator; it creates no temporary
files, timers or subprocesses. The board watcher is retired before closure.
No emulator/browser/game/capture/benchmark/Boat run or worker was created.
All box identity, state, expiry, creation/deletion and stop-receipt fields are
null in the scoped result. Disk remained above 6 GB.
