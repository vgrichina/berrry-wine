# Ordinary software texture MIN/MAG selection (6240, 2026-12-14)

Windows 98 emulator compatibility for guest GL programs. No original-game,
Windows, Wine, browser/GPU or performance oracle is used.

The [OpenGL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf)
was pinned before implementation: 1,008,818 bytes, SHA-256
`85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3`.
Section 3.8.1 equation 3.11 uses the larger Euclidean length of the two
window-coordinate derivative columns of interior-texel coordinates u=Ws,
v=Ht. Permitted approximations are continuous, monotone in absolute
derivatives and bounded by max(mu,mv) and mu+mv, where mu/mv are maximum
absolute x/y derivatives of u/v. Section 3.8.2 gives c=0 for ordinary
NEAREST/LINEAR minfilters: MAG at rho<=1, MIN at rho>1. A 1D texture uses
v=0. Border texels do not count in W/H. This contract does not depend on
mipmapping being enabled.

The 6228 historical unit0 area policy and unit1 MAG-only policy were explicit
scope-preservation checks, not conformance oracles. Their retained evidence
remains unchanged. This task deliberately replaces them with the existing
6228 footprint and per-fragment sampler. The mip derivative/equation and
level-selection policy remain unchanged. Mixed ordinary filters now enter
that sampler; equal ordinary filters keep their existing direct path. No
packet fields, captured state, shader/WebGL backend, lines/points,
normalization, completeness or audio changes are needed.

The independent fixture uses nonuniform RGBA textures and full literal
frames before hashes, on direct rendering and the actual production
RenderWorker. It covers both units, reverse/same filters, rank-one,
parallel/high-aspect and rotated mappings, positive projective Q, perspective
W, matrices, sizes/borders, viewport clipping, state capture and actual guest
TIDs 1..16. Approximation-independent cases have selection margins; the
sqrt(1.125) footprint with permitted bounds [.75,1.5] is explicitly an
equation 3.11 policy check. No Q<=0, nonfinite or singular pixel oracle is
claimed. Existing 1D selection is tested without changing its code.

Run `node test/test-gl-nonmip-filter-6240.cjs build/wine-assembly.wasm` and
`GL6240_DIRECT=1 node test/test-gl-nonmip-filter-6240.cjs build/wine-assembly.wasm`.
Evidence, initial failures, exact compiler inputs, causal reversion,
regressions, closure and publication are retained in
`scratch/runs/gl-nonmip-filter-20261214T6240/`. Tracked tests never read it.

The 6228 test keeps all 66 frames. Four nonmip expectations are deliberately
corrected with scalar NEAREST literals: unit0 rank-one rho1.25/rho2.25, and
unit1 rank-one/fullrank rho1.25. For the rank-one cases the permitted footprint
is uniquely rho; for unit1 fullrank the entire permitted interval is above1.
The other 62 frames, including all mip expectations, must remain byte-exact.
The historical source is recoverable from commit
`b181c5e69c90c5a91c05edbb39fe63e3cd6ff7d1`; the original 6228 run is preserved.

The new fixture contains 120 literal frames (15,360 RGBA bytes per route).
A signed-oblique input initially landed on an existing truncation boundary;
its offset was changed from .5 to .625 to give a stable margin. The first
failure remains in the evidence. Queue checks include overwriting client
texture coordinates after DrawArrays and before readback, in addition to
filter/matrix and texture mutation. The actual production descriptors,
state and vertex queues are compared in their entirety without exclusions.

Causal validation reverses the entire owned production patch in the shared
source tree, compiles it, and runs the same saved PE/texture inputs. Both
unit0 rank-one and unit1 literal checks fail on both routes. Restoring the
patch restores its exact source SHA, the exact module, and all 15,360 output
bytes on each route. Compiler overlays independently perturb selection,
units, dimensions, axes, gradients, projective division, filter bits and
texturing guards. A legacy default-initializer mutant survived because that
initializer is not the active captured-state producer for this public path;
it is retained and excluded from meaningful mutant claims.

An initial edit crossed a peer's newly posted build hold. The overlap and
peer guard failures were recorded, the raster was frozen, and the peer
repinned its current inputs before releasing the GL source-reader scope.
The causal reversal began only after that explicit release. Final gates bind
the declared CLOSED audio producers as compiler/runtime inputs; they make
no acceptance claim for those audio features.
