# Public saved background mode and text colors, 2026-12-04

One bounded Windows 98 emulator compatibility test. Production stayed read-only;
no defect was reproduced against the initial module. Test:
`node test/test-gdi-saved-background-mode-1350.js [module.wasm]` (default:
`build/wine-assembly.wasm`). No optional game or bundled font prerequisite.

Inspected the text, saved DC, selected-font lifetime, fixed-stock-font,
public-font, public-state-format, font mapping and saved pattern-brush suites.
`test-gdi-selected-font-lifetime.js` restores selected font identity but keeps
transparent mode and text color unchanged. `test-wat-gdi-state.js` tests nested
state through internal fields; its text draw only checks that pixels changed.
`test-wat-gdi-fixed-stock-font.js` has literal transparent public glyph pixels
without SaveDC. `test-gdi-pattern-brush-saved-colors-1338.js` restores both colors
and brush origin, but neither changes background mode nor draws text. The
font-mapping suites preserve transparent text while restoring font/clip/color.
No equivalent combined public opaque/transparent/restored-opaque glyph sequence
was found. This adds that single transition, not a font or API matrix.

Microsoft's public contracts:

- [SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
  copies selected objects and graphics modes onto the DC stack.
- [RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
  with -1 consumes the latest saved state.
- [SetBkMode](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbkmode)
  distinguishes opaque background fill from transparent preservation.
- [SetBkColor](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbkcolor)
  supplies the opaque character-cell color;
  [SetTextColor](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-settextcolor)
  supplies glyph ink. Each setter returns its previous value.

The fixture authors a 142-byte FNT 2.0 fixed 8x8 strike containing only A, with
eight literal rows 0x3c. It registers that resource through AddFontResourceA and
selects a matching CreateFontA. It does not derive expected pixels from emulator
font decoding, bundled fonts, host text, or Wine. Host text imports throw.

A top-down 10x10 32-bit BI_RGB DIB has a one-pixel sentinel border. Its inner
8x8 character cell contains 32 ink pixels and 32 background pixels. Before save,
OPAQUE uses COLORREF text 0x00332211 and background 0x00665544. After save, the
fixture switches to TRANSPARENT and colors 0x00998877/0x00ccbbaa. RestoreDC must
restore mode and both original colors. Three draws each compare all 400 bytes
against literal spatial rows, reseeding the whole DIB each time. The transparent
draw proves uncovered pixels retain the sentinel; the restored draw proves the
original background fills them. RestoreDC itself must leave pixels unchanged;
getters verify restored state, and a second restore must fail after consumption.

All API calls use ordinary shipped x86 public thunks resolved by
LoadLibraryA/GetProcAddress, with finite instruction bounds, complete 256-byte
stack preservation, stdcall ESP, EBX/ESI/EDI/EBP checks, and released guest spans.
BITMAPINFO and every guest string have full-content and 16 surrounding guard-byte
checks. The DIB pointer output is compared in full with 16 guard bytes; the FNT
input remains unchanged. Cleanup in finally consumes any remaining save, restores
font/bitmap selections, deletes created objects/DC, removes the font resource
and VFS entry, releases the DLL, verifies zero span cursor/overflow, and frees
all fixture allocations. Cleanup errors fail the test.

Limits: modern Microsoft pages establish API behavior, not a real Windows 98
reference execution. No Wine or Windows VM was run. Exact zero high bytes in
painted BGRX pixels are an emulator regression convention; BI_RGB's unused high
byte is not asserted as a Windows guarantee. No A/W matrix, clipping, scaling,
antialiasing, or arbitrary fonts are qualified. No production fix was needed.

Evidence: `scratch/runs/20261204-refill-1350-gdi-saved-background-mode/`.
The initial focused run passed 48 public calls and all three whole-DIB checks
against module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by the final
focused test (48 public calls, all three 100-pixel draws, ABI and cleanup).
The final module hash matched the initial hash above. Source identity/diffs and
publication status are recorded in that run's logs and result.json.
No benchmark box was created (ID, state, expiry,
create/stop receipt: null). No workers or game routes were launched.
