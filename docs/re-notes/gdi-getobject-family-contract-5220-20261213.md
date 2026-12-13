# GetObjectA/W family contract qualification (5220)

Evidence: `scratch/runs/getobject-aw-whole-family-contract-20261213T5220/`.
This is authored public Windows 98 emulator GDI compatibility work. No game,
private executable, Wine reference run, remote box, or performance measurement
is involved. Windows parity and CI results are unverified.

## Independently reproduced defects and repairs

The authored compact PE uses the ordinary import thunks and
`checkLoadPeEntry(e.load_pe(image.length))`. It creates independent objects
through public APIs. Expected structures are literal values assembled from
creation requests, not copied from GetObject output or private records.

* A valid CreateBitmap DDB returns 0 for `GetObjectA(h,0,NULL)` instead of
  the 24-byte BITMAP sizing result. The same applies to W delegation and
  DIBs. `gdi_bitmap_write_object` now validates the record, answers 24 for
  NULL, then checks output capacity. DIBSECTION is still returned only to
  a non-NULL buffer with capacity at least 84; NULL sizes BITMAP.
* A non-NULL zero-capacity pen buffer returns 16. The gather returns NULL
  for zero bytes, so the existing serializer mistakes it for NULL sizing;
  font paths have the same problem. `handle_GetObjectA/W` retain the
  original pointer distinction after the existing gather. A non-NULL
  zero-capacity query fails without changing its buffer. This enforces the
  existing serializers' insufficient-capacity contract; native partial-buffer
  behavior is not inferred from that emulator regression.
* The initial bitmap from `CreateCompatibleDC` / `GetCurrentObject(OBJ_BITMAP)`
  has public type OBJ_BITMAP but returns 0 to a valid exact-size query.
  `handle_GetObjectA` now serializes the recordless stock bitmap as a 1×1,
  one-plane, one-bit DDB with two-byte scanline and NULL bmBits. W delegates.

Production changes are confined to those three functions in
`src/09a4-handlers-gdi.wat` and `src/10a-gdi-bitmap.wat`. Existing gathering,
256-byte clamp, writeback, provider selection, publication and fault order
remain in place. There is no global reader/span rewrite or new preflight.

The primary public sources are the Microsoft
[GetObject contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getobjecta),
[CreateCompatibleDC default surface](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createcompatibledc),
and [BITMAP layout and scanline alignment](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-bitmap).
These documentation-based repairs are not a fresh Windows 98 measurement.

## Family coverage and boundaries

`test/test-gdi-getobject-family-contract.js` covers created solid/dashed pens;
solid, hatch and null brushes; dynamic A/W fonts; all public classic stock
pens, brushes and fonts; DDB; both positive-height and top-down BI_RGB DIBs;
BITMAP and DIBSECTION forms; dynamic/default palettes; initial stock bitmap;
and invalid/deleted handles. It checks every field, the complete surrounding
buffer, unchanged tail, decoy backing, stdcall stack/code/nonvolatile registers,
span closure, object identity, and ANSI/W delegation. Only opaque bmBits comes
from the independent CreateDIBSection pointer-cell result.

The ordinary matrix requests zero, short, exact and oversized capacities, and
NULL sizing. Every byte split through every serialized structure crosses both
a sparse nonaffine continuation and a valid shared grant boundary. Two actual
512 MiB instances each use TIDs 1..16 and fresh thread-16 rejoins. Cross-authority
writes are inspected through independent authority storage and leave the other
instance's private memory hash unchanged. CP950 scalable-stock LOGFONT values
are checked with an authored CC0 sfnt, preserving existing provider semantics.
All created dynamic objects are retired and queried again. Fault tests run in
fresh isolated processes; no exports are called after an authority exception.

The complete retained-field structs are covered, including their zero fields.
This is not a claim that arbitrary LOGFONT creation requests are fully retained.
The existing creation/serializer implementation discards escapement,
orientation, underline, strikeout, output precision, clip precision and quality;
the older font-indirect test explicitly expects that normalization. Wide face
creation also resolves through the established provider/ANSI representation.
The new test's `--reference-observations` records nonzero requests and raw
responses without declaring those values a Windows oracle. No dependent font
semantic change is made in this assignment.

Extended pens currently share the base LOGPEN serializer and have no owned
user-style array (explicitly documented by `gdi_object_write_pen_brush`). Pattern
brush serialization has no retained public hatch identity; DIBSECTION file-mapping
handle/offset and original compression metadata are not retained either. This
pass does not turn those existing limitations into new native conformance
assertions. Region, DC and metafile objects have no supported GetObject structure
branch; their separate public query APIs are outside this family serializer.

## Exact Windows reference request

Please run an authored public-GDI probe on a real Windows 98 VM (no Wine), with
its Windows build, ACP and display depth recorded. Use both CreateFontIndirectA
and W with face `Authored5220`, height -19, width 7, escapement 123, orientation
321, weight 700, italic/underline/strikeout 1, charset 2, out precision 4, clip
precision 16, quality 3, pitch/family 0x22. Record creation success and raw return
plus every byte of 16-byte-guarded GetObjectA/W buffers for capacities
0,1,28,59,60,61,91,92,93 and NULL pointers at capacities 0/300. Repeat with an
existing installed face to distinguish mapper normalization from substitution.
Do not change the VM's locale. Include stock-font requests at its existing ACP;
CP950 can be a separate existing CP950 VM.

Also record simple and geometric ExtCreatePen (zero styles and a two-entry
PS_USERSTYLE), public type, NULL size, base/exact/oversized output; pattern and
DIB-pattern brush LOGBRUSH hatch identity; and file-mapped/BI_BITFIELDS DIBSECTION
metadata. These answers are needed before extending the retained semantics.
No invalid-handle/bad-pointer precedence, undocumented atomicity, or stronger
fault behavior is proposed.

The tested source tree includes another owner's uncommitted resource helper
work. That continuation was frozen by the coordinator during this task after
its automatic review rejection. This task neither edits nor publishes those
hunks, and makes no clean-published-tree identity claim for a module containing
them. Exact source-input hashes and binary Git diffs identify the tested tree.

## Validation

Canonical and compatibility modules each pass **11,640 cases / 316,967 checks**,
with 32 actual PID/TID pairs, two rejoins and 64 cross-authority cases. Twelve
fresh read/write authority-refusal scenarios (pen, brush, LOGFONTW, DDB,
DIBSECTION and palette) have exactly identical baseline/candidate traces and
published output prefixes. The reconstructed unchanged candidate is byte
identical to the tested module. Exact reversion of all three functions, each
single-function reversion, and three additional mutants (wrong NULL size,
wrong stock width, overwrite past BITMAP) all fail the independent assertions.
Source outside the three owned functions is byte unchanged against the starting
Git version in both edited production files.

Fifteen related suites pass: existing public shared BITMAP/LOGPEN/LOGFONT;
font-indirect mapping; selected font/brush lifetime; WAT font objects, palette,
bitmap, bitmap handlers, straddled output, object-record cache and GDI state;
public pattern-brush lifetime; and the separate complete GetFontData transport
suite (2,376 cases / 153,491 checks). The Node 24.22.1 locked full build and
`node tools/check-load-pe-callers.js` pass. The initial Node 24.18 build's
source-read budget failure and nonblocking slot refusals are retained, alongside
expected baseline/mutant failures. No gate was relaxed. Native process closure,
source identities, recovery patches and the final hash manifest are in the run;
`result.json` is written last.
