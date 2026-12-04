# One ExtTextOutA clipped glyph boundary

This checks the emulated Windows graphics API used by original games. Existing
`test/test-gdi-exttextout-clipping.js` counted dark pixels using private DC
setters; its public control only covered empty-text ETO_OPAQUE. The independent
Terminal A literal in `test/test-wat-gdi-fixed-stock-font.js` covered transparent
TextOutA without clipping. Neither proved an exact clipped glyph boundary.

Added one ETO_CLIPPED case to the existing clipping test, reusing its public x86
LoadLibraryA/GetProcAddress call harness. Public CreateCompatibleDC,
CreateDIBSection, SelectObject, GetStockObject(OEM_FIXED_FONT), SetTextColor,
SetBkColor and SetBkMode configure a selected top-down 10×14 32bpp BI_RGB DIB.
ExtTextOutA draws one Terminal A at (1,1) with RECT [3,6,7,9). The rectangle
cuts actual ink on all four sides. The literal is transcribed from the same
authored ANAKRON U+0041 source as the stock-font test, without reading the
implementation's decoded glyph or using another draw as an oracle.

Every DIB pixel is checked: 8 visible ink pixels have RGB 12/34/56; 132 other
pixels preserve all four original bytes 73/51/39/7b in storage order, including
16 rejected ink pixels and 4 clear cells inside the rectangle. Right x=7 and
bottom y=9 ink are excluded while x=6 and y=8 ink remain visible. Glyph high
bytes are deliberately unconstrained. Host text imports throw if called.
The harness checks x86 stdcall stack cleanup, arguments and guards on all
24 public calls; public selection restoration and object/DC deletion finish
the case. No GDI WAT defect was observed or production code changed.

Validation and recovery evidence: `scratch/runs/20261204-gdi-clipped-glyph-boundary/`.
The focused command is `node test/test-gdi-exttextout-clipping.js --clipped-glyph-only`;
the complete existing test also runs the new case by default. Both were run
under emulator flock slots. The public controls used the retained `tested.wasm`
through EXTTEXT_OPAQUE_MODULE; the legacy harness compiles current source.
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Logs, module hash,
base Git identity and binary patches record the tested shared checkout;
foreign work was not adopted. No Windows, browser, device, game or performance
claim is made. No Boat box: ID/state/expiry/stop receipt are all null.
