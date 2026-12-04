# Ordinary transparent GDI glyph pixels — 2026-12-04

Run: `scratch/runs/20261204-gdi-transparent-glyph-pixels/`.

This bounded emulator compatibility fixture supports visible game text. It
draws one ASCII `A` in a selected 10×14 top-down 32bpp BI_RGB memory DIB using
the bundled stock OEM_FIXED_FONT (Terminal 8×12), public `SetTextColor`,
`SetBkMode(TRANSPARENT)` and `TextOutA`. No production defect was demonstrated
and no production code was changed.

## Coverage decision

The requested maintained tests were inspected first:

- `test-wat-gdi-default-bitmap-font.js` exercises font selection, metrics and
  successful draws, without a complete destination-pixel oracle.
- `test-wat-gdi-fixed-stock-font.js` already checks Terminal's CP437 vertical
  line in one cell, using private DC-field setters and black-pixel positions.
- `test-wat-gdi-bitmap-text-compat.js` uses an authored solid 8×8 FNT for text
  layout/path coverage, private DC setters and selected destination samples.
- `test-gdi-exttextout-clipping.js` has public x86 dispatch and a complete
  literal oracle for an **empty opaque rectangle**, plus private-setter glyph
  clipping/color checks based on counts and samples.

Related `test-font-indirect-mapping.cjs` and
`test-font-face-input-mapping.cjs` compare complete 32×32 DIBs against literal
Terminal box-drawing-column expectations. Their colored examples install
clipping and invoke dispatch through extra test exports. They do not provide
this ordinary ASCII, stock-font, untransformed-module, x86-thunk draw. One
fixture was added to the existing fixed-stock test; no font/encoding/flag
matrix was added or executed for this task.

## Independent pixel oracle

`fonts/anakron/ANAKRON-v0.3.3.bdf`, U+0041, gives `BBX 6 7 1 0` and seven
authored bitmap rows `10 28 4C FC CC CC CC`, with ascent 10 and cell 8×12.
Those facts give three blank cell rows, the seven ink rows offset one pixel
right, and two trailing blank rows. The test contains a literal 10×14 mask
including a one-pixel DIB border. It does not query the rasterizer, selected
strike, glyph outlines, or a previous draw to construct expected pixels.

COLORREF `0x00563412` must produce BGR bytes `56 34 12` at exactly 24 ink
pixels. Every byte of all 116 other pixels must remain `73 51 39 7b`, including
holes inside the glyph cell and the surrounding border. The unused high byte
of an ink pixel is deliberately unconstrained; there is no new alpha rule.

## Executed boundary and validation

`test/test-wat-gdi-fixed-stock-font.js --transparent-glyph-only` loads a tiny
authored PE with the existing kernel32 fixture, resolves GDI32 exports through
public LoadLibraryA/GetProcAddress, then executes their x86 thunks with
`set_eip`/`run` against the retained, untransformed compiled production module.
All 22 calls check stdcall stack cleanup, argument preservation and stack
canaries. Public CreateCompatibleDC/CreateDIBSection/SelectObject/GetStockObject
establish the target and font; public selection restoration and deletion close
the objects. Direct guest-memory writes seed the DIB and API argument buffers.
There is no private DC-state setup or direct invocation of a GDI handler.

The Node render harness supplies real host imports and the bundled bitmap
fonts through its in-memory VFS. Four host text bind/mask/measure/metrics imports
throw if called; the draw passes without them. The canonical guest DIB is the
asserted output. Canvas presentation, a window message loop, browser output,
real Windows equivalence, other fonts, encodings, clipping, scaling, alignment,
opaque composition and multi-character runs are untested by this fixture.

Focused check: PASS (one draw, 24 colored pixels, 116 preserved pixels, all
560 destination bytes covered except the 24 unused ink high bytes). Locked
full build: PASS. See `focused.log`, `build.log`, `inputs.sha256`, the retained
`tested.wasm`, exact Git identity and relevant foreign/owned patches in the
run directory. Foreign shared-tree changes were neither adopted nor committed.

No game, browser, download, performance run, worker or Boat box was used.
Box ID, state, expiry and stop receipt are all null. Runtime and build
processes exit; emulator/build locks are released and ownership is released
on the append-only board after publication. Free disk remained above 6 GB.
