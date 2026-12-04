# ExtFloodFill surface connected pixels — 2026-12-04

One bounded Windows 98 emulator compatibility check, using a tiny authored
two-color DIB. Production remained read-only; no defect was reproduced.

Existing coverage was inspected first: `test-wat-gdi-raster-handlers.js`
samples a surface-fill interior and exterior through test adapters, plus a
hatch case. `test-gdi-border-floodfill-pixels.js` checks an entire public
border-mode result. Neither checks the complete public surface-mode region
and preservation of disconnected pixels of the same target color.

The [public ExtFloodFill contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-extfloodfill)
defines surface mode by the supplied color and fills adjacent matching areas
with the current brush, returning nonzero on success. The fixture uses
`FLOODFILLSURFACE=1`, identity mapping and an ordinary memory DC. The current
documentation's minimum OS table is not a Windows 98 reference execution.

Run `node test/test-gdi-extfloodfill-surface-1248.js [module.wasm]`; the default
is `build/wine-assembly.wasm`. The existing authored PE builder loads no game
or external reference binary. Ordinary x86 PUSH/CALL/RET code resolves GDI
exports with public LoadLibrary/GetProcAddress thunks; no test-call adapters,
private DC mutation, source substitutions or host raster overrides are used.

The top-down 7×6 BI_RGB DIB begins with only colors A and B. The independent
literal oracle changes six connected A pixels to F; the other A islands
remain behind B barriers:

```text
before    after
BBBBBBB   BBBBBBB
BAABAAB   BFFBAAB
BABBAAB   BFBBAAB
BAAABAB   BFFFBAB
BBBBBBB   BBBBBBB
AABAABA   AABAABA
```

All 42 RGB values are checked, and all four bytes of each of the 36 unchanged
pixels are compared with the authored input (144 bytes). Painted BI_RGB alpha
bytes are deliberately unconstrained. The complete BITMAPINFO input and its
guards, and the complete returned bits pointer with guards, remain unchanged
after filling. COLORREF and packed DIB RGB use deliberately asymmetric colors
to expose red/blue confusion.

Every public call checks the bounded return, exact stdcall stack cleanup,
stack sentinels, argument words, EBX/ESI/EDI/EBP and zero retained guest spans.
The fill's net live heap allocation count is unchanged. Successful cleanup
restores selected objects, deletes the brush, bitmap and DC, unloads GDI,
frees authored guest allocations and closes harness disk/audio resources.
Failure terminates the finite test process; it does not reuse runtime endpoints.

Evidence: `scratch/runs/20261204-refill-1248-gdi-extfloodfill-surface/`.
The initial and post-build focused runs passed 20 public calls each. The
required locked build passed; the existing public border test passed 19
calls against the same module. Module SHA-256:
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.

Scope limits: one top-down 32-bpp DIB, one solid brush and one successful
surface fill. No clipping, mapping, hatch, palette, other bit depth,
invalid-argument, browser/gameplay or performance claims. No Wine or Windows
reference execution, boxes, media/module/source copies or deployment.
