# GPU-stream vertex input component review — 2026-12-04

Bounded result: no demonstrated defect in the selected FLOAT1–4 component
expansion, packed color conversion, layout addressing, or POSITION/POSITIONT
distinction. Production source and maintained tests stayed read-only. This is
Windows game compatibility work on the emulator's vertex stream, with no guest
execution or original-game correctness claim.

Evidence: `scratch/runs/20261204-vertex-input-component-contract/`.
`baseline.json` records the reviewed Git revision and source hashes;
`relevant-foreign.patch` retains relevant existing WIP. `controls.cjs` and
`controls.log` retain the four finite Node controls. `final-checks.json` records
preservation checks; `own-note.patch` recovers this note. `result.json` is last.

## Supported and producer-reachable

- `lib/gpu-stream.js:375–419` validates only FLOAT1, FLOAT2, FLOAT3, FLOAT4
  (types 0–3) and D3DCOLOR (4), stream 0, aligned elements within an aligned
  4–1024-byte stride. Programmable layouts match usage/index; pretransformed
  layouts require FLOAT4 POSITIONT0 and accept COLOR0/1 and TEXCOORD0–7.
  Executor limits remain narrower than generic validation (six software fixed
  texcoord lanes; software repacking also bounds programmable input size).
- `src/09a8gs-gpu-stream.wat:255` declares the actual 8-byte layout element:
  slot/type/usage/index bytes, offset u16, pad u16.
- `src/09akg-d3d9-gps.wat` `$d9g_layout_decl` forwards valid declaration
  types 0–4 and actual offsets/stride. `$d9g_layout_fvf` emits FLOAT3 POSITION,
  packed colors and FLOAT1–4 texture coordinates using `$d9g_tc_size`.
  `$d9g_layout` emits FLOAT4 POSITIONT, packed colors and FLOAT1–4 texcoords.
  The ordinary draw path selects these layouts around lines 4502 and 4641;
  these are producer-supported cases, not invented formats. This establishes
  static producer reachability, not that any particular game executed them.
- Glide emits four FLOAT4 elements at stride 64 (`09a8h-glide.wat`). D3DIM
  emits POSITIONT FLOAT4, two packed colors and FLOAT2/FLOAT4 UVs at stride
  32/40 (`09abg-d3dim-gps.wat`). OpenGL's producer emits POSITIONT FLOAT4,
  two packed colors and two FLOAT3 texcoords at stride 48
  (`09a8gt-gl-gps.wat:$glg_layout_make`).

## Lowering and existing coverage

`GS.readElement` fills FLOAT1 as `(x,0,0,1)`, FLOAT2 as `(x,y,0,1)`,
FLOAT3 as `(x,y,z,1)` and preserves FLOAT4. D3DCOLOR reads BGRA bytes as
`(R,G,B,A)/255`. Software `_vertices` and `_drawVS` call that actual helper;
the latter repacks each declaration into a float4 before `Native.Device.draw`.
The native adapter maps shader DCLs by semantic, initializes absent float
components, and constructs the descriptor (`lib/d3d9-software-backend.js`,
around lines 691–779). Native ABI1–5 declarations live at the start of
`src/09ah-d3d-software.wat`; flag 4 identifies screen XYZ/RHW input.

WebGL `_layout` retains element offsets and component counts; `_vsInputs`
matches DCL semantics to registers. `_draw` uses normalized UNSIGNED_BYTE
attributes for packed color and float attributes with the declared sizes for
FLOATn. `gpu-backend.js:1362` passes size/type/normalization/stride/offset to
`vertexAttribPointer`. Fixed and programmable shader input code applies
`.zyxw` for D3DCOLOR. Missing FLOATn components rely on GL attribute expansion;
no GL context was created here, so that behavior was not executed.

Maintained coverage inspected first, and not duplicated or executed:

- `test/test-gpu-stream-vs.js`: FLOAT4 POSITION/TEXCOORDs and packed COLOR0
  at offsets 0/16/32/48; input color has independently varying BGRA bytes.
  Tests compare shader outputs through software, guest-profile native, and
  WebGL paths, including vertex/index buffer byte offsets. These compare
  implementations; they are not independent literal vertex-vector oracles.
- `test/gpu-stream-webgl-scenario.js:489–592`: compact stride-28 layout,
  POSITIONT FLOAT4 at 0, D3DCOLOR at 16, FLOAT2 at 20, explicit expected
  `[0x33,0x66,0x99,255]`, and absent diffuse white. `run94a` also supplies
  two packed colors and FLOAT3 projected UVs (around lines 852–927).
- The D1 scenario at lines 655–674 tests unequal RHW perspective versus
  screen-linear varyings. `linePointCases` independently converts screen
  coordinates to homogeneous programmed inputs around line 2221, preserving
  the distinction between POSITIONT reciprocal W and shader POSITION clip W.
  The software suite invokes shared D1/94a scenarios; the WebGL suite invokes
  the corresponding paths. Their WASM/GL requirements preclude running them
  within this task's restrictions.

## Four controls and limits

`node scratch/runs/20261204-vertex-input-component-contract/controls.cjs`
passed 4/4 cases, one per FLOATn. Each calls production software `_layout`
and `_drawVS` and compares its recorded command's entire vertex array against
literal independent vectors. Two vertices use FLOAT3 POSITION at offset 4,
TEXCOORD0 at offset 24, stride 64, a nonzero typed-array byte offset, and
poison padding. The expected POSITION W is 1; texture W is default 1 for
FLOAT1–3 and authored 0.5/2 for FLOAT4. Inputs remain byte-identical.
Actual WebGL `_layout`/`_vsInputs` produce the expected sizes, offsets and
reordered register bindings without creating a context.

The native draw recorder proves command fields only. It does not execute
Native.Device validation, shader instructions, native rasterization or GPU
pixels. No broad claim about other semantics, formats, pipeline combinations
or particular games follows. No source/test changes or build were needed;
no WASM, emulator, browser, GL, download, disassembly, benchmark, Boat box or
worker ran. Box ID/state/expiry/create/stop receipt are all null. Recovery is
the pinned Git revision plus retained relevant foreign diff and own note patch;
the controls themselves are retained run-local JavaScript.
