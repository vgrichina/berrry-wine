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
  it lands. Round 2 added `engine: 'loopfn'` (one function per loop) and
  `uop-lever-hook.js --lever-perf-ctl=FIFO`, which enables a
  `perf stat --control fifo:FIFO -D -1` at the window start.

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

## Second round: wiring fixed, one function per loop

December 2026 (agent toyvm-jitredo). Evidence:
`scratch/runs/20261213T0400Z-toyvm-jitredo/` (`ab/summary.md`, driver
`scripts/ab2.js`, native listings in `native/`).

**Changes.**

- `DosSession.step` keeps `volResOn` with the tier attached. A resident
  volatile compile is built with `handbackAt: uopHeads`, is never made at a
  head, and `uop-live` empties the table (`volReset`) when it installs one,
  so no resident compile runs past a head. `test-toyvm-uop-live` VOLRES
  rewrites a routine's ModRM and imm16 before every call next to a hot loop.
  It requires resident guard hits with the tier on, and it fails with the old
  `!this.uop` line.
- `uop-live` refuses heads in paged code. A paged program's key names its
  space (`...p<space>`), and the tier never enters paged code. A held paged
  block hung the run: `hold` compares the jump-table slot against the bare cs,
  while a paged slot's jcs carries the space. The slot kept the patched
  block's address, so its `jmp_syn` found itself and looped in wasm with the
  step refunded. Jazz hung at 8 guest seconds with the tier attached, on
  origin/main as well.
- New engine `loopfn` (`uop-wasm.js loopfnWat/loopfnEnter`, opt-in:
  `engine: 'loopfn'`, `--lever-engine=loopfn`). It is one small wasm
  function per program, covering only the fast blocks reachable from the
  fast entry (fenter, loop body, fexit/deopt stubs):
  - every vreg is a wasm local;
  - entry loads only what is live into the entry block;
  - a side exit stores only the written vregs live at its target, then
    continues in E1 from that block;
  - a bail stores every written vreg;
  - the guards stay where uop-opt hoisted them (fenter);
  - a single-header loop is emitted as structured `block`/`loop`, anything
    else as a `br_table` over the members.

  It compiles in the background like `straight`. `run-dos.js` now yields one
  event-loop turn while a compile is pending.

**Native code** (`native/`, the DOOM/Duke3D/Tyrian loop-head snapshots). The
counts are whole-function native instructions. The share in brackets is the
instructions that address the stack frame (spill and fill), counted inside the
largest loop.

| program | arm64 SM | arm64 V8 | x64 SM | x64 V8 | straight (arm64 SM / x64 SM) |
|---|---|---|---|---|---|
| DOOM column 170:173df8d | 582 (0%) | 464 (4%) | 604 (22%) | 549 (16%) | 6508 / 5191 (25% / 33%) |
| Duke3D span 180:255323d | 701 (0%) | 568 (8%) | 644 (18%) | 557 (21%) | 7994 / 6297 (25% / 33%) |
| Tyrian blend 1ff:647 (table shape) | 1524 (3%) | 1299 (5%) | 1988 (32%) | 1620 (19%) | 70456 / 54305 (25% / 34%) |

On arm64 the locals stay in registers. On x86-64 (16 registers) a fifth to
a third of the loop body still touches the frame, but the functions are 10-30x
smaller than `straight`.

**Whole games** (Boat box, x86-64 AMD EPYC, 4 vCPU, Node 24, 3 interleaved
reps, medians). The figure is `perf stat -e instructions:u` over the gameplay
window only: the hook enables perf through a control fifo at `--lever-from`.
Host CPU ms on this box varied up to 40% between identical runs, so CPU is in
`ab/summary.md` but is not used for verdicts. Routes are as above, plus Quake
25-40 s and Jazz 47-60 s. `base:all` is origin/main's wiring.

| arm vs L1 (instructions:u) | DOOM | Duke3D | Tyrian | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| L1 (G insns) | 50.1 | 24.5 | 26.5 | 26.7 | 94.1 | 44.6 |
| tier attached, no heads | +1.3% | +0.8% | +0.3% | +0.7% | +0.1% | +0.2% |
| `all` (E1), old wiring | +12.5% | **+549%** | -18.6% | **+48%** | +0.1% | hang |
| `all` (E1), fixed | +13.5% | +4.3% | -18.0% | +0.8% | +0.4% | -0.8% |
| `all@loopfn` | +15.1% | +1.7% | **-39.0%** | +0.8% | 0.0% | +0.2% |

- The fix takes Duke3D from +549% to +4%, and Scorch from +48% to +0.8%. With
  the tier attached and no head, every game now costs L1 plus about 1%.
  Handbacks match L1 exactly: Duke3D 146,540, Scorch 697,236.
- Scorch, Quake and Jazz install no head. Scorch's heads are declined as
  before, and Quake's and Jazz's hot code is paged.
- `loopfn` is the only arm that clearly wins anywhere: Tyrian -39% against
  E1's -18%. On DOOM it is no better than E1. Half of DOOM's entries leave
  through a side exit (8,916 of 18,221), the rest of each entry runs in E1,
  and 32 rebuilds as the drawers are patched. The function itself is not the
  bottleneck there.
- **Exactness.** DOOM, Duke3D, Scorch, Quake and Jazz end with the same guest
  RAM hash and dispatch count as L1 in every arm with the fix. Tyrian's `all`
  and `loopfn` arms end elsewhere (1120027057 / 1120027152 vs 1120027150
  dispatches), with or without the fix. An IRQ log (`scripts/irq-hook.js`,
  `irq-diff.js`, `tyrian-irq/`) shows the first 611 injections identical. At
  16 guest s one timer IRQ goes in one dispatch earlier, inside the µop
  program (559:16152) instead of at L1's block end (575:10453). This is the
  same class as Scorch's: the guest takes another valid path. It is not a
  wrong result, but it is not bit-exact with L1 either. **Corrected in round
  3:** the cause was E1 memory overlapping the paging and volatile tables,
  plus key input dates and fall-in budget tests. All arms are now bit-exact.

**Verdict on "registers in locals".** It pays when the function is one small
loop, and only then:
- `straight` (one function per program) spills a quarter to a third of its
  code and loses up to +134%;
- `loopfn` keeps arm64 spill-free, halves Tyrian's remaining cost, and breaks
  even elsewhere.

It stays opt-in. The µop tier as a whole stays off by default: it wins only on
Tyrian, costs DOOM 13-15%, and moves IRQ points. The wiring fix and the
paged-head refusal are on, because they are what any attached tier runs.

## Third round: exact IRQs, DOOM's loop, patched immediates

Evidence: `scratch/runs/20261213-toyvm-tier2/` (`irq/`, `logs/`, `ab/`,
`native/`).

**The Tyrian divergence was a memory overlap, not IRQ timing.** E1's data
sits in the "tail past DEC_END" (VFILE at `isa.REGFILE_BASE`, then the vreg
file, OUT, slot homes, code page and arena). The paging journal
(PAGE_UNDO, PG_TLB, PG_FLAGS) and the volatile tables (VOL_*) were inserted
after the register file when paging and resident volatile compiles landed.
So every µop program wrote its vregs and code over them.
- `isa.js` now makes the register file the last emulator region.
- `uop-wasm.js` throws if any region lies past it.
- Every round-2 µop number was measured with this overlap.

Two more causes moved IRQs:
- **Fall-in.** L1 does not test the budget when it falls into a head
  through a synthetic jump. `uop-ir` now leaves such a head out of the
  program's budget points (`region.fallIn`). `dos-loop.js uopChain` hands a
  spent budget at a fall-in (exit why `syn`) or a line exit straight to the
  other tier. `TOYVM_UOP_ALIGN=0` turns this off, and the test then fails.
- **Input dates.** A scripted key used to arrive at the first handback past
  its time. A tier that runs longer between handbacks took it later.
  `dos-app-run.js` now gives the session `inputAt` and `endAt`, and
  `DosSession.step` cuts a slice at both, like at a timer date.

Result: every arm is bit-exact with L1 (same IRQ log, RAM hash and dispatch
count) on full routes:
- Tyrian, 3911 IRQs;
- DOOM, 3890;
- Scorch, 138599.

`test/test-toyvm-uop-irq.js` is the differential test. It runs Tyrian's
blit-loop shape under a 7919-dispatch IRQ0 that logs the interrupted IP,
with L1, E1 and loopfn, at two slice sizes.

**DOOM's loop deopted on every iteration.** In the busiest loop (0x171e0f,
`mov [edx-2],cx` with edx in 0xA0000-0xAFFFF), the store lands in planar VGA
through a flat ds. `vgaPredictor` only predicted VGA by segment base. So the
fast store deopted, ran the slow half, and re-entered through FASTENTER on
every iteration, in E1 and loopfn alike.
- The predictor now also evaluates the access's own address from the
  registers (getr/movi/addi/andi/add, through base, index and immediate).
- With planar mode on, a head is built once more on its first entry, so it
  sees the loop's registers rather than wherever the window closed.
- A wrong guess is still exact, because both forms test for VGA.

**Patched immediates as loads.** DOOM's drawers rewrite `add ebp, imm32` per
call. Each entry rebuilt the program, and 0x174018 (27% of samples) and
0x173df8 were given up at the rebuild cap.
- `uop-x86` now records where each immediate's bytes are (`lin`, `size`).
- On a rebuild, `uop-live` marks the immediates whose bytes changed
  (`markLoadImm`). `Lowerer.immLoad` reads them from memory, and the build
  compare skips their bytes.
- A store into them during a run is a store onto guarded code, so it exits
  first.
- Effect on DOOM: rebuilds 32 to 2, given-up heads 2 to 0, still exact.
  `TOYVM_UOP_IMMLOAD=0` turns this off.

**Re-entry from E1 and a direct L1 call were measured, not built.** With the
VGA fix, the loop function runs 99.95% of the tier's DOOM steps
(119.79M of 119.85M). There are 15.8k entries in 25 guest s (630/s), and the
JS round trip per entry costs about a microsecond. Neither lever has
anything left to win.

**Paged code is still refused.** Running Quake and Jazz in the tier needs
several pieces in every µop load and store and in the build:
- a TLB translation;
- a #PF restart that deopts to L1 before the instruction;
- program keys per address space (CR3), checked against `tlb_gen`;
- build compares on physical bytes.

None of that is built, and there is no paged differential test yet. The
pieces L1 already has fix the shape:
- Paged L1 code translates through `$pg_xlate` (`paging.js`, TLB at
  `PG_TLB`, tagged with `$tlb_gen`). A fault calls `$pg_rollback` and traps
  (`unreachable`).
- Rollback undoes the store journal (`PAGE_UNDO`) and restores the register
  file and globals from the last `$pg_mark_insn` checkpoint. The host then
  replays from `$pg_insn_ip` (`paging-exec.js`).

So an exact µop entry under CR0.PG would work like this:
- Take `pg_mark_insn(head)` at entry.
- Lower every `ld`/`st` (E1 opcode and loopfn alike) through L1's own
  journaled paged accessors, imported from the L1 instance, so the TLB, A/D
  bits, the undo journal and code-page SMC are L1's.
- On the trap, drop the resident vreg file (`enterOver`'s `put()`), roll
  back, and let L1 replay from the head to the faulting instruction.
- Key heads by `CodeCache` space id (CR3), not only `cs:ip`.
- Discover and compare code through translated (physical) bytes, rebuilding
  on a `tlb_gen` change.
- Guard the physical code bytes in `codeBits`.

That is a per-access call where the unpaged tier has an inline load, so it
needs its own A/B before anyone expects a win.

**Box A/B: incomplete.** Box: x86-64 EPYC, perf instructions:u over the
window, `ab2.js`. Only rep 0 of DOOM and Tyrian survived
(`ab/rows-rep0-doom-tyrian.txt`). The rows were lost in the copy-back before
the box was deleted.

| arm vs L1 (instructions:u) | DOOM (L1 50.2 G) | Tyrian (L1 26.5 G) |
|---|---|---|
| `all` (E1) | +41.7% | -11.4% |
| `all@loopfn` | +21.0% | **-34.1%** |

- Both arms end bit-exact with L1 on both games.
- DOOM still loses with both arms. Its rebuilds and deopts are gone (2
  rebuilds; the loop function runs 99.95% of the tier's steps), so the
  remaining cost is the programs themselves.
- The `base:` arm gave no count: perf reported "Events disabled", because
  the old tree's hook has no perf-ctl support.

**Native x64** (box, `native/x64-{v8,sm}-doom-171e0f.txt`): DOOM's loop
function is about 770 TurboFan and 830 Ion instructions, about 30% of them
`rsp`/`rbp` frame traffic. On arm64 the same function has 2 (SpiderMonkey)
and 80 (V8) frame accesses: x64's smaller register file spills where arm64
does not.

**Default decision:** nothing changes. The tier loses on DOOM and wins only
on Tyrian, and the other four games were not measured. The tier and loopfn
stay opt-in.

## Fourth round: structured loop functions, the tier's JS cost, full A/B

December 13 (agent toyvm-regs). Evidence: `scratch/runs/20261213-toyvm-regs/`
(`ab/` rows and summary, `prof/` perf profiles, `native/` x64 listings).

**Structured nesting.** `loopfnWat` used to emit one `loop` around a
`br_table` over the blocks whenever the body was more than one simple loop.
That was DOOM's 0x171e0f store loop. It now follows Ramsey's "Beyond
Relooper": RPO, dominators, back edges and merge nodes become nested wasm
`loop`/`block`s, and only irreducible graphs keep the `br_table`. On x64
(box, `native/t0` before and `native/t1` after), the DOOM loop shrinks:

| engine | x64 instructions | frame accesses (`rsp`/`rbp`) |
|---|---|---|
| TurboFan | 779 -> 567 | 234 -> 145 |
| Ion | 822 -> 667 | 249 -> 208 |

The other two DOOM heads were already single loops, and their code is
unchanged.

**But spills were not DOOM's cost.** A `perf record` of the DOOM window
(box, `prof/v0`) puts the loop functions at about 0.2% of samples: about 120M
guest instructions that L1 had run in about 330 samples. The arm's +27% was
all JavaScript and V8:
- TurboFan/Maglev compiling the tier's own JS (the optimizer, the lowering,
  WATX), mostly on the V8Worker thread: +950 samples.
- Megamorphic ICs and `Map`/`Set` builtins: +680 samples.
- The tier's per-slice `at()`/`keep()`: about 300 samples.

Four changes cut it, all without changing behaviour. The loopfn wasm is
byte-identical, and the A/B ends with the same RAM hash and dispatch count.
1. `at()` asks a numeric ip index (`HeadMap.ips`) before it builds the
   `cs:ip` string key. Almost no slice stands at a head.
2. `keep()` walks a flat array of held blocks, rebuilt only when a head or a
   hold changes, instead of the heads' `Map` and hold arrays at every slice.
3. `liveIn` (the loop function's liveness) uses bit sets.
4. With planar VGA on, `at()` builds a head again at its first entry, so the
   install-time compile was always thrown away. It is no longer made
   (`h.deferred`). DOOM's loopfn compiles went from 38 to 20.

**Full A/B** (box, 4-core x86-64, `ab2.js`, 3 interleaved reps, median,
window from `--lever-from`). `base:` is the tree before this round. Every
arm is exact on all six games.

| arm vs L1 (instructions:u / host CPU) | DOOM | Tyrian | Duke3D | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| L1 (`off`), G insns | 51.9 | 26.6 | 25.1 | 27.5 | 92.8 | 34.3 |
| `all` (E1) | +38.4% / +49.9% | -11.5% / -19.0% | +1.2% / -1.8% | +0.8% / -2.2% | +0.1% / +0.8% | +0.4% / +2.3% |
| `all@loopfn`, before | +20.3% / +33.4% | -31.9% / -28.8% | +3.1% / +3.8% | +0.8% / -0.4% | +0.1% / +1.9% | +0.4% / +3.2% |
| `all@loopfn`, now | **+13.6% / +21.1%** | **-33.6% / -37.0%** | -0.7% / -2.8% | +0.8% / -2.8% | +0.2% / +3.2% | +0.4% / +2.5% |

- Scorch, Quake and Jazz install no head: Scorch's loops are L1 spins, and
  the other two run paged code. Their deltas are the hook's own cost and
  noise.
- Duke3D goes from a loss to flat.

**Default decision: loopfn stays opt-in.** It still loses on DOOM. The
remaining +13.6% is not in the generated code. A second profile (`prof/v2`)
still shows about +740 samples of V8 compiling the tier's JS and +440 of
ICs, against a -370-sample gain in wasm. That is warm-up of a large JS
optimizer, paid in every process and large in a 13-second window. Closing it
needs a cheaper build (fewer passes before the first entry, or the optimizer
in wasm), not better register allocation.

## Fifth round: the build without WATX, fewer optimizer runs

December 13 (agent toyvm-build). Evidence: `scratch/runs/20261213-toyvm-build/`
(`ab-final/` rows and summary, `tests-t4/` the exactness set, `heads4`/`heads5`
per-head census, `prof/` and `topt/` profiles).

**Where DOOM's loss was.** A perf profile split by thread showed the loopfn
arm with 13.6% of its samples on V8Worker, against 1.3% for `off`. By symbol
group, the arm added:

| what | samples |
|---|---|
| V8 compiler | +1049 |
| builtins and ICs | +591 |
| other native | +371 |
| JS | +330 |
| GC | +135 |
| wasm TurboFan | -505 |

`node --trace-opt` puts the JS compile time at 674 -> 1357 ms. The extra
time went to the optimizer's passes and to WATX. WATX costs about 10 ms of
CPU per loop function: 168 ms for DOOM's 20 functions.

The tier's gain per step is about the same in every game: about 2 ns per
step in DOOM and 3.3 ns in Tyrian. DOOM loses because its 13-second window
cannot pay back a fixed cost of about 1 s.

**Changes.** None of them changes behaviour. Every A/B arm ends with the same
RAM hash and dispatch count.

1. **`tools/toyvm/wasm-asm.js`.** This one-pass assembler turns the folded
   text `loopfnWat` writes into module bytes, so the loop function no longer
   goes through WATX.
   - Its code section is byte-identical to WATX's:
     - for every engine op (`test/test-toyvm-wasm-asm.js`, 850 ops);
     - for all 37 DOOM and Duke3D loop modules dumped from real runs.
   - It is 3-4x cheaper: 75 ms against 250 ms over those 37 modules.
   - It throws on any form it does not know, `align=` included.
2. **No optimizer run at install while planar mode is on.** Round four
   stopped compiling those builds, but `OPT.build` and the lowering still ran
   at install and were then thrown away. The window now only discovers the
   loop and checks for self-patching. The rest runs once, at the head's first
   entry. DOOM: 38 -> 20 optimizer runs.
3. **`rewrite()` and the `getr`/`putr`/`gets` lowering set fields to
   `undefined` instead of using `delete`.** A delete moves an op to dictionary
   mode, so every later pass's loads of it were megamorphic.
4. **The per-slice `uopChain` asks its deciding test first.** Before, each
   slice made eight host calls. The tests only read state, so their order
   changes nothing. `uop-lever-hook.js` also times slices with
   `performance.now()` instead of two BigInts.

**Full A/B** (box, 4-core x86-64, `ab2.js`, 3 interleaved reps, median).
`base:` is main at 114121222, which already has dos-guardcost.

| all@loopfn vs off (instructions:u / host CPU) | DOOM | Tyrian | Duke3D | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| L1 (`off`), G insns | 50.4 | 26.5 | 24.9 | 26.9 | 91.8 | 34.4 |
| `all` (E1) | +33.2% / +35.9% | -13.1% / -22.5% | +1.2% / +0.4% | +0.6% / +1.0% | +0.4% / +1.2% | 0% / -4.2% |
| `base:all@loopfn` | +15.1% / +20.5% | -32.7% / -30.1% | +1.3% / +1.3% | +1.0% / -1.7% | +0.4% / +5.1% | +0.1% / +2.5% |
| `all@loopfn`, now | **+11.0% / +13.1%** | **-34.8% / -36.3%** | +1.2% / -2.6% | +0.7% / -0.8% | +0.4% / +5.3% | +0.1% / +0.9% |

- Every arm is exact on all six games.
- Host CPU is the noisier column. The exactness tests ran on the box during
  rep 0, and the three base and new `off` arms differ by up to 10% CPU with
  the same instruction count.
- **`off` vs `base:off`** (did dos-guardcost or this round move L1?):
  - DOOM, Tyrian, Scorch, Quake and Jazz differ by 0.0-0.4% in instructions.
  - Duke3D reads +2.3%, but its `off` arm has two modes, about 24.35G and
    about 24.92G, and both trees hit both. This is one of them: base
    rep 2 is 24.92G, and new rep 0 is 24.51G.
  - So Duke3D's run-to-run spread is about 2.3% in instructions.
    dos-guardcost's Duke3D +0.31% was measured at window 512 and never
    rerun at 64. That spread is too wide for 3 reps to confirm or refute it.
- Exactness set on the box, final tree: `wasm-asm`, `uop-irq`, `uop-live`,
  `uop-only`, `uop`, `uop-locals` and `paged-compiled` all return rc=0.

**Default decision: loopfn stays opt-in.** DOOM fell from +15.1% to +11.0%
in instructions, against the same session's base, but that is still a
loss. What remains is still warm-up of the optimizer's JS:
- DOOM's 20 optimizer runs cost 240-340 ms;
- `constprop` and `forwardFlags` take about 60% of that;
- V8 compiles those passes in every process.

A head that pays back in a 13-second window needs one of:
- the optimizer itself in wasm;
- a cheap first build (promote plus straight lowering) with the full passes
  only for heads that stay hot;
- a minimum-value gate. 7 of DOOM's 15 heads run under 1M steps in the
  window.

None of these is built.

## Sixth round: cold heads

December 13 (agent toyvm-cold). Evidence: `scratch/runs/20261213-toyvm-cold/`
(`sweep1-3.jsonl` the gate and pass sweeps, `prof/` profiles, `irqbug/` the
IRQ repro, `ab-final/` the full A/B, `tests-*/` the exactness set).

**The gate** (`uop-live.js` `coldSteps`, `--lever-cold=N`, default 30000
for the straight and loopfn engines, 0 elsewhere; 0 turns it off). A head
the profile picks is not built at once. It is discovered (loop, no
self-patching), its body size is noted, and it goes on a cold list (at most
64 heads). Each window adds the head's estimated dispatches: the window's
samples **at the head block** over the window's sampled slices, times the
span between window closes. The head is built once that estimate reaches
`coldSteps` times its body's instruction count. A head hot enough on its
first window is promoted in that same window.

- Crediting the whole loop body's samples was tried first and overcredits
  large regions: DOOM 0x18eb9b (154 instructions) was credited 18M
  dispatches and then ran 206 steps once built. The head block alone
  undercredits some heads (DOOM 0x171e07: estimate 460k, 13M real steps),
  which costs them a window at most.
- Counting real L1 runs at held heads ("probation") was tried and dropped. A
  held head is not in the jump table, so L1 hands back at it: 3.3M handbacks
  in DOOM. Republishing the head instead lets entries bypass it.

**Sweep** (box, instructions:u vs `off`, one rep, all exact):

| `all@loopfn` | DOOM | Tyrian | Duke3D |
|---|---|---|---|
| ungated | +10.4% (20 builds, 470 ms) | -34.9% | -0.5% |
| `+c30k` | +5.9% (16, 202 ms) | -37.7% | -0.6% |
| `+c100k` | +3.6% (11, 130 ms) | -32.5% | +1.9% |
| `+c300k` | +4.3% | -25.3% | +6.2% |

30k keeps Tyrian's gain and halves DOOM's build time. Higher thresholds
start delaying Tyrian's and Duke3D's real heads.

**Goals two and three cannot fix DOOM.** The pass ablation under `+c30k`
moves DOOM by less than a point. Even `none`, no optimizer passes at all,
which halves the build to 101 ms, is +5.4% against `all`'s +5.2%. Tyrian
needs the full passes (`none` -25.3% against `all` -37.1%). So a cheap
first build, or the optimizer in wasm, would remove time that no longer
decides DOOM.

- `nohead` (the hook and its profile windows, no builds) is +1.2%.
- `+c1000000` is +6.8%. Only three heads are built, and one of them
  (0x171e0f, built at window 4) side-exits at B14 on every entry and runs
  its 30.8M steps in E1.
- A perf profile of `+c30k` against `nohead` has about the same total
  samples. It shifts samples from wasm TurboFan (-1425) to the V8 compiler
  (+590), ICs (+274) and other native (+334). V8Worker is 3.9% of samples
  against 1.3%. What is left is V8's fixed warm-up of the tier's JS and the
  function compiles, not the passes.

**A bug the gate exposed** (`dos-loop.js` `uopChain`, fixed, all engines).
L1 stops a slice only at a test that finds `steps < 0`. `uopChain` read a
handback with `steps === 0` as the slice's end, so the session put the IRQ
in right there. `test-toyvm-uop-irq` with only two heads installed (the
gate's install order, or `maxHeads: 2` ungated, E1 too) fell from L1 into
held head 0x13f with exactly 0 left, and logged IRQ 660 at 0x13f instead of
L1's 0x136. Now 0 counts as budget left, as it does in L1.

**Head republication** (`TOYVM_UOP_HEADPUB=0`, opt-in, not measured on the
box). A compile made at a held head publishes the head in the jump table,
so L1 edges resolved later go past the program. Unpublishing it puts DOOM
loopfn at 180M program steps instead of 120M, but handbacks rise from 419k
to 1.05M.

**Full A/B** (box, 4-core x86-64, `ab2.js`, 3 interleaved reps, median;
Duke3D 6 reps for `off` and both loopfn arms). `all@loopfn` is the gate at
its default; `+c0` is the ungated round-five tier.

| vs off (instructions:u / host CPU) | DOOM | Tyrian | Duke3D | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| L1 (`off`), G insns | 50.4 | 26.5 | 24.45 | 26.9 | 91.8 | 34.4 |
| `all` (E1) | +35.4% / +46.6% | -12.3% / -0.8% | +2.2% / -0.3% | +1.1% / +5.7% | +0.5% / +4.2% | 0% / +3.4% |
| `all@loopfn+c0` | +10.1% / +19.8% | -34.2% / -31.2% | +2.1% / +1.9% | +1.2% / -1.2% | +0.3% / +6.0% | 0% / -1.9% |
| `all@loopfn` (gate) | **+5.8% / +11.9%** | **-39.2% / -33.2%** | +2.9% / +2.6% | +1.2% / -4.2% | +0.4% / +0.6% | 0% / -2.9% |

- Every arm is exact on all six games (memHash and dispatch count equal
  to `off`). The exactness set (`wasm-asm`, `uop-irq`, `uop-live` with the
  new gated pass, `uop-only`, `uop`, `uop-locals`, `paged-compiled`)
  passes on the box on the final tree.
- Duke3D's `off` reps span 24.33-25.14G and the loopfn reps 24.58-25.23G.
  The 2.1% vs 2.9% gap between the two loopfn arms is inside that spread.
- Scorch, Quake and Jazz install no heads in their windows. Their deltas
  are the hook's cost.

**Default decision: loopfn stays opt-in; the gate is loopfn's default.**
The gate halves DOOM's loss and adds 5 points to Tyrian. DOOM still loses
5.8%, and the pass and `nohead` arms show that what is left is the tier's
fixed JS and compile warm-up in a 13-second window, which neither a cheaper
first build nor a wasm optimizer removes. Paying it back needs a longer
window or a tier whose install costs no JS warm-up at all.

## Seventh round: logic into wasm

December 13 (agent toyvm-wasm). Evidence: `scratch/runs/20261213-toyvm-wasm/`
(`ab-s2/` and `ab-s3/` rows and summaries, `tests-s1/` to `tests-s3/` the
exactness set, `native/` arm64 and x64 listings of the new functions).

The owner's rule for the toy VM: logic belongs in wasm. The host's JS may
only emit new wasm bytes (the JIT compile). This round moved the tier's
most frequent questions into the L1 module, in order of how often they run.
The bar was "exact and no slower", not "faster".

**The control page** (`isa.UOP_CTL`). This is the last 1 MB of the µop
tail, and the E1 arena now ends where it starts. It holds:
- the head table;
- the held blocks' patched words;
- the profile window's samples, in first-seen order;
- the guard list;
- each head's image: its byte ranges, the bytes it was built from, and
  which of those bytes count.

`uop-live.js` writes the tables when something changes: a head, a hold, a
build, or a window. The module's `uop_*` functions (`emit.js`
`UOP_CTL_FUNCS`) answer every question from these tables.

| step | runs | what moved | JS calls before -> after |
|---|---|---|---|
| 1 | every slice | `at()`: the held blocks' word check (`keep`), then the head lookup (`uop_at`). `uopChain`'s fall-in test (`uop_fellin`). Window sampling and the slice count (`uop_sample`; JS drains the list when it fills and when the window closes). `resume()` reads its exit first. | `get_cr0` + `Map`/array walk + string key -> 1; 2 `raw` -> 1; `raw('ip')` + `Map` -> 1 |
| 2 | every entry | `current()`, the byte compare (`uop_current`). `guard`/`unguard`, the code bits and the self-modify narrowing (`uop_guard`/`uop_unguard`). | per-byte JS loops -> 1 call each |
| 3 | every entry | `enterOver`'s machine state in (`uop_enter_in`: paging, `$steps`, flags word, linmask, spm, shmask, smc) and out (`uop_enter_out`: steps, flags, gip) | 7 -> 1 in, 3 -> 1 out |

All three steps are exact:
- **What JS still does on these paths.** `keep()` runs only when
  `uop_at` returns -1. It patches the blocks that are still held. A block
  that is no longer held leaves the list for good: `dropProgs` clears
  `live`, flushes clear every program's `live`, and arena resets only
  count up.
- **Samples.** They keep their first-seen order, so `rankSamples` sees the
  same `Map` it saw before.
- **Heads without an image.** A head whose image does not fit keeps the JS
  loops (`img` -1). Chained runs (`allRP@chain`) also keep `guardAll`.
- **Tests.** The exactness set (`wasm-asm`, `uop-irq`, `uop-live`,
  `uop-only`, `uop`, `uop-locals`, `paged-compiled`) returns rc=0 on the
  box after each step.
- **Games.** Every A/B arm ends with the same RAM hash and dispatch count
  as `off`.

**A/B, steps 1+2** (box, 4-core x86-64, `ab2.js`, 3 interleaved reps,
median, Duke3D 6 reps for `off` and loopfn; `base:` is cf65fec57):

| instructions:u (G), new / base | DOOM | Tyrian | Duke3D | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| `off` | 50.41 / 50.41 | 26.50 / 26.50 | 24.69 / 25.05 | 26.88 / 26.89 | 91.91 / 91.83 | 34.40 / 34.40 |
| `all` (E1) | 65.87 / 68.22 (**-3.4%**) | 23.33 / 23.27 (+0.3%) | 24.85 / 24.71 (+0.6%) | 27.04 / 27.19 | 92.32 / 92.19 (+0.1%) | 34.41 / 34.42 |
| `all@loopfn` | 53.06 / 53.21 (-0.3%) | 16.41 / 16.53 (-0.7%) | 25.15 / 25.21 | 27.17 / 27.19 | 92.18 / 92.25 | 34.42 / 34.42 |

- E1's DOOM gain comes from its many more slices and entries: 1.0M
  handbacks and 43k entries, against loopfn's 0.4M and 14k.
- Duke3D's `off` still has two modes, 24.35G and 24.9G. Its ±0.6% is
  inside that spread.
- Host CPU moved by up to ±15% between identical `off` arms in this
  session, so it decides nothing here.

**A/B, step 3** (same method; `base:` is steps 1+2):

| instructions:u (G), new / base | DOOM | Tyrian | Duke3D | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| `off` | 50.36 / 50.26 | 26.50 / 26.51 | 24.55 / 24.40 | 26.87 / 26.88 | 91.88 / 91.95 | 34.26 / 34.41 |
| `all` (E1) | 65.67 / 65.73 | 23.06 / 22.95 (+0.5%) | 25.13 / 25.07 | 27.16 / 27.06 | 92.14 / 92.29 | 34.41 / 34.41 |
| `all@loopfn` | 52.85 / 53.03 (-0.3%) | 16.06 / 16.14 (-0.5%) | 25.10 / 24.51 | 27.05 / 27.17 | 92.15 / 92.17 | 34.41 / 34.42 |

- Duke3D's loopfn reps fall in the same two modes as its `off` reps: new
  4 of 6 near 25.15G, base 3 of 6. Compared mode for mode they differ by
  +0.1-0.3%.
- The loopfn arm's DOOM loss against L1 in this session: +4.9%, against
  +5.8% at the end of round six. Tyrian is -39.4%.

**Default decision: all three steps land.** They are exact and no slower
on all six games. Their gains are small, as expected: the tier's per-slice
and per-entry JS was about 0.9% of DOOM's samples in round six (`at`
0.35%, the hook's `step` 0.27%, `current` 0.10%, `keep`/`uopChain`/
`guardAll` 0.15%). loopfn stays opt-in. DOOM's loss is still the warm-up
of the tier's JS and the loop functions' compiles, which runs once per
build, not per slice.

**Native code** (`native/`, `tools/wasm-native.js --index=N` on the module
from `scripts/toyvm-wasm-dump.js`; arm64 on the laptop, x64 on the box,
V8 TurboFan and SpiderMonkey Ion):
- `uop_at`: neither engine bounds-checks (guard-page memory). TurboFan
  unrolls the held-block loop 4x: per block, four loads, two `ccmp` and a
  branch. Ion keeps one loop with an interrupt check per iteration.
- The other functions are straight loops over the image or the list, with
  no calls except `$flags_word`/`$flags_put`, which TurboFan inlines into
  `uop_enter_in`.

- On x64 TurboFan also unrolls `uop_at` 4x with no bounds checks. The
  three compares are joined with `i32.or`, though, which comes out as
  `setne`/`movzbl`/`or` chains with two dead reloads, where arm64 uses
  `ccmp`. That costs a few instructions per held block, and a run holds a
  handful of blocks.
- Sizes in instructions (V8 / Ion), x64:

  | function | V8 | Ion |
  |---|---|---|
  | `uop_at` | 301 | 86 |
  | `uop_fellin` | 22 | 13 |
  | `uop_sample` | 104 | 55 |
  | `uop_current` | 145 | 50 |
  | `uop_guard` | 166 | 57 |
  | `uop_unguard` | 264 | 134 |
  | `uop_enter_in` | 96 | 39 |
  | `uop_enter_out` | 19 | 23 |

**What is left in JS, and why.**
- **The slice loop itself** (`DosSession.step`). It is the harness every
  arm runs, L1's included. The tier adds about 3 wasm calls per slice to
  it.
- **Per window** (every 2M dispatches in 20M):
  - `rankSamples` attributes the samples to blocks over the code cache's
    JS block index.
  - The cold gate's `credit`/`warm` and the pick are arithmetic over a few
    dozen records.
  - Moving them needs the block index in the arena first.
- **Per install or build**:
  - `hold`/`release` walk the code cache's JS program records.
  - `discover`, the optimizer passes (`uop-opt.js`), the lowering and
    `loopfnWat` work on JS object IR.
  - Porting `constprop` and `forwardFlags` means an arena encoding of that
    IR and its passes as wasm functions. Each would need to be proven
    byte-identical on the 850-op set and the 37 dumped modules.
  - Round six showed that DOOM's loss does not depend on the passes: with
    no passes at all, DOOM is +5.4%.
  - This is the largest piece left, and it is a port, not a fix.
- **The entry closure's statistics and judging** (`entries`, `steps`,
  bails, demotion). They run once per entry and decide a demotion in JS.
  The counters could live on the control page, but the demotion itself
  touches the code cache.
- **The loop function's call.** It is a separate module. Calling it from
  L1 with no JS between needs a shared funcref table (`call_indirect`).
  That would also make an entry from L1's jump table possible, which is
  "entering a loop function directly from L1" under Not done.

## Eighth round: fail-safe control page, the optimizer's constprop in wasm

December 14 (agent toyvm-wasm2). Evidence: `scratch/runs/20261214-toyvm-wasm2/`:
- `s3/`: the A/B rows, summaries and per-pass build times;
- `s3/diff-s3.jsonl`: the corpus differential;
- `s3/tests-s3/`: the exactness set;
- `native/`: x64 and arm64 listings of the new functions.

**1. Control-page limits fail safe.** The control page's tables have fixed
sizes: 64 heads, 1024 held-block pairs, and a 16k-slot sample table with an
8192-entry window list. Running out used to throw in `syncCtl`. Now:
- **Heads.** `install()` stops promoting when the head table is full.
- **Held blocks.** `install()` skips a head whose holds would not fit. If
  the tables still overflow, `syncCtl` demotes the newest head, so the
  tables always match the JS state.
- **Samples.** `uop_sample` asks for a drain at a threshold it reads from
  the control page (`+24`). A smaller table only drains more often.
- **Images.** A head whose image or guard list does not fit keeps the JS
  loops (`img` -1) instead of trapping in `uop_guard`.

`UopLive`'s `ctlLimits` forces each limit. `test-toyvm-uop-limits.js` runs a
three-loop program under each limit, on E1 and loopfn, through both the
install-time check and the eviction path. In every arm the RAM hash,
dispatch count and registers equal L1's, and nothing throws.

**2. constprop and the build's last dce run in the L1 module**
(`uop-opt-wasm.js`, exports `opt_constprop` and `opt_dce`). constprop is the
optimizer pass that runs most often: up to six times per build. The port
covers all of it: simplifyBlocks with its algebra, coalescing and branch
folding, then dce and the vreg liveness dce reads.
- **Tables.** They live in a 4 MB region at the top of memory
  (`isa.UOP_OPT`, above the control page). That costs 64 more pages.
- **What JS still does.** `encode()` writes the program's fast half into
  the tables and `decode()` writes back what changed. Both are bookkeeping,
  with no optimizer decisions.
- **Fallback.** A program the tables cannot hold, or a value the encoding
  has no form for, runs the JS pass instead. This is exact too, because the
  JS objects are untouched until the module finishes without a bail. In
  practice no build bailed.
- **Switches.** `TOYVM_OPT_WASM=0` runs the JS passes. `TOYVM_OPT_DIFF=1`
  runs both and throws at the first difference in any op, terminator, vreg
  count, stat or return value.

Exactness:
- **Tests.** `test-toyvm-uop-opt-wasm.js` runs `uop-live`, `uop-limits`,
  `uop-irq` and `uop-only` under the differential: 3614 passes run in the
  module, all identical to JS, with 0 bails.
- **Corpus.** DOOM, Tyrian and Duke3D (`all` and `all@loopfn`) were run
  under the differential: 447 constprop passes, 0 differences, 0 bails.
  These rows ran before the dce step reached the box, so `opt_dce`'s
  differential covers the four test suites only. Its game runs are in the
  A/B, exact. Scorch, Quake
  and Jazz build no constprop program: Scorch's heads are naiveR, and Quake
  and Jazz install nothing.
- **Exactness set.** It returns rc=0 on the box and the laptop.
  (`toyvm-live` and `dos-app-spec` fail on the box only because it has no
  `index.html` or canvas. Both pass on the laptop.)

**A/B** (box, 4-core x86-64, `ab2.js` with a third tree, 3 interleaved
reps, median; Duke3D 6 reps for `off` and loopfn):
- `new` is both steps;
- `t1:` is step 1 alone;
- `base:` is 00e7fb6f9.

Every arm ends with the same RAM hash and dispatch count as `off`.

| instructions:u (G), new / t1 / base | DOOM | Tyrian | Duke3D | Scorch | Quake | Jazz |
|---|---|---|---|---|---|---|
| `off` | 50.45 / - / 50.46 | 26.55 / - / 26.54 | 24.98 / - / 24.43 | 26.94 / - / 26.94 | 91.89 / - / 91.91 | 43.81 / - / 43.82 |
| `all` (E1) | **64.34** / 66.01 / 65.94 | 22.89 / 22.98 / 23.24 | 25.18 / 25.20 / 25.22 | 27.11 / 27.08 / 27.10 | 92.24 / 92.22 / 92.21 | 43.73 / 43.74 / 43.75 |
| `all@loopfn` | 53.12 / 52.91 / 53.13 | 15.99 / 16.47 / 16.18 | 25.75 / 25.17 / 24.58 | 27.09 / 27.11 / 27.12 | 92.62 / 92.23 / 92.21 | 43.73 / 43.74 / 43.73 |

- **Duke3D loopfn.** Its reps fall in the usual two modes:
  - new: 25.20, 25.24, then 25.75-25.93;
  - t1: 24.56-25.17, then 25.80-26.93.

  Compared mode for mode they agree. The medians differ because the reps
  split between the modes differently.
- **Quake.** It builds nothing in any arm, so its loopfn spread (91.99-92.74
  new, 92.21-92.59 base) is the box's noise.
- **Step 1 alone** (`t1:` vs `base:`). It is inside each game's spread
  everywhere. It changes nothing unless a table fills.

**Build time** (median per run, `passMs` from the tier's report):

| ms | DOOM all | DOOM loopfn | Tyrian all | Tyrian loopfn | Duke3D all | Duke3D loopfn |
|---|---|---|---|---|---|---|
| constprop, JS (t1) | 212 | 35 | 67 | 56 | 114 | 96 |
| constprop, module (new) | **83** | **20** | **29** | **20** | **40** | **33** |
| the tier's whole build, t1 -> new | 632 -> 496 | 146 -> 135 | 187 -> 181 | 178 -> 136 | 314 -> 270 | 348 -> 278 |

The pass now takes 35-45% of its JS time, encoding and decoding included.
That is per build, on top of exactness. DOOM's `all` arm ran 2.5% fewer
instructions, because its 79 builds are where E1's DOOM time goes.

**Native code** (`native/`, `tools/wasm-native.js --wasm=l1.wasm --index=N`,
with indices from `scripts/toyvm-wasm-names.js`). The module has no name
section, so the indices follow text order: `$oo_simplify` #77,
`$oo_coalesce` #73, `$oo_algebra` #71, `$oo_bits` #62, `$oo_liveness` #87.
Instruction counts, V8 TurboFan / SpiderMonkey Ion:

| function | x64 | arm64 |
|---|---|---|
| `$oo_simplify` | 3034 / 1057 | 2582 / 1182 |
| `$oo_coalesce` | 1427 / 495 | 1203 / 542 |
| `$oo_algebra` | 1128 / 760 | 992 / 863 |
| `$oo_bits` | 595 / 260 | 596 / 301 |
| `$oo_liveness` | 446 / 118 | 446 / 137 |

- **Inlining.** TurboFan inlines the table accessors (`$oo_get`, `$oo_oa`,
  `$oo_len`). That makes it 3x Ion's size, with about 14% of its x64
  instructions touching the stack. Ion keeps them as calls: `$oo_coalesce`
  calls `$oo_oa` and `$oo_get` six times each.
- **Bounds checks.** Neither engine emits any (guard-page memory).
- **Where the cost lands.** All of this runs once per build, not per guest
  instruction.

**What is left in JS.**
- **forwardFlags** is the next pass, and a larger port than constprop:
  - its source sets hold object identities; in wasm they become bit sets
    over the program's records, plus L1;
  - its rewrite emits six op shapes (`fuseCC`, `composeCC`, `flagof`,
    `getf`, `wrec`, `wflags`);
  - a flush's need comes from `B.liveAt`, which decodes guest code in JS.
    The encoder would pass it in as a 6-bit mask per flush.
- **The other passes** (promote, forwardMemory, prune, sinkDeoptDefs,
  addrfold, fuse, clock, sinkCold, finalize) are each smaller. With the
  encoding in place, each is a port.
- **Method.** The same differential (`IMPL.name`, `TOYVM_OPT_DIFF`) proves
  each one.

## Ninth round: forwardFlags and addrfold in wasm, 1 MB of tables

The optimizer's tables shrink from 4 MB to 1 MB. Two more passes run in the L1
module: forwardFlags (the largest left in JS) and addrfold. sinkCold was ported
too, and proved exact, but it is slower in wasm, so it stays in JS.
Evidence: `scratch/runs/20261214-toyvm-wasm3/`.

**The table region (`isa.UOP_OPT_SIZE`, 4 MB -> 1 MB).**
- `stats.peak` and `stats.peakBy` record the bytes each pass's tables reach.
- The largest corpus program is Duke3D at `all@loopfn`:

  | pass | peak |
  |---|---|
  | constprop | 718 KB |
  | forwardFlags | 447 KB |
  | addrfold | 394 KB |
  | dce | 349 KB |

- The others:

  | program | peak |
  |---|---|
  | DOOM `all` | 400 KB |
  | Tyrian `all` | 317 KB |
  | the uop suites | ≤ 424 KB |

- Scorch, Quake and Jazz build no µop programs that reach a moved pass.
- 1 MB leaves 1.4x headroom. A program that does not fit runs the pass in JS
  and is counted (`tooBig`).
- On the six games, `all` and `all@loopfn`, every fallback count is 0:
  `tooBig`, `noForm` (no encoding) and `bails`. The suites are also at 0.
- L1's memory shrinks by 48 pages.

**forwardFlags (`tools/toyvm/uop-opt-flags.js`, export `opt_flags`).** It
follows the eighth round's design, on the same op and block records as
constprop:
- **Liveness.** flagLiveness keeps an ordered set per op: a count in bits 0-2,
  then 3 bits per flag. The order matters because JS `Set` iteration order
  decides which temp each flag gets.
- **Sources.** Each flag's source set and the dirty set are bit sets over the
  program's records, plus one bit for L1. Each block keeps an in-state and an
  out-state. An op's "before" state is recomputed from the block's in-state.
- **The rewrite.** All six shapes run in the module: fuseCC, composeCC,
  `flagof`, `getf`, `wrec`, `wflags`. So does the shift-helper prelude.
- **The one host input.** A flush's need comes from `B.liveAt`, which decodes
  guest code. The encoder passes it in as an ordered set in the flush's M
  slot.
- **The one bug the differential found:** a flag-operand mask bit fed to a
  logical `i32.and` without being normalized to 0/1 (the CLAUDE.md rule).

**addrfold (`opt_addrfold`).** A ld/st record carries its address mask and
scale in slots 29-31. The pass runs dce when it folded anything, as in JS.

**Exactness.**
- `TOYVM_OPT_DIFF=1` runs each moved pass both ways. It compares the canonical
  program text and the pass's stats.
  - The four uop suites: 5274 module passes, 0 differences.
    `test-toyvm-uop-opt-wasm` now fails if any moved pass never ran in the
    module.
  - DOOM, Tyrian, Duke3D, Scorch, Quake and Jazz under `all` and
    `all@loopfn`: 0 differences, and the end-state hash and dispatch count
    are unchanged.
- The exactness set passes on the box (wasm-asm, uop-irq, uop-live, uop-only,
  uop, uop-locals, paged-compiled, uop-limits, uop-opt-wasm).
- `test-toyvm-live` and `test-dos-app-spec` fail the same way on the base
  tree there, from box packaging. They pass on the laptop.

**A/B (box, perf instructions:u from the window start, 3 interleaved reps,
Duke3D 6).** All arms are exact. Two rounds against the round-8 tree:

| | DOOM `all` | DOOM loopfn | Tyrian `all` | Tyrian loopfn | Duke3D `all` / loopfn |
|---|---|---|---|---|---|
| instructions, round 1 | -1.6% | -0.1% | -1.3% | 0.0% | in noise |
| instructions, round 2 | -1.6% | +0.45% | -1.3% | +0.3% | in noise |
| forwardFlags ms | 118 -> 48 | 16 -> 12 | 31 -> 15 | 18 -> 10 | 57 -> 19 / 50 -> 18 |
| addrfold ms | 16 -> 11 | 3 -> 3 | 4 -> 4 | 3 -> 2 | 7 -> 3 / 7 -> 4 |
| tier build ms | 378 -> 297 | 105 -> 115 | 124 -> 106 | 107 -> 104 | 173 -> 140 / 210 -> 188 |

The loopfn rows move by ±0.3-0.45% between the rounds with the sign
flipping, which is box noise. Scorch, Quake and Jazz are within 0.2% in every
arm.

**sinkCold: exact, not landed.**
- The port (`opt_sinkcold`) passes the same differential: 6104 passes,
  0 differences on the corpus.
- It is not faster:
  - DOOM `all`: 15 -> 20 ms, and +0.46% instructions against the tree
    without it.
  - Duke3D: 12 -> 9 ms.
- The JS pass usually finds nothing and costs little. The module version pays
  to encode and decode the whole program on every call.
- The patch is in the evidence (`sinkcold-negative/`).
- The lesson for the next ports: a pass pays only if its JS time is well
  above about 3-5 ms of encode and decode per DOOM build set.

**Native code (x64, box; V8 TurboFan and SpiderMonkey Ion; `native/`).**

| function | V8 insns | V8 stack refs | SM insns | SM stack refs |
|---|---|---|---|---|
| `opt_flags` | 1048 | 230 | 283 | 38 |
| `$of_rewrite` | 1212 | 251 | 408 | 154 |
| `$of_materialize` | 1420 | 313 | 341 | 148 |
| `$of_flow` | 860 | 240 | 267 | 78 |
| `$oo_addrfold` | 1219 | 190 | 418 | 156 |

- As in round 8, TurboFan inlines the table accessors and comes out 3-4x
  Ion's size, with about a fifth of its instructions touching the stack.
- Ion keeps the accessors as calls.
- Neither engine emits bounds checks.
- All of it runs once per build, not per guest instruction.

**What is left in JS.**
- **forwardMemory** (31 ms on DOOM `all`) is next by time. Its value numbers
  are strings (`z:in5e0:4`), so it needs an interned value table first.
- promote, prune, sinkDeoptDefs (which creates blocks), fuse, clock and
  finalize each cost under 20 ms.
- By sinkCold's result, none of them clears the encode and decode cost
  alone. They pay only if several run on one encode: one export per group
  of passes.

## Levers, ranked

Gain is host CPU vs the right baseline, with the optimizer's time counted.
"Net" leaves the optimizer out.

Rows 3-8 are relative to `all` on the same box (the first box). Rows 3-6
give how much more CPU the run takes without the lever, so + means the lever
helps. Rows 7-8 give the alternative arm's CPU, so + means the alternative
is worse.

| # | lever | what was measured | DOOM | Duke3D | Tyrian | Scorch | compile cost | risk | verdict |
|---|---|---|---|---|---|---|---|---|---|
| 1 | keep L1's volatile residency on with the tier (lever 6, patched code) | control arm | 10 points of the tier's +33% | ~99% of the +517% | ~0 | all of the +57% | none | low: L1 already ships it | **done in round 2**: Duke3D +549% -> +4%, Scorch +48% -> +0.8% (instructions) |
| 2 | µop tier on tight blend and poll loops (all passes) | `all` vs L1 | +8.5% (+0.7% net) | +506% (row 1 missing) | **-18% (-30% net)** | declined | 275-780 ms per game | exact everywhere | wins only where loops run long and are not patched |
| 3 | registers in vregs (`promote`, lever 1 as built) | all but `promote` | +19.2% | +12.2% | +31.8% | - | - | exact | keep (largest single pass) |
| 4 | flags as values (`flagfwd`; `flaglive` DOOM only) | all but one | +7.7% / +12.6% | +3.2% | +15.5% | - | - | exact | keep |
| 5 | hoisted guards (`guards`, lever 4) | all but `guards` | +12.0% | -2.3% | +1.7% | - | - | exact | keep |
| 6 | stack-slot coalescing (`stack`, lever 2) | all but `stack` | +9.3% | -2.9% | +9.6% | - | - | exact | keep; the hot loops use no stack, so there is little to win |
| 7 | resident registers across one arena (`allRP@chain`, lever 5) | instead of `all` | +14.3% | -3.9% | +11.6% | - | - | exact | no |
| 8 | every vreg a wasm local, one function per program (`straight`) | instead of `all` | **+134%** | -1.7% | -4.8% | - | background compile, 48 modules | exact | no: large functions spill |
| 9 | every vreg a wasm local, one small function per loop (`loopfn`, round 2) | instructions vs L1, `all` beside it | +15.1% (`all` +13.5%) | +1.7% (+4.3%) | **-39.0%** (-18.0%) | no heads | background compile | same as `all` | opt-in: wins only on Tyrian |
| 10 | cold-head gate on loopfn (`coldSteps` 30k, round 6) | instructions vs L1, ungated beside it | +5.8% (+10.1%) | +2.9% (+2.1%, in noise) | **-39.2%** (-34.2%) | no heads | 12 builds instead of 15 (DOOM) | exact | loopfn's default; loopfn itself stays opt-in |
| 11 | the tier's per-slice and per-entry questions in the L1 module (`uop_*`, round 7) | instructions vs the round-6 tree, loopfn | -0.6% (steps 1-3) | in noise | -1.2% | -0.5% | none | exact | landed (the owner's rule: logic in wasm) |
| 12 | the optimizer's constprop and last dce in the L1 module (round 8) | instructions and build ms vs round 7's step-1 tree | `all` -2.5%, constprop 212 -> 83 ms | in noise, 114 -> 40 ms | `all` -0.4%, 67 -> 29 ms | no builds | 64 pages of memory | exact (differential, 4061 passes) | landed |
| 13 | forwardFlags and addrfold in the L1 module, tables 4 MB -> 1 MB (round 9) | instructions and pass ms vs round 8's tree | `all` -1.6%, forwardFlags 118 -> 48 ms | in noise, 57 -> 19 ms | `all` -1.3%, 31 -> 15 ms | no builds | 48 fewer pages | exact (differential, 5274 passes; 0 fallbacks) | landed; sinkCold ported but slower, not landed |

Native code says why lever 8 loses (`native/native-summary.txt`; arm64,
laptop, V8 and SpiderMonkey). The straight function for DOOM's 15-instruction
column loop is 6.5K native instructions in both engines, and Duke3D's
25-instruction loop is 8K. About 25% of each is stack spill and fill.
`naiveR`, the same program with no optimization, is 3.1K. Removing `promote`
or using resident promotion makes the function only 5% smaller. A wasm
function with hundreds of i32 locals and a bail path per µop exceeds the
register allocator in both engines. "Registers in locals" only pays when the
function is one small loop.

The second round ran the x86-64 disassembly on a box: `straight` spills 33%
there. Its per-loop replacement, row 9, is in the section above.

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
- Quake and Jazz were measured in round 2. The tier runs no paged code, so it
  installs nothing there. Running paged code in the tier is not built. The
  toy VM micro benchmarks are covered by `test-toyvm-uop*` for exactness only.
- Round 2 did not build three things:
  - patched immediates read behind a guard inside µop programs. Duke3D's
    loop-head snapshot rebuilds at every entry, but in the whole game it
    rebuilds 0 times, and DOOM's 32 rebuilds stop at the cap;
  - entering a loop function directly from L1, with no JS round trip;
  - re-entering the loop function from E1 after a side exit.
