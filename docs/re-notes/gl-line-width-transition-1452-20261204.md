# Public aliased line-width transition, 2026-12-04

Windows 98 emulator compatibility coverage, production read-only. The missing
case is an explicit public `glLineWidth(1)`, `glLineWidth(3)`,
`glLineWidth(1)` sequence with identical finite geometry and literal whole RGBA
images. Prior 1445 left no corresponding test or note on disk.

Coverage inspection found internal packed-draw width/count checks and
`glPushAttrib`/`glPopAttrib` restoration in `test-gl-software-lines.js`, invalid
width retention in `test-gl-software-point-raster-contract.js`, and a public
stipple transition fixed at width 1 in `test-gl-line-stipple-transition-1420.js`.
None supplies this temporal public width transition with whole-image coverage.

`test/test-gl-line-width-transition-1452.js` resolves exports through
`LoadLibraryA`/`GetProcAddress` and executes guest x86 stdcall stubs. The public
API table defines `glLineWidth` as one 32-bit argument; the test passes IEEE
float bits and checks `GL_LINE_WIDTH` through guarded `glGetFloatv` output.
The host override admits the WAT-owned mode query and rejects host GL batches;
the test exercises the WAT software path with GPU streaming disabled.

The oracle follows [OpenGL 1.1 section 3.4.1](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf):
axis-aligned segments omit the final endpoint; an odd wide line replicates
fragments along its minor axis. Width 3 support is an emulator compatibility
expectation already covered internally, rather than a universal requirement
for all OpenGL implementations. Exact half-integer pixel-center endpoints avoid
diamond-boundary ambiguity. Identity matrices and a 16 by 16 viewport map all
coordinates exactly. Readback rows are bottom-up. No diagonal oracle is used.

Four separated segments remain identical in each draw:

| Color | Window endpoints | Width-1 coverage |
| --- | --- | --- |
| Red | (2.5, 3.5) to (6.5, 3.5) | x=2..5, y=3 |
| Green | (6.5, 11.5) to (2.5, 11.5) | x=3..6, y=11 |
| Yellow | (10.5, 2.5) to (10.5, 6.5) | x=10, y=2..5 |
| Cyan | (13.5, 13.5) to (13.5, 9.5) | x=13, y=10..13 |

Width 3 adds the adjacent row on each side of horizontal segments and the
adjacent column on each side of vertical segments. Four pixels per segment
become twelve, with endpoint columns/rows unchanged. Cyan has alpha zero;
the other colors and blue background have alpha 255. Blending, smoothing,
stipple, lighting, texture, depth, alpha, logic-op and scissor are disabled.
Three fixed 256-pixel RGBA expectations compare every byte and 16-byte guards
on both sides. The final image must equal the first and differ from the middle.

Every guest call checks the full 4096-byte caller stack, code/name buffers and
guards, ESP cleanup, EBX/ESI/EDI/EBP preservation, and guest-span cursor release.
The finally block unbinds/deletes the context, releases the DC, destroys the
window, unloads DLLs, checks span overflow, and frees guest allocations.

Initial focused run: PASS, 129 public calls, all three literal images and
cleanup; module SHA-256
`23edcc998d0288eace07b2fecd913dd5bca3e1d0f73b3dd83389546615570b9d`.
No production defect reproduced and no production file was edited.

Required `flock /tmp/wine-build.lock bash tools/build.sh`: PASS (exit 0).
The module remained byte-identical to the focused run; all 152 compiler input
hashes matched the current files when checked after the build. The build scope
held no emulator slot. Native supervision reported no leaked tracked processes
for either scope. Disk guards sampled at 100 ms: focused minimum 6,115,024,896
bytes, build minimum 6,115,004,416 bytes. These are sampled measurements, not
proof of a continuous free-space floor between samples.

Evidence limitation: expanded compiler metadata briefly brought the run directory
to 12,245,016 bytes, exceeding the 8 MiB task allowance. Reducing it to build
identity/input hashes and summarizing the global checker output brought retained
evidence below 1.1 MB before publication. This does not erase the transient
budget violation. The global evidence checker failed on unrelated pre-existing
records; no global evidence-validation pass is claimed.

Evidence: `scratch/runs/20261204-refill-1452-gl-line-width-transition/`.
Build/publication results are recorded there in `result.json` after completion.
No game route, browser/GPU backend, diagonal, clipping, smoothing or performance
claim is made. No Wine reference or Windows VM was used. No Boat box was created
(box ID/state/expiry/create/stop receipt are null).
