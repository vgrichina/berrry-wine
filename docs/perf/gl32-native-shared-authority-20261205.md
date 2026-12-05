# Native x87 DWORD reads preserve shared authority

The [direct-window reorder proof](gl32-direct-window-proof-20261205.md)
identified an existing correctness bug in `$gl32_native`: unlike `$gl32`,
it returned a private direct-window DWORD before checking shared authority.
ImageBase `0x7F000000` translates shared guest address `0x80000000` into that
window. Native x87 FLD m32 consequently read private `2.5` instead of authority
`1.25` in an actual interpreter-module regression. This is Windows 98 emulator
compatibility engineering on emulated guest memory.

The fix checks `$shared_heap_address` first and delegates matching reads to
`$gl32`. The native direct-window return and translating fallback remain in
place, preserving their ordinary load, page-edge, SEH and remap behavior.
No phys80 or PSHUFW source was edited.

`test/test-gl32-native-shared-authority.cjs` compiles the complete current source
closure with test exports only, instantiates shared WebAssembly memory, and
uses production `SharedHeap` allocation, byte storage and access validation
through the production host import. Authority bytes and private alias bytes
are deliberately different. Before the fix both the native helper and original
FLD m32 execution failed. After the fix the test covers:

- ImageBases `0x7F000000`, `0x79000000`, and `0x80010000`, including modular wrap;
- aligned shared DWORDs and shared DWORDs crossing guest page edges;
- exact operation-10/width-4 authority access, updated authority values,
  native floating/signed integer operands, FLD and negative zero;
- ordinary direct loads, guest page edges and the last complete direct DWORD,
  without authority calls;
- nonoverlapping shared reads and authority rejection after allocation release.

The focused validation also includes shared-heap, MMX/x87 images (explicit
native x87 tier), sparse-width-boundary, g2w-fast-macro and
virtual-alloc-floor-direct-window tests, plus the locked canonical build.
Exact outcomes and compressed logs are retained in
[scratch/runs/gl32-native-shared-authority-20261205T1704](../../scratch/runs/gl32-native-shared-authority-20261205T1704/).

This correctness fix follows the [original corpus investigation](corpus-hotpaths.md)
for **T-797f7d86**. Original recipes remain unchanged:
[Captain Claw](../../scratch/perf-suite/captain_claw_demo/recipe.json),
[Cave Story](../../scratch/perf-suite/cave_story/recipe.json),
[Elasto Mania](../../scratch/perf-suite/elasto_mania/recipe.json),
[Caesar III](../../scratch/perf-suite/caesar3_demo/recipe.json),
[Deus Ex](../../scratch/perf-suite/deusex_demo/recipe.json), and
[Disciples II](../../scratch/perf-suite/disciples2_demo/recipe.json).
No CPU savings are claimed; current native captures and quiet-box fixed-work
performance measurements remain uncollected. No games, snapshots, WARP copies,
media or benchmark boxes were needed. Original modules/saves, peer WIP and all
qualified, OPEN, UNKNOWN, withdrawn and automatic-review rejected scopes are
preserved. The rejected optimization was a failed correctness prerequisite,
not an automatic-review action rejection; no rejected action was retried.
