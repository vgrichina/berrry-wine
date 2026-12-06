# Exact LF2/Solitaire native-owner source identities — T-cdda2617 / T-797f7d86

The accepted profile1906 V8 leaves now have exact retained source identities.
LF2's largest native owner is `$dx_blt_range_copy`; Solitaire's is
`$gdi_bitmap_text_out`. These are concrete affected-game investigation targets,
not optimization results. The two stripped historical modules are distinct.

| Game / exact module SHA-256 | Function | Proven declaration | Historical source location | Native leaf samples / whole-window share |
|---|---:|---|---|---|
| LF2 / `aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb` | 6592 | `$dx_blt_range_copy` | `src/09a8-handlers-directx.wat:5857` | 676 / 33.766% |
| same LF2 module | 6589 | `$dx_blt_wide_load` | `src/09a8-handlers-directx.wat:5793` | 288 / 14.386% |
| same LF2 module | 15637 | `$gdi_raster_bitblt_fast32` | `src/10g-gdi-raster.wat:4834` | 287 / 14.336% |
| same LF2 module | 6403 | `$dx_clipper_contains` | `src/09a8-handlers-directx.wat:1157` | 126 / 6.294% |
| same LF2 module | 6590 | `$dx_blt_wide_store` | `src/09a8-handlers-directx.wat:5798` | 104 / 5.195% |
| Solitaire / `c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add` | 14656 | `$gdi_bitmap_text_out` | `src/10b-gdi-font.wat:2933` | 4 / 4.494% |
| same Solitaire module | 14333 | `$ctrl_get_x_s` | `src/10-helpers.wat:6771` | 1 / 1.124% |
| same Solitaire module | 2703 | `$handle_GetKeyState` | `src/09a-handlers3-sync.wat:224` | 1 / 1.124% |
| same Solitaire module | 488 | `$page_resolve` | `src/04-cache.wat:1851` | 1 / 1.124% |
| same Solitaire module | 1318 | `$try_emit_stack_run` | `src/07-decoder.wat:1895` | 1 / 1.124% |

Locations describe the recovered source bytes, not a promise that today's
working-tree lines still match. LF2 has 2002 total native samples; Solitaire
has only 89, with four in its largest named owner. Single-sample Solitaire
owners are particularly sparse evidence.

## Exact identity chain

The task followed only the two recorded source-recovery recipes. It reconstructed
source text in memory from Git objects plus their retained patches, checked
all **153/153 input hashes for each build**, and matched both compiler and
byte-producing build-helper fingerprints. No source-tree copy was created.

| Game | Recorded source Git | Retained patch | Compiler facts |
|---|---|---|---|
| LF2 | `d4b3aeaa92642c9ab256728843b5198b9f32f28e` | `scratch/runs/lf2-stock-ai-combat-replay-20261206T021019/source.diff.gz` | `scratch/runs/lf2-recorder-facts-pinned-stock-combat-20261206T000439/watx-facts.json` |
| Solitaire | `8652d73aa6ea2ce690992a92bf077ef19da96ded` | `scratch/runs/solitaire-compressed-current-gameplay-20261206T071633/relevant.patch.gz` | `scratch/runs/solitaire-compressed-current-gameplay-20261206T071633/watx-facts.json` |

Each retained facts document seals its original base artifact by SHA-256 and
length: LF2 `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
Solitaire `a69b473b7275e862b29bd5d1c3876b1e00fba81aab31f38bb9b2acd2ee79b81c`.
Their actual base files match those seals. Comparing those binaries against the
exact profiled modules proves:

- All **313 function imports** retain their complete parsed layout.
- LF2's **17822 original bodies** and Solitaire's **17824 original bodies**
  retain their exact function indices and byte contents.
- Each profiled module appends one function. That wrapper remains source unknown.
- The compiler declaration table is complete, sequential and uniquely named;
  names come from these sealed historical facts, never today's index table.

`body-identities.json` retains every requested body's base/target offsets,
length and equal SHA-256, with historical source file/input hash and line.
`source-closure.json` retains source/compiler/build verification. The supplied
compiler facts and their original generation remain inherited provenance;
this task did not recompile historical sources or independently authenticate
that original generation. SHA checks establish retained byte identity.

## Concrete affected-game investigations

For LF2 stock Rudolf-versus-Deep combat, inspect the recovered DirectDraw
range/destination color-key copy loop, its wide pixel loads/stores and clipper
membership calls. The recovered source handles key ranges, clipping, mirroring,
stretching and overlapping surfaces. Establish which conditions the affected
game actually uses before proposing a narrower path. Inspect the separately
sampled GDI fast32 BitBlt owner as another rendering target. This identifies
emulator rendering code to investigate; no branch frequencies, guest-PC
attribution, eliminated work or improvement are proved here.

For Solitaire's accepted fixed-work route, inspect bitmap-font glyph rasterization
in `$gdi_bitmap_text_out`, preserving font selection, clipping, spacing and text
layout. Its four owner samples justify a bounded investigation only. The selected
control-coordinate accessor, GetKeyState API, page resolver and decoder stack-run
emitter have one sample each; they are named observations, not optimization priorities
established by this sparse capture. GetKeyState is the emulated Windows 98 API
used by the guest game; this work neither records host input nor uses Wine.

The ranked unit remains the exclusive physical leaf in an enclosing optimized
native owner. Native inlining is unresolved. Source-exclusive CPU,
source-inclusive CPU, internal primitive CPU, API/handler/loop CPU weights and
count profiles remain **UNKNOWN/null**. Separate native-owner periods are not
added to infer inclusive source cost. Both SpiderMonkey trials remain **UNKNOWN**
for missing live BEGIN jitdump; source recovery does not repair native evidence.
No cross-game shared optimization, CPU measurement, FPS or speedup is asserted.

## Maintained ingestion and regeneration

`tools/corpus-supplement.cjs` previously removed all source names unconditionally.
Its optional per-game `source` descriptor now pins the original base, retained
facts, source commit and patch. It verifies the original artifact, complete
import layout, sequential unique declarations and every original body/index
before assigning any name. Unknown appended wrappers and absent source bindings
stay unknown. Source bindings are recorded in JSON and Markdown. They remain
separate from the older corpus scores and missing SpiderMonkey native profiles.

```sh
node tools/corpus-hotpaths.cjs completed partial --inputs=scratch/runs/native-hot-functions-source-identity-20261206T2134/source-inputs.json --out=scratch/runs/native-hot-functions-source-identity-20261206T2134/partial-report.md --json=scratch/runs/native-hot-functions-source-identity-20261206T2134/partial-aggregate.json
```

The regenerated report names available native owners. The selected identities
above include disassembly selections outside its top-five table. The task's
`recover.cjs` and `verify.cjs` reproduce source-closure and body checks offline.
Canonical inputs, original archives and prior results remain unchanged.

Tiny self-contained tracked fixtures accept the sealed identity, preserve the
unknown wrapper and missing SM status, and reject wrong module, body, index,
import, build provenance and reference hash. Focused census tests: **73 passed**.
The locked full build passed; logs reside in this task's run. No game, emulator,
profile, engine, Boat, snapshot or WARP run/download occurred; no missing-38-input
recovery or broad history scan was attempted. CPU/FPS and box ID/state/expiry/
stop receipt are null. No workers or runtime children were started.
