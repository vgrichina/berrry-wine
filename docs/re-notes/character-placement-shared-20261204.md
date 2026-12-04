# GetCharacterPlacementA: allocated shared result and glyph output

Run: `20261204-refill-1139-character-placement-shared`.

This investigates Windows 98 game rendering/API compatibility. The fixture
executes x86 inside the emulator; it captures no real-user input. Production
was read-only and foreign work was preserved.

Inspection found no equivalent public compiled-x86 test using actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocations for both `GCP_RESULTSA`
and `lpGlyphs`. `test-character-placement-mapping.cjs` uses direct WAT dispatch
and explicitly mapped sparse memory, not allocated shared-heap authority.
`test-gdi-p0-p1.js` and `test-gdi-public-seven.js` also lack this allocation
route. The existing mapping test's glyph oracle uses character values.

The independent contract is deliberately small:

- [Microsoft GCP_RESULTSA](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-gcp_resultsa)
  specifies a WORD glyph-index array and an input capacity/output glyph count.
- [GetCharacterPlacementA](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcharacterplacementa)
  fills non-null output arrays and documents glyph indices as font-specific.
- The [OpenType cmap specification](https://learn.microsoft.com/en-us/typography/opentype/spec/cmap)
  defines character-to-glyph mapping. In the retained CC0 authored
  `test/fixtures/ttc-ebdt/bitmap.ttf` (SHA-256
  `d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d`),
  the Windows Unicode format-4 segment 65..71 has delta -63 and range offset
  zero: ASCII A maps to glyph **2**, not character value **65**.

Despite its filename, that tiny TrueType font has valid, nonempty simple
outline contours for A. The fixture selects it at -24px; its sole embedded
bitmap strike is 12ppem. No font generation, system font numeric oracle, Wine
reference, game route or browser route is used. Current Microsoft documentation
is the API contract source, not a measured Windows 98 reference capture.

The new `test/test-character-placement-shared-output.js` performs only two
placement calls: linear and actual allocated shared result/glyph buffers,
one counted ASCII A, flags zero, capacity one, every other output pointer null.
It loads a PE, resolves public DLL exports and executes compiled x86 call
instructions. Each result and glyph allocation is 48 bytes; complete active
and inactive allocations, the unrelated 73-byte shared allocation, input,
4096-byte stack guards, stdcall ESP, nonvolatile registers, selected font and
span closure are checked. `nMaxFit` is recorded without a flags-zero oracle;
packed dimensions must be nonzero but have no numeric assertion.

Both transports return glyph **65**, count **1**. The glyph-index assertion
fails independently for each. All other checks pass, including the complete
allocation guards and heap/font/DC/DLL/guest cleanup. The implementation in
`src/10b-gdi-font.wat`, `gdi_character_placement_w`, stores `$character` directly
into `lpGlyphs`; the ANSI handler delegates to that shared A/W helper. Both
functions match HEAD. This is a glyph identity defect on both transports,
not evidence of an allocated-shared output mapping failure.

No production repair was made: the observed defect is in the shared font
helper rather than a disjoint ANSI handler output adapter, and the existing
mapping test explicitly expects character codes for its authored font.
Correcting that semantic oracle and the shared A/W behavior would exceed the
two-file fixture scope and permitted narrow handler repair. The failing new
regression stays uncommitted in the shared tree with its exact new-file patch
in the run directory. Only this independently reviewable note is published.

Evidence retains the tested module, compiler facts, relevant Git diff, target
function identities, finite supervision receipts and logs. An initial fixture
authoring error called a nonexistent `guest_read16` export; its scope exited 1
after successful cleanup. A fresh corrected scope reproduced both glyph
failures, and a further guard-separated run isolated precisely the same two
assertions. These failures are retained and are not reported as passing tests.
The final fixture also verifies A's nonempty simple outline and again fails
only the two glyph-index assertions. Mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed (all build gates).
The tested baseline module SHA-256 is
`ce878dd0e692855a29dc94c06741457324d3709169fa6802e8d550551b7aea42`.
Its compiler facts match 150/152 current inputs: the two later differences
are foreign base-handler/dispatch edits; both placement source fragments
match the tested compiler hashes. This is not a clean-tree qualification.
No emulator slot was held while waiting for the required build lock.
No task boxes were created (box ID, state, expiry and stop receipt are null).
