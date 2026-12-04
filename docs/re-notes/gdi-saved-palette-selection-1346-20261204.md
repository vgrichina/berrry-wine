# Saved logical palette selection — 2026-12-04

Bounded Windows 98 emulator GDI compatibility investigation; production remained
read-only. No defect reproduced. Evidence:
`scratch/runs/20261204-refill-1346-gdi-saved-palette-selection/`.

Inspected `test-wat-gdi-palette.js`, `test-wat-gdi-state.js`,
`test-wat-gdi-bitmap-handlers.js`, `test-gdi-wrapper-signatures.js`,
`test-gdi-dib-scanline.cjs`, `test-gdi-system-palette-span.cjs`, and the public
saved-bitmap and pattern-brush saved-color tests. Existing coverage separately
checks a restored palette handle and selected-palette indexed drawing; it does
not combine a public x86 SaveDC/SelectPalette/RestoreDC sequence with independent
literal drawing results. This adds one sequence, not a palette matrix.

Contract consulted: Microsoft documents that
[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
saves the selected palette;
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
with -1 restores the latest state;
[SelectPalette](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-selectpalette)
returns the previous palette; and
[SetDIBitsToDevice](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setdibitstodevice)
with DIB_PAL_COLORS interprets its WORD color table through the currently selected
logical palette. These explicit contracts suffice for this case; no Windows VM
or Wine reference run was used. Modern documentation is not native Windows 98
empirical evidence.

`test/test-gdi-saved-palette-selection-1346.js` loads the standard tiny PE fixture
and resolves GDI exports using public LoadLibraryA/GetProcAddress. It creates a
3×2 top-down 32-bit DIB destination, selects palette A, saves, selects palette B,
and draws one 3×1 8-bit DIB into the top row. Source indexes [1,2,0] and WORD table
[2,0,1] require both indexing steps. The expected BGR bytes are authored literals:
`ccbbaa003020100060504000`. After restoring, the top row must remain unchanged;
the same indexed source drawn into the lower row must produce palette A bytes
`332211006655440099887700`. Expected pixels are never obtained from a renderer,
GetPixel, a palette query, or another emulator path.

The test checks all 4096 destination allocation bytes at each checkpoint,
complete source/LOGPALETTE/BITMAPINFO inputs and guards, the exact DIB pointer
output and both guards, all generated code/string bytes, both stack guard
regions, argument/return words, stdcall ESP, EBX/ESI/EDI/EBP, and released guest
spans. Cleanup restores the original palette and bitmap, deletes both palettes
and the bitmap/DC, unloads the DLL, verifies zero span overflow, and frees every
test-owned guest allocation. The initial focused execution passed 38 public
calls against module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.

Scope: one ordinary memory DC, uncompressed top-down indexed source, no palette
realization, physical/system-palette mapping, color management, mutation,
deletion while selected, nested saves, browser presentation, game progress, or
performance claim. Test helper exports only allocate/access guest memory and
drive x86 execution; GDI operations use public production dispatch. Shared
foreign WIP is preserved; no production fix or source ownership was needed.

Validation: the focused test passed initially and after
`flock /tmp/wine-build.lock bash tools/build.sh` passed, with the same module
SHA-256 above. Both finite supervised test processes exited 0 with no tracked
leaks. Emulator runs used one of the three global slot locks; the build held no
emulator slot. Evidence records exact commands, receipts, hashes and relevant
foreign source diffs; no module or source-tree copy was made. No Boat box was
created: box ID/state/expiry/stop receipt are null.
