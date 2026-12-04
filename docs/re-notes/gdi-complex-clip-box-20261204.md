# Public GetClipBox under a viewport origin

Run: `20261204-refill-gdi-complex-clip-box`.

No production defect was demonstrated. The new focused public x86 fixture
`test/test-gdi-complex-clip-box.js` checks the original-game repaint API path
without an original game route. No production getter, clip, selected-object
guard or union pin was changed.

Coverage review first read `test-wat-gdi-region.js`, the clip/save section of
`test-wat-gdi-state.js`, `test-gdi-dc-origin-pixels.js`,
`test-rect-visible-input-mapping.cjs`, and the saved clip drawing sequence in
`test-font-indirect-mapping.cjs`. These provide private clip algebra, public
origin pixels, visibility mapping and saved rectangular clip drawing, but no
equivalent public GetClipBox complexity/bounds sequence with a viewport origin
and an excluded interior hole.

[GetClipBox](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getclipbox)
specifies the tightest visible bounding rectangle in logical units and
NULLREGION, SIMPLEREGION and COMPLEXREGION for empty, one-rectangle and
multiple-rectangle regions.
[IntersectClipRect](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-intersectcliprect)
uses logical input and excludes the bottom/right edges.
[ExcludeClipRect](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-excludecliprect)
subtracts logical input and retains its bottom/right edges. These primary
official contracts establish the fixture oracle. The docs do not specify a
canonical position for an empty box: the fixture asserts empty dimensions,
not an invented all-zero rectangle or an implementation-derived position.

The fixture resolves GDI32 exports using production LoadLibraryA/GetProcAddress,
then executes x86 PUSH/CALL/RET through the normal interpreter and public
thunks. Every call checks stdcall ESP, argument retention, stack canaries and
EBX/ESI/EDI/EBP. Every GetClipBox checks eight guard bytes on each side.

A top-down 10x8 32-bit DIB uses viewport `(2,-1)` in MM_TEXT. Literal logical
bounds are `[-2,1,8,9]` initially, then `[-1,2,6,7]` after intersection.
Excluding `[1,3,4,5]` produces COMPLEXREGION with the same outer bounds.
SaveDC brackets a right-strip intersection `[4,2,6,7]`, which returns
SIMPLEREGION; RestoreDC returns the complex hole and original bounds.
Excluding the entire outer rectangle returns NULLREGION. Each of the five
clip states is independently corroborated by public PatBlt WHITENESS against
an explicit eight-row pixel diagram, comparing all 80 DIB pixels, including
untouched background. No private clip state or region-band computation is
used to construct expectations. The bitmap is deselected and deleted and the
DC is deleted through public APIs.

The first launch failed before guest execution because the new test's optional
module environment variable had a typo. Its closed supervisor receipt and log
are retained; the corrected run passed 37 public calls, six box queries and
400 literal pixels. This is coverage for the exact getter/clip span above;
it makes no claim about scaling, arbitrary regions, window occlusion or an
original game's execution. Evidence includes exact relevant Git diffs,
owned new-file patches, module/facts and finite supervision receipts. No
workers, browser, Wine reference or Boat box were used; all box fields are null.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed,
as did the public origin-pixel, selected-font-lifetime and
selected-bitmap-lifetime controls using the retained module. Its recorded
compiler facts match the current getter/clip/selected-object source inputs.
The focused test is discovered automatically by the normal unit tier.
