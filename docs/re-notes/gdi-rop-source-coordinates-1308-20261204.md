# BitBlt source extents with nonzero DC origins

Run: `scratch/runs/20261204-refill-1308-gdi-rop-source-coordinates/`.
This is Windows 98 emulator GDI compatibility engineering. No Wine reference,
game binary investigation, browser, deployment or benchmark box was used.

The public [BitBlt contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-bitblt)
defines cx/cy in logical units for both rectangles, allows differing DC
transformations to stretch/compress, and defines SRCINVERT as source XOR
destination. This test uses positive integer scaling, with COLORONCOLOR set.
There is no claim of a real Windows 98 VM reference run.

Inspected coverage: `test-gdi-bitblt-mapping.cjs` uses SRCCOPY and equal
positive scales; `test-bitblt-bounded-clipping.js` covers ROPs, clipping and
self copies, but its translation case moves only the destination;
`test-bitblt-complex-clip-pixels.js` uses one SRCCOPY with no mapping;
`test-gdi-dib-blit-overlap.js` covers SRCCOPY overlap and mapped StretchBlt;
`test-wat-gdi-bitblt-widen.js` tests descriptor-level fast/fallback agreement
and destination surface origins. None supplies this unequal-scale public
BitBlt source-dependent literal consequence.

The single regression uses two top-down 4x3 32bpp DIBs. Destination viewport
origin (1,1) and x scale 2 map logical (0,0), size 1x1 to device (1,1), size
2x1. Source viewport origin (2,1) with identity scale maps the same logical
rectangle to device (2,1), size 1x1. The source pixel is 0x010203; its adjacent
poison pixel is 0x0a0b0c. Destination inputs 0x112233 and 0x445566 must become
literal 0x102030 and 0x455765. Before the fix only the second pixel was wrong:
0x4e5e6a, demonstrating the adjacent source read.

`$handle_BitBlt` mapped both origins but passed destination device extents to
the raster kernel as the source extents too. The exact-function patch computes
source device extents before replacing source logical origins. A source-reading
ROP with unequal mapped extents uses the existing stretch kernel; equal extents
retain the BitBlt kernel. The deferred opaque-source bounds check receives the
actual source extents. No raster kernel or internal adapter was edited.

Validation: mandatory locked prerequisite and final builds passed. Baseline
module SHA-256 `687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`
failed the expected pixel assertion, while source preservation, ABI and cleanup
completed. Fixed module SHA-256
`fb5165c2ca378d9da7c8c2d8a64d719d0d31079ce9976d5944d84434f5446e61`
passed: 32 public calls, one BitBlt, entire 4096-byte source and destination
pages, full header/pointer guards, full 4096-byte stack, unrelated allocation,
stdcall ESP, nonvolatile registers, zero span cursor/overflow, GDI unselection,
bitmap/DC deletion, DLL unload and guest allocation cleanup. Existing
`test-bitblt-complex-clip-pixels.js` passed (30 calls, one BitBlt), and
`test-gdi-dib-blit-overlap.js --live-pixel-copy` passed (14 calls, nine guest
stores). The latter is only its ordinary copy/recopy subset, not the overlap
matrix. All ran under one available global emulator lock, after build locks
were released. No new test matrix was added.

Limits: only this positive x expansion and RGB XOR consequence was newly
tested. Unequal-scale compression, other ROPs, negative scales, internal HDC
adapters, browser presentation and game behavior are untested by this task.
Existing clipping/mapping/self-copy suites were inspected; their full matrices
and browser routes were not run.

Ownership was initially only this note and the regression test, with production
read-only. After reproduction it expanded to exactly `$handle_BitBlt` in
`src/09a4-handlers-gdi.wat`; other functions in that file contain foreign WIP.
The mixed source file is deliberately left uncommitted. The evidence retains
`own-production.patch` for just this function, plus baseline/current relevant
Git diffs and owned new-file patches. Only the ready test and this note are
committed/published. Recover production by using the recorded baseline Git
commit plus relevant diff and the function patch, then building normally;
no module or source-tree copies were made. See result.json for publication,
resource closure and precise evidence-check limitations.

## Completion, 2026-12-04 17:51

Run: `scratch/runs/20261204-refill-1751-gdi-rop-complete/`.
The latest board successor check found no published production repair. This
task adopted only the released `$handle_BitBlt` function change. The existing
literal pixel fixture is byte-for-byte unchanged from `44b55c33c`; no test
matrix or oracle was added or weakened.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed after
an initial build scope was stopped by its disk monitor at 5,954,613,248 free
bytes. That interrupted build is UNKNOWN, not a pass. Free space recovered
before the successful fresh build. An isolated compile was also stopped before
runtime because it had acquired an emulator slot while the build was queued;
its later validation ran after the build scope closed. No failed assertion
was retried.

Canonical module SHA-256
`58955c71e4abc9e453f8e2a5b8ec0784aae6a151b21b347ffeae006778784629`
passed the unchanged 32-call regression. The compatibility module passed the
same fixture. Build provenance verified all 152 compiler inputs. Adjacent
unchanged suites passed: bounded clipping/ROPs (2,408 cases, 211,175 calls),
complex clipping (30 calls), the full DIB overlap suite (824 blits, 8,694
calls), and the source-origin/reflection transition (35 calls). These are
Node guest-API checks, with no browser or game presentation claim.

An in-memory compile of Git `fef2357eb4145e1f1769da9445a5bce9d2bc876f`
plus only this BitBlt function also passed the unchanged literal fixture.
This establishes that the WAT repair does not require the other uncommitted
WAT changes; host JavaScript still came from the shared checkout. No source,
module or media copies were retained. Publication includes only this function
hunk and this completion note; the dependent fixture is already published.
Foreign GDI region, font, pixel and bitmap work remains untouched. Final
publication receipts, interrupted scopes, exact patch, resource release and
the global evidence check's unrelated failures are recorded in the new run.
