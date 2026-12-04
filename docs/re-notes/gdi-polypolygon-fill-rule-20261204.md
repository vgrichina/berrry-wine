# Public PolyPolygon, 2026-12-04

Run: `20261204-refill-0933-gdi-polypolygon-fill-rule`.

This is GDI compatibility engineering inside the Windows emulator. No game,
Wine reference, browser route, Windows VM, or benchmark box was used.

The existing `test-wat-gdi-public-bitmap-region.js` exercises
`CreatePolyPolygonRgn` using handler adapters and three point-membership
assertions. `test-gdi-fillpath-nested-hole.js` exercises public `FillPath` with
literal pixels. Neither calls public `PolyPolygon`; no equivalent was found.

The baseline module (SHA-256
`f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`)
returned zero from public x86 `GetProcAddress(gdi32, "PolyPolygon")`.
The fixture unloaded its DLL and released guest allocations before reporting
that failure. The API table and source likewise lacked this entry.

[Microsoft's PolyPolygon contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-polypolygon)
specifies four arguments, logical coordinates, automatic figure closure,
the selected pen/brush and fill mode, and unchanged current position.
[ALTERNATE](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setpolyfillmode)
uses parity across polygon edges.

The repair appends the public API identity and reuses the existing closed-path
recording, combined region fill, and outline rasterization. It validates counts
before drawing, reads guest LONGs with the canonical translator, releases
temporary allocations, appends to an open caller path, and preserves a closed
caller path during immediate rendering. Selected-object guards are unchanged.

The new fixture makes one PolyPolygon call with three four-point figures:
outer `[1,8) × [1,7)`, same-direction inner `[3,6) × [2,5)`, and separate
island `[9,11) × [4,6)`. Its 12 × 8 top-down DIB has an asymmetric literal
three-color background and distinct alpha bytes. The independent literal
image requires 37 painted pixels, nine hole pixels and 50 exterior pixels;
all 236 bytes in the unpainted pixels must remain exact. Painted BI_RGB alpha
is unspecified. The fixture checks actual x86 CALL/stdcall cleanup,
nonvolatile registers, stack guards, immutable POINT/count inputs, current
position, retained closed path, selected-bitmap deletion refusal, balanced
temporary heap allocations, span release, and GDI/DLL/guest-allocation cleanup.

Evidence, module hashes, exact relevant Git diffs, owned patches, test logs,
finite process receipts and final disposition are retained in the run folder.

Validation passed on module
`937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`:
the new fixture (44 public calls), existing FillPath hole fixture, selected
bitmap and selected font lifetime fixtures, and the mandatory locked full
build. All 152 compiler-input hashes matched the retained facts at evidence
capture. The initial build's ESP-checker formatting failure and an intermediate
fixture heap assertion that counted its own retained x86 call stub are both
preserved; each scope closed before the corrected fresh run.

Only this independent note is committed. The repair, API-generated additions
and dependent fixture remain uncommitted in the shared tree: the handler file
contains unrelated foreign edits, which an explicit whole-path commit would
include. `own-handler.patch`, the three API-file patches and the new-fixture
patch preserve the bounded change without taking those foreign edits.
