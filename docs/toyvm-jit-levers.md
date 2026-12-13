# Toy VM: more aggressive µop JIT levers, measured on real game loops

December 2026 (agent toyvm-jit-bench). The owner asked whether the toy VM's
µop JIT could do much more: guest registers in wasm locals, stack slots kept
in locals, flags as values, inlined memory accessors, bigger regions, and
speculative guards. Before building any of these, the hot loops of the DOS
games were reviewed: what each loop actually does, and how often each
speculation's guard would hold. Then each lever was measured on its own,
inside the real game runs. Evidence: `scratch/runs/20261213T0010Z-toyvm-jit-bench/`.

## Tools

- `tools/toyvm/hot-loop-review.js`, a `dos-app-run.js --hook`: single-steps
  short bursts of a real run (DOOM, Duke3D, Tyrian, Scorch) and records, per
  instruction, registers, segment bases and memory operands. Out: the top
  loops (self share by instruction count) with their x86 listing next to the
  µop build, per-iteration traffic, and the success rate of each guard a JIT
  would speculate on. `--review-snap=KEY` also saves the machine at a loop
  head (for `jit-lever-bench.js`). Usage is in the file header. Paged code
  (Quake, Jazz in play) is not stepped, so those two are out of this review.
- `tools/toyvm/uop-lever-hook.js`, a `dos-app-run.js --hook`: attaches the
  µop tier (`uop-live.js`) to a real game run with one lever arm:
  `--lever-config=` an `ablationConfigs` name (`all`, `allRP`, `-PASS` = all
  but one pass), `--lever-engine=straight` (each program its own wasm
  function, every vreg a wasm local), `--lever-chain` (one E1 arena,
  resident registers), or `off` (L1 through the same hook). It reports host
  CPU from `--lever-from` to the end, optimizer time, and the end state
  (guest RAM hash, dispatches) that must match L1 for the arm to be exact.
- `tools/toyvm/jit-lever-bench.js`: the same arms from a loop-head snapshot
  without a DOS host (stops at the first INT), with exactness against L1 and
  `--dump=DIR` of each straight module for `tools/wasm-native.js --wasm=`.
  Good for exactness and native code; NOT for timing the games: L1's own
  compile and the first INT dominate its short fixed work.
- `uop-live.js` gained `engine: 'straight'` (off by default): the program is
  compiled to its own module in the background and the head stays L1's until
  it lands.

## Hot-loop review

Stepped bursts of 20,000 instructions in gameplay: DOOM 1.76M instructions
(12-16.4 guest s), Duke3D 2.16M (64-74.8 s at 10 MIPS), Tyrian 2.12M
(40-56 s), Scorch 1.96M (30-37.8 s). Guards per loop iteration, in percent.
`code` is the loop's bytes unchanged since the last visit, `entry code` the
same test at each entry from outside, `alias` that no non-stack access
touched a dword a stack-form access ([SP/BP+k], push/pop/call/ret) touched in
the iteration, `ldval` a load reading the same address and value as at its
last execution, `stride` a memory site moving by the same delta. Full table:
`rates.tsv`.

| loop | self | insns/iter | iters/entry | sp seg smc irq | alias | entry code | flag writes (dead) /iter | indirect |
|---|---|---|---|---|---|---|---|---|
| DOOM 170:173df8d column | 29.2% | 15 | 18 | 100 100 100 99.98 | 100 | **80** | 6 (5) | - |
| DOOM 170:174018d span | 26.8% | 16 | 19 | 100 100 100 99.99 | 99.99 | **74** | 10 (9) | - |
| DOOM 170:18e99bd | 8.5% | 496 | 71 | 100 100 100 99.5 | 100 | 100 | 177 (135) | 3 icall, 1 target each |
| DOOM 170:171e0fd | 7.8% | 10 | 38 | 100 100 100 99.99 | 100 | 100 | 6 (5) | - |
| DOOM 170:173ee9d | 5.5% | 580 | 1100 | 100 100 100 99.6 | 98.3 | code 67.7 in-loop | 320 (272) | - |
| Duke3D 180:255490d (Build wall) | 29.4% | 39 | 71 | 100 100 100 99.96 | 99.99 | **0** | 22 (17) | ijmp 16 targets, top 37% |
| Duke3D 180:255323d | 18.9% | 25 | 56 | 100 100 100 99.93 | 100 | **0.35** | 11 (7) | - |
| Duke3D 180:208ca9d | 5.1% | 57 | 2159 | 100 100 100 99.3 | **58.8** | - | 107 (70) | - |
| Duke3D 180:254e70d | 5.0% | 34 | 2961 | 100 100 94.3 99.93 | 99.97 | - | 25 (18) | - |
| Duke3D 180:208c93d | 2.2% | 160 | 512 | 100 100 100 97.1 | **43** | - | 446 (290) | - |
| Tyrian 1ff:647 blend | 25.2% | 13 | 22 | 100 100 100 99.99 | 100 | 100 | 8 (7) | - |
| Tyrian 1ff:606 | 19.7% | 15 | 22 | 100 100 100 100 | 100 | 100 | 7 (5) | - |
| Tyrian 1ef:5b / 1ef:60 port poll | 26% | 3 | ~4,400 | 100 | 100 | 100 | 1 (0) | - |
| Tyrian 1ef:37 memory poll | 9.5% | 2 | 4580 | 100 | 100 | 100 | 1 (0) | ldval 99.98 |
| Scorch, all loops | 3% | | | irq 0-99.9 | | | | icallf 6-10 targets |

What the loops are:

- **DOOM's column and span drawers** (56% together) are 15-16 instruction
  bodies: `shr`/`shld` to index a texture, a byte load, a colormap load, a
  store, `add` of a fixed-point step, and a loop counter kept in memory
  (`dec [0x1a0a58]`). No stack traffic, no calls, every flag write but the
  counter's dead. Their steps are immediates DOOM patches before each
  column (`add ebp, 0x1c21a00`): 20-26% of entries find different bytes.
- **Duke3D's Build wall/sprite inner loops** (48%) are the same shape with
  four lookups per iteration, and Build rewrites their immediates before
  EVERY call: the entry code guard holds 0-0.35% of the time. The 39-insn
  loop leaves through `jmp eax` into a 16-way pixel-mask switch (top target
  37%, same as last time 75%).
- **Tyrian** is two 13-15 instruction 16-bit blend loops (`es:` stores) and
  three tiny spin loops on a port or a memory word (35% of instructions).
- **Scorch** has no loop worth a region: 3% of its instructions are in
  loops, it takes an IRQ every 159 instructions, and 7.2% of its
  instructions are `int`.

Guard success, summarised:

- **Almost always safe, per iteration:** SP delta 0, segment bases
  unchanged, no store into the loop's code or code page, no IRQ in the
  iteration (99.3-100% in every hot loop; Duke's 97% loop is 160 insns).
  These can be checked once at entry.
- **Unsafe at entry:** the loop's code bytes. DOOM 74-80%, Duke3D 0-0.35%.
  A program that keys on its bytes is rebuilt at nearly every Duke3D entry.
- **Stack-slot promotion needs a real alias guard:** fine in DOOM and
  Tyrian (no stack traffic in the hot loops anyway), 43-59% in Duke3D's
  stack-heavy loops, 0% in one with 300 stack accesses per iteration.
- **Indirect targets:** DOOM's icall sites have one target; Duke3D's mask
  switch 16 (37% top); Scorch's far calls and returns 6-41.
- **Return addresses:** a RET returns to its CALL's fall-through 92-97% of
  the time (Tyrian 74%: far returns through a dispatcher).
- **Invariant loads:** only the poll loops (Tyrian 1ef:37 99.98%).
  Strides hold 94-99% in the drawers.

## Whole-game A/B (box)

Boat box, x86-64, 4 vCPU, Node 24. Each arm is one `dos-app-run.js` run of
the same input route with `--hook=uop-lever-hook.js`. The tier gets 16 heads,
taken from a 2M-dispatch profile window that repeats until all 16 are
installed. CPU is host user+system time over the gameplay window of the
route: DOOM 12-25 guest s, Duke3D 64-75 s at 10 MIPS, Tyrian 40-56 s, Scorch
30-38 s. Each figure is the median of 3 reps, with arms interleaved and the
order rotated each rep. Optimizer ms (uop-opt build plus wasm lowering) is
inside the CPU figure, and the "net" column takes it out. Driver and rows:
`scratch/runs/20261213T0010Z-toyvm-jit-bench/scripts/ab.js`, `ab/*.jsonl`,
`ab/summary.md`.

| arm | DOOM | net | Duke3D | Tyrian | net | Scorch |
|---|---|---|---|---|---|---|
| L1 (threaded, the desktop's) | 6503 ms | | 3777 ms | 3162 ms | | 2918 ms |
| µop `all` (E1 loop, vregs in memory) | +8.5% | +0.7% | +506% | **-18.2%** | -30.1% | +63% (0 heads) |
| `all@straight` (every vreg a wasm local) | +154% | +143% | +496% | **-22.2%** | -36.7% | +68% |
| `allRP@chain` (resident regs, one arena) | +24.1% | +14.1% | +482% | -8.8% | -23.5% | +78% |
| `allRP` | +22.4% | +12.0% | | | | |
| all but `promote` | +29.4% | +19.5% | +580% | +7.8% | -5.1% | |
| all but `flagfwd` | +16.9% | +9.5% | +526% | -5.6% | -16.3% | |
| all but `flaglive` | +22.1% | +11.8% | | | | |
| all but `stack` | +18.6% | +8.5% | +488% | -10.4% | -23.8% | |
| all but `guards` | +21.5% | +11.9% | +492% | -16.9% | -28.1% | |
| all but `rle` / `mergesink` / `constprop` / `addrfold` / `segdisj` | +18.6 / +18.5 / +15.4 / +16.9 / +16.9% | +7.5 to +9.9% | | | | |
| all but `licm` / `fuse` / `clock` | +13.7 / +15.0 / +24.9% | +4.6 / +6.0 / +14.8% | | | | |

The tier covers 36% of DOOM's dispatches, 28% of Duke3D's, 18% of Tyrian's
and none of Scorch's: every Scorch head was declined. Every DOOM, Duke3D and
Tyrian arm ends with guest RAM byte-identical to L1's. DOOM and Tyrian
dispatch exactly as many instructions as L1. Duke3D runs 2 more than L1 at
the stop point: its run stops at the first slice end past the route, so this
is not a divergence. Scorch is not comparable; see the next section.

### What the µop tier costs before it runs anything

A control arm, `all@nohead`, attaches the tier but lets it install no head.
It was measured on a second box (`ab/ctl.jsonl`). That box was faster, so
compare within its rows only:

| game | L1 | tier attached, no heads | tier `all` | `all` vs no-heads |
|---|---|---|---|---|
| DOOM | 3858 ms | +10.1% | +32.9% | +21% |
| Duke3D | 2396 ms | **+517%** (handbacks 146k -> 1.16M) | +560% | +7% |
| Tyrian | 2040 ms | +1.9% | -11.1% | **-12.8%** |
| Scorch | 2012 ms | +57% (handbacks 697k -> 3.83M), different end state | +59%, same state as no-heads | 0 |

Attaching the tier turns off L1's resident volatile compiles
(`DosSession.step`: `volResOn = ... && !this.uop && ...`). Those compiles
are how L1 already runs code the guest patches: the compiled block guards
its own bytes in wasm, with no handback. Duke3D's Build loops and Scorch's
rewritten `intr()` stub depend on them. Without them every entry is a
handback, which is 8x for Duke3D and 5.5x for Scorch. That is almost all of
Duke3D's +500%.

Scorch's end state changes because interrupts go in at handbacks. More
handbacks move the IRQ points, and the guest takes another valid path. The
no-head arm and the `all` arm end in the same state, so the µop programs are
not what changes it. DOOM's and Tyrian's handbacks barely move, so their
no-head cost is small.

In short, the speculation lever 6 asks for (patched immediates behind a guard
instead of a rebuild) already exists in L1 as volatile residency. The first
µop-tier change worth making is to stop switching it off: keep `volResOn`
while the tier holds no head, and teach resident compiles to hand back at
`uopHeads`.

## Levers, ranked

Gain is host CPU vs the right baseline, with the optimizer's time counted.
"Net" leaves the optimizer out.

Rows 3-8 are relative to `all` on the same box (the first box). Rows 3-6
give how much more CPU the run takes without the lever, so + means the lever
helps. Rows 7-8 give the alternative arm's CPU, so + means the alternative
is worse.

| # | lever | what was measured | DOOM | Duke3D | Tyrian | Scorch | compile cost | risk | verdict |
|---|---|---|---|---|---|---|---|---|---|
| 1 | keep L1's volatile residency on with the tier (lever 6, patched code) | control arm | 10 points of the tier's +33% | ~99% of the +517% | ~0 | all of the +57% | none | low: L1 already ships it | **do first** (not built here) |
| 2 | µop tier on tight blend and poll loops (all passes) | `all` vs L1 | +8.5% (+0.7% net) | +506% (row 1 missing) | **-18% (-30% net)** | declined | 275-780 ms per game | exact everywhere | wins only where loops run long and are not patched |
| 3 | registers in vregs (`promote`, lever 1 as built) | all but `promote` | +19.2% | +12.2% | +31.8% | - | - | exact | keep (largest single pass) |
| 4 | flags as values (`flagfwd`; `flaglive` DOOM only) | all but one | +7.7% / +12.6% | +3.2% | +15.5% | - | - | exact | keep |
| 5 | hoisted guards (`guards`, lever 4) | all but `guards` | +12.0% | -2.3% | +1.7% | - | - | exact | keep |
| 6 | stack-slot coalescing (`stack`, lever 2) | all but `stack` | +9.3% | -2.9% | +9.6% | - | - | exact | keep; the hot loops use no stack, so there is little to win |
| 7 | resident registers across one arena (`allRP@chain`, lever 5) | instead of `all` | +14.3% | -3.9% | +11.6% | - | - | exact | no |
| 8 | every vreg a wasm local, one function per program (`straight`) | instead of `all` | **+134%** | -1.7% | -4.8% | - | background compile, 48 modules | exact | no: large functions spill |

Native code says why lever 8 loses (`native/native-summary.txt`; arm64,
laptop, V8 and SpiderMonkey). The straight function for DOOM's 15-instruction
column loop is 6.5K native instructions in both engines, and Duke3D's
25-instruction loop is 8K. About 25% of each is stack spill and fill.
`naiveR`, the same program with no optimization, is 3.1K. Removing `promote`
or using resident promotion makes the function only 5% smaller. A wasm
function with hundreds of i32 locals and a bail path per µop exceeds the
register allocator in both engines. "Registers in locals" only pays when the
function is one small loop.

x86-64 native disassembly of the same modules was not run. The dumps are in
`native/*.wasm` for `tools/wasm-native.js --wasm=`.

## What transfers to the main emulator

- Hoist SP, segment, SMC-page and IRQ checks to the region entry. They hold
  in 99.3-100% of iterations in every hot loop reviewed.
- Code that the guest patches (Build, DOOM's drawers) must not be keyed on
  its bytes for rebuilds. Read the patched immediates from memory behind a
  guard, as the toy VM's resident volatile compiles do. Keep that path when a
  higher tier is attached.
- Stack-slot promotion needs a real alias guard. Hot loops that use the
  stack heavily alias in 41-57% of iterations.
- Speculate an indirect target only at a site seen to be monomorphic. DOOM's
  icall sites are; Duke3D's mask switch has 16 targets with the top at 37%.
  A RET predicted to return to its CALL is right 92-97% of the time.
- Keep each compiled function to one small loop. Large single functions
  spill about a quarter of their native code.

## Not done

- Inline memory accessors (lever 4, the part beyond hoisting) and stitching
  regions across call/ret (lever 5) were not built. The census shows why
  neither is first in line. The drawers have no calls inside the loop. DOOM's
  long loops make 3 icalls to monomorphic targets and could be stitched, but
  they are 8.5% of DOOM. And no stitched region helps while row 1 costs
  Duke3D 6x.
- Quake and Jazz (paged code) and the toy VM micro benchmarks: the live tier
  does not run paged code. The micro benchmarks are covered by
  `test-toyvm-uop*` for exactness only.
