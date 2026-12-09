# GetDIBits indexed color readback, 2026-12-04

One ordinary public compiled i686 guest now checks 8bpp indexed DIB expansion
to bottom-up 24bpp BI_RGB. This is emulator compatibility coverage for guest
game rendering. No production source was changed.

Coverage checked first:

- `test/test-dibits-stack-mapping.cjs`: public stack/argument mapping plus
  `publicPaddedColor`, whose literal bottom-up 24bpp case has a **32bpp** source.
- `test/test-gdi-dib-scanline.cjs`: indexed source cases request **1bpp** output,
  with black/white synthesis, scanline/orientation and palette-usage coverage.
- `test/test-gdi-dib-color-table-span.cjs`: indexed table retrieval/mutation and
  BitBlt rendering, without GetDIBits indexed-to-24bpp readback.
- `test/test-wat-gdi-palette.js`: indexed-to-indexed DIB_PAL_COLORS output.
- `test/test-wat-gdi-raster-handlers.js`: canonical scanline conversion and
  BITMAPCOREINFO round trips, without this public indexed literal-color contract.

The focused addition is `test/test-getdibits-indexed-color-readback.js`. It
compiles a tiny freestanding C guest using clang/llvm-dlltool/ld, loads its PE
in the normal render harness with an unmodified production Wasm module, and
executes the compiled guest through its ordinary GDI imports. No handler exports,
test-only WAT or alternate raster paths supply an output oracle.

Update 2026-12-09 (issue #43): CI and most hosts have no llvm-dlltool or
`ld -mi386pe`, so the test failed before reaching the emulator. It now drives
the same six public GDI calls through GetProcAddress thunks from the
deterministic `tools/kernel32-native-fixture.js` PE, writing the identical
guarded report block; every assertion on headers, guards, rows and source
bytes is unchanged. `buildFixture` and the clang guest are gone.

The top-down 3x2 source uses physical bytes `01 03 05 d7 / 02 04 06 e9`;
the last byte of each source row is padding. Eight caller-supplied RGBQUADs
have asymmetric channels; the six used entries are neither gray nor symmetric
under red/blue exchange. The source is selected only during setup and is
deselected before the sole GetDIBits call (start 0, count 2, DIB_RGB_COLORS).
Independent literal visible output rows, in bottom-up physical order, are:

```
23 42 e1  ef b4 29  19 d5 c6
33 22 11  67 a1 45  b7 31 82
```

The test asserts return 2, the output 24bpp BI_RGB header with image size 24,
complete before/after guards around the output/header/caller palette/bits-pointer
allocations, unchanged caller source header and RGBQUAD palette, and unchanged
source indices plus source row padding. Output stride is 12; its three padding
bytes per row are deliberately unspecified. The compiled guest returns normally
with a balanced stack and preserved return address/upper guard, then its bitmap
and DC have both been deleted successfully. This is one case, not a format matrix.

Validation passed:

- `flock -w 60 /tmp/wine-emu-slot-1.lock timeout 90s env GETDIBITS_INDEXED_MODULE=build/wine-assembly.wasm node test/test-getdibits-indexed-color-readback.js`
- `flock -w 60 /tmp/wine-emu-slot-1.lock timeout 90s node test/test-getdibits-indexed-color-readback.js`
- `flock -w 120 /tmp/wine-build.lock bash tools/build.sh`
- Existing `test/test-dibits-stack-mapping.cjs --padded-color-only`, using the
  normal build module under the same emulator slot lock.

Evidence: `scratch/runs/20261204-getdibits-indexed-color-readback/`. The retained
build module SHA-256 is
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
The direct canonical compiler module SHA-256 is
`72a8bff257864ac03c354b5130f56c2c3dbd5e8b62215e735e172c4619bb8f70`;
the build tool additionally stamps its artifact. Both tested routes passed.
The deterministic guest PE SHA-256 is
`6b6d22722479734c6fb6bd8d3a67c3ed620ebeeb0a86b4a73d3213bfe041f436`.
Logs retain the complete returned report. Git commit identity, exact relevant
foreign working-tree binary diff, owned new-file patches, and compressed modules
support recovery; rebuild the PE with the exported `buildFixture(directory)`.
Relevant foreign diffs were byte-identical before/after and remain unadopted.

No production defect was observed. No Windows/Wine reference, game, browser,
download, performance run, worker or Boat box was used. Box ID/state/expiry/stop
receipt are all null. All finite runtime/build processes exited; slot/build locks
were released. Free disk remained above 6 GiB.
