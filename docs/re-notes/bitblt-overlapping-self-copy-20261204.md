# Ordinary overlapping self-BitBlt, 2026-12-04

Existing maintained public-handler assertions suffice for this bounded review.
No concrete defect was demonstrated; no production change, new fixture, test
execution or build was needed. This concerns emulated Win32 graphics for original
game scrolling and image movement. Evidence directory:
`scratch/runs/20261204-bitblt-overlapping-self-copy/`.

Microsoft's [BitBlt documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-bitblt)
defines SRCCOPY as copying source rectangle colors to the destination, specifies
logical coordinates/extents and destination-only clipping, and uses a nonzero
return for success. This confirms ordinary API semantics; it is not an observed
Windows overlap reference run. No Wine reference was used.

The decisive maintained test is `test/test-gdi-dib-blit-overlap.js`, last changed
by `b2af3d8da9a9443e748131242f953300883975ac`. It is tracked and unchanged in
the reviewed checkout. Lines 15-54 instantiate the shipped compiled module with
real `createHostImports` and `renderer: null`, load calc.exe as the guest loader
fixture, and invoke public API IDs through an authored x86 stdcall caller and
the real guest thunk. They check bounded return and stack cleanup. This test
does not transform WAT or replace the blit implementation.

Lines 56-74 create 9x7 DIBs through public CreateDIBSection, CreateCompatibleDC
and SelectObject. Lines 118-132 iterate 24/32bpp and top-down/bottom-up storage;
the 32bpp iterations include these same-HDC/same-selected-bitmap SRCCOPY calls:

- Pure rightward overlap: destination (1,0), source (0,0), extent 7x5.
- Leftward/upward control: destination (0,0), source (1,1), extent 7x5.
- Existing downward and downward/rightward companions also exercise the same
  traversal algorithm. No companions were added for this assignment.

The destination clip is [1,1,8,6). The control has a vertical component; it is
not an isolated horizontal-left row. It still asserts leftward movement from
original pixels and exercises the forward branch of the same production
overlap traversal. The pure rightward case exercises its reverse branch.

The oracle at lines 83-100 takes independent copies of destination and source
bytes **before** invoking BitBlt. Expected destination bytes come exclusively
from that immutable source snapshot using coordinate translation (the ordinary
cases have unit scale), never from an already modified expected destination.
It does not reproduce WAT's traversal, fast-path selection or alias handling.
Lines 106-116 compare the entire allocation and tail guards, accumulate any
mismatch, and the final assertion rejects all accumulated mismatches. Distinct
coordinate colors expose source smearing; 32bpp reserved bytes start at zero,
so this bounded proof makes no nonzero-reserved-byte preservation claim.

For a concrete source-only arithmetic check, the initialized RGB row y=1 is
`[610401,620402,630403,640404,650405,660406,670407,680408,690409]` (hex).
The pure-rightward call must leave that row as
`[610401,610401,620402,630403,640404,650405,660406,670407,690409]`.
The separately repainted left/up control must instead produce row y=1
`[610401,640703,650704,660705,670706,680707,690708,680408,690409]`.
These are deductions from the authored pre-copy colors and clip, not newly
executed literal-row fixtures or a Windows capture.

Production routing is `$handle_BitBlt` in `src/09a4-handlers-gdi.wat:465`,
resolving selected bitmap descriptors and calling `$gdi_raster_bitblt` in
`src/10g-gdi-raster.wat:5863`. That raster function recognizes identical backing
pointers and reverses traversal for downward movement or equal-y rightward
movement. Both fast32 and bands32 decline identical backing (lines 4979 and
5283), leaving the overlap traversal; its 32bpp path loads source pixels before
storing destination RGB. Real host presentation registration uses canonical
guest storage in `lib/host-imports.js:3328`. The maintained test includes that
host path, but its renderer-less setup does not prove browser/window Canvas
presentation, Worker transport or gameplay.

Other inspected tests are weaker for this exact question:
`test/test-wat-gdi-raster-handlers.js:263` moves sprites via separate saved
background bitmaps; its title's “overlapping” does not establish self-copy.
`test/test-wat-gdi-bitblt-declines.js:203` asserts an internal decline counter.
`test/test-wat-gdi-bitblt-widen.js:399` has snapshot pixel checks but synthesizes
surface descriptors. None substitutes for the public-thunk DIB test above.
JavaScript convenience blits and software GPU texture copies were not used as
GDI evidence.

Validation boundary: source and official-documentation inspection only, with
reviewed file hashes and relevant foreign binary diff retained in the evidence
directory. There is no fresh runtime PASS and no claim that the current build
artifact matches current WIP source. Existing assertions are sufficient under
the assignment's stop condition, so no redundant execution was performed.
Only this note is committed; all foreign source/test WIP remains unadopted.
No emulator slot, game, browser, download, benchmark, worker or Boat box was
used. Box ID/state/expiry/stop receipt are all null.
