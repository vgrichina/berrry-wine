# Ordinary public ScrollDC pixel movement: existing coverage

2026-12-04. Emulator compatibility review for scrolling guest game/UI rendering.
Evidence: `scratch/runs/20261204-scrolldc-valid-pixel-movement/`.

The requested existing-coverage stop condition is satisfied by maintained
`test/test-scrolldc-public.js`. No redundant fixture or production change is
needed. This is source review only: no fresh regression, emulator execution,
full build, Windows reference run, or runtime PASS is claimed.

The public boundary is explicit:

- Lines 12–27 compile the canonical full source (or accept an explicit module)
  and load an authored PE with a USER32 ScrollDC import. Lines 37–54 invoke
  actual x86 stdcall thunks resolved by LoadLibraryA/GetProcAddress through
  `e.run`, checking return EIP and stack cleanup. Valid pixel cases use the
  dynamically resolved public ScrollDC thunk; the static import is exercised
  for invalid-HDC rejection only.
- Lines 60–64 select a 16×14 CreateCompatibleBitmap into CreateCompatibleDC.
  Lines 69–88 initialize every pixel with `color(x,y) = 0x110000 + 256*y + x`.
  This unique asymmetric coordinate function is an immutable pre-scroll image
  oracle; it never reads the mutated destination to derive expected pixels.
- One existing ordinary case is the memory DC, zero window/viewport origins,
  no selected clip, delta (+2,+3), scroll [2,2,12,10), explicit clip
  [4,3,10,9), and `outputs=3` (both HRGN and RECT). These selections occur in
  lines 71–99. All rectangles here have positive width and height.
- Its effective destination is [4,3,10,9), 36 pixels. The 24 pixels in
  [4,5,10,9) must equal the original image at (x−2,y−3). Source and destination
  overlap, including pixels on row 5. All 188 pixels outside the effective
  intersection must retain their original values. Lines 134–136 check all
  224 GetPixel results against the immutable function, independently of the
  returned region. This detects overlapping-copy corruption and collateral
  writes outside the effective intersection.
- The 12 exposed pixels form [4,3,10,5), and prcUpdate must be [4,3,10,5].
  Lines 103–122 independently enumerate exposure, query PtInRegion for every
  surface pixel, check the RECT, and enumerate GetRegionData bands including
  an outside border. The output guard is checked. The returned shape is not
  used as the moved/preserved pixel oracle. Clip and preexisting window update
  state are also checked separately (lines 124–133).

`test/test-scrolldc-origins.js` repeats independent coordinate expectations
through public thunks with translated origins and child/system clips. Related
`test/test-gdi-scroll-window-exact-damage.js`,
`test/test-scrollwindow-exact-damage.js`, and
`test/test-gdi-scroll-window-update-output.js` cover the distinct ScrollWindow
and ScrollWindowEx damage contracts; the latter uses literal exposed bands,
GetRegionData/PtInRegion and EqualRgn. They are supporting context, not a
substitute for the maintained ScrollDC memory-DC pixel checks above.

Limits: the existing fixture uses CreateCompatibleBitmap and COLORREF
SetPixel/GetPixel, not an explicit CreateDIBSection or raw 32bpp whole-buffer
comparison. It does not establish DIB storage/alpha/padding correctness or
browser/native presentation. Its pixel assertion also expects old contents
in exposed pixels; that stronger implementation expectation is unnecessary
for this task. Treat those 12 pixels as unspecified for the requested API
proof: only their reported exposure matters. Neither that extra assertion nor
the broad matrix is being extended. The reviewed source establishes coverage
exists, not that today's shared dirty tree passes execution.

Only this note is committed. Focused regression and locked-build gates before
a code commit are inapplicable because there is no code/test change. No slot,
game, browser, download, benchmark, worker, or Boat box was used. Box ID,
state, expiry and stop receipt are null. Foreign WIP remains untouched.
