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

## x87 outside the tier: threaded fast arms (2026-12-11, x87-threaded)

Evidence: `scratch/runs/20261211T1600Z-x87-threaded/` (`result.json`).

**Why the x87 ran threaded.** `tools/x87-threaded-census.js` (new) decodes
every threaded block in a `--uop-census --handler-hist-thread=0` run over
batches 1600..1700. x87 is 64.57 M threaded instructions, 18.4% of the threaded
work. By threaded op: 190 `th_fpu_mem_ro` (base+disp) is 60.1%, 189
`th_fpu_reg` 36.8%, and 188 `th_fpu_mem` 3.1%. By the µop verdict on the
holding block: poor 40.0%, live 33.1% (a head with no verdict yet), not-a-head
24.6%, installed 1.8%, and every decline together 0.6%. **The tier almost never
refuses these for their form.** They are threaded because their blocks are
poor, cold or not loop heads, so making the tier accept more forms would not
move them. The leading forms were fld m32 (23.0%), fmul m32 (14.9%), fstp m32
(11.4%), faddp (10.1%), fld st(i) (8.0%), fmul st,st(i) (5.0%), fstp st(i)
(5.0%), fsub m32 (3.7%) and fxch (2.7%). Before the change, 30.6% went to
`$fpu_exec_mem_plain`, 32.6% to the fpu-direct entry of `$fpu_exec_mem`, and
36.8% to `$fpu_exec_reg`.

**Change (src/06-fpu.wat).** `$th_fpu_mem_ro` and `$th_fpu_reg` now hold their
own br_table fast arms for the common forms:

- FADD/FMUL/FSUB/FSUBR with m32/m64 (D8/DC r0,1,4,5).
- FLD m32/m64, FST/FSTP m32/m64.
- The same arithmetic on st,st(i) / st(i),st / ...P.
- FLD st(i), FXCH, FST/FSTP st(i).

The arms sit behind the existing `$fpu_direct` gate, so `--no-fpu-direct`
still routes every form through the 06 bodies. They are written inline instead
of calling `$fpu_exec_mem` / `$fpu_exec_reg`. Each arm keeps the full 06
semantics: tags, stale 80-bit images, raw shadows, PC24/PC53 rounding, and
eip_redirected loads that write nothing.

The register moves take the fast arm only when `$fpu_mv_exact` holds: no raw
shadow, and the value is zero or a normal f64 whose image is stale or equal to
its derivation (the 07d `ux-mv-bad` proof). Anything else falls back to the 06
body.

`$fpu_pc24` gained the 07d `ux-pc24-bad` shortcut. Under RC=nearest, with a
demoted exponent field in [2,254] or a zero value, the result is
promote(demote(v)). That makes D3D8's 24-bit precision mode, which GTA III
relies on, one round trip.

After the change, 89.2% of the threaded x87 takes a fast arm. The forms left
on the slow paths are:

- fnstsw ax (2.6%)
- frndint and fistp m32 (1.1% each)
- fcomp m32
- the op-188 absolute/SIB forms

**Bit-exactness.** `test/test-x87-fast-arms.js` (new) differentially fuzzes
random sequences of the fast forms. The sequences are mixed with FLD m80,
FILD m64, FFREE, FLDCW across PC/RC, FNSAVE/FRSTOR, FSTP m80, FNSTSW and
MMX/EMMS, and use special operands (NaN, inf, denormals, ±0). Each sequence is
run with fast arms on and compared against the plain 06 bodies, both in the
same module and against the control build's module: 1500/1500 cases. A
deliberately broken `$fpu_mv_exact` fails 30/400.

These also pass:

- all of `test-*x87*` / `test-*fpu*`, including the sqrt-exact, sqrt-rounded
  and sqrt-subnormal suites (box, 0 failures)
- test-uop-opt-identity
- test-uop-compiler
- test-mmx-x87-lazy-fuzz
- test-x86-ops

Negative: `test-x87-fprem1-rounding.cjs` has 72 FRNDINT C1 failures. They are
identical on control, so they are pre-existing and not caused by this change.

**Measured** on box bx_bxu4twbs (x86-64, `instructions:u`, window-only perf
stat, interleaved arms c1=ctl / v / c2=ctl with the order rotated each rep;
the window block counts are identical across arms):

| workload | reps ctl/var | control median | variant median | delta | ctl spread (null) | worst case |
|---|---:|---:|---:|---:|---:|---:|
| UT2003 benchmark, 1500..1800 | 8/4 | 203.559 G | 196.941 G | **−3.25%** | 0.07% | −3.24% |
| Unreal SE Nyleve walk, 1550..2290 | 6/3 | 1136.57 G | 1118.15 G | **−1.62%** | 0.05% | −1.60% |
| Deus Ex Training walk, 1600..1990 | 6/3 | 287.13 G | 282.73 G | **−1.53%** | 0.65% | −0.78% |
| StarCraft Terran mission, 4800..5300 | 6/3 | 58.462 G | 58.454 G | −0.01% (neutral) | 0.03% | +0.05% |

StarCraft runs almost no x87, so it is the guard: the bigger handlers did not
cost the integer path anything. `cycles:u` was not used, because the A/Bs ran
three to a box and cycles move with load.

**Native code** (`tools/wasm-native.js`; files in `native/`). Laptop arm64
used V8 15.4.49 / SM C155; box x64 used V8 16.1.143 / SM C163. The fast path
in TurboFan is call-free: `$fpu_mv_exact`, `$gl32_native` and `$gl64` are
inlined. V8 also inlined the `$fpu_exec_reg` fallback into `$th_fpu_reg`, which
is why that function is 16 KB.

In Ion, `$gl32_native` / `$gl64` stay calls, exactly as on control's direct
path. Ion also keeps the decoded reg field in a stack slot.

| function, bytes (SM ctl / SM var / V8 ctl / V8 var) | arm64 | x64 |
|---|---|---|
| `$th_fpu_mem_ro` | 648 / 4344 / 992 / 3616 | 528 / 3748 / 896 / 3584 |
| `$th_fpu_reg` | 600 / 4388 / 2016 / 16320 | 488 / 3818 / 1728 / 16960 |
| `$fpu_pc24` | 288 / 356 / 320 / 384 | 355 / 439 / 384 / 512 |

No browser-profile or phone measurement was taken; the result is box
`instructions:u` only.

**Next.** The remaining threaded x87 is 10.8%, made up of:

- fnstsw ax
- frndint + fistp (the `ftol` idiom)
- fcomp m32
- the op-188 forms

Each is a candidate for the same treatment. The larger lever is still the
verdict side: 73% of this x87 sits in poor or live blocks. That is the
uop-hottable lane.
