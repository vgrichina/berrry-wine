# UT2003 where time goes (2026-12-11, ut2003-perf)

`ut2003_demo`, D3D8 → WebGL, Threads, DM-Antalus botmatch. On the M1 the
game shows 4.4–6.1 frames/s alive. The guest worker is busy ~965 ms of every
second, and the render worker spends 2–10 ms a frame. So the game is bound by
x86 emulation, not by the GPU or the D3D front end.

Evidence: `scratch/runs/20261211T1140Z-ut2003-perf/` (`result.json`).

## Fixed-work route (box)

The demo's own benchmark is deterministic under `--branch-clock`, so no input
route is needed:

```
node test/run.js --no-build --app=ut2003_demo --quiet-api --quiet-blocks --no-close \
  --args='dm-antalus?spectatoronly=true?numbots=12?quickstart=true?attractcam=true -benchmark -seconds=77 -exec=..\Benchmark\Stuff\botmatchexec.txt -d3d -window -nosound' \
  --d3d9-gps=null --screen=1100x840 --batch-size=200000 --branch-clock --cpu-window=1500:1800
```

Batches 1500..1800 are 240,000,000 blocks, 122 presents and 3109 GPS draws in
every arm. Wrap the run in `perf stat` with the `tools/perf-window-preload.cjs`
fifo, as `scripts/utwin.sh` does. Repeated runs give bit-identical uop
counters. `instructions:u` is bimodal by about 0.1% (212.26 G or 212.49 G on
control), so the noise band is 0.11%.

## Time split

These are V8 CPU profiles bucketed by WAT function (`scripts/bucket.js`, names
from `tools/func-index.js`).

| bucket | browser guest worker (M1, Chrome, 29 s alive) | box node (census window) |
|---|---:|---:|
| µop tier (programs + enter/exit) | 36.1% | 34.1% |
| threaded x86 handlers (non-FPU) | 32.4% | 34.7% |
| x87 outside the tier | 15.2% | 11.4% |
| hot gate / chaining / desk | 7.1% | 7.8% |
| g2w / memory helpers | 3.0% | 2.6% |
| JS / native other | 1.9% | 3.7% |
| decode / code cache | 1.0% | 1.1% |
| D3D8/D3D9 front end + GPS encode (WAT) | 0.8% | 1.2% |
| Win32 API thunks + handlers | 0.6% | 0.9% |

Top self functions on the box:

| function | share |
|---|---:|
| `$uop_fast` | 23% |
| `$uop_run` | 4.2% |
| `$th_load32_rop` | 3.8% |
| `$th_fpu_mem_ro` | 3.1% |
| `$th_uop_enter` | 3.0% |
| `$bx_hot_bump` | 2.8% |
| `$th_uop_enter_opt` | 2.2% |
| `$th_sse_rr` | 2.1% |
| `$th_compute_ea_sib` | 2.0% |
| `$branch_end_at` | 1.9% |

Guest time by module, from block entries in the census window:

| module | share |
|---|---:|
| engine.dll | 51% |
| d3ddrv.dll | 21% |
| core.dll | 15% |
| msvcr70.dll | 13% |

### D3D8 per frame (batches 1500..1800, `--trace-api-counts`)

| call | per present |
|---|---:|
| SetTextureStageState | 379 |
| DrawIndexedPrimitive | 261 (GPS: 238 buffer draws, 25.5 merged draws) |
| SetRenderState | 242 |
| SetTexture | 174 |
| SetLight | 112 |
| SetStreamSource | 107 |
| Buffer Lock/Unlock | 101 each (91 buffer uploads, 382 buffer hits) |
| SetTransform | 90 |
| SetIndices | 70 |

The whole front end and its encode are about 1% of guest CPU, so caching
per-draw work there cannot move the frame rate. The busiest APIs are
msvcr70/kernel32 per present: `floor` 2157, and the TlsGetValue +
GetLastError + SetLastError triple 1249 each. Thunks plus handlers are only
0.6–0.9%.

### µop coverage (census, box)

- 5472 compiles over 3181 heads. Repeat compiles are 41.9%, and 903 of them
  are on verdict-map sets holding 5+ heads.
- The hot table makes 2.74 M way takeovers. 36.3% of threaded entries in the
  window are on heads with no verdict, and 34.9% sit in a set holding more
  than 4 listed blocks: the 2048×4 hot table thrashes.
- Declined forms, weighted by block entries:

  | form | weight |
  |---|---:|
  | `call` (ESP-relative icall: qsort-style comparators in ut2003.exe) | 2.0 M |
  | `0f 28` movaps | 1.7 M |
  | `0f 18` PREFETCH | 0.69 M |
  | `0f c2`/`0f 57`/`0f 12`/`rep 0f 10` SSE | 1.0 M |
  | `0f ae` | 0.37 M |
  | `rdtsc` | 0.36 M |
  | `cld` | 0.26 M |

## Landed: PREFETCH and SFENCE are tier NOPs (07e `$uc_decode1`)

`0F 18 /0-/7` (PREFETCHNTA/T0/T1/T2 and the reserved hint forms) now join the
`0F 1F` NOP arm, and `0F AE F8` (SFENCE) is lowered as a NOP. This matches
07-decoder, where both are already NOPs: wasm memory needs no fence. Before
this, every MMX copy and mix loop in core.dll and ut2003.exe that prefetches
ahead was declined as `head-unsupported`.

Box, Linux x86-64, Node 24, interleaved arms, `instructions:u` over batches
1500..1800:

| arm | reps | instructions:u | vs control |
|---|---|---|---:|
| control (62aa6d55a) | 9 | 212.26 / 212.49 G | — |
| prefetch+sfence | 5 | 203.56 / 203.80 G | **−4.1%** |
| + live-settle (see below) | 6 | 204.60–204.67 G | −3.6% |

The noise band is 0.11%, the bimodal control spread.

No-regression checks on the same box, 3 interleaved reps each:

| workload | control | prefetch+sfence | change |
|---|---|---|---:|
| Deus Ex Training walk, batches 340000..377000 | 369.83 G | 369.88 G | +0.01% (inside the control spread of 0.02%) |
| StarCraft shareware, batches 4800..5300 | 58.449 G | 58.459 G | +0.02% (inside the 0.04% band) | Uop blocks over the run
rise from 1.040 G to 1.089 G, and installs rise from 5212 to 5384.

Native code: only the compiler changed (`$uc_decode1`, cold). Its Ion and
TurboFan disassembly is in `native/pf-uc_decode1.{ion,v8}.txt` against
`base-uc_decode1.ion.txt`. No runtime handler changed: the gain is purely more heads compiled.

## Measured and not landed

- **live-settle** (07d): a head whose program is live answers "settled" to
  `$uop_try`, so it is marked no-bump, and its enter op retires the block when
  the program dies. It skips 1713 of 2048 re-entry bumps in the focused test,
  but costs **+0.4%** over prefetch-only. Retiring blocks on program death
  drives compiles up (7753 vs 5384 installs) and enters down. The patch is
  kept in the run dir (`ls-full.diff`).
- `--uop-icall`: **+46%** (310.8 G). The inline-cache guards and call exits
  cost far more than the threaded `call [r]`.
- `--uop-iat`: **+1.0%**.
- `--uop-hot-age=131072`: −0.19%, inside 2× band. The desk bump was −0.57%
  here but is known to regress StarCraft.
- `--uop-sse` / `--uop-sse-native`: neutral on this window.

## Next levers (by size)

1. **Hot-table thrash and repeat compiles.** 36% of threaded entries are on
   heads with no verdict, set aliasing causes 2.7 M takeovers, and 42% of
   compiles are repeats. A bigger or better-hashed hot table, plus a verdict
   map with more ways, is the cheapest generic lever. Measure it with this
   route.
2. **x87 outside the tier: 11–15%.** `$th_fpu_mem_ro`, `$fpu_exec_mem_plain`
   and the phys80 helpers lead. Threaded `FMUL/FST m32` is not on the
   fpu-direct path.
3. **ESP-relative indirect calls** (qsort comparators, 2.0 M weight). These
   need the static ESP delta at decode, which the DFS scan does not track.
4. **movaps / SSE packed forms in the tier** (`0f 28`, `0f c2`, `0f 57`,
   `0f 12`). They are declined today. `--uop-sse` covers part, but was
   neutral, so profile the SSE window miss-services (49.8 M) first.
5. **CLD / RDTSC as tier ops.** Small weight; CLD needs a new 07d op.
