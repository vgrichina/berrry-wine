# Independent D3D9 ALPHAOP selection transition — 2026-12-04

Windows 98 emulator guest API compatibility engineering. Production remained
read-only. No demonstrated production defect and no repair.

Inspected the public texture-operation capability test (1422), shared texture
stage getter test, coordinate-index transition (1430), and native fixed-cascade
and software-backend combiner coverage. The public operation test changes
COLOROP and ALPHAOP together; the shared-state test does not draw; native
combiner descriptors do not exercise the public COM state transition. No
equivalent public independent ALPHAOP SELECTARG1 → SELECTARG2 → SELECTARG1
sequence with fixed COLOROP was found.

Fixture: `test/test-d3d9-alpha-stage-selection-transition-1500.js`. It uses public
guest x86 DLL/COM calls and software GPS rendering, a 4×4 A8R8G8B8 target,
fixed COLOROP SELECTARG1/TEXTURE, ALPHAARG1 TEXTURE and ALPHAARG2 DIFFUSE.
Texture alpha bytes are 0x25/0xb7/0x6a/0xdc; diffuse alpha is 0x93. Three
literal whole ARGB images require the four texture RGB quadrants to remain
unchanged while alpha switches and restores. DISABLE, SELECTARG1 and SELECTARG2
must be advertised by public device caps before drawing. The fixture includes
output allocation guards, whole vertex/matrix and call-code guards, stack and
callee-saved register checks, span-release assertions, unchanged texture
readback, and public resource cleanup. The original attempt left these assertions
unexecuted; the fresh completion below validates them without changing the fixture.

Historical 15:00 attempt: `node --check` passed. No emulator launched, no pixels/ABI/guards/
cleanup verified, no build attempted. Baseline pre-run free space was
5,982,371,840 bytes, below the owner's 6,000,000,000-byte floor; the runner
stopped at its prerequisite check before the first supervised runtime scope.
A subsequent observation was 5,982,150,656 bytes. The floor was therefore not
maintained for the whole task. No retry or unrelated cleanup was attempted.

That attempt left both files uncommitted, with no commit, pull or push. Foreign WIP
is preserved. Evidence: `scratch/runs/20261204-refill-1500-d3d9-alpha-stage-selection-transition/`;
baseline HEAD `2cd2d69615fdfdbae090c5fa9894feff31007cc6`, observed existing module
SHA-256 `23edcc998d0288eace07b2fecd913dd5bca3e1d0f73b3dd83389546615570b9d`
(not executed). Evidence includes relevant existing WIP diff and owned new-file
patches; no module, media or source-tree copies. No Boat box: ID, state, expiry,
creation and stop receipt are null. No owned emulator locks or processes remain.

## Fresh completion — 17:30

Adopted the released fixture byte for byte, including its independent literal
oracle; no matrix expansion or duplicate fixture. Board releases and successors
contained no published equivalent of this alpha-only 2 → 3 → 2 transition.
The earlier disk stop remains historical and is not validation evidence.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by:

- The focused fixture on canonical and compatibility modules: 106 public calls
  each, three whole 4×4 literal ARGB images, 3 draws, 4 clears, zero declines.
  Alpha switches from the four texture values to diffuse 0x93 and back, while
  all RGB bytes stay fixed. Caps, full allocation/input guards, x86 stack and
  callee-saved registers, span release, unchanged texture and guest cleanup pass.
- `test/test-d3d9-texture-coordinate-index-transition-1430.js`: 82 calls pass.
- `test/test-d3d9-textureop-capability-contract-1422.js`: 170 calls, ten images pass.
- `test/test-d3d9-fixed-cascade.js`: native six-stage cascade coverage passes.

Canonical module SHA-256:
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`.
Compatibility module SHA-256:
`1902f5ff3d98ae0c1c69050b9efd1b4660a2feb0c3151dba3b20a78680891dd8`.
These are shared-worktree builds with foreign WIP, recorded by exact relevant
binary diff and compiler-input hashes; this task changes no production code.
No Windows-reference, game-playability, audio or performance claim is made.

Fresh evidence: `scratch/runs/20261204-refill-1730-d3d9-alpha-stage/`.
All six supervised scopes exited zero with `leaked:false`; emulator locks were
released before publication. Free-space sampling and disk guards use the
6,000,000,000-byte floor; sampling does not prove a continuous floor between
observations. No Boat box was created: ID, state, expiry and stop receipt null.
