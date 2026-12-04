# Public right/baseline Terminal A pixels — 2026-12-04

This verifies emulator rendering compatibility for original Windows games.
Production rendering and dispatch dependencies were read-only.

The existing tests were inspected first: `test-wat-gdi-fixed-stock-font.js`
already has a literal whole-image public Terminal A at default left/top;
`test-gdi-exttextout-clipping.js` has public literal clipped A pixels;
`test-wat-gdi-bitmap-text-layout.js` covers bitmap DrawText alignment using
private setup and selected pixel probes; `test-wat-gdi-text.js` covers tabbed
layout; `test-gdi-exttextout-spacing.cjs` compares successive production draws.
A search of JS/CJS tests found no equivalent public SetTextAlign
TA_RIGHT|TA_BASELINE plus TextOutA literal whole-image case.

`test/test-gdi-text-alignment-pixels.js` adds exactly one case. It compiles the
canonical source module without extra WAT (or accepts GDI_ALIGNMENT_MODULE),
loads the existing authored PE fixture, resolves GDI through LoadLibraryA and
GetProcAddress, and executes the public x86 thunks with bounded dispatch and
stdcall argument/stack guards. It selects a top-down 16x18 32-bit BI_RGB DIB
and public OEM_FIXED_FONT, sets transparent background and text color, checks
default GetTextAlign=0, SetTextAlign(26)'s previous value=0 and GetTextAlign=26,
then performs one TextOutA of A at (12,13).

The independent spatial oracle uses the documented Terminal 8x12 cell, ascent
10 and descent 2 in `docs/bitmap-font-review.md`, and the literal U+0041 in
`fonts/anakron/ANAKRON-v0.3.3.bdf`: DWIDTH 8, BBX 6 7 1 0, rows
10 28 4C FC CC CC CC. Right alignment gives cell x=12-8=4; baseline gives
cell y=13-10=3. Ink starts at row 6 and ends at row 12; columns span 5..10.
The full 16x18 literal mask asserts all visible BGR bytes: 24 exact ink
pixels and 264 background pixels with all four original bytes preserved.
Only ink's unused BI_RGB high byte is unconstrained. No production rendering,
measurement, private state setter or runtime font decoder supplies expectations.
The selected objects are restored and the created bitmap/DC deleted.

Validation: `node test/test-gdi-text-alignment-pixels.js` passed (27 public
calls); `flock /tmp/wine-build.lock bash tools/build.sh` passed; the same
focused test also passed against the retained built module. Evidence run:
`scratch/runs/20261204-gdi-text-alignment-pixels/` (logs, exact Git/diff,
owned-file patch and retained tested module; result.json published last).

Limits: one ordinary ANSI glyph, alignment combination and interior reference
point, with the bundled compatible Terminal substitute. No claim about original
Microsoft font pixels, native Windows execution, other alignment combinations,
Unicode, transforms, clipping or game execution. No production defect observed
and no production fix. No games, browser, performance, Boat boxes or workers;
box ID/state/expiry/stop receipt are all null.
