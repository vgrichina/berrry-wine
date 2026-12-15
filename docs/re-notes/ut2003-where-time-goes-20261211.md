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

## Hot table and verdict map: measured, nothing landed (2026-12-11, uop-hottable)

Evidence: `scratch/runs/20261211T1800Z-uop-hottable/` (box TSVs, census heads,
one patch per arm). Same route and box method as above, base 7ede5c860.

**Why repeats happen.** `tools/uop-census.js` now classifies each repeat
compile by what happened since the head's previous compile. In the control
window, 2335 of 2365 repeats (98.7%) follow a **flush that dropped the
program**. Only 30 are a lost map way (21 live, 8 poor, 1 decline marker).
There are 15 flushes in batches 1500..1800, each with the 3 MB big arena
full (p90 2.94 MB in use). The "903 repeats on 5+-head sets" line above shows
where repeats sit, not why: a 4x verdict map moves it by 1%. The census now
labels that line "(where, not why)".

**Arms** (`instructions:u`, batches 1500..1800, control 203.556–203.576 G
over 8 runs, band 0.01%):

| arm | change | UT2003 | StarCraft 4800..5300 | Deus Ex 340000..377000 |
|---|---|---:|---:|---:|
| h | hot table 2048→8192 sets (`$UOP_HOT` 256 KB) | −0.71% (2 reps) | −0.16% (2 reps) | −0.20% (1 rep; an earlier pair without `--branch-clock` ran different block counts per arm and is discarded) |
| vm | verdict map 1024→4096 sets in the big arena | +2.19% | | |
| vmh | vm + h | −0.14% | | |
| ln | live head answers "settled", enter op clears no-bump on death (v1) | +2.38% | | |
| ln2 | ln, keeps the block instead of retiring it | −0.88% | **+2.36%** | |
| hln2 | h + ln2 | −0.81% | **+2.31%** | |
| a37 | h + big arena 3 MB→3.44 MB | −0.61% | +0.01% | |

Takeovers drop 2.76 M → 0.60 M with h, but compiles do not move (5506 →
5514, repeats 43.0% → 43.3%). Repeats do not move with vm or vmh either
(42.0% / 41.6%), or with ln2 (42.0%).

**Arena-size sweep: the −0.7% is layout chaos.** Changing only the big
arena's size (no table change) moves UT2003 from −0.65% to +1.79%. Each size
shifts when the 15 flushes land, so which programs are live at the window's
end. The h arm, paired with control at the same arena size:

| big arena | control tables | h | h − control |
|---|---:|---:|---:|
| 0x2C0000 | +1.79% | +2.62% | +0.83 pp |
| 0x2D0000 | −0.65% | +1.51% | +2.17 pp |
| 0x2E0000 | +1.04% | +1.67% | +0.63 pp |
| 0x2F0000 | +0.58% | −0.39% | −0.97 pp |
| 0x300000 (shipped) | 0 | −0.71% | −0.71 pp |
| 0x310000 | +0.65% | −0.37% | −1.02 pp |
| 0x320000 | +0.85% | +0.60% | −0.25 pp |
| 0x330000 | +0.41% | +0.17% | −0.24 pp |
| 0x340000 | +0.62% | +0.22% | −0.40 pp |

The h − control column averages +0.00 pp over nine sizes and ranges from −1.02 to +2.17 pp. So
the h arm's −0.71% at the shipped size is one draw from that spread, not an
effect. The same holds for ln2, which also loses 2.3% on StarCraft. **No arm
lands.** No native disassembly was captured, because no variant is claimed
as a win.

**What would move it.** The repeats are flush victims, so the lever is the
arena's eviction policy, not the hot table. A partial or generational flush
would keep the hot programs and drop the cold ones; today a full arena drops
every program. The 3 MB→3.44 MB arena alone does not help (a37 is inside the
sweep spread), and the sweep shows the shipped 3 MB is already near the
minimum. Any such change must be judged across an arena-size sweep like the
one above, never at one size.

## Ring eviction landed: a full arena keeps its hot programs (2026-12-12, uop-evict)

Evidence: `scratch/runs/20261212T0130Z-uop-evict/`; design and full tables in
`docs/uop-tier-design.md` §38. `--uop-evict=N` (default 1, 0 = the old full
flush): when the arena is full, a CLOCK cursor evicts only the programs not
entered (or chained into) since it last passed them, instead of dropping
every program.

- **Census, boot to 1800, shipped arena:** compiles 5502 → 4053 (−26%),
  repeat compiles 42.9% → 22.9%, flushes with the arena full 7 → 0. The
  repeats left are 885 heads the cursor evicted and later met again.
- **Arena-size sweep, batches 1500..1800, paired with control at each of
  the nine sizes above:** instructions −0.99..−2.81% (mean −1.99%), cycles
  −0.69..−4.17% (mean −1.92%), task-clock negative at all nine sizes (mean
  −3.17%). The same build with `--uop-evict=0` is −0.03..−0.67% (mean
  −0.31%), so the policy is about −1.7 pp of instructions. A rerun of the
  landed build at three sizes repeats the instructions exactly; its cycles
  are −1.68/−0.52/+0.27%, so read the time gain as about −1%, on a box whose
  control task-clock spread is 4–15%.
- GTA III's drive window (three sizes): instructions −0.5..−4.4% by median,
  −2.1..−4.5% by minimum, compiles −19%; StarCraft and Deus Ex in §38.4.

## Next levers (by size)

1. **Arena flush policy — done** (ring eviction above, −2% instructions
   across the sweep). What is left of it: the 885 heads the cursor evicts and
   meets again, which a better heat signal than "entered since the last lap"
   would keep.
2. **x87 outside the tier: 11–15%.** `$th_fpu_mem_ro`, `$fpu_exec_mem_plain`
   and the phys80 helpers lead. Threaded `FMUL/FST m32` is not on the
   fpu-direct path.
3. **ESP-relative indirect calls** (qsort comparators, 2.0 M weight). These
   need the static ESP delta at decode, which the DFS scan does not track.
   *Done 2026-12-13 (uop-refused, [uop-tier-design.md §46](../uop-tier-design.md)):*
   no ESP delta is needed. The guard reads `[esp+disp]` at run time, before
   the push. msvcr70 qsort's partition loops (`+0x7c00306a`, `+0x7c0030c6`,
   `+0x7c0030ed`, `call [esp+0x128]`) and shortsort (`+0x7c003230`,
   `call [esp+0x24]`) now compile through the call-indirect retry. The
   window costs 2.4% fewer host instructions.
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

## x87 outside the tier, round 2: the leftover forms (2026-12-12, x87-tier)

Evidence: `scratch/runs/20261212T0120Z-x87-tier/` (`result.json`).

**Tier or threaded?** The leftover forms were not refused by the µop tier:
FNSTSW AX and FCOM/FCOMP m32/m64 are already native 07e ops, FRNDINT a service
op, and every decline together is 0.6% of the threaded x87. They run threaded
because their blocks are poor (40%), live (33%) or not loop heads (25%). So
the tier-first rule points at the verdict side (uop-evict / uop-hottable
lanes), and the form side is 06's threaded arms.

**Change (src/06-fpu.wat).** The memory arms of `$th_fpu_mem_ro` became the
`fx-mem-arms` macro, now shared by op 188 `$th_fpu_mem` (absolute and SIB
operands, which previously had no fast arm at all). The macro gained:

- FCOM/FCOMP m32/m64 (D8/DC r2,3): IE on NaN, C3/C2/C0 with C1 cleared, pop.
- FILD m32 (DB r0) into an empty slot.
- FIST/FISTP m32 (DB r2,3): rounds by RC with nearest/floor/ceil/trunc (no
  plain trunc of an unrounded guest float); out of range stores 0x80000000 with
  IE alone; inexact sets PE and C1=up; status and pop only after the store
  and not when it redirected.

`$th_fpu_reg` gained FRNDINT (D9 FC: C1 cleared, PE and C1=up only when the
value changed, image left stale) and FNSTSW AX (DF E0). Every arm that reads
ST0 requires `$fpu_mv_exact`, exactly as the round-1 arms do, so the image
path is never bypassed for an 80-bit value with extra precision.

**Coverage.** Census of the variant, UT2003 batches 1600..1700: threaded x87
on a 06 fast arm went from 89.2% to 98.5% (static classification by form;
`tools/x87-threaded-census.js` updated). What is left: fild/fistp m64
(0.3% each), fchs (0.2%), fcomp st(i) (0.2%), fdiv m32 (0.1%), fsqrt (0.1%).

**Bit-exactness.** `test/test-x87-fast-arms.js` now fuzzes the new forms,
op-188 absolute and SIB encodings included, with pools around ±2^31, ±0.5,
±1.5 and 2^52+1. 3000/3000 cases against the plain 06 bodies in the same
module and against the control module. Mutants each caught: FRNDINT C1
(13/1500), FIST bound off by one (5/1500), FILD unsigned (218/1500), FNSTSW
TOP (793/1500), FCOM C1 kept (10/1500). An op-188 FISTP m32 of 2^31 through
abs, SIB and 190 encodings gives 0x80000000 on all three. All `test-*x87*` /
`test-*fpu*` pass (sqrt suites on the box; fprem1-rounding's 72 FRNDINT C1
failures are identical on control), as do test-uop-opt-identity,
test-uop-compiler, test-x86-ops and test-dispatch-macro.

**Measured** on box bx_3xh7cpdc (x86-64, window-only `instructions:u`,
c1=ctl / v / c2=ctl rotated), base b71dc6c51:

| workload | reps ctl/var | control | variant | delta | ctl spread (null) |
|---|---:|---:|---:|---:|---:|
| UT2003 benchmark, 1500..1800 | 8/4 | 195.031 G | 194.571 G | **−0.24%** | 0.04% |
| Unreal SE Nyleve walk, 1550..2290 | 6/3 | 1113.847 G | 1109.733 G | **−0.37%** | 0.00% |
| Deus Ex Training walk, 1600..1990 | 6/3 | 285.216 G | 284.218 G | −0.35% (inside null) | 0.98% |
| StarCraft Terran mission, 4800..5300 | 6/3 | 59.463 G | 59.458 G | −0.01% (neutral) | 0.04% |

UT2003 re-measured rebased on 080885dd9 (uop-svc SEH push, uop-evict): 4/2 reps,
192.531 G → 192.031 G, **−0.26%**, null 0.00%.
The new arms cover about 10% of the threaded x87 executions (fnstsw 2.5%,
fcom/fcomp 2.1%, frndint and fistp m32 1.1% each, fild m32 0.7%, other op-188
forms 2.5%). Several already ran on the fpu-direct entry, so a fraction of a
percent is the expected size. The forms side of threaded x87 is now
exhausted; what is left of the 10.8% is the cost of running x87 threaded at
all, which only the verdict side (getting poor/live/not-a-head blocks into
the tier) can remove.

**Native code** (`native/` in the run; laptop arm64 V8 15.4 / SM, box x64 V8
16.1.146 / SM). x64 bytes ctl → var: `$th_fpu_mem` Ion 523 → 6845, TurboFan
896 → 6016; `$th_fpu_mem_ro` Ion 3748 → 6853, TurboFan 3584 → 6080;
`$th_fpu_reg` Ion 3818 → 5038, TurboFan 16960 → 16256 (V8 no longer inlines
all of `$fpu_exec_reg` into it: 243 → 102 call sites). Ion keeps the guest
load/store helpers (`$gl32`, `$gl64`, `$gs32`) as calls in the new arms, as it
does on every 06 path; TurboFan inlines them. StarCraft, the integer-path
guard, did not move.

## Verdict census, corrected (2026-12-12, uop-verdicts)

Evidence: `scratch/runs/20261212T1100Z-uop-verdicts/`. Design notes:
[uop-tier-design.md §40](../uop-tier-design.md).

**The "live 33%" above was tier work.** The block histogram counted every µop
enter as a threaded entry of its head block. In the x87-tier window, 7.06 M
of 40.8 M entries were enters. Now `$hot_block_hist_unrecord` takes the
enters back out, and the JSON carries `tierEnters`. On the corrected
histogram (b38bff54a, window 1600..1700):

- Threaded x87 is 42.8 M instructions, 17.3% of 247 M threaded
  instructions. The old figure was 64 M.
- The tier runs 53 M blocks against 30 M threaded entries.

Threaded x86 instructions by verdict:

| verdict | share |
|---|---:|
| no-verdict | 35.8% |
| poor | 27.0% |
| head-unsupported | 24.5% |
| no-backedge | 9.3% |
| call-indirect | 1.1% |

- **Head-unsupported** is the engine.dll SSE transform block
  (0x1042efxx–0x1042f2xx). `--uop-sse --uop-sse-native
  --uop-retry-ladder=15` cuts threaded instructions to 176 M (−29%). Host
  instructions over the 1500..1800 window fell only −0.48% (3 reps), with
  cycles in the noise.
- **Poor** was partly a scoring bug: traces leaving through a RET they
  cannot name credited no work (§40.4). The fix takes threaded instructions
  to 230 M. Adding `--uop-poor-work=8` takes them to 208 M.
- Box A/B of the fix (now default-on), window 1500..1800, 2×4 reps:
  instructions −0.93%, cycles median −3.4% and −5.6%. `--uop-poor-work=8`
  on top added nothing (−1.03% instructions).
- What is left threaded:
  - no-verdict 38.6%, with engine.dll+0x10424ac0 the single largest block
    (5 instructions, 6.5% of entries, entered from the desk).
  - The SSE block at 26%.
  - Short poor traces.

## µop hot loops and JIT ceiling (2026-12-12, uop-jit-bench)

The profile is flat (top 10 = 33%, top 50 = 62% of window µops). Programs are short (102 µops per enter) and x87 is 13.4% of µops. Guards:
ret/indirect target stable only 65.9%, JTBL index stable 31.7%, and 14% of non-stack accesses land in the stack window. That is the
weakest case for speculation in the set. Evidence: `scratch/runs/20261212T1600Z-uop-jit-bench/`; design write-up in docs/uop-tier-design.md §41.

## Why the no-verdict code is not compiled (2026-12-13)

[uop-tier-design.md §42](../uop-tier-design.md) has the gate-path census
of window 1600..1700. 38.6% of threaded x86 instructions are `no-verdict`.
83% of that work arrives through a transfer that bumps the hot table, and
81% of it is in blocks entered 1K+ times per window. No head reaches the
firing rate (128 bumps per epoch); the bulk sits at 1–8 per epoch.

Loosening the gate is a large loss:
- `--block-exec-walk-k=64` costs +119% instructions over 1500..1800;
- `--uop-hot-age=524288` costs +63%.
UT2003 already evicts 2291 programs from the 3 MB arena at base. At k64
it compiles 181K programs (96% recompiles of evicted heads).

engine.dll+0x10424ac0 (9.9% of no-verdict work) is entered 1710 times per
epoch from the desk and never bumped.

## The last slow SSE and GETCF, in the tier (2026-12-13, ut-sse)

[uop-tier-design.md §48](../uop-tier-design.md) has the detail. Census of window 1600..1700:
- **What still went through a handler:** 5.1 M kind-34 executions. SHUFPS between registers with imm8 0 was 53%: §44's rule let only a nonzero imm8 run native. CMPPS and MOVMSKPS were 21% each.
- **GETCF:** 6.74 M per 100 batches, 57% of them in qsort's copy loop (`msvcr70+0x7c00306a`'s program). Each one left `$uop_fast` for `$get_cf`.

All of it now runs native behind `--uop-opt` 0x40000000 (S48), which is on by default:
- **SSE sites:** 3117 of 3117 kind-34 sites are native (2980 before).
- **Service calls:** 296.1 M → 268.7 M.
- **instructions:u:** 180.78 G → 173.72 G over 1500..1800 (**−3.90%**). The null arm differs by −0.04%, and the frames are identical.

What is left in the service exits:
- 4.74 M window misses of the native SSE memory ops
- ICHK and EXITI, 2.44 M each
- BCC, 1.56 M

Evidence: `scratch/runs/20261213T2004Z-ut-sse/`.

## x87 compact state, Mode A / Mode B (2026-12-13, uop-tier-design §49)

Botmatch benchmark window 1500..1800 (snapshot 1300, `--d3d9-gps=null`).
instructions:u, 3 reps, base 180.353G: Mode A **-2.97%**, Mode B -3.32%,
null -0.05%. Same 240M blocks, API calls and draws (3109) in every arm.
Cycles on the shared VM swung 20-35% between reps whenever another
process ran (a profile of m against a was running alongside reps 0-1);
the quiet rep 2 has A at -4% cycles, and `perf record -e cycles:u` puts
the same functions on top in both builds. Evidence:
`scratch/runs/20261213T2040Z-x87-compact/`.

## 2026-12-13: §51, SSE/x87 window misses inline and the per-app gate

Native SSE and x87 memory misses now take `$uop_fast`'s inline TLB instead
of the service ops, and ICHK runs inline: −2.31% instructions:u on the
1500..1800 botmatch window (SSE miss services 2.05 M → 0 per 300 batches,
re-guards −31%). `ut2003_demo` now carries `uopGate: { age: 524288,
arenaMb: 12 }`: −7.13% on that window from a snapshot, −5.16% from boot,
frames identical. Details: docs/uop-tier-design.md §51. Evidence:
`scratch/runs/20261213T2245Z-uop-combo/`.

## qsort as WAT, the comparator as its µop program (2026-12-13, ut-qsort)

[uop-tier-design.md §54](../uop-tier-design.md) has the detail.

**The workload.** msvcr70's qsort, found by its code bytes (FNV-1a over the
main piece and the BBT stubs). In UT2003 it is loaded at 0x1149a000. Over
batches 1300..1800:
- 11221 calls, all from the same caller (`0x10de08b5`);
- 853 K elements, average 76, largest 780, 16-byte elements;
- 8.9 M compares and 1.9 M swaps. That is 10.4 compares and 2.2 swaps per
  element, so the lists arrive in near-random order, not nearly sorted.

**What changed.** Handler 396 runs qsort's own instructions over the guest
state. Swaps are native and width-aware, and the game's comparator runs as
its µop program in place.

**Results, window 1500..1800, 3 reps plus null:**
- Branch clock: instructions:u 173.05 G → 166.54 G (**−3.76%**). The null
  arm was −0.12%. Frames, blocks and API calls are identical.
- Production block clock: −5.4%. On that clock the comparators had no
  program, and the handler still wins.
- Guest memory is identical: only emulator-private pages differ. One of
  them is UOP_HOT, which `guest-hash` does not exclude.

**Landed on by default.** `--no-uop-qsort` turns it off. Deus Ex, Unreal
SE, GTA III, StarCraft, Spelunky Classic and HD show no regression.

**Next.** V8 keeps a third of the handler's instructions on the stack
frame (§54.4).

Evidence: `scratch/runs/20261213T2315Z-ut-qsort/`.

## Where UT2003 time goes now (2026-12-14, uop-audit)

Measured on fixed main 9d8fe856b at the default `--uop-opt2` 0x19. The
window is the botmatch, batches 1500..1800, on the branch clock, starting
from a `--snapshot-retranslate` snapshot. On the Boat box the window costs
144.2 G `instructions:u`. Profile: perf `-c 200000`, 584609 samples. Wasm
frames are named through `build/watx-facts.json`, not `func-index.js`.

| # | function | share | # | function | share |
|---|---|---|---|---|---|
| 1 | `$uop_fast` | 51.05% | 11 | `$th_load32_rop` | 1.29% |
| 2 | `$uop_run` | 3.33% | 12 | `$th_ret` | 1.22% |
| 3 | `$uop_reguard_wide` | 2.42% | 13 | `$g2w_slow` | 1.16% |
| 4 | `$th_uop_enter` | 2.29% | 14 | `$virtual_reserve_place_admitted` | 1.06% |
| 5 | `$guest_page_translate` | 2.16% | 15 | `$th_qsort` | 1.05% |
| 6 | JS `gpu-stream.js:643` execute | 2.12% | 16 | `$page_watch_is_watched` | 1.00% |
| 7 | `$th_fpu_mem_ro` | 2.12% | 17 | `$bx_hot_bump` | 0.99% |
| 8 | `$th_fpu_reg` | 2.05% | 18 | `$th_store32_rop` | 0.67% |
| 9 | `$th_uop_enter_opt` | 1.60% | 19 | `$run` | 0.63% |
| 10 | `$uop_code_write_scan` | 1.40% | 20 | `$th_mov_r_r` | 0.62% |

Further down the profile:

| function | share |
|---|---|
| `$g2w_affine_span` | 0.56% |
| `$uop_live` | 0.55% |
| `$code_page_test` | 0.51% |
| `$g2w` | 0.48% |
| `$th_call_ind` | 0.47% |
| `$page_enter` | 0.44% |
| `$uop_window_set_raw` | 0.42% |
| `$uop_reguard` | 0.25% |

**The re-guard path is the largest block outside `$uop_fast`.** These
functions add up to about 11% of the window:
- `$uop_reguard_wide`, `$uop_reguard`, `$uop_window_set_raw`;
- `$guest_page_translate`, `$page_watch_is_watched`, `$code_page_test`,
  `$g2w*`;
- `$uop_code_write_scan`.

The window makes 34.6 M re-guards and 141.4 M TLB hits.

The x87 threaded handlers `$th_fpu_mem_ro` and `$th_fpu_reg` are the next
largest at 4.2%.

**µop op census** (whole window, `--dump` of the µop counters):
- 1,784 M ops over 15.49 M enters, which is 115 ops per enter;
- 1780 live programs.

| op | share | op | share | op | share | op | share |
|---|---|---|---|---|---|---|---|
| LDX32 | 15.42% | MOV | 6.62% | PUSH32 | 5.52% | STX32 | 4.71% |
| ADDI | 4.58% | XARM32 | 4.19% | ANDI | 3.83% | XFLD32 | 3.75% |
| LEA | 3.22% | XLOGIC | 2.60% | XFST32 | 2.17% | XARR | 2.06% |
| CJMP | 1.98% | POP32 | 1.88% | WORK | 1.79% | REC | 1.39% |
| ADD | 1.38% | EXTH | 1.22% | XMOV | 1.11% | RECSUB | 1.08% |

The top 25 ops cover 75.5%. Memory ops (LDX/STX/PUSH/POP) are about 28%.

**Next.** The levers are:
- fewer re-guards: more TLB reach, or keeping the window across the
  writes that `$uop_code_write_scan` now sees;
- the x87 forms still outside the tier.

Evidence: `scratch/runs/20261214T2034Z-uop-audit/` (`box/bx_q8avcss4/out/prof-ut-m.named.txt`, `opcensus-ut-m.json`).
