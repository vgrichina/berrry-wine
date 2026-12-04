# Restored character spacing, 2026-12-04

Run: `scratch/runs/20261204-refill-1417-gdi-save-text-character-extra/`.
Single Windows 98 emulator GDI compatibility investigation; production remained
read-only. No defect reproduced.

Existing coverage inspected before writing the test:

- `test-gdi-exttextout-spacing.cjs` already exercises 72 ANSI/UTF16 spacing,
  explicit-dx and successive-current-position cases using a second rendering
  as oracle. It does not save/restore spacing or use literal glyph pixels.
- `test-gdi-text-measure-spacing.cjs` covers measured extents with extra spacing.
- `test-gdi-position-validation.cjs` already covers public POINT, signed positions,
  boundaries and basic SaveDC/RestoreDC position replacement. That matrix is not
  repeated here.
- `test-wat-gdi-state.js` saves/restores auxiliary character extra through helper
  fields, without text pixels. `test-gdi-saved-background-mode-1350.js` provides
  public text-state restoration and an authored FNT, but no character-extra case.
- The bitmap-text compatibility and DrawText update-CP tests cover additional
  current-position behavior without restored character spacing.

The new test uses ordinary public x86 thunks resolved through LoadLibraryA and
GetProcAddress from the existing minimal PE fixture. It installs its own fixed
FNT 2.0 face (8x8, A rows = 0x3c), blocks host text/measurement fallbacks, and
selects it into one top-down 34x10 32-bit DIB. No game or external font is needed.

Starting at (1,1), it sets TA_UPDATECP and extra +2, saves the DC, changes extra
to +5 and draws AA. All 340 pixels must match the literal changed-spacing image.
Restoring must not repaint; GetTextCharacterExtra must return 2. After clearing
the DIB, AA and then A use ignored explicit coordinates (99,99). The complete
images have ink at x=3..6,13..16 and then additionally x=23..26 on y=1..8.
The public POINT outputs must be exactly `1500000001000000` and
`1f00000001000000`, namely (21,1) and (31,1). The final character extra therefore
contributes to the next visible draw as well as the reported position.

Expectations are authored spatial literals and POINT bytes, not measured widths,
DC field offsets, a renderer comparison, or a recorded emulator output. Every
public call checks bounded return, exact stdcall ESP, EBX/ESI/EDI/EBP, complete
256-byte stack image and thunk bytes. Input buffers, font data, pointer output
and both POINT outputs have full payload and 16-byte guard checks. The entire
DIB includes untouched border and spacing pixels. Cleanup restores selections,
deletes font/bitmap/DC, removes the font resource, unloads GDI32, checks guest
span release/overflow, and frees every guest allocation.

Contract sources: [SetTextCharacterExtra](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-settextcharacterextra)
adds extra to each character and returns the previous value;
[TextOutA](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-textouta)
uses and updates current position under TA_UPDATECP;
[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
and [RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
save/pop state; [GetCurrentPositionEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcurrentpositionex)
writes logical POINT coordinates. These are contract checks, not a real Windows
reference recording. No Wine reference, browser, GPU, game or performance claim.

The first execution reached the first post-restore POINT but failed its font
guard because this test used an over-escaped VFS lookup path. Its cleanup passed
and its native scope closed without tracked leaks. Correcting that test typo
produced a passing 48-public-call run against prebuilt module
`f09e084381fabd13fc7f8c6a3357821ec3fe23f5842888306991317331b4c88c`.
The initial failure is retained, not counted as a pass. Shared source WIP means
module-to-source provenance is not atomic; the evidence records the inspected
HEAD, relevant working diff and actual loaded module hash without claiming an
isolated source build. No source/module/media copies were made.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed,
then the new 48-call test passed again on the same module hash. The existing
saved-background-mode test (48 public calls) and 72-case exttextout-spacing test
also passed against that module. All four supervised scopes closed with
`leaked:false`; the initial typo remains the one failed scope. The build's
sampled free-space minimum was 6,027,988,992 bytes, above 6,000,000,000.
Each runtime held one available emulator flock; no runtime held a slot while
waiting for the build lock. No workers or Boat boxes were created: box ID,
state, expiry and stop receipt are null. Evidence contains recovery patches,
logs, supervisor receipts and final metadata; it is below the 8 MiB task limit.
