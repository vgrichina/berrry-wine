# Fixed-function fog transport review — 2026-12-04

Note-only, coverage-first STOP: no concrete uncovered defect established; zero
new controls, tests, builds or runtime executions. This is original Windows
game rendering compatibility work. Evidence:
`scratch/runs/20261204-fixed-function-fog-transport-review/`.

## ONE selected semantic boundary

Legacy D3DIM triangle vertex fog with FOGENABLE on and FOGTABLEMODE NONE:
the factor in specular alpha means **fraction of source RGB retained**.
FOGCOLOR supplies the complementary RGB. This path is admitted by the actual
GPU-stream producer; it is not an assumed direct D3D9 backend snapshot path.

The requested D3D9 producer was inspected first:
`src/09akg-d3d9-gps.wat:4387` declines enabled nonzero table mode with reason 11;
`:1178` emits vertex-alpha raster fog and converts FOGCOLOR. The presence of
start/end/density in `lib/d3d9-software-backend.js:463` does not establish that
the D3D9 GPU producer transports table fog. No expansion of that API admission
is proposed. The selected review uses the existing legacy producer instead.

## Inspected transport

- `src/09ab-handlers-d3dim-core.wat:8310`: pipeline-transformed vertex fog
  consumes enable, table/vertex modes, start/end for LINEAR, density for
  EXP/EXP2, then clamps/rounds to 0..255. `:8467` writes the computed factor
  into specular alpha; pre-lit type 2 retains its supplied specular.
- `src/09abg-d3dim-gps.wat:1856`: the actual non-line draw uses the describe
  vertex-fog decision to set its fog key. `:1894` selects the fixed shader;
  `:1900` emits constants. `:800` caches FOGCOLOR independently of the shader
  and writes normalized ARGB to c7. `:1211` appends RGB-only LRP using v1.a,
  the cascade result and c7, then canonicalizes it. This is shader-IR fog,
  rather than raw start/end/density fields in RASTER.
- `src/09abg-d3dim-gps.wat:733` zeroes RASTER and leaves raster fog disabled,
  avoiding a second fog operation. `lib/gpu-stream.generated.js:444` decodes
  the distinct raster-fog field; `lib/gpu-stream.js:490` validates it.
- `lib/gpu-stream-software.js:495` passes the pixel constants and shader into
  `d3d9-software-backend.js` Device.draw with fixed fog disabled.
  `lib/gpu-stream-webgl.js:542` receives shader IR; `:566` compiles that IR
  through the production shader compiler. Foreign WebGL WIP was read only.

## Existing coverage cited, not executed

`test/test-d3dim-process-vertices-fog.js:34` already checks disabled/NONE,
LINEAR midpoint/near/far, EXP/EXP2 density, and table-mode exclusion. Its
extra-WAT wrapper calls the factor helper; it is not a full public
ProcessVertices round trip.

`test/test-d3dim-vertex-fog.js:135` exercises the actual worker/GPU producer
route and fence: disabled fog, factors 255 and 0, interpolated factors, table
exclusion, describe color/enable, and untextured fog. Its blue/white RGB565
assertions are emulator expectations, not Windows reference pixels.

`test/gpu-stream-webgl-scenario.js:920` and `:1032` already exercise the same
LRP/specular-alpha semantic boundary with a separate authored stream shader:
factor 0x33 blends red/blue, factor 255 keeps red, alpha remains 255. The
WebGL runner invokes this scenario at `test/test-gpu-stream-webgl.js:41` and
can SKIP if headless GL is unavailable. This is adapter coverage, not an
end-to-end legacy-producer WebGL claim. The shared raster-fog scenario at
`:1974` covers a different representation and is not substituted for this path.

Coverage discovery also found `test/test-d3d9-fixed-cascade.js:397`–`:455`:
shared enable precedence, shader/backend fog cases, modes and parameters,
table precedence, supplied specular factor, and alpha preservation. Those are
backend fixtures, not proof of actual D3D9 producer admission. No duplicate
fog matrix was added.

## Executed and UNKNOWN

Executed only repository/document reads, coverage searches, source hash/diff
capture, note recovery verification and Git publication. Existing tests are
cited for their assertions; no historical PASS is claimed or revalidated.
The retained pins and relevant binary Git diff identify the inspected source.

UNKNOWN: current runtime results; native Windows pixel correctness; complete
public processed-vertex-to-WebGL rendering; actual game visuals. Packed values
and shader source do not prove any of those. No WASM/emulator/browser/game,
disassembly, media, benchmark, worker or Boat operation occurred. Box ID,
state, expiry and stop receipt are all null. Existing coverage is sufficient
for this bounded semantic review; stop without an implementation change.
