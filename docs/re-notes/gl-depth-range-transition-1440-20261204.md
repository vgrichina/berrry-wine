# glDepthRange transition probe (2026-12-04)

Windows 98 emulator OpenGL compatibility task; production remained read-only.
Status: stopped on the disk prerequisite before any emulator execution or build.

Inspected the public viewport/attribute cases
`test-gl-attrib-viewport-depthrange-1355.js` and its `-fix-1404` successor,
`test-gl-depthmask-restoration-1338.js`, and
`test-gl-depth-function-restoration-1430.js`. The attribute successor queries
the mutation but draws after restoration, against a cleared depth value. None
supplies the requested temporal default/reversed/default competing-geometry
whole-image case. Selection/feedback and DFX1 tests exercise other contracts.

The new `test/test-gl-depth-range-transition-1440.js` uses the existing guarded
public x86 fixture harness. One live public window/DC/WGL context retains a 4x4
drawable. Two identical-footprint triangles at NDC z=-.5 (blue) and +.5 (red)
are submitted in that order each phase, with the same clear, identity matrices,
LESS comparison and enabled depth writes. Ranges (0,1), (1,0), (0,1) should
produce six blue, six red, then six blue pixels; the other ten pixels stay
opaque black. Expected rows and all RGBA bytes are literal. The diagonal avoids
pixel-center ties. This is one route, not another attribute/mask test matrix.

Contract inspected in `src/09a8f-gl-matrix.wat` (`gl_mtx_observe`),
`src/09a8g-gl-raster.wat` (`gl_sw_project`),
`src/09a8e-gl-state.wat`, the API table and generated public dispatcher:
`glDepthRange` takes two GLclampd values, four x86 words; metadata nargs=2 is
not its stack word count. The dispatcher encodes four words, the observer reads
f64 values at stack+4/+12 and clamps them individually, and projection applies
near+(far-near)*(z/w+1)/2. Reversed endpoints are accepted. GL_DEPTH_RANGE
query returns two values. The test checks the complete guarded double query,
complete guarded pixel buffer, x86 return/ESP, callee-saved registers, full
caller stack and immutable code/input buffers. Finally blocks assert public
context/DC/window/DLL teardown and guest-span/allocation cleanup. These are
test assertions, **not observed passes**: runtime never started.

`node --check test/test-gl-depth-range-transition-1440.js` exited 0.
Immediately afterward `df -B1 /home` reported 5,999,214,592 available bytes,
below the required 6,000,000,000. Initial samples were above the floor; a later
sample recovered, but the task stopped without retrying runtime/build work.
No whole-task floor guarantee is claimed. No defect was reproduced; runtime,
ABI, output guards and cleanup remain unverified. No build, commit, pull or
push was attempted. Both assigned files remain uncommitted persistent WIP.

Evidence: `scratch/runs/20261204-refill-1440-gl-depth-range-transition/`;
`result.json` is written last. It contains exact owned new-file patches and
relevant working-tree binary diff, not copied source trees or modules. HEAD
sample: `c0ffa551d711927818b0efdd58feca0c06c38e9d`; the available module was
not loaded and no source/module provenance claim is made. No Wine reference,
game binary, browser, worker, emulator slot or Boat box was used. The board
watcher was stopped (exit 130). Boat ID/state/expiry/create/stop receipt: null.

## Completion (17:33 UTC)

Adopted the released fixture byte-for-byte, including its independent literal
oracle; no matrix expansion or production edit. The 1450 reversal task only
recognized this fixture and stopped without executing it. No equivalent
published successor was found. The earlier disk stops above remain historical
failures, not validation of this completion.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. The fixture
passed against both canonical and compatibility modules: 114 public calls
per module, three complete guarded 4x4 RGBA images (six blue, six red, six
blue covered pixels), guarded double range queries, full caller stack and
immutable inputs/code, return/ESP/callee-saved registers, and public
context/DC/window/DLL plus guest allocation/span cleanup. Adjacent
`test-gl-attrib-viewport-depthrange-fix-1404.js` (171 calls),
`test-gl-depthmask-restoration-1338.js` (100 calls), and
`test-gl-depth-function-restoration-1430.js` (100 calls) passed freshly.

Evidence: `scratch/runs/20261204-refill-1730-gl-depth-range/`. Build provenance,
module hashes, exact relevant Git binary diff, owned file patches and six
finite supervisor receipts are retained there. All 152 compiler input hashes
matched; observed source hashes stayed unchanged across the tests. This was
the shared working tree, including foreign WIP, not an isolated main-only
qualification. Each scope exited zero with `leaked:false`. No source, module
or media copies were made. Free disk samples stayed above 6 GB; sampling is
not a continuous floor proof. The global evidence checker reported 176
existing errors; no global pass is claimed. No performance, Windows reference,
gameplay, browser or audio claim is made. No Boat box or workers were used;
Boat ID/state/expiry/stop receipt are null. Final publication and resource
closure are recorded in this run's `result.json`, written last.
