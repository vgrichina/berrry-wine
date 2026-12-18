# Deus Ex busy browser Training profile, 2026-12-18 (8104)

A fresh ordinary registered-browser route walked through the unlocked door into the
first red-floored Training room and turned past the desk/key and the two NPCs behind
the observation window. The corner sweep issued **117,226 WebGL stream DRAW_UP calls
across 185 presents (633.65/present)**, with **433 aggregate uploads (2,665,920 bytes)**,
zero readbacks/copy reads/occlusion queries and zero GL errors. This earns a busy
scene profile beyond CPU8064's lighter 194-draw/zero-upload CLI route. It does not
establish exact reproduction of the missing laptop input/state or its two-second
pace; do not relabel old captures. The 633.65 average includes entry and exit views,
not a steady busy-view plateau. One retained 3.007-second interval had 12 presents,
779.83 draws/present and 281 uploads; subsequent intervals reached 1741.65 and
1704.55 draws/present. Raw intervals remain in the profile summary.

No optimization was selected: large interpreter/FP work is established, but no
specific removable cost supports an expected real-game gain of about 1% or more.
There is no speedup, M1 FPS, stock/branch-clock A/B, PMU instructions:u or final
CPU-time claim. The perf entry remains **preparation only / UNREADY**.

## Provenance and environment

Run: `scratch/runs/deus-busy-browser-8104-20261218/`.
Pinned canonical Git: `951a6cbfff288bb3060a41d8e6c752a4c037fad3` after initial
strict pull. The retained source-view preload reads canonical tracked files and
excludes peer WIP in 06/07d/07e/10, host and renderer paths. Compile/read manifests
and the excluded relevant binary diff are retained. No production source changed.
A fresh locked compile passed; this documentation-only task does not claim a
full-build/code-test pass. Browser actually executed `control.named.wasm`:
SHA-256 `317315eb28507d6299aca0a4ed10d9637f48ec06c27ffd855b297290c1d95fe1`
(3,412,893 bytes); unnamed build SHA-256
`abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`.
All 111 registered media files hash identically before/after, also matching the
8064 media inventory; this is media equality, not route equality.

Chrome 151.0.7922.108 was headful, normal registered `deus_ex_demo` Launch,
Threads, 512 MiB, WebGL D3D32 at 640×480, stock clock (branchClock=0), automatic
slices, unchanged assets/detail settings. Existing explicit SwiftShader flags were
needed for a real WebGL context on this ops box. CDP SystemInfo identifies
SwiftShader/SwANGLE; the bridge exposes an Intel/Mesa renderer string, which is not
proof of hardware rendering. This shared ops-box diagnostic is not quiet final
performance or M1 evidence. No quality, frame-cap or timing changes were made.
Actual UI settings and both guest INIs are retained in scope4 command 35.

All input/interpreter/native observations here concern Win98 emulator compatibility
and performance for the original game. No Wine reference run was used.

## Aggregate upload counter

`lib/gpu-stream-webgl.js::_upload` counts explicit UPLOAD records for TEX2D,
CUBE, RT, VBUF and IBUF, including updates to existing resources. It does not mean
new textures, storage allocations, or every backend draw-buffer write. The D3DIM
producer creates RT/DS/TEX2D resources and submits DRAW_UP inline vertices with
vbuf/ibuf zero. Its counted uploads are therefore pixel-resource transfers, not
vertex/index-buffer uploads. The retained static trace gives callsites. The
owner's historical 235/289 uploads cannot be split into TEX2D versus RT from the
available aggregate alone. Zero new texture allocations is not zero uploads.

## Exact route and sampling

The new traversal used trusted keyboard/mouse events: Escape, Down×3, Enter for
Training; W 2500 ms to the unlocked door, E 200 ms, W 850 ms through it; pointer-
locked left turns, S 700 then 500 ms into the foyer; D 350 ms then six -200 relative
mouse sweeps (24 steps each). Nominal durations are command requests: actual event
and guest-clock times are in `scope4/inputs.json`, with before/after state in the
numbered command JSON. The corner plan was declared before its profile began;
it is a new ordinary live route, not a repaired snapshot. The reverse six-step
turn is a separate count-only census and must not be used as timing A/B.

Existing `profile-game-workers` CDP profiler sampled page and four Workers at
500 µs. The main guest is worker-0 (slot0); worker-1 is renderer; worker-2 is slot2;
worker-3 is slot1/audio. Three profile windows are retained; the primary busy
corner window spans about 26.8 seconds and its counters cover 185 actual presents.
Start/stop CDP skew is explicit. These are **sampled wall attribution**, not exact
CPU shares: idle, descheduling and blocking host waits matter. Renderer GPU/native
process CPU is outside these JS profiles. Percentages below use main Worker WASM
self samples, not all browser CPU.

| WASM index | Main guest Worker function | Self % of WASM | Sampled ms/present |
|---:|---|---:|---:|
| 1655 | `uop_fast` | 51.39 | 31.333 |
| 1714 | `th_uop_enter` | 4.40 | 2.681 |
| 646 | `th_load32_rop` | 2.82 | 1.720 |
| 702 | `th_pop_run_ret` | 2.19 | 1.336 |
| 1723 | `th_uop_enter_opt` | 2.14 | 1.305 |
| 1094 | `th_fpu_mem_ro` | 1.96 | 1.197 |
| 647 | `th_store32_rop` | 1.71 | 1.043 |
| 703 | `th_jmp` | 1.67 | 1.017 |
| 1511 | `bx_hot_bump` | 1.54 | 0.939 |
| 537 | `branch_end_at` | 1.38 | 0.841 |
| 525 | `page_resolve` | 1.21 | 0.740 |
| 1091 | `th_fpu_reg` | 1.14 | 0.696 |
| 682 | `th_call_ind` | 1.14 | 0.692 |
| 1603 | `uop_rg_grow` | 1.12 | 0.685 |
| 1642 | `uop_run` | 0.89 | 0.543 |
| 16630 | `run` | 0.88 | 0.538 |
| 699 | `th_push_run` | 0.82 | 0.503 |
| 9579 | `d3g_texture` | 0.80 | 0.489 |
| 355 | `guest_page_translate` | 0.75 | 0.460 |
| 669 | `th_push_r` | 0.73 | 0.448 |

Work-normalized main Worker self pools: uop_fast 31.333 sampled ms/present (51.39%
of WASM), threaded handlers 18.558 (30.44%, including entry 3.986 / 6.54%),
re-guard helpers 1.173 (1.92%), x87 helpers 2.098 (3.44%), page/address helpers
2.788 (4.57%), D3D front end 0.995 (1.63%), compiler 0.034 (0.056%). Inline x87
remains inside uop_fast and is not separated by this profiler. Main MMX/SSE helper
self samples are zero. Inclusive pools overlap and must not be added.

Across the same 185-present denominator, main Worker WASM is 60.968 sampled
ms/present, host including waits 10.378 and idle 73.224. Page host is 12.844;
renderer host 6.381 plus GC 0.439; slot2 host/waits 89.110 with only 0.100 WASM;
audio slot1 WASM 11.251 and host/waits 69.887. Large secondary-worker host shares
include Atomics waits and are not hot CPU. Exported counters independently give
66.945 ms/present main slice wall, 4.010 RPC wait, 71.575 gap and 6.868 render-drain
wall. None are final CPU time or may be summed across isolates to predict FPS.

Separate reverse-sweep census: main slot0 retired 97,425,724 blocks in 153 producer
frame ends (636,769/present), with 662,796,577 uop dispatch visits (4,332,004/present),
76,195,670 uop blocks (78.21%) and 120,831,747 x87 visits (789,750/present).
Main MMX visits are zero. Audio slot1 has 250,679,904 uop visits and 103,879,373 MMX
visits; slot2 has only 308 retired blocks. Per-worker boundaries differ by one
producer frame (slot1 154); raw histograms, handler counts and opcode arrays are
retained. Do not mix this count-only window with the timed-profile numerator.

## Actual native code and limits

Existing wasm-native captured function #1655 from the actual named browser module
on x64: V8 15.7.57 TurboFan, 26,688 bytes; SpiderMonkey C158.0 Ion, 27,590 bytes.
Both disassemblies and extracted native blobs are retained. Both use a native jump
table after opcode bound 0xa3 and contain scalar double arithmetic inline. V8
stores state in stack slots; SM stores/reloads both entry parameters. Neither
observation supplies a measured removable cost. No new optimization or generic
FP/guard lever follows from these baseline captures. These shell builds differ
from Chrome151 and provide no ARM64/M1 disassembly. The first V8 capture failed
because the default objdump search omitted /usr/bin/objdump; a fresh documented
OBJDUMP override capture passed on both engines, with finite native receipts.

No snapshot or WARP was earned here. The old 8064 futureInputArg/schedule restore
mismatch remains unresolved; no HOST masking or old-snapshot editing occurred.
Any future fixed-work route must start a NEW original with every future input
predeclared identically before capture and restore, then pass strict all-state,
API and PNG checks before CPU instructions:u on a quiet box. This task stops at
the useful profile because no qualifying lever was established. No benchmark box
was created (ID/state/expiry/stop receipt all null).

## Closure and retained evidence

Scope1 ended UNKNOWN external SIGTERM while waiting for a slot, without a guest.
Scope2 failed app discovery before a guest. Scope3 failed WebGL creation and used
software fallback, so is excluded. Its controlled stop forced worker retirement.
Scope4 earned the real WebGL profile and exited via original Escape/Exit/Yes:
actual program exit, native supervisor exit0, no leaks, all guest/render Workers
retired, memory released, forced=false, temporary Chrome profile removed. Earlier
failures remain retained and their stale endpoints were never reused.

The run retains actual WASM/facts, named top20/raw profiles, aggregate counters,
count-only per-thread census, exact input/declared plans, source/media provenance,
seven selected route screenshots, V8+SM native code and finite closure receipts.
See [recovery recipe](../perf/recipes/deus_ex_demo/busy-browser-8104/README.md).
