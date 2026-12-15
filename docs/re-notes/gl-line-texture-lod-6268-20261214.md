# Software GL line texture LOD (6268)

Windows 98 emulator compatibility for guest GL programs only.

Before implementation, the [Khronos GL 1.1 specification](https://registry.khronos.org/OpenGL/specs/gl/glspec11.pdf)
was retained: 1008818 bytes, SHA256
85721255509652213e34a90b50e3557424f1f151f45892b78ef9485ec1330aa3.
Section 3.4 equations 3.1–3.2 define line parameter by projection onto the
window segment, and perspective attributes by interpolated S/W over Q/W.
Section 3.8.1 equation 3.12 defines rho as the Euclidean texel-coordinate
derivative along the window segment divided by its Euclidean length.
Interior texture dimensions scale S and T; 1D uses zero T. Width and major
axis select coverage, not a replacement screen-X-only footprint.
Section 3.8.2 uses MAG at lambda<=c: c=.5 only for LINEAR MAG with either
nearest-in-level mip MIN; otherwise c=0. Section 3.8.1 approximation bounds
are separate from equation 3.12 policy. Axis-aligned constant-T scenes have
unique permitted rho; oblique/fractional cases will be labeled policy checks.
Positive finite Q/W only; no singular/nonpositive-Q oracle.

6228/6240 set the LOD sampling scope only for triangles. 6252 completeness
must remain unchanged, including selected 2D priority over 1D and bypassing
the entire environment of an incomplete unit.

Evidence: scratch/runs/gl-line-texture-lod-20261214T6268/.

The 80-line production addition builds six S/W,T/W,Q/W planes directly from
the clipped continuous window endpoints. It sets a transient line scope and
unit direction, then the existing quotient-rule sampler takes the dot product
of each derivative with that direction (equation 3.12). Primitive completion
clears both the sampling mask and line scope. The existing span interface
already carries unit-specific sampler tags, so no underlying raster or packet
change is necessary. Coverage, attributes and the existing 1D path are preserved.
The 1D path already selects MIN/MAG along axis-aligned lines; its existing
max-column approximation for oblique lines is not relabeled equation 3.12.

The first public old-module tests failed literal mip and opposite MIN/MAG
checks on direct rendering and the actual production RenderWorker. Axis/width
probes then confirmed the failure on horizontal/vertical widths one/three.
Two initial new coverage expectations used the wrong readback Y convention;
these author errors are retained. The corrected new expectations follow the
existing projection, major-axis rounding and Y-flipped readback rules. No
existing point/line coverage oracle is migrated.

An actual reversal of the whole owned patch restored raster SHA256
3f0ebfc44a95b0b56bc81223fb5a8a94e977a7f13eff40eac897a4ba0795619e.
The same saved checked PE and texture definitions produced eight old literal
failures on each route. Reapplying restored source SHA256
8e701733baa1d71083c13ace74c9f9dee197d8dfae76551c6cf0d98a05e51498,
the entire candidate module and all 1024 RGBA bytes per route of that first
fixture. Expanded coverage was authored afterward against the same production
patch; the causal record does not claim that later frames were in the first
reversal scope.

The new fixture covers all mip filters, both changing coordinates, both units,
different dimensions, mixed 1D/2D stages, ordinary opposite filters, reversed
endpoints, three-vertex strips/loops, positive finite projective Q and W,
non-clamped quotient-rule mip transitions, fractional mip blends, level clamp,
texture matrix scale, viewport scale, near clipping and stipple/wide coverage.
Oblique and fractional/quotient cases are explicitly equation-policy checks;
they do not claim identical bytes for every GL1.1 permitted approximation.
Actual queued filter/image/matrix mutations, lists, attribute restoration,
client-array mutation, context isolation and actual guest TIDs 1–16 are checked.
Full-frame RGBA and guards precede hashes. Worker routes use real ACK/fences
and check actual Worker exits, terminate joins and both output EOFs.

Run with Node24 and the standard module:

```
node test/test-gl-line-texture-lod-6268.cjs build/wine-assembly.wasm
GL6268_DIRECT=1 node test/test-gl-line-texture-lod-6268.cjs build/wine-assembly.wasm
```

The sealed run records final standard-build/compiler identities, literal
semantic mutants, full historical control buffers and entire production
packets without field exclusions, regression outcomes and honest author
failures. No Windows, original-game, CI, browser/GPU, performance, clean-module
or exhaustive host-stop claim is made. No box is created: ID/state/expiry/
create/delete/stop receipt are null.

Final validation uses 120 literal frames (15360 RGBA bytes per route), including
triangle-to-line plane isolation, line-to-triangle scope cleanup, unique-rho
MIN/MAG checks on each side of c=.5, and exact-factor line color modulation,
alpha rejection/acceptance, destination blending, equal-depth rejection and
fog. Direct and actual production Worker outputs match in every byte.
Sixteen compiled semantic mutants fail at the intended literal pixels: scope,
triangle columns, either missing axis, width scaling, derivative scaling,
either texel dimension, unit selection, Q, W, level clamp, MIN/MAG selection,
stale triangle planes, leaked line mode and the half-level boundary. The stale
plane mutant uses a test-only marker after an actual triangle; production and
captured state gain no such marker.

All 85 current GL assertion executions passed (the requested 77 plus additional
controls), with ten compiler prepares and the checked load-PE caller gate.
Historical 6252/6240/6228/6208/6196/6192/6180 buffers are identical old/new and
direct/Worker: respectively 605/120/66/60/60/172/123 complete frames. All 120
observed queued production packets compare equal in their entire descriptors,
state, vertices and texture payloads, with no excluded fields. No old oracle
was edited. All 23 retained Windows oracle files preserve their identities.

The exact standard command, with unchanged RSS gates/flags, passed repeatedly:

```
PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH flock /tmp/wine-build.lock bash tools/build.sh
```

All 160 compiler inputs and the compiler fingerprint were pinned before the
build and executions. The final module is 2846513 bytes, SHA256
e2d1339c1f863dabb04183171929756a8d40b1af01b1e2e4cdd0baaf3316cc5c.
CLOSED peer producers were bound before the shared build. Node, JS/native
modules and WASM bytes are recorded before actual consumption/compilation.
An overbroad identity inventory later refused an unrelated peer edit to
5656 before any native scope/guest. The final manifest uses the union of real
recorded consumers plus execution/compiler entries; the excluded peer test
has zero recorded loads, and the earlier complete inventories are retained.
This does not exclude any historical buffer or queued packet fields.

Author failures remain in evidence: initial coverage expectations, invalid
cross-target texture-name reuse, two mutant-helper failures before compilation,
and a saved-PE recovery import-list mismatch. Corrected fresh scopes passed;
none of these failures is counted as a compiled semantic RED. There was no
resource STOP or deadline extension. Native outer close/both EOF and actual
created Worker exits/terminate joins are retained. RAM admission/250ms sampled
abort guards are recorded; early scopes have no archived parent sample minima,
so neither continuous headroom nor exhaustive host discovery is claimed.

To replay the first causal fixture with the retained original PE/texture JSON,
set GL6268_RETAINED_ONLY=1, GL6268_LOAD_PE and GL6268_TEXTURE_LOAD. This preserves
the original public import list and runs only the eight initial frames. Add
GL6268_CONTROL=all-old against actual-old.wasm for the eight expected literal
failures; against final.wasm omit that control and set GL6268_PIXELS to compare
all 1024 bytes with restored-1.rgba/restored-0.rgba. The final recovery checks
also passed on both routes. The production patch is recoverable from Git;
relevant uncommitted input diffs and uniquely hashed modules are retained in
the run. result.json is written last and records the local commit, single
normal publication outcome, closure limits and SHA-length manifest.
