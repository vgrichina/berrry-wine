# A toyvm-style micro-op tier for the main emulator

Status: design + phase-0 prototype, 2026-09-26. Off by default; nothing ships
from this document until phase 0 says the engine is worth building.

The optimizer passes over this tier (`--uop-opt=MASK`, including the 3 MB
main arena bit `0x8000` and the recommended mask `0xffff`) are documented in
[design/uop-optimizer-pipeline.md §10](design/uop-optimizer-pipeline.md).

## 1. Why the block executor did not pay, measured in machine code

The H454/H458 block executor (`src/07c-block-exec.wat`, `--block-exec`) was
timed on the quiet box for the first time in September 2026:

| app | executor off → on | native share |
|---|---|---|
| Heroes III gameplay | 13.52 → 13.10 ms/batch (−3%), boot +9%, total user CPU +7% | 97.6% |
| MechWarrior 3 gameplay | 553.8 → 519.1 ms/batch (inside a ~9% null band) | 99.87% |
| MCM race | 2.345 → 2.462 s (+5%) | 95.6% |
| Diablo II to Act I load | 21.99 → 23.01 s (+4.6%) | — |

Coverage was not the problem: 95–99.9% of ops ran natively. So the question is
what each native op costs, and `tools/wasm-native.js --func='$th_block_exec'`
(SpiderMonkey Ion, arm64) answers it directly.

- **The per-op prefix is ~100–120 instructions and 3–4 indirect jumps before
  the kind `br_table` is even reached.** It covers:
  - the handler-hist test;
  - the six descriptor fields stored to frame slots;
  - three 15-arm register `br_table`s (d, `TU_B_SRC0`, a);
  - the lane/width/no-flags/EA decode;
  - the SIB range test.
- **The arm then does real work plus overhead.** Most arms *call*
  `$set_flags_*` (`mov sp` / `bl` / restore around each call), and a writeback
  `br_table` follows.
- **The "registers in wasm locals" are not in registers.** The function is 11 KB
  and 2789 instructions. Ion spilled `r0..r14` to stack slots
  (`ldr w16,[x20,#192..220]`), so every register read is a jump-table jump to a
  stack load.

A threaded handler is ~150 Ion instructions including its dispatch. The
executor removed that dispatch and paid the same amount back in its own
prefix. That is why it measured flat.

toyvm's E1 engine (`tools/toyvm/uop-wasm.js`) pays **11 instructions per
transition** on the same compiler. It has the same one-function `br_table`
shape, but:

- An operand is the vreg's byte address, so `V(k) = load(load(pc + 4k))`: two
  loads, no jump.
- No op makes a call.
- No op writes lazy-flag globals; the optimizer forwarded them.
- The function has a handful of locals, so nothing spills.

toyvm measured the full effect at ns per x86 instruction (V8/SM):

| engine | ns / x86 insn |
|---|---|
| L1 interpreter | 3.71 / 2.82 |
| E1 loop engine | 0.64 / 0.92 |
| straight wasm (not an engine, upper bound) | 0.23 / 0.20 |

**Engine shape and the optimizer passes are the lever, not op coverage.**
(Memories: `project_block_exec_native_cost`, `project_toyvm_uop_tier`.)

## 2. Constraints this design keeps

- **No runtime wasm codegen.** The engine is one fixed function compiled with
  the build. A program is data in linear memory, as with E1.
- **Exactness.** Every exit leaves the machine exactly as the threaded path
  would. That means:
  - guest registers;
  - the five lazy-flag globals, when live;
  - EIP;
  - memory, including SMC retirement.
- **Threads.** Every guest thread is its own wasm instance, and a program bakes
  its instance's `$reg_base`, temps and windows, so each instance has its own
  arena: the main thread uses `$UOP_ARENA`, worker `tid` uses slot `tid-1` of
  `$UOP_THREAD_ARENAS` (15 x 256 KB, paid for by shrinking each
  `$THREAD_CACHE_BASE` partition from 1 MB to 768 KB). `init_thread` points the
  instance at its slot with `$uop_set_arena`, which empties the map. The
  compiler's scratch `$UOP_CSCRATCH` stays shared and is taken with an atomic
  try-lock; a thread that finds it held skips the compile (answer 1, "busy")
  and retries at the head's next hot bump rather than marking it dead.
  `set_uop` and `set_branch_clock` are in `INHERITED_WASM_GLOBALS`, so both
  `--threads` workers and cooperative threads inherit the switch.
- **Fail-soft.** Anything the lowering does not model ends the program with an
  exit to the threaded interpreter at that instruction. That is never a crash
  and never an approximation.

## 3. The engine (E1 shape)

One function, `$uop_run(pc) -> exit code`: a `loop` over one `br_table` on
`i32.load(pc)`.

**Vregs live in memory.**
- **Vregs 0–7 are the guest registers themselves** (`$reg_base` + 4r). Entry
  and exit need no GETR/PUTR, and falling back to threaded code needs no spill.
  This is the main emulator's advantage over toyvm, whose guest registers are
  separate.
- Vregs 8+ are temporaries in a per-thread scratch page.
- An operand word is the vreg's absolute byte address, pre-scaled at lowering
  time, so reading or writing an operand is one load of the operand word plus
  one load or store of the vreg.

**Ops are a small RISC set, all 32-bit, each doing only its own work:**

| family | ops |
|---|---|
| move | `movi`, `mov` |
| ALU | `add sub and or xor` + immediate forms, `shli shri sari`, `mul`, `sx8 sx16 zx8 zx16`, `merge8l merge8h merge16`, `ext8h` |
| branch | compare-and-branch `bcc cc,a,b,w,target` (flag-forwarded cmp/test + jcc) and `bccf` (test one materialized flag bit) |
| memory | `ld{8,16,32}{s,u}` and `st{8,16,32}`, addressed as window-relative `base + (index << s) + disp` |
| guard | `guard w, base, lo, hi, rw, exit` |
| flags | `rec op,a,b,res,shift`: writes the five lazy globals; emitted only on exit paths where flags are live |
| control | `jmp`, `clock n, exit` (one per loop header), `exit eip` |

**Memory: the hoisted range guard (the user's rule).** Guest virtual mappings do
not change between iterations of a loop that makes no calls out of the program.
So translation is proved once per *window*, not once per access:

- **`guard` at the preheader** calls `$g2w_affine_span(lo, hi - lo)`. That
  function already proves a whole span shares one guest→wasm delta (direct
  window, DIB window, or a contiguous sparse run).
  - For a written window, `guard` also tests the code-page bitmap
    (`$code_write_is_code`) for each page in the span.
  - On success it stores `delta` and `[lo, hi)` in window slot `w`. On failure
    it takes `exit`, before any instruction has had an effect.
- **An access** computes the guest address `ga` and then does
  `if (ga - lo) >u (span - size) → slow; else load/store at ga + delta`.
  That is one subtract and one compare: no call, no bitmap, no page-cross test.
- **Choosing `[lo, hi)`.** When the lowering can bound the address range from
  induction variables and a trip count, the guard covers it exactly. When it
  cannot, the guard covers the page the stream *starts* in. The user's
  heuristic is that a fast start means the stream is almost always fast
  throughout.
- **The slow path** re-guards on the page of `ga`. It calls `$g2w_affine_span`
  on that page and refreshes slot `w`; if that fails too, it exits at the
  instruction. So a stream that walks off its first page costs one re-guard per
  page crossed, not per access.

What the window proves, and for how long:

- A window is valid only **within one `$uop_run` call**. Every entry
  re-establishes it, so a mapping change between batches is always seen.
- Nothing inside a program can change a mapping, because calls to APIs are
  exits.
- A decode of new code into a written window by *another* guest thread
  mid-slice is the one gap. x86 requires software serialization for
  cross-modifying code (SDM 8.1.3), so a program relying on it without a lock
  is already undefined there. This is documented rather than guarded.

**Flags.** The lowering starts naive, like toyvm: every flag producer is a
`rec`. Two passes then work on it:

- flag forwarding turns `cmp/test/sub/dec + jcc` into `bcc`;
- flag liveness over the loop deletes every `rec` whose flags die before an
  exit.

Surviving `rec`s sit on exit stubs, so the steady-state loop writes no flag
globals at all.

**Clock.** The threaded path charges `$steps` per block transfer. The program
keeps the same accounting exactly: `clock n` at each loop header subtracts the
iteration's block transfers, and exits with a precise EIP when the budget runs
out.

## 4. The lowering and the passes

Input is the region the H458 machinery already discovers, a loop nest of
decoded blocks. But the lowering reads the *x86 instruction*, not the handler
index, for the reason `tools/toyvm/uop-x86.js` gives: a handler index hides its
operands. The main emulator's decoder already decodes ModRM and SIB; the
lowering calls into that decode rather than copying it.

Passes are ported from `tools/toyvm/uop-opt.js`, first those that toyvm
measured as paying:

1. promote: guest regs stay in their vregs; temps coalesce.
2. constprop + addrfold: `[esi+4]` becomes one address expression.
3. forwardFlags + flagLiveness: `bcc`, dead `rec` removal.
4. guard hoisting: the per-access window checks above.
5. licm: loop-invariant loads (`[esp+0x40]`, a LUT base).
6. clock: one check per header.
7. dce.

Later, if the census says so: inlined call/ret (toyvm's call contexts), and
load forwarding (toyvm measured it as nearly free: `project_toyvm_uop_tier`).

**Where the optimizer runs: in WAT** (`src/07e-uop-compiler.wat`, since
2026-09-27). It started as `lib/uop-compiler.js` behind a synchronous host
import, which was the quickest route to a first measurement, and was ported so
browser workers and every host get it without an RPC and without a host call
per hot head. `$uop_try` (07d) calls `$uop_compile` directly; the compiler
decodes the guest bytes, forms the loop, lowers it and writes the encoded
program into `$UOP_ARENA`. That is data, not code, so the no-codegen rule
holds. Its working memory is the `$UOP_CSCRATCH` region; nothing in it
outlives one compile.

The port was checked word for word against the JS reference before the JS was
deleted: every instruction address of every `test-uop-compiler.js` case under
both clocks, and every head MW3, MCM, D2 and Heroes III compiled on their
benchmark routes, produced identical programs (or the same decline reason).

Exports: `uop_compile(eip)` (what `$uop_try` calls; answers the program, 1
when another thread holds the scratch, or 0), `uop_cstat(k)` (compiled,
declined, instructions, uops, flushes, words), `uop_decline_count(reason)`.

## 5. Phases and the numbers that gate them

**Phase 0: price the engine, not the compiler.** Add the `$uop_run` engine plus
a `bench-loops.js` arm that runs a hand-lowered program for existing shapes
(`lut`, `blk_mix512`, and a Heroes III RLE-run shape) next to the threaded and
block-executor arms, in one process with alternating reps. Hand-lowered means
written the way the optimizer is expected to emit it, so phase 0 is toyvm's
"what is the engine worth on this loop" before any compiler work.
- **Gate:** the uop arm is at least 2x faster than threaded per x86
  instruction on the non-periodic shape (`blk_mix512`).
- **Also:** `wasm-native.js` shows ≤ 20 instructions per transition for a
  register op, with no spills.

**Phase 1: JS lowering + passes on real regions (CLI).** Install on the loops
H458 would install on, and compare final state against threaded code.
- **Correctness gate:** equal registers, flags and memory hash on every
  installed program across the `block-exec-sweep.js` app list.
- **Speed gate:** box A/B with user CPU plus `--slice-split` on Heroes III, MW3,
  MCM and D2, with interleaved reps and a null band.

**Phase 2: move the lowering into WAT; browser and worker coverage.**

**Phase 3: calls.** Inline short leaf calls, so regions stop ending at every
`call`. The H458 census shows `shortChain` and `unsafeOp` as the biggest
decline rows, and MW3's regions are almost all one block because of calls.

## 6. What phase 0 does NOT prove

- A periodic microbench loop predicts every branch. `blk_mix512` exists to
  remove that bias, but the real apps' hot code (Heroes III RLE runs,
  `COMPLEX`/`DIAMOND` classes) is branchier than any synthetic shape.
- The lowering and passes have to reach the hand-lowered program's quality on
  real code. That is phase 1's question, and toyvm's coverage census says it
  is usually the harder one: 117/191 programs never installed.

## 7. Phase 0 results (2026-09-26)

**Engine code (Ion, arm64, `tools/wasm-native.js --func='$uop_run'`).**
`$uop_run` is 2992 bytes of Ion code, against 11 KB for `$th_block_exec`.
- Dispatch costs about 11 instructions: interrupt check, op load, bounds check,
  table load, `br`.
- A register ADD arm is 13 more instructions, including a `pc` spill to the
  frame.
- So a register op costs **~24 instructions and one indirect jump**, against
  ~110 for 07c's prefix alone before its arm even starts.

**Timing** (`node tools/uop-engine-bench.js --bytes=4m --reps=7`, laptop at
load ~5.5, V8). Every rep of every arm had identical registers, CF/ZF/SF/OF,
EIP and destination hash; no guard failed.

| shape | threaded ns/insn | block-exec | uop ns/insn | uop vs threaded |
|---|---|---|---|---|
| `lut` (byte LUT blit) | 12.50 | x0.96 | 3.28 | **x3.81** |
| `ckey` (colour-key diamond) | 12.71 | x0.93 | 3.60 | **x3.53** |
| `h3shadow` (Heroes III `0x471da6`, 16-bit) | 11.97 | x0.96 | 3.19 | **x3.75** |

How to read it:
- **Block-exec is x0.93–0.96 on the same code.** That matches the whole-app
  timings in section 1 and the native-code explanation of them.
- **The uop engine is ~3.7x.** That is in line with toyvm's E1 against its L1,
  as the shape argument predicts.
- **The `folds` arm matched threaded** (not in the table): LUT_RUN did not fire
  on this encoding, so it is not a fold-vs-engine comparison.
- **Re-guards fired once per 4 KB page per stream,** because the windows were
  guarded at their start byte only (the user's "fast start → fast whole" rule),
  and cost nothing measurable.

**Not yet shown:**
- A non-periodic block working set (`blk_mix512`-style).
- Deopt stubs that restore exact flags (here they only exit and never fire).
- Any real lowering. The programs are hand-written at the quality section 4's
  passes must reach: forwarded `cmp/test/dec+jcc`, flags materialized only on
  the exit path, one CLOCK per iteration.

Phase 1 is the question now.

## 8. Games, and the call-free engine (2026-09-27)

**Games** (`node tools/uop-game-ab.js`, each game's own gameplay route, both
arms `--branch-clock`, laptop at load ~2-4). Frames first: every game's final
frame matches off vs uop, or differs by no more than off vs off.

| game | frames | whole-run user CPU | gameplay phase |
|---|---|---|---|
| Heroes III | identical | -7.7% | **-41%** |
| Diablo (shareware) | identical | -6.2% | **-34%** |
| StarCraft | 1.48%, null band 1.43-1.51% | ~-5.5% | -- |
| Warcraft III (menu, software GL) | identical | -3.4% | flat (GL-bound) |
| Warcraft III **gameplay** (`wc3g`, headless GL) | identical | -8.8% | **-20%** (4.4 -> 3.5s); map load -7% |
| Warcraft III gameplay, software GL | identical | -5.7 to -7.5% | 0% and +13% in two concurrent pairs (noise; GL-bound) |
| Heroes II, Diablo demo menu | identical | flat | flat |
| Diablo II | nondeterministic off vs off too | -3.5% | -- |

**The call-free split.** With any call inside the dispatch loop, Ion kept
`$pc` and `$budget` in stack slots: 110 `[x20,#28]` references in the old
`$uop_run`, a store after every op and a reload on the pc chain every op
depends on. The loop called `$uop_reguard` from 16 memory ops plus
`$uop_window_set`, `$get_cf` (x2) and `$eval_cc`. Now `$uop_fast` makes no
call at all and hands any op that needs one back to `$uop_run` (a window
miss, GUARD, SAVECF, GETCF, BCC). A missed op is re-run from scratch after
the re-guard; nothing in it changed before its window check. Result: pc lives
in `w0` with **zero** stack references in the loop, and a register MOV is 7
instructions plus an 8-instruction dispatch.

What it bought is small, and the reason is the finding:
- Microbench: h3shadow -6%, lut -3%, ckey +1%.
- Heroes III, Diablo and StarCraft gameplay: flat against the pre-split
  engine (`--ref-wasm=`), with identical frames.
- A `--cpu-prof` of the Heroes III uop arm shows why. `$uop_fast` is 6.8% of
  self time. The whole enter/re-guard path (`$th_uop_enter`, with
  `$uop_run`/`$uop_reguard`/`$uop_window_set` inlined into it) is 0.6%.
  `$g2w_affine_span` is 0.0%. The x87 handlers (`$th_fpu_mem_ro`,
  `$fpu_exec_mem`, `$th_fpu_reg`, `$fpu_exec_reg`) are ~18%.

So windows that survive across entries (an epoch bumped on every mapping
change and code-page mark, shared across Worker instances) would buy under 1%
of Heroes III. That is not worth a stale-window SMC hole. The remaining lever
is **coverage**: the declines are `no-backedge` and `head-unsupported`, and
Heroes III's hot threaded time is FPU code the tier does not lower.

(Section 9 built those windows anyway. The epoch closes the stale-window hole
within a thread. Building them also found a real SMC hole in store windows.)

**Where that FPU time is, measured (2026-09-28).** It is not on the thread the
tier works on. `--handler-hist` per guest thread over gameplay batches
4100-4300 (`--handler-hist-thread=1,3,2`; the main thread over 4100-5101):

| thread | x87 dispatches | share of that thread's dispatches |
|---|---|---|
| T0 (game) | 585 of 1.19G | 0.00% |
| T1 (start `0x8414a0`) | 66.6M of 141M | **47%** |
| T2, T3 | 0 | 0% |

So the ~18% x87 CPU in the profile is all T1, and "x87 in uops" would be
aimed at the wrong thread. The existing semantic x87 folds (`--x87-fusion`:
pipeline4, island, affine) already reach it. On T1 they cut unfused x87
dispatches from 66.6M to 14.1M (plus 4.2M fused: H449 pipeline4 3.08M and
H451 1.13M). That is **79% of x87 dispatches absorbed**, and T1's total
dispatches fall from 141M to 93M. With `--uop` as well, T1 reads 15.3M raw
and 4.6M fused, so the fold and the tier compose: the tier is on T0, the fold
on T1. The remainder is mostly `$th_fpu_mem_ro` (8.4M).

The fold is **off** for Heroes III: `x87Fusion: true` is set only for
`ut2003_demo` in `lib/apps.js`. Fewer dispatches is not a time win by itself
(on MCM the fold was flat until the x87 file moved to memory; see
`project_x87_fusion_mcm`), so the time A/B is the `fold` / `uopfold` arms of
`tools/uop-game-ab.js`.

**Bench box, 2026-09-28** (x86_64 V8, node 20, Ryzen 9 9950X, 4 vCPU, idle,
serial arms, HEAD 84e79bb4). `gameplay` is the `--slice-split` main-thread
guest slice, so guest-thread (T1) work shows only in user CPU.

| game | frames | uop vs off: gameplay | uop vs off: user CPU | null band (user / gameplay) |
|---|---|---|---|---|
| Heroes III | identical | -52.9% | -5.2% | 1.8% / 3.3% |
| Diablo shareware | identical | -43.2% | -4.1% | 0.2% / 0% |
| Warcraft III, software GL (wc3g)* | identical | -13.0% | -6.0% | 0.3% / 0% |
| StarCraft | nondeterministic (off~off2 differ too) | -5.9% (0.1 s resolution) | -2.3% | 0.9% / 0% |

\*wc3g needs the then-uncommitted Game.dll ordinal-import linking from the
working tree; on bare HEAD, Game.dll's DllMain stops at `KERNEL32.#00001`.

Heroes III x87 fold, same box, frames identical in every pair:
`uopfold` vs `uop` user CPU **-4.3%** (86.58/86.53 s vs 90.46/90.49 s, null
band 0.03%), gameplay slice 0.0%. `fold` vs `off` is -5.3% (null 0.9%). All
of the saving is guest-thread time, as the dispatch counts predicted.

Moorhuhn, same box. These ran on the working tree as of 2026-09-28 morning;
routes are `mh1`/`mh2`/`mhw`/`mh3` in `tools/uop-game-ab.js`, and every final
frame was looked at and shows a live round:

| game | frames | uop vs off: gameplay | uop vs off: user CPU | null band (user) |
|---|---|---|---|---|
| Moorhuhn | nondeterministic (off~off2 1.4%) | -14.3% | -30.0% | 1.2% |
| Moorhuhn 2 | identical | -4.5% (0.1 s resolution) | -14.0% | 0.5% |
| Moorhuhn Winter | nondeterministic (off~off2 17.6%) | -13.2% | -13.9% | 1.1% |
| Moorhuhn 3 | nondeterministic (off~off2 67%) | -25.3% | -32.4% | 0.2-2.5% |

On Moorhuhn 3 the x87 fold (`uopfold` vs `uop`) is inside its 3.5% null band,
so it has no measurable effect, even though an FPU MP3 filter is its hottest
gameplay block.

## 9. Entry cost: chaining measured, windows kept (2026-09-28)

**Chaining** would let a program exit that lands on another installed
program's head jump straight into that program. It was measured before
anything was built, with `uop-game-ab.js --arms=uop` on the gameplay routes
under `--branch-clock`:

| game | enters | exit lands on a live head | same program as the last entry |
|---|---|---|---|
| Heroes III | 7.81M | 2,188 (0.03%) | 83% |
| Diablo | 115.4M | 3,779 (0.003%) | 70% |
| StarCraft | 3.52M | 12,295 (0.36%) | 68% |

Programs exit into threaded code that is not another loop head, so chaining
would remove at most 0.36% of entries. It was not built.

**Where an entry's cost went.** Every entry poisoned all of its windows,
2.1 to 3.7 per entry on average. The first access through each window then
missed and paid `$uop_run` → `$uop_reguard` → `$uop_window_set` →
`$g2w_affine_span`, plus the code-page walk for a written window. These
first touches after poisoning, rather than streams walking off a page, were:

| game | first-touch re-guards | share of all re-guards | per entry |
|---|---|---|---|
| Heroes III | 20.5M | 90% | 2.6 |
| Diablo | 168.8M of 256.6M | 66% | 1.5 |
| StarCraft | 7.9M | 86% | 2.3 |

**Windows now outlive a run.** Header +28 holds the `$UOP_WIN_EPOCH` under
which the windows were last poisoned. The enter op poisons only when the
shared epoch has moved since then. The epoch is bumped atomically, after the
change, in four places:

- `$guest_page_publish_range` or `$guest_page_clear_range`, when a present
  PTE is replaced or removed;
- `$code_page_mark`, when a page first becomes code;
- `$code_note_decode`, when it widens the sparse generated-code span.

Each program now owns its window slots, placed after its code, instead of
all programs sharing one set. Interleaved programs therefore keep their
windows too.

**The SMC hole this closed.** It predates this change:

- The poison loop wrote `rw = 0` into every slot, and nothing ever set it
  back to 1.
- So a re-guard of a *store* window never asked `$code_write_is_code`.
- A program's store into a page holding decoded code therefore went straight
  to memory. It did not retire the blocks it overwrote, and it did not kill
  a program lowered from those bytes.

The fix:

- Slots carry `rw` from compile time. `$uc_encode_write` marks the windows of
  store ops, and poisoning leaves `rw` alone.
- A failed `$uop_window_set` now leaves the slot poisoned instead of at
  span 0. For a 4-byte access, span 0 reads as "hit everything", which
  mattered only while a slot could outlive its run.

**What the fix cost, and the retirement that pays for it.** With `rw`
honoured, StarCraft's head exits went from 283 to about 770K. Four programs
(`0x4b4417`, `0x4c789f`, `0x4b57a1`, `0x4b43f6`) store into pages that hold
decoded code on their first access. Each entry therefore exited at its own
head with zero blocks run: 720K entries that did no work at all. The
poor-retirement check only ran on non-head exits, so these programs were
never retired. It now also runs on a head exit that spent no block. Such an
exit made no progress, so the same `enters >= 256 && blocks < 2*enters`
rule applies to it unchanged. After the change, StarCraft has 2,891 head
exits and 35 programs retired as poor (15 before).

`test-uop-compiler.js` `window-keep` covers all three parts:

- A program proves a store window on a page.
- The page then gets decoded code. The program's next store there must exit,
  so that threaded code invalidates the block. A build without the
  `$code_page_mark` bump fails here with the stale immediate.
- Further stores into that page must get the program retired. It retires
  after 236 head exits, is not entered again, and the threaded store it
  leaves behind still lands.

**Measured** with `uop-game-ab.js --arms=off,off2,uop,refuop`, where `refuop`
is the base build. Load was 9-19, so timings are noisy.

| game | frames off~uop | re-guards base → new | windows kept | gameplay phase uop vs refuop | null band (off2/off) |
|---|---|---|---|---|---|
| Heroes III | IDENTICAL | 22.76M → 5.51M (-76%) | 7,807,899 of 7,808,452 | 15.2s vs 15.4s | 1.2% |
| Diablo | IDENTICAL | 256.6M → 147.3M (-43%) | 115,365,124 of 115,365,490 | 6.3s vs 6.4s | 0.0% |
| StarCraft | 0.94% (off~off2 1.41%) | 8.87M → 2.08M (-77%) | 3,609,198 of 3,689,426 | 1.7s vs 1.6s | 5.6% |

For Heroes III, enters, blocks and installs are identical between the two
builds. Diablo differs by a few installs, and the base build alone varies
by that much from run to run (179, then 177). StarCraft has 7.7% more
enters. Those are programs whose stores now correctly exit partway through
a trip on a code page.

The re-guard counters fall a great deal, but the time saved is inside the
noise: -1.3% on Heroes III gameplay against a 1.2% band, and -0.9% on
Diablo's whole-run user CPU. The per-entry saving is real but small next to
what an entry already costs. It needs the quiet box to price.

**What remains unguarded** is the cross-thread case §3 already documents:
another instance decoding or remapping *during* this instance's run. Between
runs the epoch catches that case too, because the epoch is shared.
## 10. Coverage: what declined scans actually stop on (2026-09-28)

`--uop-census` now also records the instructions that end each declined scan:
kind-9 records, keyed by an opcode signature. `tools/uop-census.js` prints them
as "unsupported instructions in declined scans, by form", weighted by the
threaded block entries at the declined head in the histogram window. Before
this change, the top non-FPU forms were:

| game | top unsupported forms (weight = block entries at head) |
|---|---|
| StarCraft | `mov eax,moffs` 14.5M, `sbb` 8.6M, `push imm8` 7.5M, `call` 6.1M, `setcc` 5.3M, `shr r,cl` 4.3M |
| Diablo | `mov eax,moffs` 67M, `mov al,moffs` 32M, `setcc` 16M, `mov moffs,eax` 12M |

New lowerings in `07e`, all without any call on the fast path:

- **`A0-A3` moffs.** A kind-5 move with a disp32-only memory operand.
- **`rol`/`ror r/m, imm`.** Kind 11, ops 3 and 4.
- **Shift by CL (kind 18).** The flag effect depends on the runtime count, and
  a zero count leaves the flags untouched. The lowering therefore leaves the
  record in the globals (state G): `BNZL` (64, free) skips the flag write on a
  zero count, and `SETSS` (65, free) stores the sign shift. Exits need nothing
  extra.
- **`setcc` (kind 19, cc at R+20).** `$uc_setv` forwards cmp/sub, logic/test
  and inc/dec/add recipes into SLTU/SLT/EQ forms. Every other case
  materializes the record and runs `GETCC` (66), a service op that calls
  `$eval_cc`, so the result is bit-exact with the threaded path.
- **32-bit `sbb` (kind 20).** Covers the ALU `18-1D` forms and group
  `80/81/83 /3`, and writes flag_a/flag_b exactly as the threaded
  `$set_flags_sub(a, b+CF, r)` does. `adc` and the 8/16-bit forms are still
  declined.

Results. hu = `head-unsupported`, nb = `no-backedge`. Each census is one run of
the game's route. The hot-window share is the share of threaded entries the
tier did not take, by verdict.

| game | installs before → after | declines before → after | hot-window verdicts after |
|---|---|---|---|
| StarCraft | 578 → 711 | nb 1111 → 899, hu 248 → 205 | nb 15.4% → 3.9%, hu 6.2% → 1.2%, poor 4.3% → 0.2% |
| Heroes III | 290 → 432 | nb 1370 → 1205, hu 418 → 364 | unchanged (its hot code is x87) |
| Diablo | 249 → 254 | nb 835 → 804, hu 1663 → 1535 | hu 26.1% → 22.1% |

Every targeted form is gone from all three censuses. What still stops a scan
is almost entirely stack and control transfer: `push r`, `call`, `push imm`,
`pop r`, `ret`, `ret imm`, `loop`, `jmp` (as a head). After those come `div`,
`rep movsd`/`rep cmpsb` and `lodsb`. Push, pop and call cover the most
weight, well ahead of everything else. That is the next coverage step:
straight-line stack traffic, and possibly inlining a callee that returns.
The FPU is a separate step.

**Speed (bench box, 2026-09-28).** Candidate = 38144a80 + this section's
lowerings; reference = 38144a80. `uop-game-ab.js --arms=uop,refuop,uop2,refuop2
--ref-wasm`, serial, idle box (load 0.0), mean of two repeats per arm.

| game | frames | user CPU, candidate vs main | gameplay slice | null band (user) |
|---|---|---|---|---|
| StarCraft | nondeterministic (repeats of one build differ 1.2-1.5%) | 19.66 vs 31.46 s, **-37.5%** | 1.2 vs 1.75 s | 0.1% / 0.8% |
| Diablo shareware | identical | 195.5 vs 198.2 s, **-1.35%** | 5.15 vs 5.3 s | 0.4% / 0.5% |
| Heroes III | identical | 80.2 vs 85.0 s, **-5.6%** | 5.65 vs 5.7 s | 1.3% / 0.4% |
| Warcraft III, software GL | identical | 114.1 vs 137.7 s, **-17.2%** | 1.8 vs 2.0 s | 0.1% / 0.1% |

Most of the win is guest-thread time, which the main-thread gameplay slice
does not see: StarCraft's thread 1 runs 340M blocks in the tier against 84M,
and Warcraft III's Miles audio thread 432M against 90M (the moffs forms were
what kept its mixer loop out). Installs rise on every game (StarCraft 344 ->
425, Warcraft III 743 -> 791); StarCraft's `head-unsupported` declines fall
from 841 to 206.

## 11. Remaining bottlenecks (2026-09-28)

§8 and §9 asked whether the tier pays. This section asks the next question:
with the tier and the x87 fold both on by default (89c6890c), where does
gameplay CPU go now, and what should be built next? Every number is from the
gameplay window of a `tools/uop-game-ab.js` route (batches `split..max-1`), not
the whole run.

### 11.1 Method, and a tooling bug that invalidated earlier histograms

- **Box.** The quiet bench box (4 vCPU, load 0-1 throughout), worktree
  `~/prof` at 60a24244, which has the same tree as main 38144a80. Runs were
  serial, one at a time.
- **CPU.** `--cpu-prof-window=SPLIT:END` with `--cpu-window` user CPU. It
  covers the main instance and every cooperative guest-thread instance.
  wasm-function indices were named with `tools/wasm-func-name.js --dump` and
  bucketed by subsystem. **`--slice-split`'s "guest slice" is not the right
  denominator for a threaded game.** On WC3g the main slice is 2.6s of a 26.4s
  window, and the rest is guest threads.
- **Coverage and loads.** `--uop --uop-census --handler-hist-thread=N
  --hist-json --hot-block-dump --batch-stats --decode-stats`. A local
  measurement-only `--input=B:uop-stats` action snapshots the `uop_stats`
  counters of every instance at SPLIT and END. The tier's share of block
  entries is (uop blocks) / (uop blocks + threaded block hits) over the same
  window. None of these patches are committed.
- **The bug: `--handler-hist` turns the tier off on the thread it profiles.**
  `$handler_hist_enabled` raises `$dbg_any`, which raises `$dbg_chain_guard`.
  `$th_uop_enter` (07d) and the `$branch_end_at` fast path both bail on
  `$dbg_chain_guard`. So every histogram window measured the tier-off state,
  including §8's per-thread histograms and any `uop-census.js --hist` coverage
  figure. The box runs here patch the `$th_uop_enter` guard to
  `(i32.and $dbg_chain_guard (i32.eqz $handler_hist_enabled))`. **This belongs
  in main.** Until it lands, a histogram taken with `--uop` silently describes
  a different program.
  **Fixed since:** `$th_uop_enter` now tests `$dbg_tier_guard`, which is
  `$dbg_chain_guard` without the histogram (13-exports.wat
  `$dbg_recompute`). The transfer fast paths still take the desk under
  `--handler-hist`, because `$hot_block_hist_record` runs there; that costs
  time, not coverage. `--break`/`--watch`/`--count`/`--trace-*` still hold
  the tier off. test-uop-compiler `hist-keeps-tier` checks both halves.
- **Uncovered: guest-thread verdicts.** `--uop-census` records from guest
  threads are not in the log. `uop-census.js --thread=N` finds no `[i32 TN]`
  records, so the verdicts for WC3's audio thread below are inferred from its
  disassembly, not observed.
  **Cause, since fixed:** cooperative threads' records were in the log all
  along, tagged `[i32 T<tid>]`; the `uop[thread 0x…]` summary names the
  thread HANDLE, and `--thread=` wants the tid. The summary now prints
  `tid=N`, and `uop-census.js --thread=0xHANDLE` maps through it. `--threads`
  workers now forward their log under `--uop-census` too (they have no exit
  dump, so only live events appear).

### 11.2 Where the time goes, per game

Share of window user CPU, by self time, grouped by subsystem:

| group | H3 | Diablo | SC | MH3 | WC3g |
|---|---|---|---|---|---|
| window user CPU | 12.6s | 45.8s | 14.7s | 6.9s | 26.4s |
| threaded dispatch/handlers | 30.9% | 34.7% | 49.9% | 16.5% | 43.4% |
| uop tier (`$uop_fast`…) | 19.3% | 6.1% | 20.4%¹ | 8.4% | 4.1% |
| x87 (fold + handlers) | 21.3% | ~0 | ~0 | 0.3% | 13.3% |
| wasm other (`$read_thread_word`, `$bx_hot_bump`, paint scans…) | 10% | 26% | 15.1% | — | 16.6% |
| memory translation (`$g2w`/`$gl32`/`$gs32`) | 8.4% | 8.1% | 7.3% | — | 12.4% |
| decode/cache (`$page_*`, `$code_page_test`, decode) | 5.2% | 13.9% | 6.1% | — | 8.3% |
| DirectDraw handler | — | — | — | **60.1%** | — |
| JS (harness canvas + `h.log`) | 4.7% | 7.1% | — | — | — |

¹ SC's uop group is dominated by `$uop_code_write` (14.5%). `$uop_fast`
itself is 5.0%.

Named hot spots (self time unless marked incl):

- **H3.**
  - `$uop_fast` 18.3%.
  - `$th_x87_island` 14.0% incl, pipeline4 3.4% incl, `$th_fpu_mem_ro` 3.7% incl.
  - `$branch_end_at` 7.1% incl.
  - `$read_thread_word` 4.3%, `$g2w` 4.0%.
  - `$decode_block` 3.4% incl, `$invalidate_code_write` 2.0% incl, `$bx_hot_bump` 1.3%.
- **Diablo.**
  - `$win32_dispatch` 27.3% incl, of which `$handle_PeekMessageA` 16.1% incl.
    The paint and non-client scans under `PeekMessageA_fetch` cost:
    `$paint_flag_mine` 6.4% + `$nc_flags_scan` 3.1% +
    `$paint_select_next_dirty` 2.2% + `$paint_drain_native_control_paints` 2.1%
    = **13.8% self**.
  - Block transfer: `$branch_end_at` 6.3% (19.9% incl), `$page_resolve` 3.4%,
    `$page_enter` 3.2%.
  - Stack handlers: `$th_push_r` 3.8%. `$gs32` is 8.0% incl, of which the SMC
    check `$invalidate_code_write` is 5.3% incl, mostly from push/call.
  - `$code_page_test` 3.1%, `$gl32` 2.9%, `$bx_hot_bump` 2.6%.
  - The run makes 424M API calls.
- **SC.**
  - **`$uop_code_write` 14.5%**, reached through `$invalidate_code_range` ←
    `$gs8` ← `$th_store8_ro`. `$invalidate_code_write` is 16.2% incl.
  - The cache counted 6.95M page invalidations in the window, and only 18,301
    of them dropped a block.
  - `$read_thread_word` 7.0%, `$branch_end_at` 6.7% (17.2% incl),
    `$uop_fast` 5.0%, `$bx_hot_bump` 3.0%.
- **MH3.** **`$handle_IDirectDrawSurface_BltFast` 60.1% self** (61.4% incl via
  `$win32_dispatch`). Its SRCCOLORKEY path is a scalar per-pixel loop. It
  branches on bytes-per-pixel inside the loop and recomputes `row*pitch` per
  pixel.
- **WC3g.**
  - `$th_x87_island` 10.1% incl.
  - `$g2w` 4.6%, `$gl32` 3.7%, `$guest_page_translate` 1.2%.
  - `$read_thread_word` 4.8%, `$branch_end_at` 10.5% incl, `$bx_hot_bump` 2.8%.
  - GL is 0.2%.
  - The time is on the Miles audio thread. See the next table.

Tier coverage and the threaded remainder (load-immune counts, window only):

| | tier share of block entries | threaded ops/block | threaded remainder by handler class |
|---|---|---|---|
| H3 main | **77.1%** (81M uop vs 24.1M) | 9.74 | alu/mov 40.9%, mem 39.7%, branch 6.9%, stack/call 5.3% |
| H3 T1 (audio) | 35.2% | — | mem 31.8%, alu 26%, **x87 24.7%** |
| Diablo main | 28.4% (732M threaded entries) | 2.86 | **stack/call/ret 43.4%** (push_r 14.1, pop_r 9.3, call_rel 5.9, call_ind 4.3, ret 4.0, push_i32 3.9, ret_imm 2.0), alu 17.9%, mem 16.9%, branch 16.8% |
| SC main | 36.3% (T0xe1001 adds 37.8M uop blocks) | — | alu 39.3%, mem 27.1%, branch 13.3%, stack 6.6% |
| MH3 main | 66.5% | — | mem 30.5%, stack/call 25.4%, alu 21.9% |
| WC3g main | 47.0% (79.5M vs 89.7M) | 7.46 | alu 40.2%, mem 25.7%, stack/call 16.2% |
| WC3g audio thread (h=0xe1006) | **~5%** (≈3.1M uop vs 60.4M per ⅓ window) | 7.11 | alu 46.3%, mem 31.1%, branch 13.8%, x87 4.1% |

The WC3g audio thread runs **~1.29G threaded dispatches** over the window,
about twice the main thread's 669M. Two blocks make up **54% of its block
entries**: Mss32.dll `0x2113c300`/`0x2113c334`, the Miles resampling mixer
(`mov eax,[moffs]; … imul; add [edi],eax; …; add edx,[moffs]; jnb head`). The
MP3 decoder in mp3dec.dll (`+0x38f6` and neighbours) is most of the rest.

Why the untaken entries were not taken (share of threaded entries, by the
block's verdict as a head):

| | no-backedge | head-unsupported | no-verdict (of which in a shared hot slot) | poor | live |
|---|---|---|---|---|---|
| H3 T0 | 41.5% | 14.2% | 15% | 15% | 10.9% |
| H3 T1 | 74% | — | — | — | — |
| Diablo | 37.6% | 36.0% | 22.1% (13.7%) | 0.1% | 3.9% |
| SC | 25.9% | 9.5% | 31.9% (18%) | 14.7% | — |
| MH3 | 44.4% | — | 39.8% (30.4%) | — | — |
| WC3g main | 31.4% | 10.6% | 12.9% (7.3%) | 0.8% | 0.7% |

Notes on the verdicts:

- **H3's biggest head-unsupported case** is one switch loop,
  `jmp [0x472a9c+ecx*4]` at exe+0x47227c. Its case blocks 0x472266, 0x472283,
  0x47229d and 0x472320 are each 6.17% of threaded entries, about 31% of
  T0's remainder.
- **SC's poor heads.** storm.dll+0x1502508b is poor (5.7%). exe+0x4b43ea and
  0x4b43f6 (4.1% each) are poor only because their stores land on a code page.
- **Diablo's remainder** is short storm.dll functions whose heads are
  `mov eax,[esp+4]`, `push eax` and `ret` (2.2% each). That is call-heavy
  straight-line code with no back edge for the tier to key on.
- **Hot-table churn.** The 512-slot table saw 51.9M (H3), 73.0M (Diablo),
  11.2M (SC), 25.7M (MH3) and 120.6M (WC3g) slot takeovers in the run.

Decode is not a lever any more. Gameplay decodes in the window were:

| game | decodes |
|---|---|
| H3 | 5,033 (93.9% of batches decode-free) |
| Diablo | 858 |
| SC | 1,851 |
| MH3 | 306 |
| WC3g | 34,572 (`$decode_block` 1.3%) |

Batches overwhelmingly stop on "budget spent".

Machine-code sizes (SpiderMonkey Ion, arm64, `tools/wasm-native.js`) that
bear on the ideas below:

| function | instructions | notes |
|---|---|---|
| `$uop_fast` | 1146 | |
| `$th_uop_enter` | 280 | 2 indirect tail calls |
| `$fpu_exec_reg` | 1415 | 10 indirect calls |
| `$fpu_exec_mem` | 594 | |
| `$x87_island_body` | 111 | a compare chain into the two above, per op |
| `$branch_end_at` | 226 | |
| `$bx_hot_bump` | 82 | |
| `$read_thread_word` | 12 | not inlined, 237 call sites |
| `$uop_code_write` | 111 | a linear scan over `$uop_nranges` |
| `$handle_IDirectDrawSurface_BltFast` | 487 | |

### 11.3 Ranked ideas

Saving = measured share × plausible speedup of that share, per game. Shares
are self time unless marked incl.

1. **BltFast colour-key blit: specialise and vectorise.**
   - What: hoist the bytes-per-pixel switch out of the pixel loop, keep row
     pointers, and do the key compare and select with v128 (`i8x16.eq` /
     `v128.bitselect` on 8bpp, `i16x8` on 16bpp).
   - Games: MH3, plus every DirectDraw sprite game that blits with a colour
     key (unmeasured).
   - Share: 60.1% of MH3.
   - Saving: **−45-50% MH3 CPU** (at 4-6x on the blit).
   - Cost/risk: low. One handler, and its output is checkable
     pixel-for-pixel against the scalar path.
   - Evidence: MH3 cpu-prof, `$handle_IDirectDrawSurface_BltFast` 60.1% self.
2. **Stop `$uop_code_write` scanning every uop range on every code-page
   store.**
   - What: gate it on a per-page "has uop range" bit, set at install and
     cleared at flush, or at least on a hull test over all ranges.
   - Games: SC, and any game that writes data on pages it also executes.
   - Share: 14.5% of SC.
   - Saving: **−13-14% SC**.
   - Cost/risk: low. The check must stay conservative, and
     test-uop-compiler's SMC cases cover it.
   - Evidence: SC cpu-prof, `$uop_code_write` ← `$invalidate_code_range` ←
     `$gs8` ← `$th_store8_ro`.
3. **Make PeekMessage's empty-queue path O(1).**
   - What: keep dirty/non-client counts, or a summary bit, so
     `$paint_flag_first`/`any`/`select_next_dirty` and `$nc_flags_scan` do
     not walk MAX_WINDOWS per poll when nothing is pending.
   - Games: Diablo, and every PeekMessage-polling game loop.
   - Share: 13.8% self in Diablo (16.1% incl under `$handle_PeekMessageA`).
   - Saving: **−12% Diablo**.
   - Cost/risk: low-medium. The counters must stay exact, and the paint-order
     tests guard it.
   - Evidence: Diablo cpu-prof.
4. **uop compiler: accept `mov eax,[moffs32]` / `mov [moffs32],eax` (A1/A3).**
   - What: 07e decodes the 88-8B forms but not the moffs encodings, so any
     loop whose body uses them is declined.
   - Games: WC3g. Miles is also used by H3 and others, but not verified
     there.
   - Share: WC3's Miles mixer head `0x2113c300` has one in its second
     instruction and another in its tail. Its two blocks are 54% of the audio
     thread's block entries. The audio thread is ~⅔ of WC3g's threaded
     dispatches, and threaded is 43% of WC3g CPU, so the loop is **≈15% of
     WC3g CPU**.
   - Saving: **−7-10% WC3g** at the tier's 2-3x.
   - Cost/risk: trivial. It is a disp32 memory operand with no base.
   - Evidence: WC3g guest-thread hist (`e07300`/`e07334` = 27.1% each) plus
     disassembly. The verdict itself was not observed (§11.1).
5. **Cheaper x87 island body.**
   - What: `$x87_island_body` dispatches each op through a compare chain into
     `$fpu_exec_mem` (594) or `$fpu_exec_reg` (1415 instructions, 10
     indirect calls). Pre-decode each island op to a direct small handler
     index at fold time, and keep ST(0)/ST(1) in locals across the island.
     Alternatively, give the uop tier an f64 register class for pure x87
     islands inside loops.
   - Games: H3, WC3g, and H3's MP3 thread.
   - Share: H3 `$th_x87_island` 14.0% incl; WC3g 10.1% incl.
   - Saving: **−6-7% H3, −4-5% WC3g** at 2x.
   - Cost/risk: medium. The fold's results must stay bit-exact, which
     test-x86-ops' x87 cases check.
   - Evidence: H3 and WC3g cpu-prof, plus Ion sizes.
   - **Done (2026-09-28, `$x87_island_fast` in 07b):** ST(0), TOP and the two
     tag bytes in locals, one `br_table` per op, write-back once; unmodelled
     forms publish and call `$fpu_exec_*`. No fold-time rewrite, so the
     records and the 07c walkers are unchanged. `--no-x87-island-predecode`
     is the A/B partner; `test/test-x87-island-predecode.js` fuzzes it
     bit-for-bit against the old walk and the unfused handlers. Box2, same
     build, interleaved, frames identical in every pair: **H3 −5.8% user**
     (68.0/68.7s vs 72.9/72.2s; main 73.1/72.6s; null band <1%), **WC3g
     −5.9%** (101.1/101.0s vs 107.9/107.0s; band 0.8%). Island incl time:
     H3 14.0% → 8.5%, WC3g 11.5% → 6.5% (`cpuprof-top.js --incl=x87_island`).
     Ion: 2248 instructions, one 17-way table, 69 direct calls (29 of them
     `$fpu_set_exc` on cold paths) against the old per-op call into
     `$fpu_exec_reg` (1415 insns, 10 indirect calls) / `$fpu_exec_mem`.
6. **Inline `$read_thread_word`.**
   - What: make it a `defmacro`, as dispatch-next is. It is 12 instructions,
     called from 237 sites, and V8 does not inline it.
   - Games: all.
   - Share: H3 4.3%, Diablo 3.5%, SC 7.0%, WC3g 4.8%.
   - Saving: **−2-3.5%** everywhere, taking call overhead as about half of it.
   - Cost/risk: trivial. The body grows, measured at the §8 dispatch-macro
     scale.
   - Evidence: all five cpu-profs.
7. **push/pop/call/ret in the tier, with shallow callee inlining.**
   - What: the lowering §7-§8 deferred. The tier still keys on back edges,
     so on its own this converts loops that call leaves, not Diablo's loopless
     call chains. The Diablo win needs call-inlined traces (a trace head at
     a hot call target).
   - Games: Diablo; also MH3 (stack/call 25% of remainder) and WC3g main
     (16%).
   - Share: Diablo stack/call/ret is 43.4% of threaded dispatches, the
     threaded group is 34.7% of CPU, and 72% of Diablo's entries are untaken.
   - Saving: **−10-20% Diablo** if half the call chains convert; −3-5% MH3
     and WC3g.
   - Cost/risk: high. It needs ESP-relative guest stores under the SMC
     guard, and exact exceptions at every push.
   - Evidence: Diablo census (no-backedge 37.6% + head-unsupported 36.0%,
     storm.dll leaf functions).
8. **Sub-page code-write granularity.**
   - What: split `$code_page_test` into 64-256 B code bits, or a
     per-page "code range" hull, so a data store beside code is not an
     invalidation.
   - Games: SC, Diablo.
   - Share: SC's 6.95M invalidations dropped a block 0.26% of the time, and
     two heads (8.1% of untaken entries) are "poor" only because of
     same-page stores. Diablo's `$invalidate_code_write` is 5.3% incl from
     stack pushes, and `$code_page_test` is 3.1%.
   - Saving: **−2-4% SC** (beyond idea 2, plus un-poored heads); **−3-4%
     Diablo**.
   - Cost/risk: medium. Correctness is central (a missed SMC is silent), and
     `--trace-code-writes` is the check.
   - Evidence: SC and Diablo cpu-prof, SC cache counters, SC census.
   - **Status 2026-09-28 (built, page-granular, not sub-page):** SC's
     storm was not same-page stores at all. The old filter OR'd the page
     bitmap with a *min..max span* over sparse generated code
     (0x7c6d0000..0x7ef81000 on SC), so every store to the data pages
     inside that span (0x7e07x000, writer exe+0x4b43f6) walked. The
     bitmap is now indexed by `(ga>>12 ^ ga>>28) & 0xFFFF` (identity
     below 0x10000000, conservative aliasing above), the span is no
     longer a filter, and `$gs8/16/32/64` test the bit inline and call
     `$code_write_hit` only on a flagged page (so stack stores make no
     call). `--code-write-legacy` restores the span filter for A/B.
     box3, uop arms vs ae31f419, two reps each, user CPU:
     SC −7.0% (null 1.4%; frames differ 1.36% vs the app's own 1.46%),
     walks 7.41M→22-32K with blocks dropped unchanged (~18.2K), misses
     7,546,085→17,822, uop kills 35→15; Diablo −4.8% (null 0.3%,
     frames IDENTICAL), walks 536K→496K; H3 −3.1% (null 0.8%, IDENTICAL),
     walks unchanged, so its win is the inline test alone. Same build
     with `--code-write-legacy` on SC: +8.8% and 7.8M walks again.
     Remaining: Diablo's 473K misses are real same-page stores into code
     page 0x00e60000 — the sub-page case, not built.
9. **Multiway branch in the tier (`jmp [tbl+r*4]`).**
   - What: lower an in-image jump table as a guarded br_table over its
     in-loop targets, and exit on any other target.
   - Games: H3 (other switch loops unmeasured).
   - Share: about 31% of H3 T0's untaken entries, with H3 main already at
     77% coverage, is ≈6% of H3 CPU.
   - Saving: **−3% H3**.
   - Cost/risk: medium. Table bounds are read from guest memory, so there
     is SMC and table-write exposure.
   - Evidence: H3 census, switch loop at exe+0x47227c.
10. **A bigger, or 2-way, hot table.**
    - What: grow the 512-slot table so hot heads stop evicting each other.
    - Games: SC, MH3, Diablo.
    - Share: no-verdict entries in a shared slot are 18% (SC), 30.4% (MH3)
      and 13.7% (Diablo) of untaken entries.
    - Saving: **−1-3%**. Many of those blocks are bodies, not heads, so this
      is an upper bound.
    - Cost/risk: trivial (a region size). Try it first, because it is
      cheapest to price.
    - Evidence: census hot-table lines, with takeovers in the tens of
      millions.
11. **Skip `$bx_hot_bump` for blocks that already have a verdict or an
    installed program.**
    - Games: all five.
    - Share: 1.3-3.0% self.
    - Saving: −1-2%.
    - Cost/risk: trivial.
12. **Headless only: the per-API `log` + `log_api_exit` host calls.**
    - What: two host calls per Win32 call even under `--quiet-api` (88M of
      each in one H3 run). The browser no-ops them, so this is benchmark
      hygiene rather than product speed. `--quiet-api-fast` exists and should
      become what `--quiet-api` does.
    - Share: Diablo `h.log` is 2.3%.

Not recommended:

- **Exit chaining of uop windows.** It takes <0.4% of entries (§9), and
  block chaining priced +1.4% *slower* on the box
  (docs/block-chaining-design.md §11.1). Block transfer
  (`$branch_end_at` + `$page_resolve` + `$page_enter`) is 13% of Diablo self
  time, but that time is paid on call/ret transfers, which idea 7 removes
  and chaining would not.
- **Decode or cache work.** Decode rates are low on every game (the table
  above).
- **String ops, adc, setcc in the tier.** None shows as a measurable share
  of any threaded remainder in these windows.

**Order of work:**

1. Build ideas 1, 2, 3, 4 and 6. Each is a day or less, with a large,
   single-game-proven share.
2. Fix the handler-hist guard (§11.1).
3. Then idea 5.
4. Idea 7 is the large project, and the only one that moves Diablo's
   remaining two thirds.

## 12. Aggressive stack tier: `--aggressive-stack` (opt-in, 2026-09-28)

The exact tier lowers `push`/`pop`/`call`/`ret` to real stores and loads
(`$uc_insn` kinds 21-24). The aggressive tier drops the memory traffic of a
push when its value never needs to be in memory. It is **off by default**.
You turn it on with `--aggressive-stack` (run.js, via
`test/runner-experiments.js`), `aggressiveStack: true` on an app in
`lib/apps.js`, `?aggressive-stack` in the page, or the `aggr` arm of
`tools/uop-game-ab.js`. Worker and cooperative thread instances inherit it
(`set_aggressive_stack` in `lib/worker-imports.js`). The setter flushes
every program, because the choice is made at compile time.

**Mechanism.** `$uc_sp_analyze` runs once per compile, just before
emission. It calls `$uc_sp_block`, which walks each block twice.

- **Pass 1** tracks ESP as an offset from the block's entry. It keeps an
  open list of pushes and matches each pop against the top entry (LIFO,
  with the same slot).
- **Pass 2** marks the pairs that are still elidable. It also marks the
  accesses that are forwarded.

An elided push becomes `MOV temp(20, push address), value`, and its pop
becomes `MOV reg, temp`. ESP still moves by 4 each time, so registers and
flags are exact.

The rules for what happens between an elided push and its pop:

| Access | Result |
|---|---|
| `[esp+d]`, or `[ebp+d]` where EBP comes from a tracked `mov ebp, esp` in the same block, not overlapping the slot | the pair stays elided |
| same address kinds, an exact 32-bit read (`mov`/`alu`/`test`/`cmp`/`imul`/`sbb` source, or a `cmp`/`test` destination) | forwarded: reads the temp |
| same address kinds, a pure 32-bit write (`mov` destination) | forwarded: writes the temp |
| partial overlap, narrower access, or read-modify-write (`add [esp], r`) | that push materializes (it is a real store) |
| any other address (register base other than ESP, EBP unknown, absolute address, index register) | every open push materializes |
| ESP written other than by `add`/`sub esp, imm` | every open push materializes, and tracking restarts |
| `call`/`ret` | every open push materializes, so return addresses are never elided |
| `add esp, imm` released a slot | that push stays materialized (its pop never comes) |

- **Rule 2 (unknown addresses).** The runtime guard, a range check of the
  address against the open slots, is **not built**. An unknown address
  always materializes. The report counts how often it did, so the guard's
  value can be read off: `unknown-addr` below.
- **Escapes.** An escaping `lea r, [esp+d]` needs no rule of its own. The
  only way to reach the slot through `r` is to dereference `r`, and that is
  an unknown address.
- **Exits.** A stub that leaves the program between an elided push and its
  pop first spills the temps to their slots, using the new `SPILL s base
  disp` op (op 67, a service op calling `$gs32`). `$uc_flush_stubs` calls
  `$uc_spill_at` for every exit or deopt stub (kind 0 or 1). The page-seam
  CHK stub is the one that matters in practice.
  `test/test-uop-compiler.js` `sp-seam-spill` has a pair straddling a
  page; with the spill disabled that case fails with wrong `edx`/`ebx`.

**Observable differences from the exact tier.** This is why it is opt-in.

1. **Memory below ESP after a pop.** On real hardware the popped value is
   still at `[esp-4]`. With the pair elided, that slot holds whatever was
   there before. Code that reads below ESP after a pop sees a different
   value. That is legal but rare, and the tracker does not model it,
   because a closed pair leaves the open list.
2. **Other observers during the pair.** While a pair is open, its slot is
   not in guest memory. Nothing inside the block can see this: every
   access is either proven disjoint, forwarded or materialized. What can
   see it:
   - another guest thread reading this thread's stack;
   - a host-side `--watch` or `dump-mem` on the stack;
   - a `--threads` worker sampling it.
3. **Stack faults.** An elided push does not touch its page. A push into
   a guard page, which on Windows grows the stack, does not happen, so
   the fault or the growth happens at the next real access instead.
   Guest stacks here are preallocated, so no app is known to depend on
   this.
4. **Where a spill writes.** The spill happens at the stub, at the exit
   EIP, not at the push's EIP. A memory fault it raises would name the
   wrong instruction. The stack is always mapped, so this is not expected.
5. **What does not change.** Registers, flags, EIP, batch stops (under
   both clocks, checked per batch), and every memory byte the block itself
   can observe. Return addresses are never elided.

**Tests** (`test/test-uop-compiler.js`, the `sp-*` cases). Each case runs
threaded against hot and pre-installed tier runs with the aggressive tier
on, and pins the compile counters.

| Case | Covers | Pinned counters |
|---|---|---|
| `sp-fwd-load` | rule 1, exact read | 2 elided, 2 forwarded reads |
| `sp-nonoverlap` | rule 1 / 3, disjoint locals | 1 elided, rescued past another slot |
| `sp-fwd-store` | rule 3, exact write, then read | 1 forwarded write, 1 forwarded read |
| `sp-partial-rmw` | movzx of a byte of the slot; `add [esp], ecx` | 2 materialized, partial |
| `sp-unknown-escape` | `add ebx,[esi]`; `mov [edi],ebx`; `lea edx,[esp]` + `mov [edx],ecx` | 3 materialized, unknown address |
| `sp-release-espw` | `add esp, 4` releases a slot; `mov esp, edx` | 1 elided, 1 unmatched pop |
| `sp-ebp-frame` | `push ebp; mov ebp, esp; push edi; mov [ebp-4], eax; mov eax, [esp]` in a called function | 2 elided, 1 forwarded write, 1 forwarded read |
| `sp-seam-spill` | a pair across a page seam | 4 spills under the block clock |

All of the exact tier's `push-pop`, `call-*` and `ret-*` cases are also
re-run with the aggressive tier on (`+A`).

**Counters.** `$uop_cstat 6..25` hold the totals over kept programs. The
run.js report prints them as the `uop stack:` line.

| Counter | Meaning |
|---|---|
| `pushes` | pushes seen |
| `matched` | push/pop pairs matched |
| `elided` | pairs elided |
| `plain` | elided pairs with no memory access between; the conservative "any stack access blocks" rule would have elided these |
| `rescued` | elided pairs with some access between (= elided - plain); broken down as `other-slot`, `fwd-read`, `fwd-write` |
| `unknown-addr` … `list-full` | matched pairs that were materialized, by reason |

## 13. Trace heads: `--uop-trace-heads` (opt-in, 2026-09-28)

**What it is.** This is §11.3 idea A. A hot head with no back edge used to
decline as `no-backedge`. With `--uop-trace-heads` (or `?uop-trace-heads`,
or `set_uop_trace_heads(1)`), `$uc_form_loop` instead calls
`$uc_form_trace` (07e). That function works in three steps.

1. **BFS.** It walks the supported successors from the head, up to
   `$uc_trace_max` (160) instructions.
2. **Trim.** It drops every non-branch member whose successor is outside
   the trace, repeating until nothing changes. A trace therefore leaves
   only through a branch, exactly like a loop.
3. **Minimum size.** It keeps the trace only if at least `$uc_trace_min` (8)
   instructions remain.

The trim step is what keeps a trace off `$logical_frame_addr`.

- A fall-through into the marker block ends a threaded block, because
  `$fuse_stop` cuts it there.
- A trace that ran through that seam put the block clock out of step (the
  `trace-logical` case). The same case also showed that the marker is
  always reached threaded.

The remaining pieces:

- `$uc_is_trace` is recorded in the census event, and `tools/uop-census.js`
  prints `(traces: N)`.
- `uop_cstat 26` counts the traces formed.
- `set_uop_trace_limits(min,max)` tunes both limits.

**Enter path.** `$th_uop_enter` also got cheaper.

- The window epoch is read with a plain load instead of an atomic. Only the
  owning thread bumps it.
- The poor check now runs on side exits only once a program has 256 enters
  with fewer than 2 blocks per enter.

SpiderMonkey Ion, before and after:

| | bytes | instructions | `dmb` | `bl` |
|---|---|---|---|---|
| before | 1120 | 280 | 1 | 3 |
| after | 1144 | 286 | 0 | 2 |

`$uop_run`, `$uop_fast` and `$uop_poor_check` did not change.

**Tests.** `test/test-uop-compiler.js` adds five cases:

- `trace-callee`, `trace-main` and `trace-callchain`: call/ret regions with
  a diamond and a `bsr`.
- `trace-logical`: a marker inside the traced path. It checks that every
  iteration counts one logical frame.
- `loop-logical`: a control loop whose exit falls into the marker.

### A/B

Box8, `tools/uop-game-ab.js`, `--jobs=2`, user CPU, interleaved.
Each figure is the mean of two runs.

**Base 40c1c484** (before G/H/code-write/x87-predecode):

| game | off / off2 | uop / uop2 | trace / trace2 | trace vs uop | K=16 trace | frames |
|---|---|---|---|---|---|---|
| sc | 28.10 / 27.97 | 16.75 / 16.98 | 16.36 / 16.59 | **−2.3%** (uop band 1.4%) | 17.83 (+8%) | not assessable: off~off2 differ 1.14% |
| diablo | 129.72 / 129.65 | 119.45 / 118.76 | 112.99 / 113.07 | **−5.1%** (band 0.6%) | 114.95 | identical |
| h3 | 83.16 / 82.34 | 73.36 / 73.06 | 63.53 / 63.80 | **−13.0%** (band 0.4%) | 64.49 | identical |
| wc3g | 148.01 / 148.57 | 108.41 / 109.06 | 101.96 / 100.80 | **−6.8%** (band 1.1%) | 113.54 (+12%) | identical |

**Gameplay phase** (uop → trace):

| game | uop | trace |
|---|---|---|
| sc | 0.9 s | 0.9 s |
| diablo | 4.6 s | 4.3 s |
| h3 | 5.05 s | 3.95 s |
| wc3g | 1.65 s | 1.5 s |

`refuop` (the base wasm) matched `uop` to within 1% everywhere, so the
cheaper enter op on its own is neutral.

**Rebased on eca2b53a** (after G no-bump and H quiet-api):

| game | off / off2 | uop / uop2 | trace / trace2 | trace vs uop | gameplay uop → trace | frames |
|---|---|---|---|---|---|---|
| h3 | 73.80 / 73.16 | 61.93 / 61.58 | 55.75 / 55.00 | **−10.3%** (band 1.4%) | 4.7 → 4.55 s | identical |
| diablo | 117.47 / 117.40 | 102.52 / 101.24 | 98.51 / 98.24 | **−3.4%** (band 1.3%) | 4.1 → 3.9 s | identical |

Most of the whole-run win now lands in boot and loading. After G, H3's
gameplay gain dropped from −22% to −3%.

### Counters

**Declines, uop → trace (base run):**

| game | no-backedge | head-unsupported |
|---|---|---|
| diablo | 892 → 480 | – |
| h3 | 1210 → 595 | – |
| wc3g | 8375 → 1978 | 685 → 1398 |

In WC3g, trace heads now reach more heads that open on a call or ret.

**Installs, kills and flushes, uop → trace:**

| game | installs | kills | flushes |
|---|---|---|---|
| sc | 406 → 867 | 36 → 143 | 1 → 3 |
| diablo | 184 → 3371 | 10 → 2491 | 0 → 13 |
| h3 | 236 → 661 | 29 → 60 | 0 → 2 |
| wc3g | 1126 → 3857 | 67 → 255 | 3 → 14 |

Diablo's kills are mostly arena flushes. Its traces are many and short.

**Game-thread instances**, uop → trace:

| game | installs | enters | blocks |
|---|---|---|---|
| sc | 177 → 1205 | 2.44M → 19.5M | 342M → 410M |
| h3 main | 26 → 927 | 9.8M → 33M | 131M → 190M |

**K sweep.** `--block-exec-walk-k=16` (the `tracek16` arm) is worse than
the default everywhere.

- WC3g: 152,400 installs and 590 flushes. Its gameplay phase is back to the
  off arm's 2.3 s.
- SC: 70 flushes.

A lower threshold compiles cold traces, which thrash the arena. K=4 and K=8
would only be worse, and K=64 was not run.

### Verdict

Trace heads win on every game where frames reproduce, and frames are
identical there. SC is the one exception: its −2.3% sits just above its
1.4% band, and its frames do not reproduce even off vs off2.

The feature stays **opt-in** for now, for three reasons:

- The post-G gameplay gain is small.
- Diablo's arena churn (13 flushes) is a cost the next arena-size change
  could turn around.
- Flipping the default is a one-line change (`$uc_trace` initial value) for
  whoever merges.

The recommended next step is to flip the default once one browser
spot-check agrees.

### Default-on decision (post-g2w-fast, 2026-09-28)

This round re-ran the A/B on main 754d307e, which includes the `$g2w`
fast-path inline. It weighted each run toward gameplay, and it added a
correctness sweep and a browser check.

**Method.**

- Tool: `tools/uop-game-ab.js`. Arms `uop` (tier on, trace heads off) and
  `trace` (`--uop-trace-heads`), 3 reps each, interleaved. Each game ran on
  one quiet bench box, one job at a time.
- The **band** is an arm's own (max−min)/mean over its 3 reps; that is the
  same-build null band.
- `--extend=GAME:N` (new) runs N more batches past the route's end and adds
  a `--slice-split` at that end. The route's own `--slice-split` stays, so
  the phases are:
  - phase 0: boot through the route's split;
  - phase 1: the rest of the route;
  - phase 2: the extension (SC, H3 and Diablo have a separate extension
    phase).

  "Gameplay" is the guest-slice seconds of every phase after phase 0.
  Guest seconds are printed to 0.1 s, so a 1.3 s phase cannot resolve
  anything under 8%.
- **user** is the whole run's user CPU.
- **Frames** compare every arm's final PNG against the `uop` arm's.

| game (box, extension) | user uop (band) | user trace (band) | Δ user | gameplay uop (band) | gameplay trace (band) | Δ gameplay | frames |
|---|---|---|---|---|---|---|---|
| sc (box9, +20000) | 50.46 (0.9%) | 50.59 (2.7%) | +0.3% | 5.57 (1.8%) | 5.77 (3.5%) | **+3.6%** | nondeterministic (uop~uop2 1.8%) |
| h3 (box9, +6000) | 109.91 (2.2%) | 101.49 (1.0%) | **−7.7%** | 29.77 (3.4%) | 28.73 (1.4%) | −3.5% | IDENTICAL |
| diablo (box8, +8000) | 274.52 (1.8%) | 268.58 (7.3%) | −2.2% | 34.93 (2.3%) | 32.90 (9.4%) | −5.8% | IDENTICAL |
| diablo (box9, +8000, 2nd set) | 271.28 (1.7%) | 257.95 (1.5%) | **−4.9%** | 34.57 (3.8%) | 31.90 (6.0%) | −7.7% | IDENTICAL |
| wc3g (box8, +40000) | 170.04 (0.4%) | 161.91 (2.8%) | **−4.8%** | 4.50 (0.0%) | 4.37 (4.6%) | −3.0% | IDENTICAL |
| wc3 menu (box9) | | | −3.2% (bands 0.8/0.5%) | 1.97 | 1.90 | −3.6% | IDENTICAL |
| mh3 (box9) | | | −4.6% (bands 0.6/1.2%) | 2.63 | 2.20 | −16.5% | nondeterministic (uop~uop2 ~68%) |
| mh1 (box1) | 10.71 (0.6%) | 10.17 (0.4%) | **−5.1%** | 1.30 (0.0%) | 1.20 (0.0%) | −7.7% | nondeterministic (uop~uop2 0.9%) |
| mh2 (box1) | 30.68 (0.7%) | 30.79 (6.9%) | +0.4% | 3.53 (2.8%) | 3.60 (8.3%) | +1.9% | IDENTICAL |
| mhw (box1) | 9.87 (0.4%) | 9.38 (1.2%) | **−5.0%** | 1.37 (7.3%) | 1.10 (0.0%) | −19.5% | nondeterministic (uop~uop2 18%) |
| h2 (box1) | 2.15 (0.9%) | 2.02 (2.0%) | **−5.7%** | 0.70 | 0.60 | (too short) | IDENTICAL |
| diablo_demo (box1) | 17.34 (7.4%) | 16.34 (1.3%) | −5.7% | 0.77 (boot) | 0.50 (boot) | (no gameplay phase) | IDENTICAL |
| d2 (box1) | 30.56 (4.6%) | 30.59 (0.9%) | +0.1% | — | — | — | 06-rogue-encampment differs in every arm, uop~uop2 included |

The bold Δ user values are outside both arms' bands. Diablo has two sets
on two boxes. The box8 set has a wide trace band because trace3 was an
outlier at 279.67 s; the box9 set is tight. Its numbers are never compared
across boxes.

**What the table says.**

- Trace heads cost whole-run CPU on no game. Ten of thirteen rows are
  faster, and eight of those by more than both bands. The three that are
  not faster are
  sc (+0.3%), mh2 (+0.4%) and d2 (+0.1%), all inside their bands.
- **SC gameplay is the one out-of-band loss** (+3.6%): uop 5.5–5.6 s,
  trace 5.7–5.9 s. SC frames are nondeterministic headless, even uop vs
  uop2, so it has no frame check. Its census shows 70 code-write kills in
  the trace arm (`0x7c6000de` ×36, `0x7ef60858`/`898` ×13), 3 flushes and
  389 traces.

**Churn (Diablo).** Only the trace arm churns.

| arm | compiles | kills | flushes |
|---|---|---|---|
| trace | 3353 | 2415 | 13 |
| uop | 212 | 14 | 0 |

The `--uop-census` kind-3 records (code-write kills) show why:

- 2364 of the kills fall on 19 heads at `0xc374ec..0xc3764c` (`0xc374ec`
  ×957, `0xc375fc` ×536, `0xc3763c` ×211) and `0x7ec687e8` ×297.
- Every one of those writes lands on the same byte, `0xc376ed`. That is a
  blitter which patches an operand in its own code before each call.
- Each killed trace ran about 60 times before the next write killed it, so
  71.5% of all compiles are recompiles of a head that was just killed.
- This is **boot/menu only**. The unextended run already has 2491 kills,
  and the gameplay extension has 2 decodes in total, so the churn stops
  before gameplay.
- The loop-only tier never compiles those heads at all (no back edge), and
  so it never churns.

**Knob tried: `--uop-cw-dead=N` (not committed).**

- What it does: when a code write kills a program that had run fewer than
  N times, the head also gets a dead mark in the verdict map, so it is not
  compiled again.
- Result on box9 at N=256, 3 reps interleaved with the arms above:
  - It set 14 marks and cut Diablo's churn to 574 compiles, 73 kills and
    1 flush.
  - CPU did not move: user 257.66 s (band 1.0%) vs trace 257.95 s (−0.1%);
    gameplay 31.33 s vs 31.90 s (−1.8%, inside trace's 6.0% band).
  - Frames were identical.
- So the churn is cheap. The recompiles cost less than the noise, and the
  trace arm still wins over uop. The knob was not committed.

**Correctness sweep.**

- Setup: `tools/block-exec-sweep.js --flag=uop-trace-heads
  --stats-flag=branch-clock --budgets=1000,2000 --batch-size=50000
  --control` over 59 apps, on box1.
  - The apps: aoe1, atomic_bomberman_june_demo, blobby_volley, bricks,
    caesar3_demo, calc, captain_claw_demo, cave_story, civ2_mge, cruel,
    darkstone_demo, dx_boids, dx_ddex3, dx_donut, dx_globe, dx_stretch,
    dxball, elasto_mania, fallout_demo, far_manager_170, fourstones,
    freecell, funtris, golf, gta2_demo, heroes2_demo, icewind_dale_demo,
    icy_tower, jardinains, jazz2_demo, little_fighter_2, mirc59, moorhuhn,
    moorhuhn_2, mspaint, nethack_win32, notepad, peaks, pegged,
    pocket_tanks, rct, reversi, scr_architec, scr_geometry, scr_scifi,
    simgolf_demo, ski32, snake, sol, sol16, taipei, tetravex, tictac,
    wep16_chess, winamp, winamp_mod, winmine, winrar_310, worms2_demo.
  - The tier is on in both arms. The only difference between them is
    trace heads.
- Result: **57 IDENTICAL, 1 DIFFERENT, 1 NOPIC, 0 CRASH, 0 NONDET.**
  Many rows formed hundreds of traces: darkstone 483, jardinains 454,
  fallout 316, captain_claw 315.
- **The sweep needs `--branch-clock`.** An earlier pass without it (budgets
  400/800) reported dx_boids, dx_globe, fallout, heroes2 and scr_geometry
  as DIFFERENT. All five were clock artifacts: a tier config changes block
  counts, and the block count is the clock.
- **captain_claw_demo (DIFFERENT)** is not caused by trace heads.
  - Its off-vs-off control is identical, and trace vs trace2 is identical.
  - With the uop tier off (`--no-uop`), the frame also differs from the
    tier-on frame: 1305 px at 100 batches and 4973 px at 1000.
  - The API call count at batch 100 differs between the three
    configurations: 128173 no-uop, 128061 uop, 126866 trace.
  - So the app takes a different path under any change to how its blocks
    are grouped. The difference was there before trace heads, and each
    configuration is deterministic on its own.
  - Repro: `node test/run.js --app=captain_claw_demo --batch-size=50000
    --max-batches=1000 --branch-clock --wall-clock-ms=1789000000000
    --quiet-api --no-close --png=a.png [--no-uop | --uop-trace-heads]`.
- civ2_mge's NOPIC happens in both arms: it has no picture on this box.

**Browser.** On box3, with headless Chrome 152,
`WA_QUERY='?uop-trace-heads' node test/test-diablo-shareware-browser-web.js`
reached all six stages: intro, title, menu, character select, loading and
gameplay. The HUD orbs were present (`red:1641, blue:228`), and the test
printed PASS. The test's new `WA_QUERY` variable appends a query string to
the page URL.

**Verdict: flip the default on.**

- Trace heads lower whole-run CPU on ten of thirteen rows, and on no route
  do they raise it outside the band.
- Every frame that reproduces is identical.
- The 59-app sweep found no trace-specific difference.
- Diablo's churn is real but is limited to boot, and the gameplay phase
  still gains.
- The one cost is SC's gameplay phase, +3.6% just outside its band. That is
  a lead for the next round (its 70 code-write kills and 3 flushes), not a
  reason to hold back gains of 3–8% elsewhere.

The off switches are `--no-uop-trace-heads` and `?no-uop-trace-heads`.
`uop-game-ab.js`'s new `notrace` arm uses the CLI switch.

## 14. Windows and VirtualAlloc contiguity: measured, then widened (2026-09-28)

The question was whether guaranteeing each VirtualAlloc reservation's backing
as one contiguous wasm run (or compacting the pool now and then) would speed
the tier up. `--uop-win-census` (test/runner-win-census.js) counts every
window proof by memory class and failure reason, classifies each re-guard
against its slot's previous window, counts sparse `$g2w_affine_span`
fallbacks, and reads VIRTUAL_MAP_TABLE / VIRTUAL_RESERVE_TABLE at exit. One
run per game on the bench box, `tools/uop-game-ab.js` routes, main instance.

**What it found.** The GUARD op never fires in these games; every window is a
one-page `$uop_reguard`, so non-adjacent backing causes *zero* window
failures or exits. Bulk-path non-adjacent fallbacks: StarCraft 105 of 2.24M,
Warcraft III 5,006 of 5.17M, none elsewhere.

| game | re-guards | per enter | direct / DIB / sparse | in previous window's affine run | only if backing were contiguous |
|---|---|---|---|---|---|
| StarCraft | 3.36M | 1.8 | 55% / 0.03% / 44.5% | direct 87%, sparse 54.7% | 221K (6.6% of all) |
| Heroes III | 13.5M | 2.4 | 56% / 22.5% / 21% | DIB 100%, direct 70%, sparse 16.7% | 0.3% of sparse |
| Moorhuhn 3 | 23.8M | 4.9 | 98.9% / - / 1% | direct 99% | - |
| Diablo | 147M | 1.46 | 5% / - / 95% | sparse 99.98% | 0.007% |
| Warcraft III | 32.4M | 2.0 | 35% / - / 63% | direct 94.6%, sparse 24% | 2.45M (7.6% of all) |

The allocator is not fragmented: every commit is one contiguous extent
(best-fit hole, else bump, else gap scan, then the extension window, then
64KB-granule splits); non-adjacency inside a reservation comes only from
separate commits interleaved with other allocations (StarCraft commits 4KB
~13,700 times; Warcraft III has 64KB reservations committed as sixteen 4KB
records). At exit 61-62% of committed reservations are one affine run, but
the pool is nearly all wilderness: StarCraft 24MB used, 291.8MB largest free
run, no holes; Warcraft III 88.7MB used, 227.2 of 227.3MB free in one run.

So the lever is window width, not contiguity. `$uop_reguard` now widens a
re-guard to the 64KB-aligned block around the missed page
(`$uop_reguard_wide`; `--uop-reguard-span=N` sets the block, 4096 restores
one page): the whole block in one `$g2w_affine_span` plus one 16-bit load of
the code-page bitmap (the block's sixteen slots are one aligned group), else
page-by-page growth that stops at a non-adjacent/unmapped page or, for a
store window, a code page. Every page it covers is proved as
`$uop_window_set` proves one, so the epoch rules are unchanged.
`uop_stats` 14/15 are pages the widening proved and growth stops at a
non-adjacent page.

| game | re-guards one-page -> widened | user CPU widened vs one-page (2 x 2 interleaved, box2) |
|---|---|---|
| Diablo | 147.2M -> 1.46M | -2.1% (null 0.45%); rerun -3.4% (null 2-4%) |
| Moorhuhn 3 | 23.8M -> 5.6M | -1.3% (null 0.9%) |
| Heroes III | 13.5M -> 5.9M | -0.6% (null 1.3%) |
| StarCraft | 3.36M -> 1.36M | +0.3% (null 1.4%) |
| Warcraft III | 32.4M -> 21.5M | 0.0% (null 1.8%) |

Frames identical on Diablo, Heroes III and Warcraft III; StarCraft and
Moorhuhn 3 differ between two runs of the same arm by as much as between
arms. A first version that grew page by page for every re-guard was +1.1%
on Warcraft III and +2.2% on Moorhuhn 3 (87.7M page proofs replacing 23.8M
re-guards); the block fast path is what made it neutral there.

**Verdict on contiguity.** Only after widening does contiguity reach
anything, and then only Warcraft III's growth stops at non-adjacent pages
(8.97M) and StarCraft's (138K). Warcraft III's 34% re-guard cut from
widening moved its CPU by 0.0%, so the smaller cut contiguity could add is
below the null band. A contiguous-commit guarantee is not worth building,
and a compacting defragmenter less so: moving backing at a safe point would
have to cover every holder of a raw wasm address into sparse backing --
uop windows (covered: the move rewrites PTEs, which bumps
`$UOP_WIN_EPOCH`); native shader allocations and the software D3D raster,
which retain wasm pointers (`$w2g_sparse` exists to map them back); GL/DX
client arrays and locked buffers and the audio mixer reading guest PCM
between batches; JS-side typed-array views and cached offsets; the D3DIM
render worker and every guest thread's Worker running concurrently on the
shared memory (no stop-the-world protocol exists, so a main-thread safe
point does not cover them); and in-flight host calls/thread RPCs carrying a
wasm pointer. None of those has a relocation hook today.

## 15. Call forms by runtime weight: no inline-cache ceiling (2026-09-29)

The static census (`tools/call-form-census.js`) said jgl.dll is 48% vtable
calls, Game.dll 11%, H3 3.7%. That is reach. The question for a better
vtable inline cache (vptr guard hoisted out of the loop, call out into
threaded code on a miss instead of exiting, 2-4 entry polymorphic cache) is
how much *execution* sits at those sites, so it was measured by weight:
`test/run.js --handler-hist --handler-hist-thread=0,0,0 --edge-hist
--hist-json=F --hist-json-blocks=0 --uop-census`, read with
`tools/call-form-weighted.js <windows> --exe= --pe-dir= --log=`.
`--edge-hist` (new) records every (previous block, next block) transfer in the
window into the borrowed 1MB handler-pair matrix, which is what counts an
indirect site's distinct targets. The tool decodes each hot block's exit
instruction, splits indirect exits into host API and guest targets (IAT import
DLL, else the edge successor), and weights uop-census verdicts by block entries.
All percentages below are of **all** block entries, threaded plus inside uop
programs. There are three windows per app, and they agree to within 0.1pp
unless a range is shown.

| app (window) | in uop programs | guest-target indirect | of which vtable/reg calls | sites with 2-4 targets | loops declined for call-indirect: head / whole loop body |
|---|---|---|---|---|---|
| SimGolf gameplay (2500..4000, golfers walking) | 74.2% | 0.21% | 0.19% | 0 | 0.04% / 0.41-0.51% |
| WC3 Prologue HUD (19170..21530, wc3g route) | 58.3-60.2% | 0.95-0.98% | 0.61-0.64% | 0.21-0.24% | 0.42-0.49% / 2.9-3.6% |
| Heroes III adventure map (4100..5101, h3 route) | 87.2-89.7% | 0.00-0.01% | 0.00-0.01% | ~0.005% (0x58cd32, 6 targets) | 0.03% / 0.05-0.07% |

Every indirect guest site hot enough to list is monomorphic, apart from a few
exceptions:

- WC3 `game.dll+0x6f203b33 call eax`, 0.06%, 4 targets split 46/23/23/8.
- WC3 `game.dll+0x6f082159 call [edx+0x20]`, 0.03%, 90% one target.
- WC3 `game.dll+0x6f4278fc jmp [abs]`, 0.04%. It hit 61-72 targets because it
  is an import stub, a tail call.
- H3's known `0x58cd32`, 0.01%, 6 targets.

The largest single WC3 guest vtable call is 0.05% of entries.

SimGolf's jgl.dll is 48% vtable calls statically, but only 0.19% of block
entries end at one at runtime. Its hot code is per-pixel loops with no calls
in them.

**Verdict.** None of the three reaches the 3% bar:

- **(a) Guard and hoist.** At most 0.64% of entries (WC3) end at a guest
  vtable or register call. Hoisting helps only the fraction of those that sit
  inside a uop loop.
- **(b) Call-out on a miss.** The loops a call-out would let the tier keep
  are 2.9-3.6% of WC3's entries, measured as the head's SCC in the edge
  graph within +-4KB, which is an upper bound. That is the only
  near-threshold number, and `--uop-icall` already ran WC3g's 40 guarded
  sites (2.64M passes) with a neutral A/B. SimGolf's figure is 0.5% and H3's
  is 0.07%.
- **(c) Polymorphic cache.** It could add at most 0.24% of entries over a
  monomorphic guard.

So indirect calls are not where the threaded remainder lives. By verdict
share of all entries it lives in:

- WC3: blocks that never became a head (no-verdict, 24-26%: call-return
  landings and fallthroughs inside called functions) and `no-backedge`
  (5.5-6.5%).
- SimGolf: one loop the tier cannot enter (below).
- H3: `poor` programs (2.9-3.6%) and `head-unsupported` (1.4-1.7%).

H3's biggest threaded exit is a switch, not a call:
`exe+0x47227c jmp [0x472a9c+ecx*4]` is 1.3% of all entries and always takes
the same arm.

**SimGolf: the gap is `adc r32,[m32]`, not calls.** 79.5% of SimGolf's
*threaded* block entries, which is 20% of all its entries, are one loop:
jgl.dll's scaled colour-key/shadow blitter at `0x100180df..0x1001811a`. Its
step is `add dx,bx` / `adc esi,[0x10062e58]`, a 16.16 fixed-point source
advance. The scan stops at `adc` (form 0x13, `adc r32, r/m32`):

- `0x10018108` declines `no-backedge` behind it, weight 28.5M entries in one
  500-batch window.
- The head `0x100180df` installs a program that exits at `0x10018108` every
  pixel, 1.5 blocks per entry, and is retired `poor`.

Supporting `adc r32,m32` with the carry from an o16 add is the next SimGolf
lever. It lives in the uop compiler, not the call path.

### 15.1 The rest of the C++ and runtime-heavy corpus (2026-09-29)

The same measurement was run on the Unreal family, GoldSrc, Arcanum, the
Infinity engine, Morrowind, ScummVM, Delphi and VB6. It asked whether any app
class has hot indirect calls. Boxes 1 and 2 ran the heavy apps and the laptop
ran the small ones. Every row is three windows of
`--handler-hist-thread=0,0,0 --edge-hist --hist-json-blocks=0 --uop-census`,
read with the fixed `tools/call-form-weighted.js` (below). All shares are of
**all** block entries.

| app (window, what it shows) | in uop programs | guest-target indirect | vtable/reg calls | monomorphic | declined for call-indirect: head / loop body |
|---|---|---|---|---|---|
| Unreal SE (900..1800, Nyleve flyby, SoftDrv) | 43-50% | 0.79-0.96% | 0.18-0.26% | 0.54-0.73% | 0.38-0.64% / 2.2-4.7% |
| Deus Ex demo (450..800, in-engine 3D logo, SoftDrv) | 22-26% | 2.50-3.02% | 0.71-0.76% | 1.8-2.5% | 2.3-2.8% / 4.9-6.0% |
| UT2003 demo (70..520, **package load**, stalls at the first D3D8 draw) | 42-55% | 5.2-8.3% | 2.0-5.2% | 4.0-5.0% | 1.1-7.3% / 2.4-16.6% |
| UT2004 demo (600..2100, **package load**, same stall) | 54-68% | 4.5-8.4% | 3.7-6.6% | 3.1-4.7% | 3.4-10.4% / 3.4-9.7% |
| Half-Life Uplink (100k..160k, corridor, walking and turning) | 71-87% | 0.09-0.26% | 0.01-0.04% | 0.02-0.06% | 0.4-1.1% / 2.3-5.6% |
| Arcanum demo (45k..54k, crash site, HUD, idle NPCs) | 58-59% | 0.23-0.28% | 0.23-0.28% | 0.11-0.16% | 0.07-0.09% / 0.3-0.5% |
| Morrowind (13.0M..13.6M, prison-ship hold under the chargen Name box, software D3D9) | 40.5-40.7% | **5.5-5.6%** | 5.0-5.1% | 4.5-4.6% | 6.6-6.7% / **11.0-11.3%** |
| Icewind Dale demo (6000..6600, Easthaven tavern, walking) | 76-77% | 0.68-0.70% | 0.68-0.70% | 0.63-0.65% | 0.7% / 1.3-1.4% |
| ScummVM 2.0 FOTAQ (12200..16000, room, idle) | 94% | 0.57% | 0.17% | 0.55% | 0.15% / 0.16% |
| Blobby Volley, Delphi (700..900, live rally) | 38% | **7.2%** | **7.2%** | **7.2%** | 7.1% / 0 (not loops) |
| Rodent2000, VB6 native (3000..4400, level 1 played) | 20-24% | 3.7% | 3.2-3.3% | 3.1% | 2.1-2.2% / 1.1% |

Not measured:

- **Baldur's Gate.** Its assets are on no machine.
- **UT2003 and UT2004 gameplay.** With `--d3d9-renderer=software`, the first
  `IDirect3DDevice8_DrawIndexedPrimitive` never returns on this tree. The
  window stays grey. `--headless-gl` needs a display, and box1 has none. So
  their rows describe loading scripts and packages.
- **JigSawedME (VB6).** It spins inside one batch on a repeated access
  violation that returns to `msvbvm60+0x66006554`.
- **FOTAQ with the mouse.** Any click crashes on the unimplemented
  `GetMessageExtraInfo`, which SDL2 calls on mouse messages. So the Queen
  script VM was never measured hot.
- **Tetravex.** It goes idle once it has drawn.

**No megamorphic dispatch site anywhere.** The sites with most targets are all
tiny:

- Unreal `engine+0x1037a430 jmp [0x1037f4ec]`: 36-47 targets, 0.02-0.03%.
- Unreal `render+0x1081cf80 jmp [0x1081e228]`: 16 targets.
- Unreal `core+0x10115aa0 call [tbl+eax*4]`: 14-15 targets.
- Deus Ex `core+0x1013fa40 call [0x101f4088+eax*4]`, the UnrealScript native
  table: 18 targets, 0.16%.
- UT2003 `core+0x1011679a jmp [tbl+edx*4]`: 26-28 targets.
- UE2's bytecode loader `UStruct::SerializeExpr` (`core+0x1011d330`): a 24-28
  way `jmp [0x1011d9f4+edx*4]` token switch, plus a monomorphic self-recursive
  `call [edx+0x98]`.

None of these is above 0.4% of entries. The script interpreters are either not
hot in the reachable windows (UnrealScript during a flyby, FOTAQ idle), or they
spend their entries in their bodies, not at the dispatch.

**Where the indirect share is highest, it is monomorphic.**

- **Blobby (7.2%)** is VCL:
  - `exe+0x4158b3 call [edx+0x10]` (4.7%, 1 target) is `TCanvas.GetHandle`
    calling its virtual `Changing`, twice per BitBlt in the sprite loop.
  - `exe+0x415a03 call [ebx+0x30]` (2.4%, 1 target) is the `TNotifyEvent`
    `FOnChanging(Self)` method-pointer call.
  - They are function entries, not loop heads, so the tier loses no loop to
    them.
- **UE2 load (4-8%)** is `FArchive::Serialize` through `call [eax+4]`, with
  1-3 targets per site.
- **VB6 (3.7%)** is COM `call [r+8]` Release/AddRef in msvbvm60, 3 targets at
  most.

A monomorphic inline cache (`--uop-icall`) is the right shape for all of
these. The ceiling is small, though:

- Blobby is a 38%-uop app that spends 20% of its entries at `call rel32` and
  18% at `ret`. The two virtual calls only matter if the tier ever runs the
  sprite loop around them.
- UE2's is a load phase.

**Morrowind is the one frame loop where a call-indirect ceiling reaches the
3% bar.** Its guest indirect transfers are spread thin, but they lose it
loops:

- About 115 sites, the top one at 0.68%: `exe+0x6f38d0 call [esp+0x2c]`, a
  float interval-overlap callback with one target.
- `exe+0x69a097 call [edx+0x8]`, 0.51%, one target.

The loops declined for call-indirect hold 11.0-11.3% of all entries. The
largest is msvcrt `qsort` (`0x7801ed9a..0x7801ee6f`, 42 blocks, 3.9-4.0%). Its
comparator call `call [ebp+0x14]` (three sites) splits exactly 1/3 each over
three per-axis float comparators, `exe+0x6e9710/0x6e9750/0x6e9790`, which looks
like a sweep-and-prune sort.

That comparator site is polymorphic per site, but **each qsort invocation is
monomorphic**: the comparator is a qsort argument, fixed for the whole sort. So
the right mechanism is a guard hoisted to loop entry (or a program specialised
on the comparator), then a call-out into the comparator. A per-site
polymorphic cache is not what it needs. The ceiling is ~4% of entries for
qsort and ~11% for all such loops.

Two caveats: the window is one frame under a modal box, not free roam, and the
chargen Name box takes no input on software D3D9. The load-phase windows
(`morrowind.esm`, 5.0-6.2M) had 2.4-3.3% guest indirect, mostly
`exe+0x4d11c7 call [edx+0xe8]` (1.6%, monomorphic).

**Unreal-1 IAT traffic into core.dll is real but small.**

- **Deus Ex:** `call [abs] -> guest` is 1.4-1.9%. Five hot `call [IAT]` calls
  in one `render.dll+0x10b0baff` loop go to core.dll FVector operators, at
  0.22-0.30% each, all monomorphic. Every one lands on an incremental-link
  `jmp rel32` thunk in core.dll, so each costs an indirect hop *and* a
  `jmp rel` block. That loop (1.4-2.1% of entries) is the biggest gameplay
  loop in the table lost to a *guest* indirect call.
- **Unreal SE:** `call [abs] -> guest` is 0.25-0.30%.

IAT-direct (resolve the slot at decode time and follow the thunk) would be
worth at most ~2% of Deus Ex entries.

**Half-Life's 2-6% declined loop bodies are host calls, not guest ones.** The
heads are `hw.dll+0x1000a8f1/a85d/a869`. They are GoldSrc's per-vertex
immediate-mode loop: three `call [qgl slot]` per vertex into
GetProcAddress-filled GL pointers, and the tool counts those as api. The lever
there is the tier calling a host API from inside a program. A guest inline
cache would not help.

**What the threaded remainder is instead.**

- **Unreal-1 on SoftDrv:** `head-unsupported` is 24-28% of all entries on
  Unreal SE, and 60% of the entries the tier did not take on Deus Ex. The
  refused ops are MMX: `movq [edi],mm0` fill loops (`softdrv+0x10d3ed70` alone
  is 24.6% of Deus Ex entries), `pxor`, `pmulhw mm0,[edx+eax*8]` and `psraw`.
  MMX in the uop compiler is the Unreal-1 lever, the way `adc` is SimGolf's.
- **Arcanum:** `declined:no-backedge` is 16.4-16.7% and no-verdict is 9%.
  jcc/call/ret-heavy straight-line code, plus five small CRT and game switch
  tables at 0.1-0.4% each, among them the CRT `_output` state machine at
  `exe+0x5789a2`.

**Verdict for the corpus.** No app class makes indirect calls both hot and
polymorphic:

- **(a) Inline cache.** Its ceiling is Blobby's 7.2% of entries, which is
  function-entry calls in a mostly threaded app, Morrowind's 5.5%, and UE2's
  loading phase at 4-8%.
- **(c) Polymorphic cache.** It adds under 0.5% anywhere over a monomorphic
  guard. Morrowind's 3-way qsort comparator (~0.7% of entries at the call) is
  monomorphic per invocation, so a guard hoisted to loop entry covers it.
- **(b) Call-out.** This is the only mechanism with a gameplay ceiling over
  3%, and only on **Morrowind**: 11% of entries in loops declined for
  call-indirect, ~4% of them in msvcrt `qsort`. Everywhere else it is 0.2-6%
  in gameplay. Its largest body overall is UT2003 load, at 13-17%. That
  number is dominated by msvcr70's `_getptd` (`0x7c00137f/0x7c00139f`:
  GetLastError, TlsGetValue and SetLastError through the kernel32 IAT), which
  is reached from every CRT call the loader loops make. So even there the
  declined calls are host APIs; the lever would be calling APIs from inside a
  program, as in Half-Life. In gameplay it is 2-6%.
- **Jump-table op.** It has no window above 1.3%, Arcanum included.
- **IAT-direct.** At most ~2% (Deus Ex).

Only one of these is a gameplay lever on this corpus: call-out with an
entry-hoisted guard, for Morrowind. It is worth measuring there first with
`--uop-icall` on the qsort loop. Otherwise the measured gameplay levers are
opcode coverage in the uop compiler: MMX for Unreal-1/SoftDrv, and `adc` for
SimGolf (§15).

Tool fixes made for this round (`tools/call-form-weighted.js`):

- An indirect target outside every module now counts as guest `anon:` code
  when it ran as a block. This covers VB6's per-object heap thunks behind
  msvbvm60's `jmp [eax+edx]`, and Galaxy's generated mixer called through
  `galaxy+0x105085d2 call [0x1054c260]`. Both used to read as api.
- `call/jmp [abs]` through a slot that is not in an IAT is now labelled
  `[global]`. It is a code pointer in a writable global, which is not an
  import stub.
- The declined-loop body total is taken over the **union** of the heads'
  SCCs. UT2003 had read 120%.
- A one-block SCC with no self edge no longer counts as a loop.
- A slot into a loaded DLL whose export the emulator overrides natively is
  now api. The edges show control never entered the DLL (msvcrt `_ftol`
  through `jmp [0x738264]` had read as guest with 24-27 "targets", which were
  the callers' return sites).

Artifacts: box1 `~/cf2-out/<app>/` and box2 `~/cf2-out/<app>/`, each holding
run logs, windows and PNGs. Box2 `~/cf2` is a tree at e4dddd7d.

### 15.2 adc/sbb lowered, with memory operands (2026-09-29)

**What lowers now.** Kind 20 used to be sbb only. It is now adc and sbb,
32-bit, in every form the decoder has:

- `11/13/19/1B` r/m forms, with memory on either side;
- `15/1D` eAX,imm;
- `81/83 /2 /3` with a register or memory destination.

8- and 16-bit adc/sbb still decline. The 16-bit `add dx,bx` before the
blitter's adc was already supported, and `$uc_cf_into` has a recipe for its
carry.

**Flags.** The record matches `$do_alu32` and the `th_adc_*`/`th_sbb_*`
handlers bit for bit:

- adc records `set_flags_add(a, b+CF, r)`. When `b+CF` wraps, it uses raw
  mode instead: `flag_op` 8, `flag_a` 1, `flag_b` 0, `flag_res` r. That is a
  different op, so it takes two RECs behind a BNZL/GOTO layout branch.
- sbb records `set_flags_sub` with the `flag_a` 0 / `flag_b` 1 fix-up, done
  arithmetically.

**Store before the record.** A memory destination is now stored *before*
the REC. A store that deopts re-executes the instruction threaded from its
entry state. With CF coming from the globals ('G'), a record that was already
written would hand that re-execution the wrong carry. The old sbb code wrote
the record first, so this was a latent bug.

**Tests.** New `test/test-uop-compiler.js` cases, each checked against the
threaded path:

- `adc-forms`: carry-in 0 and 1, carry-out and OF via jb/jl.
- `adc-sbb-chain`: 64-bit style chains through a memory destination.
- `adc-scale-blit`: SimGolf's `add dx,bx / adc esi,[abs]` step.
- `adc-guard-fail`: an `adc [edi],eax` sweep whose written window runs onto
  the code page. The re-guard refuses it, and the deopt path must leave
  memory, registers and flags identical to the threaded run.

**The record skip, and a Heroes III regression it caused.** The first cut
skipped the kind-20 REC whenever `$uc_live_out` said the flags were dead,
as kinds 18 and 25 already do. That broke Heroes III under `--branch-clock`:

- the uop frame came out 99.97% off the reference;
- the game made a NULL call at batch 3651 (`dbg_prev_eip=0x0059a7b2`) and
  ran only 3652 of 5101 batches.

It was deterministic across uop/uop2. Bisected on box 3:

| variant | H3 frame vs reference |
|---|---|
| adc rejected, sbb still skipping | DIFF, same crash |
| adc accepted, record always written | IDENTICAL, uop counters equal to the reference to the unit |

So the culprit is the *sbb* skip. H3 compiles no program containing an adc:
its counters with adc accepted equal the reference exactly. Some
observer of the globals is not a consumer in `$uc_liveness`, and a 'G'
producer is the only kind whose skipped record nothing re-materializes. It
was not found.

A narrower skip was tried next (ab66e8b3): skip only when the single
successor is an in-loop register alu/test/neg with no branch, seam or cut.
It broke H3 identically, with the same counters to the unit. So even "the
next instruction overwrites every flag and cannot exit first" is observable
somewhere. The kind-20 record is now written **every** time (856774d5). This
is the configuration shown identical to the reference.

**Resolved: the skip was never the bug.** Nothing reads those globals. The
skip only changed program sizes, and that was enough to hit the arena-reuse
bug that 553db124 fixed ("never enter a freed program"). Bisected on box 1
with the original 17d31c31 skip compiler dropped into each tree (H3,
`--branch-clock`, uop arm):

| tree | 07e | H3 result |
|---|---|---|
| 8e534d4f | skip | NULL call at 3651, 3652 batches |
| 1b5655cf | skip | NULL call at 3651, 3652 batches |
| 1b5655cf | its own (always writes) | 5101 batches |
| 553db124 (only 07d changed) | skip | 5101 batches |

On the 2026-09-29 main, the kind-20 skip re-enabled gives an H3 frame
identical to off, and so does the pre-553db124 07d with the same main. The
second result is consistent too: a different layout does not forge the
header.

Two checks came back clean for kinds 18 and 25:

- **Reading the code.** No liveness hole turned up. CL=0 keeps the old
  flags, but the skip is taken only when nothing after the shift reads them,
  so no hole there. mul's record is only CF/OF. The overwriting instruction's
  own exits count as consumers of the state *before* it.
- **Instrumented run.** `$uc_step` marks a skipped class-3 record **D**
  (dead) instead of G (`$uc_rec_skip`). Any consumer the liveness pass
  missed would then decline rather than read an older record. On H3 and SC,
  with and without `--uop-muldiv`, the uop counters are equal to the unit
  with G marking. The unit suite is unchanged too (274 compiled / 97
  declined).

The D marking stays as hardening. Kind 20 still writes its record every
time: re-enabling the skip is frame-safe, but has not been measured to save
anything.

**SimGolf.** Census window 2500..4000, box 3. Counts are load-immune.

| | base e4dddd7d | adc (856774d5) |
|---|---|---|
| uop share of all block entries | 77.05 / 74.23 / 74.32% | **94.30 / 94.60 / 94.65%** |
| threaded block entries per 500 batches | 46.7M / 52.5M / 52.4M | 11.6M / 11.0M / 10.9M |

- The blitter head `jgl+0x100180df` is now a live 31-insn program: 4710 blocks
  per entry, 158.9M blocks in the window.
- `jgl+0x10018108` is live too, at 3117 blocks per entry.
- Before the change, the head was retired poor with an exit at `0x10018108`
  every pixel, and `0x10018108` itself declined no-backedge.
- The largest decline left is `mul8` at `jgl+0x100153ed`: 0.3M entries, or
  0.15%.
- Otherwise the remaining threaded entries are exe call/ret chains, with no
  verdict or declined `no-backedge`.

#### A/B timing (box 3, load ~1, build 856774d5, `tools/uop-game-ab.js --branch-clock --jobs=1`)

Reference arms run the e4dddd7d wasm (`--ref-wasm`), which has no adc
lowering. Each build is run twice (uop/uop2, refuop/refuop2), and that
repeat is the null band.

| game | frames | uop / uop2 user | refuop / refuop2 user | gameplay phase (uop vs ref) |
|---|---|---|---|---|
| sg (SimGolf, split 2500) | IDENTICAL x4 | 20.85 / 21.53s | 23.10 / 23.56s | 1.3 / 1.4s vs 1.9 / 2.0s |
| h3 | IDENTICAL x4 | 54.93 / 54.59s | 55.74 / 55.85s | 4.8 / 4.8s vs 4.9 / 5.0s |
| wc3g, run 1 | IDENTICAL x4 | 100.68 / 96.11s | 93.62 / 93.01s | 1.9 / 1.7s vs 1.7 / 1.6s |
| wc3g, run 2 (arm order reversed) | IDENTICAL x4 | 92.98 / 93.63s | 92.46 / 93.52s | 1.7 / 1.6s vs 1.7 / 1.7s |

- **SimGolf wins.** Whole-run user CPU is **−10.8%**, against a null band of
  about 3% (uop vs uop2) and 2% (ref vs ref2). The 2500..4000 gameplay phase
  goes from about 1.95s to 1.35s. This is the same window where the uop
  share rose from 74–77% to 94.3–94.65%.
- **H3 is neutral.** It moves −1.5%, within the band, and its counters match
  the reference exactly.
- **WC3g is neutral.** Run 1 showed uop +5% slower, but its uop/uop2 pair
  spread 4.6% on its own. The repeat with the arm order reversed came out
  +0.6% whole-run and 0.0% in the gameplay phase. So run 1 was noise. WC3g
  never executes the new lowering in its hot loops; its install counters
  differ by 3 heads (4154 vs 4157).

The lowering is pure coverage and has no flag. It is on whenever the uop tier
is on (`--no-uop` still turns off the whole tier).

### 15.3 Host API calls inside uop programs: not worth building yet (2026-09-29)

The proposal was to stop exiting a uop program for some host API calls:

- **Tier 1**, inline as micro-ops: GetLastError/SetLastError,
  TlsGetValue/TlsSetValue, GetCurrentThreadId/ProcessId/Thread/Process,
  GetProcessHeap, the Interlocked* family, and uncontended
  Enter/LeaveCriticalSection.
- **Tier 2**, call the WAT handler from inside the program ("hostcall"):
  gl* immediate mode, HeapAlloc/Free/ReAlloc/Size,
  GetTickCount/timeGetTime/QPC (these carry the clock-spin detector caveat),
  and native CRT overrides that run no guest code (`2crt`).
- **Exit**: everything else, meaning anything that runs guest code, yields,
  blocks or switches threads.

The question is how much execution sits behind those calls. It was measured
with `tools/call-form-weighted.js --apis`, reusing the §15 and §15.1
histograms: 11 apps, 3 windows each.

How the tool counts:

- For each API it reports:
  - its call sites' share of **all** block entries;
  - how much of that share lies inside a loop the uop tier declined, split by
    the innermost declined loop's reason;
  - the number of sites;
  - the tier.
- A declined loop is the head's strongly connected component in the edge
  graph, plus every block its calls reach before returning (callee extents).
  Without the extents, the CRT's `_getptd` calls in callees were invisible.
- A loop whose own blocks plus its callees exceed `UC_MAX_LOOP` (400
  instructions) is tagged `>400`. No call lowering would admit such a loop,
  so it is excluded from the "inside declined loops" column and from every
  ceiling.
- The **ceiling** for tier k counts the threaded entries of declined loops
  that meet all of these:
  - they make at least one host call;
  - every host call they make is tier ≤ k;
  - they make no guest indirect call.
- **Strict** counts only loops declined for `call-indirect`. **Loose** also
  counts scan-limit, head-unsupported and no-backedge loops. Loose is
  optimistic, because removing the call does not by itself fix those reasons.

Tool and runtime changes:

- `$win32_dispatch` records a (calling block → thunk) edge when
  `--edge-hist` is on.
- A new `thunk_word` export and `test/run.js` together write
  `thunks {addr: api name}` into the histogram JSON. New runs therefore name
  GetProcAddress and COM targets.
- The existing histograms predate this change, so only calls through an IAT
  slot are named. The rest print as `?call [global]`, `?call r` and so on.
- `--app=ID` takes the PE set from `lib/apps.js`.
- `--merge` builds the tables below.
- `--assume-tier='NAME:T'` bounds a ceiling for a call the histogram cannot
  name.

No new runs were needed, because the bounds below decide the question with
margin.

**Ranked APIs** (max over all windows):

| API | tier | max share of all block entries | max share inside declined loops of ≤400 insns | where |
|---|---|---|---|---|
| `?call [global]` = HL qgl* (glTexCoord2f, glColor4f, glVertex3f, glBegin, glEnd) | 2 (gl) | 1.78% | 0.53% | HL 1.78, UT2004 load 0.53 (msvcr71 `_getptd`'s TlsGetValue via a pointer) |
| `?call [r+d]` (COM/D3D, callbacks) | exit | 0.68% | 0.04% | Morrowind |
| GetLastError | 1 | 0.53% | 0.53% | UT2004 load, UT2003 load 0.16 |
| SetLastError | 1 | 0.53% | 0.53% | UT2004 load, UT2003 load 0.16 |
| `?call r` | exit | 0.49% | 0.21% | HL, UT2004 load 0.13 |
| EnterCriticalSection | 1 | 0.20% | 0.01% | IWD, Morrowind 0.18 |
| LeaveCriticalSection | 1 | 0.20% | 0.01% | IWD, Morrowind 0.18 |
| TlsGetValue | 1 | 0.16% | 0.16% | UT2003 load |
| IntersectRect | exit | 0.11% | 0.00% | IWD |
| GetCurrentThreadId | 1 | 0.09% | 0.00% | Morrowind |
| `_ftol` | 2crt | 0.07% | 0.00% | Unreal SE |

Nothing else reaches 0.05%. That includes Heap*, the clock reads and every
other CRT export.

The HL names were resolved statically:

- The hot `hw.dll+0x1000a8b8..0x1000e1ca` sites call through
  `0x1068a4fc` = glTexCoord2f, `0x10689c24` = glColor4f,
  `0x1068a39c` = glVertex3f, `0x1068a4a0` = glBegin and
  `0x10689c64` = glEnd.
- Each slot is filled at a `push "glXxx"; call [GetProcAddress]; mov [slot],eax`
  site, e.g. `hw.dll+0x10047b6a`.

**Per-app ceilings** (share of all block entries):

| app (windows) | API calls | tier-1 calls | tier-2 calls | tier-1 ceiling strict / loose | tier-1+2 ceiling strict / loose |
|---|---|---|---|---|---|
| SimGolf gameplay (2500..4000) | 0.03% | 0.00% | 0.00% | 0 / 0 | 0 / 0 |
| WC3 Prologue HUD | 0.56-0.58% | 0.10% | 0.24-0.25% | 0 / 0.39-0.40% | 0.29-0.32% / 0.67-0.71% |
| Heroes III map | 0.04-0.06% | 0.01-0.02% | 0.02-0.03% | 0 / 0 | 0 / 0 |
| Unreal SE flyby | 0.14-0.15% | 0.07-0.08% | 0.05-0.08% | 0 / 0 | 0 / 0 |
| Deus Ex | 0.10-0.12% | 0.09-0.11% | 0.01% | 0 / 0 | 0 / 0 |
| UT2003 **load** | 0.29-0.52% | 0.25-0.49% | 0.00% | 0-4.71% / 1.07-5.05% | same |
| UT2004 **load** | 0.48-1.61% | 0.20-1.06% | 0.00% | 0 / 0 (1.11-3.79% loose with the `_getptd` pointer call assumed tier 1) | same |
| Half-Life gameplay | 0.88-2.28% | 0.00% | 0.00% (unnamed) | 0 / 0 | 0.44-1.10% with every unnamed `call [global]`/`call r` assumed tier 2 |
| Arcanum | 0.02% | 0.00% | 0.00% | 0 / 0-0.01% | 0 / 0-0.01% |
| Morrowind (13.0M..13.6M) | 1.14-1.16% | 0.45-0.46% | 0.01-0.03% | 0 / 0 | 0 / 0 |
| Icewind Dale | 0.70-0.71% | 0.39-0.40% | 0.01% | 0 / 0 | 0 / 0 |

Verdict:

- **Tier 1 is not worth building for gameplay.** In no gameplay window does
  tier-1 traffic reach 0.5% of entries. Its ceiling is 0.00% strict
  everywhere, and at most 0.40% loose (WC3).
- It clears the 2-3% bar only in the UT2003/UT2004 **loading** phase.
  - There msvcr70/71's `_getptd` runs inside declined per-character loops:
    `msvcr70+0x7c00137f..0x7c00139f` at 4.71% in UT2003 220..370, and
    msvcr71 at up to 3.79% loose.
  - `_getptd` is the trio GetLastError → TlsGetValue → SetLastError. In
    msvcr71 the TlsGetValue goes through a function pointer.
- **Tier 2 is not worth building.**
  - WC3's HUD ceiling is 0.29-0.71%.
  - Half-Life's gl immediate-mode calls are the largest API traffic measured
    (1.78%). But even treating every unnamed indirect call there as a
    hostcall gives a ceiling of 1.10%. Most of its gl calls sit in loops
    already over 400 instructions (`no-backedge>400` 1.09%).
  - Heap*, the clock reads and the CRT overrides never reach 0.1%.
- **What limits these loops is size, not API calls.** The declined loops that
  do contain API calls are mostly `>400` once their callees are counted.
  Neither tier would admit them.
- **If tier 1 is ever built, do the `_getptd` trio first:**
  - GetLastError, SetLastError and TlsGetValue, as per-thread loads and
    stores of `$last_error` and the TLS slot array.
  - Accept TlsGetValue reached through a function pointer that resolves to
    the thunk (msvcr71). Otherwise the trio does not help UT2004.
  - This would speed up loading, not gameplay.
  - Enter/LeaveCriticalSection come next (Morrowind, IWD at 0.18-0.20%), and
    only once a gameplay window shows them in a sub-400 declined loop. None
    does today.

Reproduce:

```
node tools/call-form-weighted.js <windows> --app=ID --log=run.log --apis \
  --apis-json=X.apis.json --label=NAME
node tools/call-form-weighted.js --merge *.apis.json
```

A run with `--edge-hist` from this build also names every
GetProcAddress/COM target through its thunk, so no `--assume-tier` is needed.

## 16. MMX lowered, and scan-limit retried at a narrower span (2026-09-29)

SoftDrv (Deus Ex, Unreal SE) spends its frame in MMX texture-mapping loops,
and the tier refused all of them as `head-unsupported`.

### 16.1 MMX: compiler kind 27, engine ops 72-77

- **Compiler.** `$uc_decode` gives 32-bit MMX a kind 27 record. +12 holds the
  06c subop, from the same `$mmx_opcode_subop`/`$mmx_group_subop` tables the
  threaded handlers use. +28 holds the form: rr/movd-reg, load, store, or the
  71-73 imm shift group.
- **Registers.** An MMX register is a cell of the per-thread `$MMX_FILE`. Arg
  type 7 (`aM`) resolves to `$mmx_base + 8n` at encode time, and cell 8 is
  staging for a memory source.
- **Where the file lives.** `$MMX_FILE` is 16 × 0x80 bytes in the top half of
  `$UOP_CSCRATCH`'s last page, not a region of its own. The map is at its
  ceiling: a new 0x800-byte region failed `region-alloc --shake-all`, and so
  did paying for it with one or two pages of `$UOP_ARENA`.
- **Engine ops.**
  - `LDX64`/`STX64` are 8-byte guest loads and stores through the ordinary
    window and reguard, with size 8.
  - `MXOP sub d a b` and `MXSHI sub d a n` share one core with the threaded
    handlers.
  - `MXFROM32`/`MXTO32` implement movd.
- **Not lowered.** `pmovmskb` (D7), the register form of `movntq`, and `emms`
  are not lowered. A loop containing one of them declines.
- **Gate.** `--no-uop-mmx` / `set_uop_mmx(0)` turns the family off (the app
  key is `uopMmx:false`). Programs compiled before the switch are flushed.
- **ESP.** `mov esp,[abs]` inside a loop needs nothing special: ESP is an
  ordinary register to the tier.

### 16.2 Scan limit: halve the span and retry

With MMX lowered, SoftDrv's span heads (`+0x10d2b0be` and its neighbours)
moved from `head-unsupported` to `scan-limit`. `$uc_form_loop` floods
everything reachable within `UC_SPAN` (16 KB) of the head. The unrolled
rasterizer around the loop is more than `UC_MAX_SCAN` (600) instructions,
although the loop itself is 202-276. On a scan-limit decline,
`$uc_lower_head` now halves `$uc_span` and tries again, down to `UC_SPAN_MIN`
(0x200). Code outside the narrower span becomes side exits.

`test/test-uop-compiler.js` `span-shrink` covers this: a never-taken exit
leads 4 KB away into 700 supported instructions. With the retry disabled the
case declines `scan-limit`.

### 16.3 Exactness

`test/test-uop-compiler.js` has cases `mmx-*` for every lowered op, in
register and memory form. They cover shift counts from a register, from memory
and as immediates in and out of range, movd/movq in both directions, a
page-straddling movq, and the ESP-as-bound loop. Each case compares registers,
the MMX file, memory and per-batch stop EIPs against the threaded tier. A
mutation (paddb computed as i16x8, and a movd-out shifted by one) fails these
cases.

### 16.4 A/B

Box5, load ~1. Flags: `--batch-size=200000 --tick-ms-per-batch=25
--repaint-every=10 --branch-clock --wall-clock-ms=1790673326000 --quiet-api`.
Two runs per arm, alternating. User CPU covers the whole route (800 or 1800
batches).

| app, window | threaded entries base -> cand | user CPU base | user CPU cand | change |
|---|---|---|---|---|
| Deus Ex, 450..800 | 177.5M -> 100.4M | 55.83 / 55.94 s | 27.69 / 27.75 s | **−50.4%** (null band 0.2%) |
| Unreal SE, 900..1800 | 116.1M -> 68.8M | 28.42 / 28.93 s | 18.45 / 19.01 s | **−35.1%** (null band 1.8-3.0%) |

- **Frames.** All frames are md5-identical in every run: Deus Ex at
  450/560/680/790/end, Unreal at 900/1200/1500/1790/end.
- **MMX only.** Without the span retry, the Deus Ex window was at 154.9M
  threaded entries: the span heads were still at `scan-limit`.
- **Control.** The candidate with `--no-uop-mmx` runs 56.45 s (Deus Ex) and
  28.74 s (Unreal), the same as base. The span retry alone does not change
  these apps.
- **Next.** On Deus Ex, what remains hot in SoftDrv is x87 triangle setup:
  `+0x10d2759d`/`+0x10d27656`, `fld` heads at 4% each.

## 17. Switch jump tables as a primitive in both tiers (2026-09-29)

`jmp dword [disp + r*4]` (FF /4, no base, scale 4) is the compiled `switch`.
Before this change, both tiers treated it as an unknown indirect jump. The
threaded tier ended the block and did a cache lookup on the loaded target.
The uop tier declined any loop that contained one (`call-indirect`).

- **Threaded tier.** The decoder emits handler 498 (`$th_jmp_tbl`, table size
  499) for the base-less, scale-4 form. The handler loads the entry and jumps
  to it.
- **Compiler: kind 28.** `$uc_jt_targets` reads the table out of the image. The
  record holds the table length at +140, up to 16 distinct targets at +160, and
  the target count at +224. `$uc_nsucc`/`$uc_succ` return every target, so the
  loop flood, the back-edge walk and the predecessor lists all see the switch
  arms as ordinary successors.
- **Engine: op 81 (`JTBL i n x`).** An index below `n` takes the index-th of
  the `n` GOTOs that follow. Each arm re-checks the entry it loaded against the
  compiled target with XORI/BNZL, so a table rewritten at runtime side-exits.
  Any other index goes to `x`, a side exit. Ops 78-80 are unused `$c0` slots.
- **Switch.** `--no-jump-table` or `set_jump_table(0)` turns off both tiers at
  once. `uop-game-ab` has the arms `nojt` (uop plus the flag) and `nojtoff`
  (off plus the flag).
- **Tests.** `test/test-jump-table.js` runs six cases under the block clock
  and the branch clock: in range, out of range, a rewritten table, and a
  host-rewritten table. It checks exactness against the flag-off threaded
  tier, and it checks that the uop program is entered. `tools/find-jump-tables.js`
  is the static census.

### 17.1 A/B

Box1, load 1-2.5, `--jobs=1`, branch clock. User CPU covers the whole run.
Gameplay is the last `--slice-split` phase.

| game | uop | nojt | change |
|---|---|---|---|
| H3, before rebase | 52.62 / 54.93 s, gameplay 3.5 / 3.6 s | 54.12 / 57.46 s, gameplay 4.7 / 4.9 s | −3.6% whole run (inside the ~4-6% null band); **−25% gameplay** |
| H3, after rebase onto 02abe273 | 53.36 / 53.09 s, gameplay 3.5 / 3.5 s | 54.23 / 53.87 s, gameplay 4.7 / 4.7 s | −1.3% whole run (null band ~0.5%); **−26% gameplay** |
| SC, before rebase | 17.54 / 16.53 s | 16.67 / 16.60 s | flat; gameplay 0.8 s in all runs |
| SC, after rebase | 16.20 / 16.62 s | 16.18 / 16.25 s | flat; gameplay 0.7-0.8 s |

- **H3 uop counts.** The table jump raises uop enters from 44.3M to 53.3M and
  installs from 664 to 749.
- **Threaded tier alone.** Off against nojtoff was −2.5% on H3 in single runs.
- **H3 frames.** Identical in every arm.
- **SC frames.** Uop and nojt are identical to each other (0 px after the
  rebase). Both differ from off:
  - Before the rebase, the difference was 30-35 px, all inside StarCraft's
    animated cursor. That class came from main's uop tier, not from this
    change.
  - After the rebase, the difference is 5100 px in a 509x260 box. The cause is
    02abe273's MMX lowering: with `--no-uop-mmx`, the uop frame matches the
    pre-rebase frame exactly and differs from off by the same 35 px cursor.

## 18. Game-specific threaded folds against the uop tier (2026-09-29)

The threaded tier had grown exact-byte folds for single games: Smacker and
Storm helpers, SimGolf's colour-keyed blits, MW3's RGB565 rows, Jazz 2's
lighting and masked copy, and others. The uop tier's enter op (470) is emitted
**before** any block-start fold. So wherever uop compiles a head, it runs that
head, and the fold only runs in the threaded fallback.

This section asks, fold by fold, whether the uop tier alone is as fast. Each
fold stays only where it still pays for itself.

### 18.1 Method

- **Switch.** Every fold has an off switch, `--no-fold=NAME`
  (`test/runner-experiments.js`), inherited by every guest-thread instance.
  - Folds that already had a setter map to it.
  - The rest share `$fold_off_mask` in `07-decoder.wat`.
- **Arms.** `tools/uop-game-ab.js` runs `uop` (fold on) against `--arm=` (uop
  plus the fold off). `--arm-off=` adds the same pair on the threaded tier, as
  a control: it shows what the fold does when uop is not in front of it.
- **Setup.**
  - Box2, one run.js at a time, `--branch-clock`, fixed work (the route's
    `--max-batches`).
  - User CPU, arms alternating, at least two runs per arm.
  - The null band is the uop arm's own run-to-run spread.
- **Frames.** Every arm's last frame is md5-compared. When the app disagrees
  with itself, the arms are compared against the fold-off threaded frame.
- **Census.** A handler histogram (`--handler-hist-thread=0`) with the fold on,
  threaded against uop:
  - a fold handler that drops to a few hundred dispatches under uop marks a
    loop uop compiles;
  - **zero in both arms means the route never runs the fold, and the A/B says
    nothing about it.**
- **Rule.** Retire when the fold-off uop arm is not slower than the band and
  frames match. Keep otherwise, or when no route in the corpus reaches the fold.

### 18.2 Census and decisions

Dispatch counts are the fold's handler, fold on, threaded → uop, on the A/B
route unless noted.

| fold (handler) | switch | app | threaded → uop | decision |
|---|---|---|---|---|
| SMK_TREE (461) | `smk-tree` | StarCraft, Heroes III (Smacker) | H3 835K → 275K | retired, 99aab153 |
| SMACK_HUFF (395) | `smack-huff` | Smacker | H3 1.74M → 1.3K | retired, 4a481444 |
| STORM_BITREADER (396) | `storm-bitreader` | StarCraft, Diablo (Storm PKWARE) | fires on SC | retired, 605eeaba |
| SimGolf CK_LUT16/BLEND16/SHADOW16/COPY8 (455-457, 460) | `ck-*` setters | SimGolf `jgl.dll` | 11.4M → 4.2K | retired, 97781af9 |
| LUT_RUN u16 counted (418 forms) | `lut16-counted` | Heroes III 0x470927 | 3.75M → 12K | retired, 11e746cd |
| CASE_CHAIN (428) | `case-chain` | Caesar III, StarCraft | SC 10,759 → 6,876; C3 1 → 1,008 (RLE_RUN takes the ladder) | retired, bddcd57a |
| MMX masked row copy (419 `0x80000000`) | `mmx-mask-copy` | Jazz 2 | jazz2g 54,857 → 2,108 (all H419) | retired, b1a7ab29 |
| MW3 RGB565 alpha / colour-key / grid filter (436/440/441) | `mw3-blit` | MechWarrior 3 | 440: 293K → 293K; 441: 68K → 255; **436: 0 / 0** | retired, 50ff31cb |
| LUT_SPAN (431), incl. Jazz 2 lighting mode 2 | `lut-span` | Diablo II `d2gfx`, Jazz 2 | jazz2g 641,572 → 765 | retired, 0cc038f1 |
| COPY32 counted (419 `0x80000004`) | `copy32-counted` | Diablo (app profile) | H419 22.0M → 111K | retired, cb514459 |
| RLE_RUN (429) | `rle-run` | Caesar III | 4.76M → 1,074 | **kept** |
| RECT_RUN (427) | `rect-run` | Caesar III | 577K → 482K (uop did not take it then) | kept then; **retired** in 4a9dc294 (§21) |
| PCX_RUN (462) | `pcx-run` (removed) | Quake II | 9,918 → 1,318 | kept, then **retired** once uop lowered `rep stos` (section 19) |
| AoE span prefix (438) | `aoe-span` | Age of Empires I/II | 2.17M → 1,020 | **kept** |
| AoE grid fill (437) | `aoe-fill` | Age of Empires I/II | 0 / 0 on aoe1 | **kept** (not reached) |
| XLAT/STOSB (418 form) | `xlat-stosb` | Diablo | not reached on the route | **kept** (not reached) |
| COLORKEY8 (443) | `colorkey8` | Alpha Centauri | no assets on the boxes | **kept** (not measured) |
| MMX copy64 / fill64 (419 `0x80000001-3`, `0x80000005`) | `mmx-copy64`, `mmx-fill` | Deus Ex / UE1 SoftDrv | no assets on the boxes | **kept** (not measured) |
| IMPLODE_CMP_RUN (466) | `--implode-cmp-run` | prototype | off by default | untouched |
| packed average (435) | — | generic recognizer | not game-specific | untouched |
| generic COPY_RUN | `--copy-superops` | MW3 opts in (`copySuperops`) | neutral on MW3: 320.57 / 322.90 s off vs 322.31 / 323.33 s on | untouched (generic, off by default) |

Each retired slot becomes `$th_retired_fold`, so the handler table, elem list
and cache guard stay at 499 and no later index moves. None of the retirements
needed a uop compiler extension: in every case uop already compiled the loop,
or (MW3 440) ran the surrounding code at least as fast.

### 18.3 A/B results

User CPU in seconds. Whole run unless a gameplay phase (the last
`--slice-split` phase) is given.

| app, fold | fold on (uop) | fold off + uop | threaded control | frames | decision |
|---|---|---|---|---|---|
| StarCraft, SMK_TREE / SMACK_HUFF / STORM | 16.86, 16.45 | 16.59, 16.09 / 16.82, 16.05 / 16.46, 16.30 | all off 29.32 vs on 28.85 | fold-off uop = fold-off threaded | retired (band 0.41) |
| Heroes III, SMK_TREE / SMACK_HUFF | 52.29, 52.05 | 52.32, 52.67 / 51.83, 50.91 | — | identical | retired |
| Heroes III, LUT_RUN u16 | 52.29, 52.05, 52.64, 51.96 | 52.14, 52.84 | off 73.18 | identical | retired |
| SimGolf, four CK folds | 20.09-20.66 (7 runs) | 20.14-20.49 (7 runs) | — | identical, also to fold-off threaded | retired |
| Caesar III, CASE_CHAIN | 4.79, 4.77 | 4.77, 4.78 | — | identical | retired |
| Caesar III, RLE_RUN | 4.79, 4.77 | 4.83, 4.89 (+1.3%) | — | — | kept |
| Caesar III, RECT_RUN | 4.79, 4.77 | 6.40, 6.42 (+34%) | — | — | kept; retired later (§21: +0.9% once uop takes the blit) |
| Quake II, PCX_RUN | 6.78, 6.88 | 6.96, 7.17 (+3%) | off 8.31, fold off 8.47 | identical | kept; retired in section 19 (fold off with COPY/FILL: −0.5%) |
| MW3, all three blits | 322.31, 323.33 | 308.22, 319.71 (−4.4%; gameplay −1.8%) | off 326.85 | identical | retired |
| Jazz 2 level (jazz2g), mask copy | 14.25, 14.08, 14.12 | 14.02, 13.99, 14.69 | off 28.54, fold off 28.43 | see below | retired |
| Jazz 2 level (jazz2g), LUT_SPAN | 14.25, 14.08, 14.12 | 14.30, 14.16, 14.06 | fold off 28.39 | identical | retired |
| Diablo II, LUT_SPAN | 30.80, 32.05 | 30.93, 32.92 (+1.6%, band 1.25) | off 32.65, fold off 33.43 | 6 shots identical | retired |
| Diablo, COPY32 counted | 91.70, 93.42, 92.01, 92.85, 92.75 (mean 92.55) | 94.48, 96.67, 91.19, 91.25, 93.33 (mean 93.38, +0.9%) | — | identical | retired (band 1.72) |
| AoE I, both AoE folds | 11.01, 11.09, 10.99, 11.10, 11.02, 11.12; gameplay 4.75 mean | 11.06, 11.35, 11.23, 11.18, 11.16, 11.05; gameplay 4.90 mean (+1.1% / +3.2%) | off 12.75-13.10, fold off 12.93-13.00 | see below | kept |
| AoE I, span only | 11.07, 11.00, 11.04 | 11.06, 11.16, 11.09 (gameplay +1.4%) | fold off 12.98 | see below | kept |
| AoE I, fill only | 11.07, 11.00, 11.04 | 11.02, 11.01, 11.11 | fold off 12.72 | identical | kept (H437 never runs) |

### 18.4 Findings

- **Two game folds change the program's result on the threaded tier.**
  - *Jazz 2's masked MMX row copy.* On jazz2g, with the fold off, uop and
    threaded produce one md5-identical frame. With it on, the two tiers produce
    two *different* frames, and both differ from the fold-off frame.
  - *AoE's span prefix.* Fold-on threaded differs from fold-off threaded by
    6,660 px (1.39%). Every uop arm equals the fold-off threaded frame, because
    under uop the fold barely runs (1,020 dispatches).
  - Both routes are demo/AI playback on `--branch-clock`. A fold that charges
    `$steps` or advances the branch clock differently from the x86 it replaces
    moves guest time. That alone is enough to change such a replay, so this is
    a clock-accounting divergence at least, not necessarily wrong pixels.
  - The mask copy is retired. The span prefix is kept for its gameplay margin,
    and it is the first thing to look at if AoE threaded runs ever disagree
    with uop.
- **The first Jazz 2 route measured nothing.** The title-only `jazz2` route
  never reaches the level renderer: 0 dispatches of H419 and of H431 with the
  folds on. The first two Jazz 2 A/Bs (fold off 3.73-3.78 s against 3.83 s)
  were noise over code that never ran.
  - `jazz2g` presses Escape through the title and loading screen and runs the
    DEMO level.
  - Any fold A/B should check the census first: a fold that never runs is
    "not slower" by construction.
- **MW3's alpha row (436) was not exercised** by the MW3 route (0 dispatches in
  both arms). It was retired with 440/441 on the strength of the combined arm.
  If a later MW3 scene shows an alpha-heavy blit regressing, that is the one
  retirement here without a direct measurement.
- **What is left is either measured or unreachable.**
  - RECT_RUN (+34%), PCX_RUN (+3%) and RLE_RUN (+1.3%) still pay. RECT_RUN is
    straight-line unrolled rows, not a loop, so uop did not take it. Section
    21 makes the tier take it as straight-line traces and retires the fold.
    PCX_RUN's margin was the two `rep stos` the tier could not lower; section
    19 lowers them and retires it.
  - The AoE folds, XLAT/STOSB, COLORKEY8 and the UE1 MMX folds stay until a
    route that reaches them exists.

## 19. Bulk memory: COPY/FILL and `rep movs`/`rep stos` (2026-09-29)

Before this, any `rep` prefix declined the instruction, so a loop that
contained one compiled only up to it: the program side-exited at every rep and
re-entered after the threaded block ran it. Quake II's PCX expander (two
`rep stos` per token) is the case that kept PCX_RUN alive in section 18.

- **Engine: op 82 `COPY d s n w wd ws x` (32 bytes) and op 83 `FILL d v n w wd
  x` (28 bytes).** `d`/`s`/`n` are the EDI/ESI/ECX slots, `w` the element width
  (1/2/4, and 8 for an MMX FILL whose `v` is an MMX cell), `wd`/`ws` the
  destination/source windows and `x` the side-exit stub.
  - *Fast arm, in `$uop_fast`.* A count of 0 is a no-op. The whole extent,
    DF-adjusted to its low end, must lie inside the (re-guarded) window, and a
    count above 1M elements goes to the slow arm. FILL is `memory.fill` for a value of one
    repeated byte, else one element stored and doubled with `memory.copy`.
    COPY is one `memory.copy`, and only when the two *wasm* ranges do not
    overlap at all -- any overlap goes to the slow arm, which keeps element
    order.
  - *Slow arm, `$uop_bulk_slow` via `$uop_run`.* Re-guards the windows, then
    walks every page of both extents: each must be mapped, and a destination
    page must not need a store barrier (code or watched page). A failing page
    side-exits to `x` *before anything is written*, so the threaded rep runs
    the instruction and does its own code-write invalidation. Otherwise it runs
    05b's shared core and updates the registers.
  - Both arms leave ECX 0 and ESI/EDI moved by ±count·w with DF, exactly as
    the instruction does. Clock charge is 0: a rep is one instruction of its
    threaded block, and the threaded handler charges nothing extra.
  - Counters: `uop_bulk_stats(0)` slow-arm runs, `(1)` deopts to threaded.
- **05b core, shared.** `$rep_movs_mem`/`$rep_stos_mem` replaced the four
  per-width rep bodies: invalidate the destination extent, then an element
  loop when the guest ranges overlap in the copy direction or either range is
  not contiguous in wasm memory, else `memory.copy`/`memory.fill`. The threaded
  handlers, 07c's region executor and the uop slow arm all run this one code.
- **Compiler: kind 30.** `F3 A4/A5/AA/AB`, with `66` for the word forms, 32-bit
  addressing, no segment override; `F2`, 16-bit addressing, segment overrides,
  `cmps`/`scas`/`lods`/`ins`/`outs` all stay unsupported. `--no-uop-rep`,
  `set_uop_rep(0)` or `uopRep: false` turns the lowering off; the setter is
  inherited by worker instances.
- **Tests (`test/test-uop-compiler.js`).** Sixteen table cases (every width,
  both directions, overlapping, uniform fill, the gate off, a segment-prefixed
  decline) under both clocks; `rep-oracle`, an element-by-element JS model
  over six forms × DF × seven layouts (disjoint, hazardous and benign overlap,
  exact alias, zero, one, a 900-element run across a page seam) checked in
  both the threaded and the compiled arm; `rep-sparse`, non-contiguous sparse
  pages that must take the slow arm; `rep-code-write`, a FILL over a compiled
  program that must deopt and kill it; and `pcx-body`, ref_soft's 108-byte PCX
  loop verbatim against threaded code, with the rep lowering on and off.

### 19.1 Quake II A/B, and PCX_RUN retired

Box2 (5.39.74.209), `tools/uop-game-ab.js --games=q2`, branch clock, fixed
work (1400 batches), user CPU, arms interleaved, three runs each:

| arm | runs (s) | mean | vs uop |
|---|---|---|---|
| uop (fold on, rep lowering on) | 6.83, 6.90, 6.87 | 6.87 | — |
| fold off, rep lowering on | 6.89, 6.95, 6.66 | 6.83 | −0.5% |
| fold off, rep lowering off (section 18's fold-off arm) | 7.05, 7.18, 7.19 | 7.14 | +4.0% |
| fold on, rep lowering off (section 18's uop arm) | 6.82, 7.14, 7.29 | 7.08 | +3.1% |
| threaded (`--no-uop`) | 8.18 | — | +19% |

All 13 final frames are one md5. With the fold off, uop enters fall from
10.59M to 8.82M once the fills stay inside the program. Fold off with COPY/FILL
is not slower than fold on, so PCX_RUN is retired: slot 462 is
`$th_retired_fold`, and its matcher, handler, counters, exports, `--no-pcx-run`
/ `--no-fold=pcx-run` switch, worker setter and `test-stream-fold.js` are gone
(the loop itself lives on as the `pcx-body` exactness case).

Not done: collapsing counted load/store loops (UE1's MMX copy64/fill64, AoE's
grid fill) into COPY/FILL. Those folds have no route on the boxes that reaches
them (section 18.2), so a retirement could not be measured, and they stay.

## 20. Trace instruction limit, and why Caesar's unrolled blit stays threaded (2026-09-29)

Two questions:

- Why does uop not take Caesar III's RECT_RUN blit, which is still worth +37%
  as a threaded fold (§18.3)?
- Is 160 the right `$uc_trace_max` (§13)?

### 20.1 The flag

`--uop-trace-heads=MIN,MAX` sets both trace bounds
(`test/runner-experiments.js`, which calls `set_uop_trace_limits`). The
setting is inherited by every worker instance through `INHERITED_WASM_GLOBALS`
in `lib/worker-imports.js`. The flag already existed; no new one was added.

- **The maximum is clamped to `$UC_MAX_LOOP` (400).** Asking for 600 or 1000
  silently means 400.
- **Going past 400 needs a rebuild**, and more than one constant has to move:
  - `$UC_MAX_LOOP` itself;
  - `$UC_MAX_SCAN` (600): exceeding it halves the span and retries;
  - the `UC_INSN` scratch: 256 bytes per instruction below `UC_LOOP` at
    `0x26000`, so about 600 records fit.
- The sweep's 600 arm is a separate build with `$UC_MAX_LOOP` 600 and nothing
  else changed.
- `test/test-uop-compiler.js` now has a `trace-limits` case. It builds heads of
  K straight instructions and a `jmp`, and checks four things:
  - the default 160 declines K=200, and 320 compiles it;
  - 1000 is clamped: K=390 compiles, K=450 does not;
  - the minimum decides K=5.

  It runs under `--branch-clock`. On the instruction clock, the per-page
  200-instruction block check in 07e (`long-block`, reason 7) refuses K≥200
  first.

### 20.2 Caesar III's blit, per site

Full disassembly and table: [re-notes/caesar3-demo.md](re-notes/caesar3-demo.md).

`exe+0x41ceb0` is `pushad`, then two unrolled copies with no loop, then
`popad`:

- **Top half:** `exe+0x41cf0f`..`exe+0x41d799`, about 467 instructions. Its
  only branch is the `jnz` at the end.
- **Bottom half:** `exe+0x41d7a0`, about 470 instructions, falling straight
  into `popad` at `exe+0x41e085`.

With the fold off, H421 is 67.3% of the gameplay window's threaded dispatches.
Verdicts with the fold off (`--uop-census`, `--branch-clock`):

- **`exe+0x41cf0f`** declines `no-backedge` at 160, at 400, and in the 600
  build.
  - At 160 and 400 the cap cuts a run that has no branch in it, so the trim
    leaves nothing.
  - At 600 it still declines, most likely on the scan budget and the
    halved-span retry.
- **`exe+0x41d002`** (the threaded decoder's second block of the top half)
  compiles at 400: 397 instructions.
  - It is then **retired poor**: 256 enters, 152 blocks, exiting at
    `exe+0x41d7a0`.
  - The 600 build gives 160 blocks and the same outcome.
- **`exe+0x41d7a0`** declines `no-backedge` at every cap: `popad` (op 61) is
  unsupported and comes before any branch.
- **`exe+0x41ceb0` and `exe+0x41ced7`**: the entry is retired poor, exiting at
  `pushad`; `pushad` itself is head-unsupported (op 60).

**The poor rule is structurally wrong for straight-line traces.**
`$uop_poor_check` wants at least 2 blocks per enter, but a block is a *branch*
on `--branch-clock`. A trace that runs 397 instructions to one `jnz` scores at
most 1, so it is retired however much work it does per enter.

Taking this function would need all of:

1. `pushad`/`popad`;
2. a cap and scan budget above about 470;
3. a poor rule that counts retired instructions, not blocks.

At the default cap the fold does not change a single uop counter: fold on and
off give the same 828 installs and the same 8,040,181 enters. It only changes
what the threaded fallback runs. RECT_RUN stays -- until section 21, which
makes the tier take the blit and retires the fold.

### 20.3 Sweep

**Setup**

- `tools/uop-game-ab.js` on box2 (c3, sc) and box5 (h3, diablo).
- Arms, each on top of `uop` (`--branch-clock --uop`, trace heads on at
  8,160):
  - `tA` = `--uop-trace-heads=8,80`
  - `tB` = `8,320`
  - `tC` = `8,400`
  - `tW` = `8,600` on the `$UC_MAX_LOOP` 600 build
- Three reps each, interleaved (uop, tA, tB, tC, tW, then again), one run at a
  time.

**How to read the table**

- User CPU is the mean of three runs, whole run.
- The band is the arm's own (max−min)/mean.
- Δ is against `uop`.
- Every arm's counters were identical across its three reps. Every frame of
  every arm matched `uop` (c3: 3 shots each; the others: final frame).
- "blk/enter" = uop blocks ÷ enters.

| game | arm | user s (runs) | band | Δ | installs | kills (poor) | flushes | enters | blk/enter | compiled / traces |
|---|---|---|---|---|---|---|---|---|---|---|
| c3, RECT_RUN on | uop (160) | 4.63 (4.62, 4.65, 4.62) | 0.6% | — | 828 | 44 (44) | 5 | 8.04M | 30.3 | 828 / 524 |
| | tA (80) | 4.82 | 1.0% | +4.2% | 786 | 54 (54) | 4 | 10.77M | 22.5 | 786 / 505 |
| | tB (320) | 4.57 | 0.9% | −1.3% | 833 | 47 (47) | 6 | 6.77M | 36.2 | 833 / 464 |
| | tC (400) | 4.52 | 0.9% | **−2.3%** | 766 | 47 (47) | 5 | 6.76M | 36.5 | 766 / 430 |
| | tW (600) | 4.51 | 0.7% | **−2.6%** | 758 | 47 (47) | 5 | 6.49M | 38.0 | 758 / 424 |
| c3, `--no-fold=rect-run` | uop (160) | 6.35 (6.51, 6.25, 6.29) | 4.1% | — | 828 | 44 (44) | 5 | 8.04M | 30.3 | 828 / 524 |
| | tA (80) | 6.49 | 2.8% | +2.3% | 786 | 54 (54) | 4 | 10.77M | 22.5 | 786 / 505 |
| | tB (320) | 6.19 | 0.8% | −2.5% | 833 | 47 (47) | 6 | 6.77M | 36.2 | 833 / 464 |
| | tC (400) | 6.11 | 0.2% | −3.8% | 742 | 51 (51) | 5 | 6.72M | 36.7 | 742 / 421 |
| | tW (600) | 6.10 | 0.5% | −3.9% | 737 | 47 (47) | 5 | 6.45M | 38.2 | 737 / 412 |
| sc | uop (160) | 15.94 (15.86, 15.94, 16.02) | 1.0% | — | 834 | 117 (48) | 3 | 5.65M | 28.2 | 834 / 362 |
| | tA (80) | 16.25 | 0.6% | +2.0% | 714 | 92 (50) | 2 | 6.01M | 26.4 | 714 / 316 |
| | tB (320) | 15.95 | 1.1% | +0.0% | 796 | 125 (44) | 3 | 5.95M | 27.2 | 796 / 376 |
| | tC (400) | 16.04 | 0.4% | +0.6% | 899 | 187 (43) | 4 | 5.33M | 29.8 | 899 / 441 |
| | tW (600) | 16.06 | 0.5% | +0.8% | 842 | 151 (47) | 4 | 5.46M | 29.2 | 842 / 401 |
| h3 | uop (160) | 52.04 (51.80, 52.38, 51.93) | 1.1% | — | 755 | 45 (45) | 3 | 53.36M | 12.0 | 755 / 438 |
| | tA (80) | 52.16 | 0.2% | +0.2% | 718 | 62 (62) | 2 | 61.91M | 10.3 | 718 / 429 |
| | tB (320) | 52.14 | 1.6% | +0.2% | 770 | 45 (45) | 4 | 53.10M | 12.1 | 770 / 443 |
| | tC (400) | 52.19 | 0.7% | +0.3% | 755 | 43 (43) | 4 | 52.93M | 12.1 | 755 / 439 |
| | tW (600) | 51.97 | 1.3% | −0.1% | 746 | 45 (45) | 4 | 52.87M | 12.2 | 746 / 438 |
| diablo | uop (160) | 91.21 (91.02, 91.86, 90.75) | 1.2% | — | 2791 | 1943 (53) | 10 | 215.2M | 6.39 | 2791 / 2453 |
| | tA (80) | 90.99 | 1.0% | −0.2% | 2249 | 1551 (57) | 5 | 217.2M | 6.33 | 2249 / 1967 |
| | tB (320) | 94.13 | 1.6% | **+3.2%** | 3413 | 2361 (53) | 23 | 188.2M | 6.68 | 3413 / 3023 |
| | tC (400) | 91.38 | 1.2% | +0.2% | 3829 | 2611 (51) | 30 | 214.5M | 6.44 | 3829 / 3387 |
| | tW (600) | 94.28 | 2.6% | **+3.4%** | 4201 | 2936 (49) | 42 | 207.0M | 6.47 | 4201 / 3738 |

In the c3 fold-off rows, tC's three runs (6.10-6.11 s) all sit below `uop`'s
three (6.25-6.51 s). The −3.8% is still inside `uop`'s 4.1% band, which one
slow first run widened.

### 20.4 Verdict

- **Keep 160. The default does not change.**
  - A bigger cap wins only on Caesar: −2.3% with RECT_RUN on, outside that
    arm's 0.6% band.
  - It is neutral on Heroes III and StarCraft, within their bands, and
    StarCraft's point estimates go the wrong way (+0.6% to +0.8%).
  - It **loses on Diablo**: +3.2% at 320 and +3.4% at 600, outside the 1.2%
    band. 400 comes out at +0.2%, which is not a real minimum: its compile
    and flush counts sit between 320's and 600's.
  - Diablo compiles and flushes much more as the cap grows. Emitted uops go
    520K → 1.14M / 1.47M / 2.04M, and arena flushes 10 → 23 / 30 / 42. So the
    guest re-pays compilation, and every flush throws away the program mix
    that was working.
  - The rule was "wins outside its band everywhere", so the default stays.
    This change commits only the unit test and these notes.
- **80 is worse or neutral everywhere.** It costs +0.2% to +4.2% on c3, sc
  and h3, and comes out at −0.2% on Diablo, inside the band.
  - It cuts traces short, so there are more enters with fewer blocks each:
    c3 goes from 30.3 to 22.5 blk/enter, h3 from 12.0 to 10.3.
  - More of those traces are retired poor (c3 44 → 54, h3 45 → 62).
- **What a bigger cap buys on Caesar is not the blit.**
  - The blit program at `0x41d002` is retired within its first 256 enters.
  - The gain is longer traces elsewhere: 36-38 blk/enter against 30, and 16%
    fewer enters.
  - The blit itself needs §20.2's three changes, not a cap.
- **Keep counting x86 instructions, not emitted uops.**
  - Every resource the cap protects is sized in x86 instructions: the
    `UC_INSN` scratch records, `$UC_MAX_SCAN`, and the trim, which walks x86
    members.
  - The uop count is only known after lowering, and it varies by app: about
    3.9-4.5 uops per x86 instruction on c3, sc and h3, and 2.9 on Diablo
    (520,372 / 180,387).
  - The arena is the one uop-denominated resource.
    - Its pressure shows up as flushes, which barely moved on three games
      (c3 5 → 6, sc 3 → 4, h3 3 → 4).
    - Diablo's flushes quadrupled, and that is what made the larger caps
      lose there.
  - So if a larger cap is ever tried again, keep the x86 cap and add a second
    guard in uops, or in arena share per program, rather than switch units.
    It is the arena, not the per-trace length, that Diablo runs out of.

## 21. Straight-line traces take Caesar III's tile blit (RECT_RUN retired)

Question: can the tier run Caesar III's fully unrolled tile blit
(`exe+0x41ceb0`) as ordinary straight-line code, well enough that the
one-app fold RECT_RUN (H427) has nothing left to earn? It can. The fold was
retired in 4a9dc294. What follows is the order the pieces landed in, and what
each one did. All numbers come from box2, with `--branch-clock`, fixed work,
user CPU in seconds and 3 interleaved reps, via `tools/uop-game-ab.js`.

### 21.1 Poor rule credits work, not loop iterations (b25d5a47)

- **Old rule.** The poor-program rule killed a program whose entries retired
  too few blocks per enter.
- **Why that was wrong here.** A straight-line trace of 160 x86 instructions
  retires only one or two blocks per enter, yet it is exactly the program we
  want.
- **New rule.** Op 84 (`WORK`) credits a trace its x86 instruction count.
  - `$UOP_POOR_WORK` (16) is the per-enter work floor.
  - `--uop-poor-work=N` tunes it. A huge N restores the old behaviour.

### 21.2 pushad/popad as micro-ops (af219050)

- **Change.** Kind 31 lowers `pushad`/`popad` to eight stores or loads plus
  the ESP adjust. Previously they were a head-unsupported decline.
- **Why it matters.** The blit opens with `pushad` and closes with `popad`,
  so every trace through either end was declined before this.

### 21.3 Trace cut exits (bc395325, `--no-uop-trace-cut`)

- **Change.** At the x86 cap, a trace now ends in a cut exit to the next
  instruction instead of declining the whole head.
- **Why.** The blit halves are ~470 instructions each, far over the cap, so
  they become chains of 160-instruction traces.
- **Accounting.**
  - A cut is not a branch. `$th_block_end` refunds it, so the branch-clock
    charge is identical.
  - The cap is still counted in x86 instructions.

### 21.4 MCOPY: coalesced load/store pairs (ae4ad127, `--no-uop-mcopy`)

- **Change.** Within one compiler block, a run of k >= 2 pairs becomes LEA,
  LEA and one op 85 (`$uc_try_mcopy`). A pair is
  `mov r,[S+ds+4i] / mov [D+dd+4i],r`, with one `r`, and `r` in neither
  address form.
- **What it preserves.**
  - **Final registers.** Every member is a `mov`, so no flag and no address
    register moves inside the run. `r` is left holding the last dword
    written, which is what the last load read.
  - **Order under aliasing.**
    - Semantics are k dwords copied forward, element by element, in x86
      order.
    - The fast arm is one `memory.copy`, taken only when both extents sit
      inside their windows and do not overlap, so the order cannot show.
    - Otherwise `$uop_mcopy_slow` copies element by element through
      `$gl32`/`$gs32`.
  - **Page safety and code-write invalidation.**
    - If a page is unmapped, or a destination page needs a store barrier,
      nothing has been written yet.
    - The run then exits to its first load's deopt stub, and threaded code
      runs every pair.
  - **Branch clock and cap.** Both are unchanged: the run stays inside one
    block, and the cap counts the member instructions.
  - **Cut boundaries.**
    - Only the first member may be a seam.
    - The run ends before the block's last instruction, so exit handling
      stays with the ordinary path.
    - No member may be an aggressive-stack forward.
- **Bug found on the way.** The COPY/FILL store window was being recorded
  read-only instead of read-write. It is fixed in the same commit.

### 21.5 Sticky hot-table slots (943c97b9, `--no-uop-hot-sticky`)

- **Problem.** The bottom-half tail (`exe+0x41de07`) never reached its
  install threshold. Its hot-table slot was evicted by a foreign EIP between
  visits, and the count restarted at zero every time.
- **Change.** In `$bx_hot_bump`, a foreign EIP now decrements a nonzero count
  (counted by `uop_hot_decays`) instead of evicting it.
- **Effect.**
  - Before sticky, c3's gameplay window was 25.96M ops with H421 at 1.68M
    (fold on) and 33.8M ops with H421 at 9.36M (fold off).
  - After it, the window is 22.13M ops with H421 693K (fold on) and 22.11M
    ops with H421 900K (fold off).
- **Known cost: compile churn.** The old reset acted as a time decay, and
  sticky counts let more lukewarm heads install:

  | game | installs sticky / old | kills | flushes |
  |---|---|---|---|
  | c3 | 1488 / 900 | 40 / 33 | 9 / 5 |
  | sc | 5972 / 833 | 2473 / 110 | 24 / 3 |
  | h3 | 1874 / 739 | 113 / 46 | 10 / 3 |

  It is time-neutral on every guard (21.8), so it stays on. A faster decay
  or periodic halving is the obvious knob if the churn ever shows up in time.

### 21.6 Cut landings are block boundaries (013ad3cf)

- **Symptom.** With cut exits on, Diablo regressed.
- **Mechanism.**
  - The cut exits land mid-way through threaded blocks in Smacker-generated
    blitter code (heap memory past smackw32, `0xac9xxx`).
  - The threaded path then publishes a block at the landing, which retires
    the covering block (one owner per byte, `$page_retire_at`).
  - The next entry from the head re-decodes the covering block, and the two
    keep retiring each other.
  - Result: 99,556 overlap retirements against 1,914 without cuts, and full
    clears rose from 9 to 16.
- **Fix.**
  - `$uc_form_trace` records each cut landing in a 256-entry table in the
    arena (`$uop_cut_note`), when trace cuts and the branch clock are on.
  - `$fuse_stop` consults it (`$uop_cut_probe`), so the threaded decoder ends
    a block at a cut landing instead of running through it.
  - `$uop_flush_all` clears the table.
- **Effect.** Retirements fall to 4,928 and full clears to 2. Diablo moves
  from +1.4% slower than the old configuration to 2.4% faster (21.8).

### 21.7 Code-page slot fold (97dda357; census refusals in a3aa6b14)

- **Problem.** The code-page bitmap slot dropped address bit 30, so DIB pages
  (guest `0x50000000`) aliased `.text`.
- **Consequence.** Every blit store into the DIB looked like a code write,
  and the census refused windows for it.
- **Fix.** Bit 30 is folded into slot bit 15.
- **Effect.** This single fix took the c3 fold-off penalty from +30% to
  +6.5% (21.8).
- **Gap, found 2026-12-14 (§55.7).** The fix left `$uop_rg_block_ok`, the
  §14 64 KB block proof, reading the unflipped group. Until 9d8fe856b, DIB
  blocks were still refused at block level: 15496 refusals in Unreal SE's
  flyby window at 0x50400000-0x506F0000. They were then proved page by page.
  The fold's gain came through the page path.

### 21.8 A/B

**c3, fold on vs fold off, by build**

| build | fold on | fold off | fold off cost |
|---|---|---|---|
| before (section 20) | 4.63 | 6.35 | +37% |
| ae4ad127 | ~5.71 | ~7.45 | +30% |
| 97dda357 | ~4.47 | ~4.76 | +6.5% |
| 013ad3cf | 4.548 | 4.590 | **+0.9%** |

**c3 on 013ad3cf, per rep**

| arm | reps | mean | vs uop |
|---|---|---|---|
| uop | 4.54 4.57 4.52 | 4.548 (with the uop2 reps) | 0 |
| uop2 (null) | 4.55 4.53 4.58 | same | band 1.3% |
| nf (`--no-fold=rect-run`) | 4.60 4.59 4.58 | 4.590 | +0.9% |
| nfns (fold off, no sticky) | 4.72 4.68 4.68 | 4.693 | +3.2% |
| retired build 4a9dc294 | 4.58 4.61 4.58 | 4.590 | same as nf |

- Frames are identical in every arm and rep, 3 shots each.
- On the retired build, the md5 of all three shots matches nf, and so does
  the census.

**Guards on 013ad3cf.** `old` means all four changes off: no trace cut,
poor-work at 1073741824, no mcopy, no hot sticky.

| game | uop | old | delta |
|---|---|---|---|
| Diablo | 90.55, 92.42 | 94.39, 93.17 | -2.4% (band 1.3%) |
| StarCraft | 16.01, 16.23 | 15.86, 16.34 | +0.1% |
| Heroes III | 53.17, 52.61 | 53.08, 52.55 | +0.1% |

- Diablo's boot phase is 21.2 / 21.4 (uop) against 23.4 / 23.0 (old).
- All guard frames are identical.

**Counters on 013ad3cf**

| game | arm | installs | kills (poor) | flushes | enters | blocks/enter |
|---|---|---|---|---|---|---|
| c3 | uop | 1488 | 40 (40) | 9 | 8.91M | 28.2 |
| c3 | nf | 1524 | 38 (38) | 9 | 8.94M | 28.2 |
| Diablo | uop | 10805 | 7763 (95) | 34 | 219.9M | 6.36 |
| Diablo | old | 2809 | 1911 (58) | 11 | 215.5M | 6.32 |
| sc | uop | 5972 | 2473 (171) | 24 | 8.42M | 21.3 |
| h3 | uop | 1874 | 113 (113) | 10 | 62.2M | 10.4 |

### 21.9 Per-site census of the blit (fold off, 013ad3cf)

| head | status |
|---|---|
| `41ceb0` | trace, 36 insns, x5 |
| `41cef6` | head-unsupported, dead (sig `0x400f7`) |
| `41cf0f`, `41d1b6`, `41d4ca` | traces, 160 insns, x5 |
| `41d7a0` | trace, 160, x5 |
| `41d7db`, `41daf3` | traces, 160, x5 |
| `41dab9` | trace, 160, x4 |
| `41ddcd` | trace, 149, x5 |
| `41de07` | trace, 137, x5 (runs through `popad`) |
| `41e007` | trace, 32, x1 |
| `41e085` (`popad`/`ret`) | declined, why 4 (no back edge), marked dead |
| `41e08a` | declined, why 3 |

- Every trace listed is a live program at exit.
- The fold-on arm has the same list, plus `41d793` and `41da8d`/`41dda1`.
  Those are the pair-fold boundaries the fold leaves behind.

### 21.10 Verdict

- **RECT_RUN is retired** (4a9dc294). Fold off sits inside the band of fold
  on (+0.9% against a 1.3% band) and the frames match.
  - Slot 427 is `$th_retired_fold`.
  - The handler, `$sprite_scan`, `$try_emit_rect_run`, `set_rect_run` and
    `--no-rect-run` / `--no-fold=rect-run` are gone.
- **All four mechanisms stay on by default.** No guard regressed outside its
  band. Each keeps its A/B flag:
  - `--uop-poor-work`;
  - `--no-uop-trace-cut`;
  - `--no-uop-mcopy`;
  - `--no-uop-hot-sticky`.
- **Left open:** the compile churn from sticky slots (21.5). Closed in
  section 22.

## 22. Hot-table aging: sticky slots with a time decay (2026-09-30, `--uop-hot-age=N`)

### 22.1 Problem

- Sticky slots (21.5) made the hot-head gate a *count*, not a *rate*.
  - A count only falls when a foreign head lands on the slot.
  - So a head entered a few hundred times across a whole run reaches the
    256 threshold eventually and installs.
- These lukewarm heads are what the churn in 21.5 was. Most are later
  retired as poor or killed by a code write:
  - StarCraft installs went from 833 to 5972;
  - Diablo from 2809 to 10805;
  - flushes about doubled everywhere.
- The old reset-on-sight gate did forget, but it also evicted Caesar's
  bottom-half tail between visits, which is why 21.5 exists.

### 22.2 Change (07c `$bx_hot_bump`)

- Every N hot-table bumps, `$bx_hot_halve` halves all 512 slot counts.
  - The clock is bumps, not wall time or batches, so it is deterministic
    under both guest clocks.
  - A head must now see about 128 entries per N bumps to install. That
    makes the gate a rate again, while a foreign head still only wears a
    count down (sticky) instead of evicting it.
- Only acts when sticky slots are on. `--no-uop-hot-sticky` is still exactly
  the pre-21.5 gate.
- Flags and counters:
  - `--uop-hot-age=N` / `set_uop_hot_age(n)`; 0 is the 21.5 behaviour.
  - `uop_hot_halvings()` counts halvings, printed on the `uop hot:` line.
  - Inherited by worker instances (`lib/worker-imports.js`).
- **Default: N = 32768 (0x8000).**
- Unit test `UOP_CASE=hot-age` in `test/test-uop-compiler.js`:
  - age 1 halves on every bump, so a 1000-trip loop never installs
    (4096 halvings, 0 installs);
  - age 0 installs it.

### 22.3 Counter sweep (one rep per age, branch clock, fixed work)

Cells are installs / kills / flushes / enters.

| game | nosticky (pre-21.5) | noage (21.5, old main) | 8K | 16K | 32K | 64K |
|---|---|---|---|---|---|---|
| sc | 1273/383/5/5.25M | 5972/2473/24/8.42M | 1699/1052/5/5.12M | 2123/1367/6/5.79M | 3107/1914/10/7.28M | 3691/2274/12/7.92M |
| h3 | 1041/99/5/61.9M | 1874/113/10/62.2M | 555/54/2/60.9M | 748/72/3/61.7M | 1196/96/6/62.0M | 1205/98/6/62.1M |
| diablo | 4252/2911/16/218.9M | 10805/7763/34/219.9M | 4805/4373/13 | 3177/2709/10/217.9M | 6660/6078/17/218.3M | 5059/4352/16 |
| c3 | 900/33/5/8.78M | 1524/38/9/8.94M | 266/18/1/7.93M | 294/21/1/8.17M | 320/23/1/8.24M | 601/36/3/8.72M |

- **4K is too aggressive.** h3's enters fell from 62M to 7.4M, and user CPU
  rose by 15%.
- **Diablo's installs are not gate churn.** They are dominated by code-write
  kills of Smacker's generated heap code: `0xc375ec` alone is recompiled
  1442-1753 times in every arm. Poor kills are 95 (noage), 49 (16K) and
  52 (32K).
- **Caesar's blit keeps compiling at 8K, 16K and 32K.** The `--uop-census`
  shows every head in 21.9 entered and live:
  - `41ceb0`, `41cf0f`, `41d1b6`, `41d4ca`, `41d7a0`, `41d7db`, `41dab9`,
    `41daf3`, `41ddcd`, `41de07`, `41e007`;
  - each with ~7K-247K entries, the same as the noage arm.
- Frames are md5-identical to the noage arm in every game at every age.

### 22.4 Timing (user CPU, fixed work, `--branch-clock`, fast-near-9tb-1, jobs 4)

**ab1: 16K vs noage, 3 interleaved reps**

| game | noage reps | mean (null band) | 16K reps | mean | delta |
|---|---|---|---|---|---|
| c3 | 9.15 9.31 9.02 | 9.16 (3.2%) | 9.30 9.28 9.33 | 9.30 | +1.5% |
| sc | 30.11 30.03 30.21 | 30.12 (0.6%) | 27.98 27.78 27.84 | 27.87 | **-7.5%** |
| h3 | 102.3 103.5 102.7 | 102.8 (1.1%) | 100.8 100.2 101.0 | 100.66 | -2.1% |
| diablo | 184.1 184.2 169.4 | 179.3 (8.3%) | 186.1 183.6 173.4 | 181.0 | +1.0% |

- Diablo's gameplay phase (batches 2900-4100) was consistently about 10%
  slower at 16K: 7.0 / 7.0 / 6.1 against 6.4 / 6.4 / 5.4.
- That prompted a run weighted toward gameplay.

**ab2: gameplay extended (`--extend=sc:3000,diablo:3000,h3:2000`), 3 reps**

| game | noage (band) | 16K | 32K | extended phase noage / 16K / 32K |
|---|---|---|---|---|
| sc | 45.39 (0.7%) | 44.05 (-2.9%) | **42.55 (-6.3%)** | ~2.0 / 2.2-2.3 (+10%) / 2.0 (flat) |
| diablo | 320.3 (5.5%) | 322.5 (+0.7%) | 317.2 (-1.0%) | 17.9 / 19.07 (+6.5%) / 18.77 (+4.8%) |
| h3 | 133.6 (6%) | 128.6 (-3.7%) | 131.6 (-1.5%) | flat (rep drift) |

**ab3c3: c3 at 32K, 4 reps.** noage 8.16 against 32K 8.17, neutral. Frames
identical.

### 22.5 Verdict

- **Default on at 32768.**
  - StarCraft: -6.3% on the extended route, -7.5% on the short one, with no
    penalty in its gameplay phase.
  - Heroes III: -1.5% to -2.1%.
  - Caesar III: neutral, with every blit head still compiled.
  - Diablo: -1.0% overall, inside its 5.5% band.
  - Installs, kills and flushes fall about halfway back toward the pre-21.5
    counts.
- 16K saves more churn, but it costs StarCraft's and Diablo's gameplay
  phases 6-10%. At that age a gameplay loop's heads get halved out of the
  table between their visits. 32K keeps StarCraft's gameplay flat.
- **Caveat.** Diablo's gameplay phase alone is +4.8% at 32K (17.9 against
  18.77). That is near its 5.5% band and within the whole run's -1.0%.
  - It is the one reading that leans the wrong way.
  - `--uop-hot-age=0` restores the 21.5 gate for any A/B that needs it.

## 23. FF /2 inline cache: measured, megamorphic sites retired, still off (2026-09-30)

### 23.1 What is there

The inline cache itself predates this section and is behind `--uop-icall`.

- **Compile time (07e).** `$uc_icall_class` / `$uc_icall_target` lower
  `call reg`, `call [reg]` and `call [base+idx*s+disp]` (never through ESP)
  as a kind-23 call to the target the slot holds at compile time.
- **Run time (07d).** The call is guarded by engine op 71, ICG (`v t cls eip x`).
  - The guard reads the slot again and compares it with the recorded target.
  - On a mismatch it leaves to `x`, *before the push*, with the entry
    flags. The threaded code then runs the call to whatever the slot holds
    now, so no side effect of the call precedes the check.
- **Plumbing.**
  - `set_uop_icall(0|1)` / `--uop-icall`, an app policy `uopIcall: true`,
    and a `lib/worker-imports.js` entry.
  - uop-game-ab arm `icall`.
  - Counters `uop_stats` 17/18 (pass/fail) and `uop_cstat` 28 (sites kept),
    plus the top-4 failing sites.

### 23.2 Unit tests (`test/test-uop-compiler.js`)

Every case is checked against threaded execution under both the block and
the branch clock: registers, flags, memory hash and every batch stop.

| case | what it covers |
|---|---|
| `icall-vtable`, `icall-reg`, `iat-call` | the hit path |
| `icall-mismatch` | the slot alternates between two callees every trip: miss, then deopt |
| `icall-rewrite` (new) | the loop rewrites the slot once, halfway through; the guard passes, then fails on every later trip |
| `icall-vptr-swap` (new) | `mov edx,[obj] / call [edx]` over two objects whose vptrs name two vtables; the object swaps every 128 trips |
| `icall-mega` (new) | the megamorphic rule at 4 fails: the site is marked, the failing program killed, and the head recompiled without the cache |
| `icall-poly` (new) | the same loop with the rule off: every guard is kept |

### 23.3 First A/B, and what it showed (ab4, 3 reps, hot age 32768)

| game | uop user | icall user | delta | counters uop -> icall |
|---|---|---|---|---|
| Rodent | 3.71 3.75 3.75 | 3.82 3.85 3.91 | +3.0% (band 1.1%) | installs 142->235, kills 38->140 (poor 131), enters 265K->300K; pass 199, fail 0; call-indirect declines 24->24 |
| c3 | 9.10 9.15 9.17 | 9.24 9.27 9.05 | +0.3% | pass 26; call-indirect 2->2 |
| sc | 27.89 28.07 27.64 | 28.83 28.98 28.71 | +3.4% | installs 3107->3288; pass 622874, fail 59314 over 51 sites; call-indirect 45->37 |
| h3 | 101.0 100.9 90.3 | 103.5 104.0 92.6 | +2.5% (consistent per rep) | pass 3457, **fail 298545**; enters 62.0M->50.3M; blocks 647M->585M; call-indirect 43->39 |

- Frames are identical in every arm.
- Blobby is not a fixed-work benchmark. Its thread tid=1 runs a bimodal
  352M or 603M blocks, and off-vs-off frames differ, so only its counters
  are usable: pass 600532, fail 5, 7 sites, call-indirect 9->7.
- **Heroes III's fails are one polymorphic site.** `0x58cd32` failed
  250,981 times and `0x4d1e23` 46,601 times. There is no
  re-specialization, so a program compiled around such a site leaves at the
  call on every trip.

### 23.4 Megamorphic sites (07d `$uop_icg_count`, `--uop-icg-mega=N`, default 32)

- **Counting.** Every ICG fail counts against its call EIP in a 256-entry
  direct-mapped table `{eip, fails}`.
  - It lives in the windows area's free `0x3400..0x3C00`, just past the cut
    table.
  - `$uop_flush_all` clears it along with the other verdicts.
- **Kill.** A fail at a site past the threshold sets a flag.
  `$th_uop_enter` sees it when the program returns and kills the program.
  - It is a kill, not a poor retirement, so the head may compile again. The
    program's enters are zeroed so neither poor test marks the head.
- **Refusal.** `$uc_decode` refuses a marked site's FF /2 (`uop_cstat` 31).
  The call goes back to the threaded code, exactly as without `--uop-icall`.
- **Exactness.** The rule changes only which programs exist, never what one
  does.
  - A stale or aliased table entry can only cost an inline cache.
  - The `uop_run` export clears the flag, since a direct test run has no
    enter op to act on it.
- **Plumbing.**
  - `set_uop_icg_mega(n)`, 0 to turn the rule off, inherited by workers.
  - uop-game-ab arm `icallpoly` = icall with `--uop-icg-mega=0`, which is
    exactly ab4's icall.
  - Counters `uop_stats` 21 (sites marked) and 22 (programs killed).
- No new engine op or compiler kind: ICG's slow path and the enter op carry
  it.

### 23.5 Second A/B (ab5: uop / icall / icallpoly, 3 interleaved reps each, hot age 32768)

| game | uop (band) | icall (rule on) | icallpoly (rule off) | icall counters |
|---|---|---|---|---|
| Rodent | 3.67 3.69 3.69 = 3.68 (0.5%) | 3.70 3.81 3.78 = 3.76 (+2.2%) | 3.73 3.74 3.89 = 3.79 (+2.8%) | no fails, rule idle; installs 142->235, poor 38->131 |
| c3 | 8.94 8.99 9.09 = 9.01 (1.7%) | 9.02 9.00 8.91 = 8.98 (-0.3%) | 8.97 9.10 8.97 = 9.01 (0%) | 8 sites, 26 passes |
| sc | 27.82 28.02 27.77 = 27.87 (0.9%) | 28.60 28.34 28.35 = 28.43 (+2.0%) | 28.47 28.37 28.50 = 28.45 (+2.1%) | **fail 59314 -> 100**; 3 sites marked, 4 kills, 35 refusals; installs 3288 -> 3119 (uop 3107) |
| h3 | 100.56 101.96 100.19 = 100.90 (1.8%) | 103.2 103.58 99.32 = 102.03 (+1.1%) | 104.83 104.23 89.62 | **fail 298545 -> 160**; 5 sites marked; **enters 62.0M -> 50.3M either way** |

- Frames are identical in every arm and rep.
- Declines of `call-indirect`, uop -> icall: Rodent 24 -> 24, c3 2 -> 2,
  sc 45 -> 39, h3 43 -> 41, Blobby 7 -> 6.
- Blobby, counters only (one rep per arm): pass 102-172K, fail 4, 5 sites.
- h3's third rep dropped for both icall arms but not for uop. Read h3
  pairwise by rep: icall is +2.6%, +1.6%, -0.9%.

### 23.6 Verdict

- **`--uop-icall` stays default-off.** With or without the megamorphic rule
  it is +2% on Rodent and StarCraft, at best neutral on Caesar III, and
  slightly worse on Heroes III.
  - Those deltas are outside the uop arm's band on Rodent and StarCraft.
- **The megamorphic rule works, but the fails were not the cost.**
  - It removes 99.8% of guard fails (sc 59K -> 100, h3 299K -> 160), and
    StarCraft's user CPU does not move.
- **The cost is what the cache does to program shape.**
  - Traces that now run through a call lengthen and multiply. Rodent
    installs 142 -> 235, and 131 of them are retired as poor.
  - Heroes III loses 19% of its enters (62.0M -> 50.3M, blocks 647M -> 585M).
    The first guess was that callee heads stop being entered because a
    caller's trace now covers them. §23.7's per-head census refutes that.
    The loss is the nocall retry declining or truncating call-headed heads
    once the icall edge makes their calls-followed region too big.
  - The `call-indirect` declines barely fall (2-6 per game), because most
    FF /2 sites that decline sit on paths the cache does not make hot.
- The rule is kept, default 32, active only under `--uop-icall`, because an
  inline cache without it is strictly worse on polymorphic code.
- **What would pay next** is not a better guard but a fix to the
  calls-followed fallback in `$uc_lower_head` (§23.7, option C). This
  section first proposed ending the trace at a hot callee instead; §23.7
  prices that at about 0.

### 23.7 Per-head census: the swallowing hypothesis is refuted (2026-09-30)

§23.6 guessed that callee heads stop being entered because a caller's trace,
grown through an icall, now covers their code. A per-head census of both arms
says no. Almost none of the loss is swallowing. It comes from the **nocall
fallback in `$uc_lower_head`**: once the icall edge makes a calls-followed
region too big, the retry without calls declines or truncates heads that
used to compile.

**Setup.** `fast-near-9tb-1`, one build (branch commit 1a729ae4 on 01e15d73).
Arms `uop` and `icall` (`--uop-icall`), same fixed work, `--branch-clock`,
`--uop-census`. The census counters match §23.5's totals exactly, and they
are identical across reruns. So the census does not perturb the run.
`--handler-hist` does perturb Rodent (see below).

#### The instrumentation

All records are behind `$uop_census`. The 07d header comment has the layout.
With the census off, the only cost is one global test per program entry.

- **Lifetimes.** Kinds 10 (live at a flush), 11 (live at exit) and 12
  (killed at a megamorphic ICG). With kinds 2 and 3 they give every
  program's final enters, blocks and work. A head's counts therefore sum
  over all its programs, including ones lost to a flush or a kill.
- **Exits.** Kind 13 carries a Misra-Gries dominant exit and the number of
  exits that landed on a trace cut.
- **Shape at install.** Kinds 14, 15 and 16:
  - 14: every call a program kept, with its target;
  - 15: the program's instructions as runs of consecutive addresses;
  - 16: every cut landing.
- **Kind 17** (head, first reason, calls followed, is-trace). It is emitted
  in `$uc_lower_head` just before the `$uc_nocall` retry. This record is what
  exposed the mechanism.

**`tools/uop-census-diff.js A.log B.log [--thread=N] [--json=F]`** joins the
two arms by head EIP and ranks heads by lost and gained enters and blocks.

- It marks a head *swallowed* when its EIP sits inside another head's arm-B
  program, that program keeps an icall or IAT site, and the other head's
  arm-A programs did not cover that EIP.
- It splits the change into classes:
  - **0**: the head installed in A; in B it was declined head-unsupported
    after a failed calls-followed attempt;
  - **a**: swallowed;
  - **b**: killed poor;
  - **c**: mega-killed;
  - **d**: lost install;
  - **e**: inside another program with no icall site;
  - **f**: new in B;
  - **g**: same program set.

Runbook:

```
node tools/uop-game-ab.js --games=h3,rodent --arms=uop,icall --jobs=2 --out=OUT --extra='--uop-census'
node tools/uop-census-diff.js OUT/h3-uop.log OUT/h3-icall.log --top=20 --json=OUT/h3-diff.json
```

#### Heroes III, main thread

| | uop | icall | delta |
|---|---:|---:|---:|
| enters | 61,991,195 | 50,278,513 | **-11.71M** |
| blocks in programs | 647.19M | 584.99M | **-62.19M** |
| installs | 1196 | 1050 | -146 |
| poor kills | 96 | 105 | +9 |
| mega kills | 0 | 5 | +5 |
| programs keeping an icall site | 0 | 20 | |

Thread 1 is unaffected: enters -0.2M, blocks +0.04M.

Top heads by enters lost, and the heads that took their place:

| head | enters uop -> icall | blocks uop -> icall | uop program | icall result | what happened |
|---|---:|---:|---|---|---|
| 0x4522f9 | 11.20M -> 0 | 44.79M -> 0 | trace/160 | declined, reason 3 after 1 | `call 0x58c380` head; nocall retry makes the head unsupported |
| 0x590061 | 3.76M -> 0 | 3.76M -> 0 | trace/17 | declined, reason 3 after 1 | `call 0x4d1df0` head; same |
| 0x59009b | 3.76M -> 0 | 15.05M -> 0 | trace/160 | trace/10, killed poor | retried after reason 8; nocall trace stops at its first call |
| 0x4c5d9b | 0.74M -> 0 | 2.98M -> 0 | trace/160 | declined, reason 3 after 1 | call head |
| 0x451e32 | 0.05M -> 0 | 0.37M -> 0 | trace/160 | not installed | |
| 0x4d4c79 | 3.72M -> 3.72M | 48.33M -> 14.87M | trace/160 | trace/74 | retry reason 1; the rest moved to 0x4d4e1c |
| 0x5977e1 | ~0 | 53.49M -> 34.63M | loop/198 | loop/198 | blocks moved to twin head 0x5977dc (+19.5M) |
| *gained:* 0x4d1df0 | 0.01M -> 3.78M | 0 -> 0 | trace/16 | trace/16, mega-killed once | the displaced callee of 0x590061, cutting at its icall 0x4d1e23 on every entry |
| *gained:* 0x4d4e1c | 0 -> 3.72M | 0 -> 37.17M | none | trace/160 | new head from the 0x4d4c79 split |
| *gained:* 0x58ccf0 | 0 -> 0.25M | 0 -> 0.50M | trace/31 | trace/31 | |

The full top-20 lists (lost and gained, by enters and by blocks) are printed
by the runbook above.

By class:

| class | enters net | blocks net |
|---|---:|---:|
| 0: call head, calls-followed failed, retry declined (4 heads) | **-15.71M** | **-51.54M** |
| a: "swallowed" | +0.25M | -14.52M, almost all 0x59009b |
| d: lost install | -0.08M | -1.89M |
| f: new in B | +3.73M | +37.50M, 0x4d4e1c |
| g: same program set | +0.06M | -31.38M, including 0x4d4c79 at -33.5M |

Calls-followed failures retried, by first reason:

| arm | 1 scan-limit | 4 no-backedge | 5 | 8 unreached-block |
|---|---:|---:|---:|---:|
| uop | 386 | 13 | 3 | 69 |
| icall | 352 | 14 | 3 | 76 |

The retry is common in both arms. What changes is *which* heads land in it:
the hot ones whose calls-followed region now runs through an icall. Class a
is a tool label, not a mechanism. 0x59009b sits inside 0x590066's arm-B
trace, but it lost its own program to a reason-8 retry that produced a poor
10-instruction trace. Heads that genuinely lost enters to a covering caller
total about 3.7K enters: 0x5998dd (3,420 enters, 6.9K blocks) and 0x4d4e63
(256).

**Mechanism.** `--uop-icall` turns FF /2 into a guarded kind-23 call. Regions
that follow calls then grow through targets they used to stop at, and more
hot heads hit scan-limit (1) or unreached-block (8). `$uc_lower_head` then
retries with `$uc_nocall=1`, which marks every kind-23 instruction
unsupported. That retry does three things:

1. It declines, as head-unsupported (reason 3), any head whose own
   instruction is the call: 0x4522f9, 0x590061, 0x4c5d9b.
2. It truncates other heads at their first call: 0x59009b becomes a poor
   trace/10, and 0x4d4c79 splits.
3. It pre-empts §16's span-halving retry, which only runs while the error
   is 1.

#### Rodent

| | uop | icall | delta |
|---|---:|---:|---:|
| enters | 265,075 | 300,362 | +35,287 |
| blocks in programs | 2.44M | 2.23M | -0.21M (-8.7%) |
| installs | 142 | 235 | +93 |
| poor kills | 38 | 131 | +93 |
| programs keeping an icall site | 0 | 14 | all tiny, mostly poor |
| compiled instructions / uops | 6006 / 28615 | 10744 / 53969 | about 1.8x |

- Nothing in Rodent is hot. The top-20 lists are all under 0.01M enters per
  head.
- Swallowing and option A are worth 0 here.
- The extra poor kills: 89 of 95 are not retry-related, and 54 of those are
  heads that are new in the icall arm. They sum to -156K blocks. Most are
  programs that exit at or below their head on the first ret-type exit.
- Retries by first reason: uop 1:9, 4:4, 8:6; icall 1:25, 4:7, 8:17.
- The execution shift is 0.2M blocks, which is too small to cost +2%. The
  cost is consistent with compile-side work: nearly twice the compiled
  volume, 103 more compile attempts, and 93 more installs that are then
  killed. That is not measured.

#### Connection to CPU (H3, `--handler-hist --handler-hist-thread=0`)

| | uop | icall | delta |
|---|---:|---:|---:|
| threaded ops | 1,186.03M | 1,456.69M | +270.7M (+22.8%) |
| threaded block entries | 464.07M | 533.98M | +69.9M (+15.1%) |
| blocks inside programs | 647.2M | 585.6M | -61.6M |
| H470 `uop_enter` dispatches | 116.6M | 135.4M | +18.8M |
| H39 `call_rel` | 48.1M | 67.5M | +19.4M |
| H45 `block_end` | 40.1M | 59.2M | +19.1M |
| H42 `ret_imm` | 25.3M | 36.5M | +11.2M |

- The hist runs installed 876 and 907 programs, against the census's 1196
  and 1050. Their enters and blocks still agree with the census within 0.5%.
- Threaded plus program blocks is roughly conserved (+0.75%): the work
  the tier stopped covering is run by the threaded interpreter instead, at
  about 3.9 extra threaded ops per moved block.
- The blocks that gained threaded entries are exactly the lost programs'
  bodies:
  - 0x58c380, 0x58c395, 0x58c3e5 and 0x58c3eb, +11.9M each (the callee of
    0x4522f9);
  - 0x4522fe, +11.15M;
  - 0x5900ab, 0x5900b2 and 0x5900e5, +3.7M each;
  - 0x4d1df0 and 0x58ccf0, +3.7M.
- `uop_enter` dispatches *rise* while program enters fall. The failed-install
  heads keep probing the tier from threaded code.
- The census run's own single-run, loaded-box timing had icall at +1.9%
  gameplay and +3.0% for the whole run. That agrees in sign with §23.5 and is
  not a measurement.

On Rodent `--handler-hist` changes tier behaviour: both arms install 86
programs, and the icall effect disappears. The Rodent hist pair is therefore
unusable, and Rodent's CPU claim rests on the census alone.

#### Verdict and what to change

- **Swallowing is not the mechanism.**
  - The measured cost of callee heads covered by an icall caller's trace is
    about 3.7K enters on H3 and 0 on Rodent.
  - H3's -11.7M enters and -62M blocks are the nocall-retry fallout above.
  - Rodent's +2% is compile churn from 93 extra short-lived installs.
- **Option A** (end a trace at a guarded call whose target is already a hot
  head) prices at **about 0 on both games**.
  - It targets the covering, which costs nothing measurable.
  - It could help only indirectly, by shrinking the regions that hit
    scan-limit. That is a blunt form of option C and is not measured.
- **Option C** is the lever; it is not implemented. When a calls-followed
  attempt fails, `$uc_lower_head` should:
  - retry first with only the icall sites as the edge (keep E8 calls
    followed), and/or halve the span, before falling back to nocall;
  - never let the nocall retry decline a head whose own instruction is
    the call.

  The upper bound is the icall arm back at the uop arm's program coverage on
  H3: about +11.7M enters and +62M program blocks, and 62-70M fewer threaded
  block entries. That removes the +22.8% threaded ops seen above. Whether the
  inline cache then turns positive is a separate question; §23.5's A/B would
  have to be rerun.
- `--uop-icall` stays default-off.

## 24. Retry ladder: calls-followed failures no longer fall straight to nocall (2026-11-06, default on)

§23.7's option C, implemented in `$uc_lower_head` (07e). It ships in the
default build as mask `$uc_ladder` = 7. `--no-uop-retry-ladder` (mask 0)
restores the pre-§24 order exactly, and `--uop-retry-ladder=N` selects
rungs one at a time.

### 24.1 What it does

When a calls-followed attempt fails, the compiler now tries these in order
before it gives up on following calls (`$uc_nocall` mode in brackets):

1. **icall cut** (mask 1, mode 1). Retry with only the FF /2 inline-cache
   sites as the region's edge. E8 calls are still followed. This runs only
   when the scan actually met such a site.
2. **halve first** (mask 2, mode 0). Halve the span with calls still
   followed, on scan-limit (1) or unreached-block (8). The old order halved
   only after the nocall retry, and only on reason 1.
3. **nocall keeps the head's own call** (mask 4, mode 2). The nocall retry
   cuts every call except the head instruction's. So a head that *is* a
   call compiles with its callee followed, instead of declining as
   head-unsupported (reason 3).

Census kind 18 records which rung ended the ladder. `uop_cstat` 32-36 count
the rungs, run.js prints them as a `uop ladder:` line, and
`tools/uop-census-diff.js` prints "ladder endings" per arm. The new
uop-game-ab arms are `ladder`, `noladder`, `icladder`, `icnoladder`,
`ladhalve`, `ladhead` and `ladicut`. `--trim=GAME:N` ends a route early so a
timed run fits the 30 s cap.

### 24.2 Unit tests

`test/test-uop-compiler.js` has one case per rung, each with an old-order
control, run on both clocks:

- `ladder-halve`: the old order loses the head as no-backedge.
- `ladder-icut`: the old order enters 0 times.
- `ladder-head-call`: the old order declines head-unsupported.

The suite passes in full on main ed1aa7e6 plus the ladder.
`movsd-nfs-record-loop` and `nobump-mark`, flagged as at risk when this work
was paused, pass under mask 7.

### 24.3 Counters and frames (fast-near-9tb-1, i9-9900K, Node 20.11.1, one build, `--branch-clock`, `--uop-census`)

The box built the same wasm as the laptop: sha256 `a8c622f8...`, identical.

**Heroes III, main thread:**

| arm | program enters | program blocks | installs | poor | gameplay guest s (4100..5101) | ladder endings |
|---|---:|---:|---:|---:|---:|---|
| noladder | 62.08M | 647.6M | 1044 | 95 | 7.4 | nocall 308, failed 94 |
| ladder | 61.96M | 649.7M | 1034 | 91 | 7.4 | halved 111, nocall-head 52, nocall 166 |
| icnoladder | 63.31M | **456.5M** | 1699 | 538 | **17.9** | nocall 458, failed 100 |
| icladder | 62.11M | **671.7M** | 1252 | 118 | 7.4 | halved 164, icut 41, nocall-head 63, nocall 211 |

- Final frames are identical in all four arms.
- Gameplay times come from concurrent census runs (jobs=4), so they are
  not a timing. A 2.4x gap is still unambiguous.
- **The §23.7 call heads install again.**
  - The work 0x4522f9 carried under uop (11.15M enters, 44.6M blocks) is
    entered at 0x4522f6, three bytes earlier, on today's main. In
    icnoladder that head is declined (reason 4 after 1). In icladder it is a
    trace/160 with 11.15M enters and 44.6M blocks.
  - 0x590061 goes from decline 3 to trace/17 (3.72M enters), and 0x4c5d9b
    from decline 3 to trace/160 (0.74M).
  - The H3 icall arm therefore ends with 24M *more* program blocks than
    plain uop, where before it had 191M fewer.
- With icall off, the ladder moves 0x4522f9's work to a trace headed at the
  caller 0x4521db (11.20M enters, 56.0M blocks). Net program blocks change
  by +2.1M.

**StarCraft (main + tid 2):**

- Frames are identical in all four arms.
- Ladder vs noladder: installs 2979 -> 2832, main blocks 169.6M -> 172.1M.
  Rungs: halved 93, nocall-head 30.

**Rodent:**

- Frames are identical in all four arms.
- icnoladder -> icladder: program enters 284K -> 411K, blocks 2.20M -> 3.19M
  (uop: 2.45M).

**Caesar III:**

- Program enters 32.3M -> 39.0M with the ladder, and installs 432 -> 464.
- Frames differ, but this is not a ladder fault:
  - `off` already differs from `noladder` on city.png and city-later.png,
    and `noladder` and `noladder2` are identical. So c3 is not clock-exact
    across tiers on main (the fold families that §8 notes do not charge
    trips under `--branch-clock`).
  - Ladder vs noladder: city.png is identical. name.png differs by a 4x2
    caret, and city-later.png is a later simulation frame. Both are timing
    divergence of the same kind.

**Diablo:** stopped. The census run reached batch 1080 of 4100 in 70
minutes on this box.

### 24.4 Timing (fast-near-9tb-1, quiet, load 1.0-1.2)

The method:
- one run at a time, under `/tmp/wine-assembly-diablo-benchmark.lock`;
- arm order rotated every rep;
- fixed work, process user CPU (`/usr/bin/time -p`);
- band = (max - min) / median.

| game | noladder | ladder | icnoladder | icladder |
|---|---|---|---|---|
| Rodent, whole run, n=7 | 4.79 [4.77..4.84] band 1.5% | 4.79 [4.76..4.83] **0.0%** | 4.87 [4.84..4.94] **+1.7%** | 4.81 [4.77..4.85] **+0.4%** |
| sc `--trim=sc:2800`, n=5 | 27.71 [27.54..27.73] band 0.7% | 27.89 [27.83..28.13] **+0.6%** | 27.19 [27.13..27.32] **-1.9%** | 27.93 [27.79..28.43] **+0.8%** |

- **Rodent.** The ladder is neutral. It recovers icall's loss: +1.7%,
  outside the band, becomes +0.4%, inside it.
- **StarCraft.** This run is boot-dominated: gameplay 1750..2800 is 0.8 s of
  guest time.
  - The ladder costs +0.6%, and the ranges do not overlap. That is the
    price of the extra compile attempts (halving retries) during boot.
  - icnoladder at -1.9% reverses §23.5's +2.0%, which was a full route on
    another box. This is one window on one box; it is not read as an icall
    win.
- **Heroes III and Caesar III** were not timed. Their routes run about
  130 s and 70 s, over the 30 s cap. Their counters are in §24.3.

### 24.5 Native code

Native code was not captured. The ladder changes which programs are
compiled, not how they run:
- 07d's source diff is a comment;
- the engine ops and lowering are unchanged;
- 07e's change is confined to `$uc_lower_head`, `$uc_form_loop`'s call
  classification and new counters.

The disassembly rule in CLAUDE.md applies to runtime code-shape variants.

### 24.6 Verdict

- **The ladder stays on (mask 7).**
  - It is neutral on Rodent and on H3 gameplay, and it adds coverage on
    H3, StarCraft and c3.
  - It costs +0.6% on StarCraft's boot-heavy window.
  - It is the prerequisite for `--uop-icall`: without it, icall loses 29%
    of H3's program blocks and runs gameplay 2.4x slower.
- **`--uop-icall` stays default-off.** With the ladder it is at parity, not
  a win: Rodent +0.4%, sc +0.8%, H3 gameplay 7.4 s vs 7.4 s.
- **What is left:**
  - a timed H3 gameplay comparison that fits the cap (it needs a cheaper
    way into the adventure map);
  - pricing StarCraft's boot compile cost per rung (`ladhalve` / `ladhead`
    arms);
  - Diablo counters on a faster box.

## 25. `--uop-sse-native`: hot SSE forms as native 07d ops, and ladder bit 8 (2026-11-26, default off)

Evidence: `scratch/runs/20261126-uop-sse-hd/`. Branch `opt/uop-sse`.

### 25.1 What `--uop-sse` already did, and what it left

- `--uop-sse` (kind 34) admits SSE into compiled programs. It does not
  compile them:
  - op 108 SSER (register form) `call_indirect`s the threaded handler;
  - ops 109/110 SSEM/SSEMS check the memory window and then do the same.
  Every SSE instruction still pays a handler call plus its decode-word
  unpacking.
- `--sse-fast` (handlers 502-511) makes the *threaded* handlers cheaper. It
  does not change what the uop tier emits.
- On Spelunky HD (GameMaker:Studio runner), thread T1 is the audio mixer.
  It is a float loop of MOVSS / CVTSS2SD / ADDSD / MULSD / CVTSD2SS /
  CVTTSS2SI / ANDPS, and it dominates CPU. The T1 window (batches
  213550-237550) on the box, in threaded ops:
  - off: 756.5M;
  - `--uop-sse`: 175.3M;
  - `--uop-sse-native`: 175.3M, the same coverage with cheaper ops;
  - native plus ladder 15: 6.45M (−99.1%). The remaining T1 declines were
    `loop-too-big`: the mixer's outer loop exceeds UC_MAX_LOOP once its SSE
    is admitted.

### 25.2 What was added

- **07e** (`$uc_sse_sub`, `$uc_ssen_op`, a change in `$uc_sse_insn`):
  - When `$uc_sse_native` is set, a kind-34 site whose subop and form map
    to a native op is emitted as ops 120-142 instead of 108/109/110.
  - Register forms are `uc_o2`/`uc_o3` with XMM offsets. A GPR operand goes
    through the normal aR register mapping.
  - Memory forms keep 109's 32-byte layout, with the subop in code bits
    8-15.
  - An imm8 form declines to 108/109.
  - Ops:
    - 120 MOVSS rr, 121 MOVSD rr;
    - 122 CVTSS2SD, 123 CVTSD2SS;
    - 124 CVTSI2SD, 125 CVTSI2SS;
    - 126 ADD/MUL/SUBSD, 127 ADD/SUB/MUL/DIVSS;
    - 128 MOVAPS, 129 ANDPS/ANDNPS/ORPS/XORPS group;
    - 130 MOVD x←r, 131 CVTTSD2SI;
    - 132 CVTTSS2SI;
    - 133 COMISS/UCOMISS/COMISD/UCOMISD;
    - 142 MOVSD xmm←xmm, high-preserving;
    - loads 134 MOVSS, 136 MOVSD, 138 MOVUPS/MOVAPS, 140 ss arith m32,
      141 CVTSS2SD m32;
    - stores 135 MOVSS, 137 MOVSD, 139 MOVUPS/MOVAPS.
  - Counter: `uop_cstat 38` counts native sites and prints as
    `uop sse: sites=… native=…`.
  - Exports `set_uop_sse_native` / `get_uop_sse_native` (with a flush).
  - Host plumbing: `--uop-sse-native`, `?uop-sse-native`, and inherited by
    worker threads.
- **07d** (`$uop_fast`): one arm per op. Each mirrors the 06c handler it
  replaces and calls the same helpers:
  - `$sse_promote_bits`, `$sse_demote_bits`, `$sse_sd_arith`,
    `$sse_compare_flags(_f64)`, `$sse_cvtt_*`;
  - ss arithmetic keeps the operand in an f32 local, so an sNaN is never
    quieted by a promote.
  - Memory arms reuse 109's window guard. A miss goes `br_if $svc`, and
    `$uop_run` services 134-141 as it does 109/110.
- **Ladder bit 8** (`--uop-retry-ladder=15`): `$uc_halve_on` also halves
  the span on `loop-too-big` (err 5). The old ladder retried only the other
  failure classes.
- The callback-ownership census needed a review step
  (`tools/callback-ownership-reviews/…-uop-sse-native-20261126.json`)
  because `$uop_fast`, host.js and worker-imports.js changed.

### 25.3 Exactness

- `test/test-uop-compiler.js` runs each program in the uop tier and
  threaded, and compares registers, flags, XMM and memory bit for bit:
  - `ssen-scalar-ss`: 18 sites, 13 native;
  - `ssen-scalar-sd`: 18 sites, 11 native;
  - `ssen-packed`: 20 sites, 6 native;
  - `ssen-mix`: Spelunky's mixer shape plus every native form, 37 sites,
    36 native;
  - `ssen-mix-wide`: F64 specials;
  - `ssen-mix-fast`: under `--sse-fast`;
  - `sse-mix`: 108/109 only;
  - `ladder-loop-big`: compiles with ladder 15;
  - `ladder-loop-big-old`: still declines with mask 7.
- Inputs cover:
  - qNaN, sNaN and both-NaN operand order;
  - ±0 and ±inf;
  - f32 and f64 denormals, including demote-to-denormal;
  - 0.5 / 1.5 / 2.5 rounding ties;
  - cvtt out-of-range (the integer indefinite);
  - inf−inf and 0·inf (the default NaN);
  - unordered COMISS.
- Whole file: 335 ok. `test-sse-fast-handlers` 528 ok,
  `test-dispatch-macro` ok.
- Mutation probes:
  - MOVSS load that does not zero bits 32-127: **caught**;
  - plain `f64.add` in place of `$sse_sd_arith`'s NaN rules: **caught**;
  - CVTSD2SS as bare `f32.demote`: **not caught**. Wasm's demote already
    matches SSE for every input tested, so the helper is kept for
    threaded parity, not because a test proves it is needed.

### 25.4 Timing (box, fixed work, whole-run user CPU)

- Box: 4-core AMD EPYC (family 26), Node v24.22.1, load ≈1.1 (one run at
  a time).
- Branch wasm `f04724a5…`; main wasm `d2f8ae5c…` (bc5f3b2fb).
- Spelunky HD gameplay spec: 237550 batches, 5 rounds of 7 arms,
  interleaved.
  - Every run ended on frame sha `28aa1728c441e8b2` with 84 presents.
  - Control = off + off2 + main, n=15. Null band (spread of the three
    control medians): whole run 3.4%, T1 window 5.5%.

| arm | flags | whole-run user (median s) | vs control | T1 window user (s) | vs control |
|---|---|---|---|---|---|
| off | (branch, SSE off) | 79.53 | +1.6% | 11.737 | +4.4% |
| off2 | (repeat) | 76.90 | −1.7% | 11.130 | −1.0% |
| main | main build | 78.26 | 0 | 11.244 | 0 |
| sse | `--uop-sse` | 72.00 | −8.0% | 10.876 | −3.3% |
| ssel | `--uop-sse --uop-retry-ladder=15` | 72.20 | −7.7% | 10.696 | −4.9% |
| native | `--uop-sse --uop-sse-native` | 66.99 | **−14.4%** | 9.219 | **−18.0%** |
| nativel | native + `--uop-retry-ladder=15` | 63.55 | **−18.8%** | 8.724 | **−22.4%** |

- In every round, every native and nativel run is below every control run.
  - Worst nativel (67.71) < best control (73.83).
  - Worst native (68.69) < best control.
- Ladder bit 8 on its own (ssel vs sse) is inside the band. It pays only
  once the SSE ops are native: nativel vs native is −5.1%.
- Non-SSE control, COMI demo (sse sites=0): 4 arms × 10 reps. Control
  band 0.7%; nativel −0.7% whole, −1.0% window. Neutral.
- Other SSE apps:
  - crimsonland and pocket_tanks stop at boot on the box, because the
    gitignored `test/binaries/dlls` is missing there. They ran 71 and 200
    batches, with 0 and 5 sites. Their counts are uninformative.
  - BW2Demo (160k static SSE sites) is too heavy for this pass.
  - Oni's registered exe has 0 sites.

### 25.5 Native code

Arm64 V8 15.4 (TurboFan) and SpiderMonkey 155 (Ion), `$uop_fast` =
function 1547 (from `build/watx-facts.json`):

- **Memory arms** (both engines): the 109 window guard, then a direct
  load/store with no call.
- **ss arithmetic** (both engines): inline `fadd`/`fsub`/`fmul`/`fdiv s`.
- **cvt and sd arithmetic:** V8 inlines the promote, demote and sd-arith
  helpers. Ion keeps one `bl` each, which replaces 108's `call_indirect`
  into a handler that made the same call.
- Ion spills `$pc` to a frame slot per arm. This is pre-existing (the x87
  arms do the same).

**Missing:** x86-64 captures for both engines. The box has no jsvu
engines.

**Tool bug found:** `tools/wasm-native.js --func` and `tools/func-index.js`
name functions from `combined.wat`, whose order no longer matches the WATX
compiler's, so `--func='$uop_fast'` picks the wrong function. Use `--index`
from `watx-facts.json`.

### 25.6 Verdict

- **Proposed default-on:** `--uop-sse --uop-sse-native` plus ladder mask 15.
  - Exact on the bit tests and on Spelunky's frame hash.
  - −18.8% whole-run CPU on Spelunky HD, far outside a 3.4% band.
  - Neutral on a non-SSE app.
- Flipped on main 2026-12-12 (§43), after the checks below. Before flipping:
  - x86-64 disassembly;
  - one more SSE-heavy app that reaches gameplay (crimsonland with the
    dlls, or a BW2 segment);
  - a check of ladder bit 8 on the ladder corpus from section 24 (H3,
    StarCraft, c3), since bit 8 changes what compiles everywhere, not
    only SSE.

## 26. Engine profile: dispatch spills, vreg traffic, and what to build next (2026-12-08)

Profile and disassembly only; nothing here is landed. Evidence:
`scratch/runs/20261208-uop-engine-profile/` (`result.json`, `hot-loops.md`,
`heads-table.md`, `native/`, `census/`, `prof/`, `timing/`, `variants/*.patch`).
Base commit eb3d51490. Workloads, identical on both machines:

- H3 demo save load (batches 5320–5540) and End Turn (4742–4940), from a
  batch-4700 map snapshot;
- Spelunky Classic gameplay, `--branch-clock`, batches 28500–28899 (the rtd
  route at b=28900).

Native code: `tools/wasm-native.js --index` on `$uop_fast` (index 1642),
walked per arm by the evidence dir's `uop-native-arms.cjs`. Engines: V8
TurboFan (laptop Node 24.21.0 / V8 13.6.233.17, box Node 24.22.1, same V8)
and SpiderMonkey Ion (laptop JS shell C155, box C163; the shells differ).
Arm64 = M1 laptop, x64 = an AMD EPYC 4-vCPU ascii.dev box. Module sha256 values
are byte-identical on both machines.

### 26.1 Variants

| variant | change to `$uop_fast` | sha256 |
|---|---|---|
| ctl | none | 065bad1a…58f6 |
| nohist | `$uop_hist_on` test and `$uop_hist_note` call removed from the head | c03140d1…5086 |
| nocall | nohist + 108/109/110 (legacy SSE helper calls) routed to `$svc` | 052709be…400f |
| nocall2 | nocall + 82 COPY, 83 FILL, 85 MCOPY routed to `$svc` | 685bedb4…fab7 |
| callsafe | the 3 explicit calls wrapped with `$pc`/`$budget` save/reload (toyvm's fix) | e5cb19a2…8503 |
| census | per-dispatch shadow counter (measurement only) | 15d2f65b…94f2 |

`memory.copy`/`memory.fill` are calls too: Ion lowers them to instance calls.
That is why removing the three explicit calls is not enough.

### 26.2 Dispatch head and spills (#3)

Head = instructions from the loop top to the indirect jump on the hist-off
path. A full transition (arm body + head) is the cost of one µop.

| engine / arch | ctl head | `$pc` in ctl | best variant | its head | `$pc` there |
|---|---|---|---|---|---|
| Ion arm64 | 13 (3 hist, 1 stack reload) | spilled: stored in every arm, reloaded in the head | nocall2 | 9 | register, 0 stack accesses in the loop |
| V8 arm64 | 26 (inlined hist table) | spilled; memory base reloaded from the stack | nohist | 13 (2 are padding movs) | register |
| Ion x64 | 12 (`mov -0x4(%rbp),%edi`) | spilled | nocall2 | 9 | **still spilled** (register pressure, no calls left) |
| V8 x64 | 19 | spilled | nohist | 8–9 | register (rdi/eax) |

toyvm's E1 loop engine is 11 (arm64) / 12 (x64) and threaded is 33/38, so
the wine-assembly head matches E1 once the hook is out.

A full transition for MOVI / ADD / LD32 / ST32:

| config | ctl | best variant |
|---|---|---|
| arm64 Ion | 21 / 26 / 38 / 39 | nocall2: 16 / 21 / 33 / 34 |
| arm64 V8 | 32 / 36 / 46 / 46 | nohist: 19 / 23 / 33 / 33 |
| x64 V8 | 25 / 29 / 39 / 39 | nohist: 13 / 17 / 27 / 27 |
| x64 Ion | — | nocall2: 15 / 19 / 29 / 29 |

x64 Ion ctl has no row: its jump table did not pass the analyzer's strict
validation; its head listing is in the evidence dir.

Ion does not fold operand offsets into the load (`add x16` + `ldr`), while V8
does, so a vreg access costs about 3 instructions on Ion arm64 and about 2 on
V8.

Weighted by each workload's dynamic op mix, in instructions per µop:

| workload | arm64 Ion ctl → nocall2 | arm64 V8 ctl → nohist | x64 V8 ctl → nohist |
|---|---|---|---|
| H3 load | 30.4 → 24.5 | 39.4 → 26.5 | 32.1 → 20.2 |
| H3 End Turn | 34.3 → 30.6 | 43.5 → 32.0 | 36.7 → 26.6 |
| Spelunky | 42.4 → 43.3 | 53.3 → 43.1 | 47.7 → 39.4 |

Spelunky on Ion does not improve: the x87-heavy arms got longer when `$pc`
took a register.

Window CPU on the box (x64 V8, `--cpu-window`, user+sys, interleaved;
ctlB = the same ctl module, used as the null band):

| arm | H3 load n=12 | H3 End Turn n=12 | Spelunky n=6 |
|---|---|---|---|
| ctlB (null) | −1.5% | +0.5% | +0.15% |
| nohist | −4.2% | −3.2% | −0.75% |
| nocall2 | **−6.8%** (paired −6.4%) | −2.8% (paired −3.0%) | **−2.0%** (paired −2.6%) |
| callsafe (n=6) | +3.4% | +3.6% | +1.4% |

All arms did the same work (identical blocks and API counts). The H3 windows
are about 1 s, so the per-rep spread is wide (±10%); only H3 load and Spelunky
nocall2 sit clearly outside the null band.

**Verdict #3.**

- **callSafe: no-go.**
  - It does not stop Ion from spilling, because memory.copy/fill are still
    calls.
  - It makes V8 worse: 146 stack loads on arm64.
  - It measured no gain.
- **Instead: take `$uop_fast` call-free — go.** That means hook out, plus
  108/109/110 and COPY/FILL/MCOPY moved to `$svc`. Those ops are below 0.01% of
  executed µops on these workloads.
  - The hist hook alone costs 13 instructions per transition on V8 arm64, 12 on
    V8 x64, and 3 on Ion. On V8 it also forces the `$pc` spill.
  - Expected: −6% H3 load, −3% End Turn, −2% Spelunky.
  - Ion x64 still spills `$pc`. That is a register-pressure problem that no
    call removal fixes.
- Keep `--uop-sse-native` arms call-free when #5 flips: an Ion `bl` there
  brings the spill back.

### 26.3 Vreg traffic and promotion (#1)

From the census build (x64 Node; H3 coverage 70% / 45% because programs
flushed inside the window are lost):

| | H3 load | H3 End Turn | Spelunky |
|---|---|---|---|
| µops in window | 392M | 409M | 1.58G |
| µops per enter | 513 | 367 | 186 |
| vreg accesses / µop | 2.19 | 2.14 | 1.99 |
| of which GPR | 1.31 | 1.20 | 1.19 |
| GPR reads that reload a reg already read in the same straight run | 42% | 47% | 62% |
| memory µops | 21% | 28% | 44% |
| hottest GPRs | ECX 29%, EDX 19%, EAX 14% | ECX, EAX, EDX | ESP 25%, EAX 20%, ECX 17% |
| net accesses removed per µop, promoting k = 1 / 2 / 4 / 6 regs | 0.50 / 0.76 / 1.06 / 1.20 | 0.42 / 0.68 / 0.99 / 1.12 | 0.39 / 0.63 / 0.93 / 1.07 |

Vreg operand handling is about 2 instructions per access (V8) to 3 (Ion
arm64). With 2.0–2.2 accesses per µop, that is 4–7 of the 20–43 instructions
per µop: about 15–25% of the engine's instructions.

Promoting 4 regs removes about 1 access per µop. That is 8–13% of engine
instructions on H3 and 5–7% on Spelunky. `$uop_fast` is 44–54% of window CPU
(box V8 profile).

That gives an upper bound of about 4–7% on H3 and 2–3% on Spelunky. Instruction
count is not time, though. The hook removal deleted 37% of V8 x64's engine
instructions on H3 load but bought 4.2% of window CPU. Scaled the same way,
promotion is worth about 1–2% on H3 and below 1% on Spelunky.

toyvm's −22% (V8) / −14% (Ion) came from an engine whose µop costs 11
instructions, so vreg traffic was most of it. Here it is a fifth.

Promotion also conflicts with the operand model: an operand is an absolute
vreg address, `load(load(pc+k))`. Promotion needs either per-register opcode
variants or per-operand dispatch, which already lost in 07c. It also needs
write-back on every exit, service op and SMC re-guard.

**Store-forwarding.** The only narrow vreg store is 107 XFNSTSW
(`i32.store16` to EAX). Spelunky executes 6.7M of them; 3.7M are followed
within 3 µops by a 32-bit EAX read: head 0x87f28a = supersound 0x1001d28a,
`fcom / fnstsw ax / test ah,0x41`. That is about 0.2% of the window even at
about 12 cycles each, so it is not worth a dedicated fix; store the whole of
EAX if the arm is touched anyway. H3 has none.

**Verdict #1: no-go now.** Revisit only as a few specialized hot ops after
the cheaper items below.

### 26.4 Hot loops

Per-head tables: guest x86, µop sequence with counts, and native instructions
per µop for each engine/arch. They are in `hot-loops.md` and
`heads-table.md`. Native instructions per µop for the main heads:

| workload | head | share | what | arm64 Ion ctl | arm64 V8 nohist | x64 V8 nohist |
|---|---|---|---|---|---|---|
| H3 load | 0x5977dc | 61% | inflate bit loop | 30.5 | 26.6 | 20.3 |
| H3 load | 0x594b03 | 6.5% | adler-style unrolled sum | 28.8 | 25.1 | 19.1 |
| H3 End Turn | 0x5977e1 | 16% | inflate | 30.4 | 26.6 | 20.3 |
| H3 End Turn | 0xcba6d6 | 7.5% | x87, 60% memory µops | 53.2 | 56.4 | 54.9 |
| Spelunky | 0x8731b0 | 11% | supersound mixer x87 | 60.2 | 66.0 | 66.1 |
| Spelunky | 0x8729cb | 9.5% | mixer integer | 36.5 | 33.3 | 27.9 |

The adler loop is guest `xor edx,edx; mov dl,[edi+k]; add esi,edx;
add ecx,esi`. That lowers to 6 µops per byte (MOV t←EDX, XOR, LDX8U,
MERGE8L, ADD, ADD): about 1.5 µops and 29–43 native instructions per guest
instruction. The zero idiom alone is 3 of those µops.

### 26.5 Other measured points

- **Neon (a), the hist check.** The cost is in 26.2: 3 instructions on Ion,
  12–13 on V8 plus the spill it forces; −3 to −4% on H3.
- **Neon (b), window loads.** An LD32/ST32 transition is ADD + 10
  instructions: the window slot loads (lo/span/delta) and the compare. Weighted
  by 21% / 28% / 44% memory µops, that is about 2 / 3 / 4.4 instructions per
  µop, or 8–10% of engine instructions on V8, highest on Spelunky.
  - Caching the hot window in locals is a better first lever than GPR
    promotion for Spelunky.
  - It adds loop-carried locals, so do it after the call-free change.
- **Fused flag µops (#2).** ALU→REC pairs are ≤1% of µops (1.0 / 0.5 / 0.3%);
  07e's flag forwarding already removed them. toyvm's 21% does not transfer.
- **Zero-idiom fold (new).** `xor r,r` lowers to MOV+XOR. Followed by a byte
  load into r, it also takes a MERGE8L. Folding into one zero-extending
  load/mov removes 11.5% of H3 load µops, 7.3% of End Turn and 1.2% of
  Spelunky. Compiler-only.
- **Formation cost (Codex point 4).** `$uop_try` inclusive is 9.6% of the H3
  load window, 13.5% of End Turn and 0.1% of Spelunky.
  - H3 load split: block/trace scan 6.4% (`$uc_form_loop` self 5.4%), decode
    2.2%, try/install 0.9%, emit/encode 0.5%, liveness 0.3%, lowering 0.1%.
  - So the cost is re-scanning and re-decoding, not lowering or encoding.
  - It matches the arena churn the census saw: programs replaced within the
    window.
  - Samples cannot separate failed retries from successful compiles; that needs
    a counter.
- **Other window costs.** `$heap_alloc` was 7.4% of H3 load at eb3d51490;
  ea02b5f23 (heap-bins) has since cut it to 0.3%. The FPU helpers are 8.4% of Spelunky and 4.9% of End
  Turn.

### 26.6 Recommended order

1. **Call-free `$uop_fast`**, as one change: hook compiled out or moved to a
   profiled copy, plus 108/109/110/82/83/85 moved to `$svc`. It replaces #3
   and gates everything that adds loop-carried locals.
2. **Zero-idiom fold**, plus the formation-cost work (scan/decode reuse, and
   #4 side exits at unmodelled terminators). These are compiler-only and
   independent of 1. **§32:** the formation cost was mostly a stale-stamp
   flush that recompiled every head, not scan reuse. That fix landed. The
   fold cuts executed µops by 10.2% / 8.4% / 2.3% but is not faster on
   Spelunky yet, so it is not landed. #4 is still open.
3. **#5 `--uop-sse-native` flip.** Independent, but its arms must stay
   call-free on Ion (inline or `$svc`), otherwise it undoes 1.
4. **Window caching** (Neon b), then x87 body work for Spelunky's mixer.
   Neon's audit says #6's island body has already landed; what remains is the
   in-trace x87 arms at 53–66 instructions per µop.
5. **#2** only by enabling the existing 144–146 if a measurement shows a
   gain.
6. **#1 promotion** last, at most 1–2 regs via specialized ops. EAX
   promotion must handle XFNSTSW's narrow store.

Not re-measured here: toyvm's E1 numbers, callSafe step and "loop + 4 locals"
(0.50 vs 0.64 ns V8, 0.79 vs 0.92 Ion) are cited from
`docs/uop-baseline-tier-design.md` §2 and the toyvm notes.

## 27. Call-free `$uop_fast` landed; window slots in locals measured and left out (2026-12-08)

Evidence: `scratch/runs/20261208-wa-uop-locals/` (`result.json`, `box/`
scripts and timing summaries, `native/` and `native-c1/`, `modules/`,
`variants/wc-on-c1.*.diff`). Base c53aabb7a.

### 27.1 What landed (default, no bit)

§26.6 item 1, as one change. The loop is the `uop-fast-loop` macro, expanded
twice:

- `$uop_fast`, what `$uop_run` runs. It has no `$uop_hist_note` test at the
  dispatch head. 82 COPY, 83 FILL and 85 MCOPY use `memory.copy`/`fill`,
  which both engines lower to instance calls. 108 SSER and 109/110 SSEM(S)
  use `call_indirect`. All of these leave through `$svc`. `$uop_run` then
  runs the same arm text (`$uop_cold_arm`, via the `uop-arm-N` macros), or
  `$uop_sse_svc` for 109/110, without counting a service exit.
- `$uop_fast_hist` is the old loop, with every arm in place. It runs only
  while `$uop_hist_on` is set, so the histogram still counts each op where
  it ran.

`test/test-uop-fast-callfree.js` fails the build's unit tier if any call,
`call_indirect`, `memory.copy` or `memory.fill` comes back into `$uop_fast`.
The three EIP writes are macro arguments because
`tools/callback-ownership-census.js` reads functions, not expansions.

**Native code.** `uop-native-arms.cjs`. "transition" is arm plus head,
counted as instructions / memory ops / stack accesses.

| engine / arch | old `$uop_fast` op 13 LD32 | call-free op 13 | stack accesses in the function |
|---|---|---|---|
| Ion arm64 (SM 155.0b4) | 38 / 17 / 2 | 33 / 14 / 0 | 253 → 2 |
| V8 arm64 (Node 24.21.0) | 46 / 20 / 5 | 33 / 13 / 0 | 194 → 13 |
| Ion x64 (SM 163.0b1, box) | 87 / 27 / 2 | 29 / 15 / 2 | 324 → 485 (outside the dispatch path) |
| V8 x64 (Node 24.22.1, box) | 39 / 22 / 6 | 28 / 14 / 0 | 353 → 130 |

- After the change, `$pc` and `$budget` are in registers on every
  transition on arm64 (both engines) and on V8 x64.
- Ion x64 still reloads one value from the stack per transition (`stack`
  = 2 on ops 2/8/13). That is register pressure, as §26 found, not calls.
- Modules:
  - arm64 rows: the landed build, 53788f2b…3756;
  - x64 rows: the k13b measurement module, f5943cab…ca02, whose `$uop_fast_cf`
    is the same loop.

**Wasm-level memory ops per µop do not move.** This is
`tools/uop-cost-census.js`, weighted by §26's op mix:

| workload | mem/op | field loads/op | chain depth/op |
|---|---|---|---|
| Spelunky | 8.204 | 3.747 | 2.778 |
| H3 load | 6.214 | 3.264 | 2.676 |
| H3 End Turn | 6.862 | 3.434 | 2.726 |

All of the gain is native: spills and the head test. It does not come from
fewer wasm memory ops.

**Exactness.**

- `test-uop-compiler` passed at batch sizes 37 and 1000. Batch sizes 1 and 5
  fail identically on the control mask: a pre-existing harness issue.
- `test-uop-opt` passed: 52 arms × 2 clocks, 32 invalidation checks. So did
  `test-uop-opt-identity` and `test-uop-fast-entry-state`.
- On the x86 box, I replayed every workload from its snapshot with
  `--snapshot-verify-at` at the last batch: H3 load to 5540, End Turn to
  4940, Spelunky `--branch-clock` to 28899, and StarCraft to 3499.
  - Memory hash, import-crossing count and crossing digest matched the
    control for every workload.
  - Every host part matched, renderer/gdi/dx-present included. The one
    exception is the desktop COM session oxid, a random id fixed when the
    snapshot was saved.
- Spelunky's memory hash differs between arms in one comctl32 dword. Two
  boots of the *same* arm differ in that dword too
  (`tools/snapshot-mem-diff.js` on two fresh snapshots), and the 500-batch
  replay adds nothing to it. It is boot noise, not the engine.

**Box timing.** AMD EPYC, 4 vCPU, Node 24.22.1. Fixed work from snapshots,
n=6 interleaved with the order rotated each round, one run at a time.
`--cpu-window` user+sys CPU, median. main = c53aabb7a; main2 is the same
module again, giving the null band.

| arm vs main | H3 load 5320–5540 | H3 End Turn 4742–4940 | Spelunky 28500–28899 | StarCraft 1750–3499 (control) |
|---|---|---|---|---|
| null (main2) | −0.85% | −2.09% | −0.34% | +0.96% |
| **call-free (landed)** | **−1.45%** | +0.37% | **−1.63%** | **−3.10%** |

- Whole-process user CPU over the same runs:
  - H3 load −2.13% (null 0.00);
  - End Turn −0.60% (null −1.00);
  - Spelunky −0.63% (null +0.05);
  - StarCraft −2.82% (null −0.66).
- Faster outside the band on Spelunky and on the control. H3 load is faster
  but only about 1.7× the band, and End Turn is inside it.
- The coordinator's variant box (§26, nocall2) measured −6.8% on H3 load. I
  did not reproduce that on this box. Its baseline was eb3d51490, before
  ea02b5f23 cut `$heap_alloc` out of the H3 load window.
- Build budget: 326 compile units (gate 354.5). The second loop copy costs
  about +8% compile CPU.

### 27.2 Window slots in locals (WC): exact, slower, not landed

A third copy, `$uop_fast_wc`, sat behind the trial bit 0x40000000. It cached
one window's lo/span/delta in locals keyed by the slot address:

- the cache is refilled when an op's window slot differs from the cached
  one;
- it is invalidated after the `$miss` TLB fill, the only slot writer inside
  the loop.

It was exact on all four workloads, the same digests as 27.1, and on the
uop tests. But the four new locals cost registers:

| | LD32 transition, call-free | LD32 transition, WC |
|---|---|---|
| Ion arm64 | 33 / 14 / 0 | 41 / 16 / 0 |
| V8 arm64 | 33 / 13 / 0 | 42 / 16 / 0 |
| Ion x64 | 29 / 15 / 2 | 39 / 23 / 8 |
| V8 x64 | 28 / 14 / 0 | 44 / 22 / 6 |

The x64 rows show the spills coming back. The wasm-level hit path does save
3 of 10 memory ops per LD32, and on arm64 Ion keeps the cache in w2–w5.

Window CPU, k13b module, against its own call-free arm:

| workload | WC vs call-free |
|---|---|
| H3 load | +0.6% |
| End Turn | +1.4% |
| Spelunky | **+2.9%** |
| StarCraft | +3.6% |

Not landed; the patch is `variants/wc-on-c1.07d.diff`. A window cache would
have to cost no loop-carried registers, for example one specialised arm per
hot program. A loop-wide local does not work.

### 27.3 Not built, with the measurement that decided it

- **Temps/accumulator in locals.** uop-prof's census puts tmp vreg reads
  plus writes at:
  - 0.23/op on Spelunky, against 8.2 wasm memory ops/op;
  - 0.54/op on H3 load, against 6.2;
  - 0.50/op on End Turn.

  That is a ceiling of 3–9% of wasm memory ops, and it is all L1-resident
  scratch traffic. 27.2 shows that a loop-carried local costs more than it
  saves on x64. So not built. A temp would only be worth carrying inside a
  fused op that loads and uses it in one arm, which is the compiler-side
  fusion route, not a loop local.
- **GPR promotion, range proof, packed encoding.** Not started. Promotion
  carries loop-carried locals per promoted register, which 27.2 argues
  against on x64. §26 estimates it at about 1–2%, and the EAX/FNSTSW
  narrow-store hazard still applies. Field loads remain 3.3–3.7 of the
  6.2–8.2 memory ops per µop, so packed encoding (one i64 header) is still
  the largest wasm-level lever. It needs a compiler-side format change; the
  uop-compiler agent owns 07e. (§29 measured it: fewer loads, slower on x64.)

## 28. Native x87: lazy 80-bit images and register moves (Spelunky's mixer, 2026-12-08)

Evidence: `scratch/runs/20261208-spel-x87-mixer/` (`result.json`, `native/`
listings and `arm-paths.txt`, `tools/arm-path.cjs`, `box-*.sh`, timing).
Base 3894fd7cf (§27's call-free `$uop_fast`); the first pass was measured on
c53aabb7a too.

The loop: Spelunky's `supersound.dll` mixer, head 0x8731b0 (DLL VA
0x100111b0), tid 2, the streaming-music thread. §26 put it at 11.3% of the
gameplay window's dispatches, 1019 µops per entry, 60–76 native
instructions per µop. Its dynamic mix per entry: XFLD32 305, XFST32 203,
XARM32 169, XARR 169, X87R 102 (90 = `fld st(0)` ×2, `fxch st(3)`), the rest
integer.

### 28.1 Where the instructions go

Hand-read hot paths (FLD m32; FADD/FSUB m32 without pop; FSTP m32), V8
arm64 on the call-free base, arm only (the dispatch head adds 13). The
other engines and architectures are in `native/arm-paths.txt`; the split
is the same.

| part | XFLD32 | XARM32 (FADD m32) | XFST32 (FSTP m32) |
|---|---|---|---|
| µop decode + EA (5 operand words, 2 GPR loads) | 11 | 11 | 11 |
| window check (3 loads, cmp/ccmp/b) | 8 | 8 | 8 |
| code word, instance-globals base | 2 | 4 | 3 |
| TOP read / update | 5 | 2 | 5 |
| tag checks, pop-count tests | 4 | 2 | 6 |
| kind decode, reverse swap, ZE and PC=24 guards, the f64 op | – | 22 | – |
| f32 load/store + f32↔f64 convert | 4 | 4 | 4 |
| FPU_FILE base, slot address, ST(0) load / result store | 5 | 13 | 4 |
| raw-shadow (`$fpu_raw_tag`) clear, tag set / clear | 9 | 9 | 11 |
| **80-bit image publish** (derive + 3 stores) | **19** | **21** | – |
| pc advance, branch back | 2 | 8 | 2 |
| **total** | **69** | **104** | **54** |

- TOP is a runtime global read (and, for a push/pop, written) by every µop,
  and so are `$fpu_tag`, `$fpu_raw_tag` and the FPU_FILE base: nothing
  about the stack is resolved at compile time.
- No arm touched the status word's C0–C3 except the compares; precision
  and rounding control cost one `$fpu_cw` load (FMUL's PC=24 guard).
- The image publish was the one piece of pure waste: 06's own writers
  have left the image *stale* (derived on read) since 8378b816d, while
  07d's arms still derived and stored it on every write, about 28% of an
  XFLD32.
- `fld st(0)` and `fxch` had no native arm at all (102/103 were never
  emitted). They left `$uop_fast` through `$svc` into `$uop_run` →
  `$uop_x87` → 06's `$fpu_exec_reg`: 10% of the mixer's µops, each a full
  service round trip.
- What remains is the x87 stack machine's bookkeeping (TOP, tags, raw
  shadow, image mask: 20–25 per memory µop) and the generic operand decode
  plus window check (19). The f32↔f64 work is 1–2 instructions.

### 28.2 What landed (default, under the existing X87N bit 0x80000)

- **Lazy images.** `ux-wr` stores the f64, clears the raw shadow bit, sets
  the tag and marks the image stale (`ux-img-stale`, one load/and-or/store
  on the mask word), exactly as 06's `$fpu_set` has since 8378b816d. The
  readers that need an image in an arm (FIST(P) 96/97, the compares in
  `$xar`) get it from `ux-img-get`: the stored bytes when valid, derived
  inline from the f64 when stale, `$svc` when there is none or the f64 is
  NaN, infinite or denormal (06 derives those). Only FILD m64 still
  publishes, from its exact-integer shadow.
- **Register moves as native arms.** 07e's `$uc_x87_native_op` now emits
  102 XFLDR (`fld st(i)`), 103 XFXCH (`fxch st(i)`) and 104 XFSTR
  (`fst`/`fstp st(i)`, code bit 4 = pop) instead of X87R:
  - each is 06's `$phys80_push_copy` / `$phys80_exchange` /
    `$phys80_copy_logical` (+`$fpu_pop`) written out: values, tags, the
    shadow words at FPU_FILE+64 (06 moves them whatever the raw bit says,
    so the arms do too), stale marks, FXCH's C1 clear;
  - `ux-mv-bad` sends a move to `$svc` whenever a source slot could make
    06 do something the arm does not: a live raw shadow, NaN/Inf/denormal,
    or a valid image that is not exactly the derivation of the f64 (an
    80-bit value from FLD m80 that a copy must carry bit for bit); push
    overflow and pop underflow go to `$svc` as before (`ux-npush-bad`,
    `ux-npop-bad`), so IE|SF are 06's.
- No new calls in `$uop_fast` (`test-uop-fast-callfree` passes); the arms
  sit in the `uop-fast-loop` macro, so `$uop_fast_hist` has them too.
- MMX cannot meet a stale image: 07e declines every MMX form (`$uc_mmx_insn`
  kind 22), and the run() epilogue's `$phys80_sync` leaves state between
  runs canonical.
- `test/test-uop-compiler.js` case `x87n-moves`: FLD/FXCH/FST/FSTP ST(i) on
  cycle values, FLD m80 and FILD m64 sources, the ninth push, nine pops,
  FSTP ST(1) on an empty stack, compares and FISTP of stale images, both
  clocks, state compared against the service path.

### 28.3 Native code after

Hot-path walk (`tools/arm-path.cjs`: conditional branches toward `$svc`
not taken; dispatch head excluded), base → landed, call-free base on arm64
(`native/arm-paths-rebased-arm64.txt`), c53aabb7a pair on x64
(`native/arm-paths.txt`). Rebased Ion x64 (`native/arm-paths-rebased-x64.txt`):
XFLD32 85 → 61, XFST32 59 → 59, `fld st(i)` / `fxch` / `fst(p) st(i)` 23 +
svc → 67 / 100 / 82 — the same shape. The walker does not find the rebased
V8 x64 table (its listings are in `native/`, not walked).
X87R before = the `$svc` exit only; its `$uop_run`/06 round trip is extra.

| arm | V8 arm64 | Ion arm64 | V8 x64 | Ion x64 |
|---|---|---|---|---|
| 91 XFLD32 | 77 → 59 | 90 → 71 | 98 → 74 | 86 → 62 |
| 94 XFST32 | 54 → 54 | 66 → 66 | 68 → 68 | 60 → 60 |
| 98 XARM32 (hand count, §28.1) | ~117 → ~96 | – | 192 → 159 | – → 139 |
| 105 XARR | – | – | 174 → 141 | – → 117 |
| `fld st(i)` | 25 + svc → 71 | 24 + svc → 68 | 38 + svc → 102 | 25 + svc → 68 |
| `fxch st(i)` | 25 + svc → 101 | 24 + svc → 99 | 38 + svc → 156 | 25 + svc → 97 |
| `fst(p) st(i)` | 25 + svc → 95 | 24 + svc → 87 | 38 + svc → 116 | 25 + svc → 83 |

"–": the walker runs into `$xar`'s shared tail (pop, X87CB continuation)
and does not terminate on that engine; the hand count for V8 arm64 is in
§28.1. Engines: d8 15.4.49 / SM 155.0 (arm64, laptop), d8 16.1.95 / SM
163.0 (x64, box), all optimizing tier (TurboFan, Ion). Modules: base
b727b55c…eeb2, landed 7b5bf4b6…d5da (c53 pair: 1ffc4741…c536 → 5e819734…6115).

### 28.4 Exactness and timing

- Spelunky, `--branch-clock`, snapshot 28400 → 28899, and H3 load
  4700 → 5540, each arm saving a snapshot at the end:
  - guest memory identical (`snap-guest-diff.cjs`: every page outside the
    GHASH-private regions). Spelunky differs in one dword at guest
    0xCD202C in *both* the start and the end snapshots: boot entropy, not
    the window;
  - only the service-call counters differ among the globals;
  - API counts, blocks, every host part (audio included) and the import
    crossings match. There is no mixed-buffer hash flag in run.js
    (`--audio-out` is in the snapshot fingerprint), so the audio is covered
    by guest memory and the audio part.
  - Spelunky's tid-2 instance makes 17.4M service calls instead of 99.6M
    over the 500 batches; H3 load's worker 4.7M instead of 107.9M.
- `test-uop-compiler`, `test-uop-opt-identity`, `test-uop-fast-callfree`,
  the x87/FPU unit tests: pass. `test-uop-opt` (box; the laptop's load
  average of 150–300 trips its build budget): every arm passes except
  `ssen-scalar-ss`, which fails on x64 Node with the base module
  (3894fd7cf) too — a pre-existing SSE case, not this change.
- Box (Boat, x86-64, Node 24, n=7 interleaved, base twice for the null):
  - **instructions retired** (`perf stat -e instructions:u`, whole process,
    snapshot load + window): Spelunky **−11.3%** (null −0.01%), H3 load
    **−2.8%** (null +0.05%);
  - `--cpu-window` CPU, median: Spelunky −8.4% (null −2.2%), H3 load −3.7%
    (null −11.9%). This box's CPU times spread ±30% run to run, so the
    instruction counts are the measurement; the CPU medians agree in sign
    on Spelunky and say nothing on H3 load.
- Per mixer µop: the Spelunky saving is 23.0G instructions over the run,
  about 103 per mixer µop if all of it were the mixer. It is not: tid 2's
  other x87 heads (0x87f28a, below) lose their FXCH round trips too. The
  static memory-arm savings (§28.3) weighted by the mixer's mix are about
  12 per µop on V8 x64; the rest is the 10% of µops that no longer leave
  for 06.

### 28.5 Not built, and what is next

- **Static stack allocation in a trace.** The remaining 20–25 bookkeeping
  instructions per memory µop (TOP, tags, raw shadow, image mask, FPU_FILE
  base) are what a compile-time TOP would delete: one entry guard on TOP,
  `$fpu_tag`, `$fpu_raw_tag == 0` and the image mask, fixed slots inside,
  a write-back at every exit. A 07e change (formation + exits); not started.
- **Fused `fld m32; fop m32; fstp m32`.** Net-zero stack effect, one
  dispatch and one EA/window check per operand instead of three µops.
  The mixer has four per iteration; it needs a compiler peephole over
  three instructions (07e), and the two-window check stays.
- **fcom / fnstsw / test ah.** Head 0x87f28a (5.8% of dispatches, tid 2)
  interleaves them — `fcom st(1); fnstsw ax; fld m32; fcom st(2); test ah,
  0x41; fnstsw ax; jnz` — so X87CB's adjacent-sequence fusion does not
  apply; ANDI/EXTH/CHK/BNEZ/XFNSTSW there are 44M of its 91M µops. A fusion
  would have to reorder across the FLD/FCOM. Not built.

## 29. Packed µop words: fewer field loads, slower on x64, not landed (2026-12-08)

§26/§27 left one big wasm-level lever. Field loads (a µop's operand words read
off `$pc`) are 3.3–3.7 of the 6.2–8.2 memory ops per µop. This section
measures the cheapest way to cut them, on the call-free engine at 3894fd7cf.
Evidence: `scratch/runs/20261208-uop-packed/`.

### 29.1 Which encoding to measure first

The brief's design space was one i64 per µop: the op plus 8-bit register or
temp indices, with `base + idx*4` rebuilt in the arm. Two facts point at the
smallest variant instead.

- **The fields are absolute addresses, and they need ≥21 bits.** A vreg
  operand can be:
  - a guest register (`$reg_base + r*4`);
  - a temp in the arena;
  - a pooled constant after the program's code. These are read 0.34/op on
    H3 and 0.57/op on Spelunky, so they must stay addressable.
  - a window slot, also after the code;
  - an MMX register.

  These live in different regions, and `$reg_base` and the arena are
  per-instance mutable globals. An index form needs ≥21–22-bit word indices,
  so three operands do not fit beside the op in an i64. It also needs a
  global or a loop-carried local per base. §27.2 measured loop-carried state
  as a loss on x64.
- **Every packed field costs native work to extract** (shift, mask,
  zero-extend) wherever a separate load would otherwise be. An index form
  adds `base + idx*4` on top of that. So the cheapest packing gives an
  upper bound on all of them.

The cheapest packing keeps today's words and today's compiler (07e untouched)
and changes only how the engine reads them:

- **P1, "pair loads".**
  - The dispatch head loads words 0–1 as one i64: `local.tee $h (i64.load
    pc)`, and the br_table takes `i32.wrap_i64`.
  - Every read of word 1 (87 sites in the ux-* macros and the loop macro)
    becomes `(uw1)`, the high half of `$h`.
  - An arm that reads both words of an aligned pair (8/12, 16/20) loads the
    pair once into `$h8`/`$h16` and takes `(ulo $hN)`/`(uhi $hN)`. That is
    62 arm sites: ALU, loads/stores, branches, flag records, LDX/STX/LEA,
    ICG, JTBL, RETX and the eA-miss path.
  - `$h8`/`$h16` are written before they are read in each arm, so they are
    not loop-carried. The X87CB fused tail runs after `$pc` moves and keeps
    raw loads.
- **P1h, "head only".** The same i64 head and `(uw1)`, with no pair loads.
  This separates the two parts.

Both keep `$uop_fast` call-free (`test-uop-fast-callfree`: 6922 insns, no
calls) and the two-loop macro structure. Patches:
`variants/p1.07d.diff` (module 72386796…) and `variants/p1h.07d.diff`
(63757e27…). Each rebuilds its module byte-for-byte.

### 29.2 What the wasm and the machine code say

`tools/uop-cost-census.js --with-head` gained the option in this round. It
charges the dispatch head (the op load) to every arm. The mix is the §26
engine-profile census.

| per µop, mix-weighted | Spelunky | H3 load | End Turn |
|---|---|---|---|
| wasm memory ops: base / P1h / P1 | 9.20 / 8.45 / **7.24** | 7.21 / 6.23 / **5.29** | 7.86 / 6.96 / **5.91** |
| field loads incl. op: base / P1h / P1 | 4.75 / 3.99 / **2.79** | 4.26 / 3.28 / **2.34** | 4.43 / 3.53 / **2.48** |
| chain depth (all three) | 2.78 | 2.69 | 2.73 |

P1 removes 41–45% of field loads and 21–27% of all wasm memory ops. The
dependent-load chain does not change.

Native transitions, from arm entry to the next dispatch jump: insns / memory
ops / stack accesses. The tool is `uop-native-arms.cjs`; the weighting uses
the Spelunky mix (H3 is in `native/cmp-*.txt`).
- arm64 was captured on the laptop: Node V8 13.6 TurboFan and SM C155 Ion.
- x64 was captured on the box: AMD EPYC, d8 16.1.98 TurboFan and SM 163.0b1
  Ion.

| | base | P1h | P1 |
|---|---|---|---|
| V8 x64, mix | 40.6 / 16.3 / 0.60 | 41.9 / 15.5 / 0.50 | 43.2 / 14.3 / 0.50 |
| Ion x64, mix | 40.7 / 17.4 / 3.00 | 42.6 / 16.6 / 3.00 | 44.6 / 15.0 / 2.60 |
| V8 arm64, mix | 42.8 / 14.8 / 0 | 44.3 / 14.2 / 0 | 45.6 / 13.0 / 0 |
| Ion arm64, mix | 43.3 / 15.4 / 0 | 44.3 / 14.6 / 0 | 45.5 / 13.4 / 0 |
| V8 x64 ADD | 18 / 9 / 0 | 19 / 8 / 0 | 20 / 7 / 0 |
| V8 x64 LD32 | 28 / 14 / 0 | 29 / 13 / 0 | 30 / 12 / 0 |
| V8 x64 MOV / CHK | 15/7/0, 15/5/1 | 16/6/0, 16/4/1 | 16/6/0, 16/4/1 |
| V8 x64 XFST32 | 68 / 27 / 1 | 69 / 25 / 0 | 71 / 23 / 0 |
| Ion x64 ADD | 19 / 11 / 2 | 21 / 10 / 2 | 23 / 9 / 2 |
| Ion x64 LD32 | 29 / 15 / 2 | 31 / 14 / 2 | 33 / 13 / 2 |
| Ion x64 LDX32 | 36 / 20 / 4 | 38 / 19 / 4 | 40 / 15 / 2 |
| Ion x64 XFLD32 | 94 / 31 / 2 | 95 / 31 / 2 | 99 / 29 / 2 |
| V8 arm64 ADD | 23 / 9 / 0 | 25 / 8 / 0 | 27 / 7 / 0 |
| Ion arm64 ADD | 21 / 10 / 0 | 22 / 9 / 0 | 23 / 8 / 0 |

Each saved load comes back as one to two instructions.
- On x64 each extracted field is a `shr $0x20` for the high half, plus a
  `mov r32,r32` zero-extension where the value is used as an address. The
  head's br_table index also needs a `mov`.
- On arm64 it is `lsr #32` plus `mov w,w`.

V8 x64 ADD shows it: `mov 0x8(%rbx,%r15),%rdx; shr $0x20,%r12; mov %edx,%r8d;
…; shr $0x20,%rdx` in place of three `mov 0xN(%rbx,%r15),%reg`. The function
spills more as well: V8 x64 stack accesses in `$uop_fast` go 127 → 147 (P1h)
and → 195 (P1), and Ion x64 243 → 405 / 276. The weighted per-transition
stack count barely moves; the extra spills sit off the hot arms.

### 29.3 Exactness

- Laptop, P1: `test-uop-compiler` at batch 37 and 1000, `test-uop-opt` (52
  arms × 2 clocks, 32 invalidation checks), `test-uop-opt-identity` and
  `test-uop-fast-callfree` all pass.
- Box: replays with `--snapshot-verify-at` at the last batch of every window
  (H3 load 5540, End Turn 4940, Spelunky `--branch-clock` 28899, StarCraft
  3499).
  - **Cross-module resume.** A snapshot pins its module's sha256, so the
    base build's snapshots were copied with the sha rebound to the variant
    (`box/rebind.js`). This is valid here because the builds share globals,
    tables, layout and the µop program format.
  - From that one saved state, P1 and P1h end with the base's memory hash,
    crossing count, crossing digest and every host part, on all four
    workloads, Spelunky included.
  - Replays from each variant's own snapshot also match, except Spelunky's
    memory hash. That is the §27 boot-noise dword: two boots of the *base*
    build differ in the same 3 bytes (`tools/snapshot-mem-diff.js`), plus
    the desktop COM oxid.

### 29.4 Timing (x86 box)

Box: AMD EPYC, 4 vCPU, Node 24.22.1 (V8 13.6.233.17-node.58).
- Fixed work from snapshots, one run at a time.
- Arms interleaved, with the order rotated each round.
- Metric: `--cpu-window` user+sys CPU, median.
- base2 is the same base module again, and gives the null band.
- Round 1 is base/base2/P1, n=6. Round 3 is base/base2/P1h/P1, n=6. P1h is
  pooled over rounds 2 and 3, n=12.

| vs base | H3 load 5320–5540 | End Turn 4742–4940 | Spelunky 28500–28899 | StarCraft 1750–3499 |
|---|---|---|---|---|
| null, round 1 | +2.14% | +1.93% | −1.46% | +0.77% |
| P1, round 1 | +2.74% | **+6.00%** | −0.30% | **+2.81%** |
| null, round 3 | +1.82% | +0.08% | +0.04% | +1.46% |
| P1, round 3 | +2.83% | **+3.66%** | **+2.27%** | **+2.97%** |
| null, rounds 2+3 (n=12) | +1.81% | +0.78% | −0.11% | +1.41% |
| P1h, rounds 2+3 (n=12) | +1.71% | +1.17% | −0.13% | +0.16% |

Whole-process user CPU agrees:
- P1 round 3: +1.2 / +1.5 / +1.5 / +1.5%, against a null of 1.1 / 0.7 /
  −0.5 / 1.2.
- P1h pooled: −0.7 / +2.6 / +0.7 / −0.7%, against a null of −1.0 / +2.3 /
  +0.3 / +0.7.

**Verdict.**
- P1 is slower on all four windows. In round 3 every workload is outside the
  band, by +1.0–3.6 points.
- P1h is inside the null band everywhere.
- Neither is landed.

Cutting a third of the wasm memory ops did not make the engine faster. On
x64 TurboFan an L1-hit field load is about as cheap as the ALU op that
extracts the same field, and it does not lengthen the dependent chain. The
extract does: `load i64 → shr → load vreg` is one step longer than
`load i32 → load vreg`. The extra spills cost more again.

### 29.5 What this rules out, and what is left

- **Packed i64 formats with index operands.** These are the brief's
  8-bit-register-index and disp+window-in-one-word layouts. They need the
  same extract plus an add or a base global per operand, so they are
  strictly more native work than P1. They are not built: P1 is their lower
  bound, and P1 is a loss.
- **The field count is not a cost model on x64.** §26's "field loads are
  the largest wasm-level lever" holds at the wasm level only. Judge the next
  engine change by native instructions and spills per transition
  (`uop-native-arms.cjs`) and by box CPU, not by wasm memory ops.
- **What would pay** removes dependent steps, not loads of independent
  words. One example is compiler-side fusion that keeps a value inside one
  arm (§27.3), which belongs to the uop-compiler lane.

  uop-compiler agent owns 07e.

## 30. x87 loops across apps: A0/A1/A2 census; fused FLD+op landed off by default (2026-12-08)

Evidence: `scratch/runs/20261208-x87-vec-eval/` (`result.json`; `census/`
per app; `variants/xldop.patch`; `native/`; `timing/`; `exact-xl.txt`;
`box-*.sh`). Base 7501db96b (§28 landed). Second opinions:
`scratch/runs/20261208-generic-folds-consult/{codex,neon}.md`.

The question: §26 put Spelunky's mixer at 60–76 native instructions per
x87 µop. Which of the generic ideas pays across apps?

- **A0**: resolve the x87 stack at compile time.
- **A1**: vectorize map loops into prebuilt f32x4/f64x2 arms.
- **A2**: a library of dataflow shapes, each with a native kernel.

The method:

- A census of the compiled µop programs, weighted by execution count, in a
  fixed window of each app. It is a uop-tier counter patch,
  `variants/census.patch`, read by `x87-census.cjs`, and it is not
  landed.
- For each hot head: the x87 share, the idioms (strictly adjacent µop
  pairs), the net TOP delta, ESP-based and repeated loads, strides, the
  in-place forms, and the control word of each thread at the start and
  end of the window.

### 30.1 Per app

| app, window | µops in window | x87 share of µops | hot x87 loops (share of x87 µops) | class | A2 shape | CW (PC) |
|---|---|---|---|---|---|---|
| Spelunky Classic, gameplay 28500–28899 | 1.51 G | 38.6% | 0x8731b0 28.5%, 0x873432 12.3%, 0x873043 7.1%, 0x8736a6 6.7%: FFT butterflies, ~1 iteration per entry; 0x87f28a 7.2% (fcom/fnstsw); 0x8693b0 5.2% convert map | butterflies are loop-carried through `[esp]` temporaries (19.4% of x87 memory µops); TOP-balanced 92.6% | radix-2 butterfly; f64→s16 clamp convert (0x8693b0) | T0 0x1232 (53), T1/T2 0x37F (64) |
| Heroes III, map load 4400–4640 | 84.5 M | 30.1% | 0xcba6d6 39.5% (polyphase window, 16 taps/iteration, ~16 iterations/entry); 0xcba793 + 0xcba965 40.2% | reductions (dot products into 3 accumulators), in place 88.4%, balanced 9.3% | polyphase dot product | T0 0x23F (53), audio 0x37F (64) |
| Heroes III, End Turn 4742–4940 | 185 M | 13% | the same audio heads | same | same | same |
| Morrowind Bink intro (Phase A), 30000–50000 | 512 M | 4.3% | 0x8eac22 54.2% (FFT-like, ~1 iteration/entry, 43% ESP-based); 0x8ec7b8 24.5% (butterfly); 0x8e0e17 11.5% (f32→s16 convert, ~183 iterations/entry); 0x8e8980 8.9% (conjugate/permute through an index table, ~301 iterations/entry) | butterflies loop-carried; the convert is a map; the permute is a gather | DCT/FFT butterfly; convert | T0 0x23F (53), T1/T2 0x37F |
| Warcraft III, 2500–3499 | 60 M | **0.1%** | 0x591296 `dst[i]=(a[i]+b[i])*k`, out of place, 84 entries: a real map but 11 k µops | — | — | 0x23F / 0x37F |

**Warcraft III's x87 is not in the uop tier at all.** In the same window
the threaded profile has `$fpu_exec_reg` at 12.4%, `$th_fpu_mem_ro` at
9.3% and about 6% more in other FPU handlers. That code is the mp3 decoder's
synthesis (a 16-tap dual-accumulator dot product at 0x145e916), which never
reaches a µop program. For WC3 the first step is µop coverage, not an x87
idea.

**Morrowind's "66.6% x87"** (re-notes Phase A) is a threaded-handler share
from before the uop tier covered Bink. It is now 4.3% of µops; the
threaded remainder is led by MMX (H422 19.6%) and SIB effective addresses.

**Control words.** Every main thread runs 0x23F (PC 53-bit, round to
nearest). Every audio and worker thread runs 0x37F (PC 64-bit), and
Spelunky's T0 runs 0x1232 (PC 53). No window executed an FLDCW in a hot
loop. The engine computes in f64 whatever PC says; only FMUL under PC 24
is diverted to `$svc`. So "PC = 53 everywhere" does **not** hold: the
audio threads run PC 64. Any vector arm must be gated on the CW it was
proven for, and f32x4 needs a per-shape proof that the f64 result rounds
to the same f32. In practice the vector form is f64x2, as Codex and Neon
also say.

### 30.2 What each idea is worth, by the census

Counts are per window. Native instructions are the arm64 V8 hot-path walk
on 7501db96b.

| idea | Spelunky | H3 load | Morrowind Bink | WC3 |
|---|---|---|---|---|
| **XLDOP**: fuse `fld m32/m64` + the next `fadd/fmul/fsub/fdiv m32/m64` (one dispatch, one TOP and tag update, no ST(0) round trip) | 74.2 M pairs = 4.9% of µops; ~65 insns/pair ⇒ ~4.8 G insns | 6.1 M = 7.2% of µops ⇒ ~0.4 G | 2.32 M = 0.45% ⇒ ~0.15 G | ~0 |
| …extended to `fld; op; fstp` (ldopst) | +43.3 M | 0 | +1.09 M | ~0 |
| **A0** static TOP per trace: TOP read/write plus tag and pop tests, 9–11 insns per x87 µop (§28.1), more if the raw shadow and tags are resolved too | balanced 92.6% of 583 M x87 µops ⇒ ~5–6 G insns | balanced 9.3%: the polyphase loop leaves a push per pass, so little unless A0 handles a per-iteration TOP delta | balanced 20.4% ⇒ ~0.2 G | ~0 |
| **A1** vector map arms (f64x2) | one loop, 0x8693b0, 108.5 M µops (7.2%): f32×f64 → fistp → clamp → s16, **strided store** (`edx += 2·nch`) through a `[esp+0x30]` f64 spill. A dedicated f64x2 arm with an s16 scatter might remove ~60% ⇒ ~4% of µops | none: all reductions | 0x8e0e17 convert, ~2.6 M x87 µops (0.5%) | 0x591296, 11 k µops |
| **A2** shapes | butterflies 55% of x87, but per-site layout, strides and `[esp]` temporaries differ | polyphase dot product 80% of x87 (3 heads, same shape) | FFT + DCT butterflies 79% of x87, a different layout from Spelunky's | none in the uop tier |

The census of the counter-ideas, for the record:

- **TOP-balanced traces**: 92.6% Spelunky, 9.3% H3, 20.4% MW, 61.8% WC3.
- **Memory operands**:
  - ESP-based: 19.4% / 5.8% / 28.2% / 0.8%;
  - repeated loads of the same address, all with a store in between:
    17.4% / 2.9% / 22.9% / 10.5%.
- **Iteration count ≥ 4 per entry**: 13.2% / 43.5% / 20.4% / 24.9% of x87
  µops. The FFT-shaped heads in Spelunky and Bink run about 1 iteration
  per entry: their loop back edge is outside the trace.

### 30.3 Ranking

1. **XLDOP (fused FLD + arithmetic, memory operand).** It is in every app
   with uop-tier x87 (4.9% / 7.2% / 0.45% of µops), it is small (one 07e
   peephole, about 40 WAT lines in the arms 91/92 tail, no new op), and it
   is exact by construction. Prototyped below.
2. **A0, static TOP.** Biggest per-µop saving on Spelunky (92.6% balanced)
   but little on H3 and MW unless it tracks a per-iteration TOP delta. It is
   spel-x87's §28.5 next step; not duplicated here.
3. **Chunked memory windows / `[esp+k]` forwarding** (Codex's new idea and
   Neon's #1/#3). ESP-based loads are 19–28% of x87 memory µops in Spelunky
   and Bink, and repeated loads 17–23%. But every repeated load had a store
   in between, so plain CSE removes nothing; it needs store-to-load
   forwarding with an alias proof. Worth a census of "repeat load whose
   intervening stores provably do not alias" before building.
4. **A2 polyphase dot-product shape.** It is one shape covering 80% of H3's
   audio x87 and the WC3 mp3 synth (once WC3 reaches the tier). H3 audio is
   a 30% x87 phase of a short window, so the absolute gain is small.
5. **A1, vector map arms.** No-go as a generic tier: across four apps the
   only map loops are two convert loops (Spelunky 7.2% of µops with a
   strided s16 store, MW 0.5%) and one negligible WC3 loop. A convert
   shape (A2-style, f64x2 + saturating s16) is the only form worth
   building, for Spelunky.
6. **A2 butterflies.** Hot in Spelunky and MW, but the two layouts differ
   and both run about 1 iteration per entry with `[esp]` temporaries: no
   common kernel.

**Codex and Neon (Gemini), checked against the census:**

- **"Fused load–op–store is the best first bet"** (Codex). It held up: it
  is the measured winner below. Codex also warned that fusion which keeps
  every helper in place may save little. Here it saves about 58 x64
  instructions per pair, because the second µop's dispatch, decode, TOP
  and tag work and one ST(0) write all go.
- **"Use f64x2, not f32x4"** (both). Correct: the audio threads run
  PC 64, and the main threads PC 53. Moot for now, since there are almost
  no map loops.
- **"Chunked memory windows / page strip-mining"** (Codex's new idea,
  Neon #1). Not measured directly. §28.1's split gives the window check as
  8 of 54–104 instructions per memory µop, and µop decode plus EA as 11.
  Hoisting both would save up to ~19 per memory µop: 436 M x87 memory µops
  in Spelunky's window, ~8 G instructions. That is the largest remaining
  pool, but it needs per-stream span proofs. Ranked third pending that
  census.
- **"`[esp+k]` SROA + redundant-load CSE halves memory µops"** (Neon #3).
  Partly holds. ESP-based accesses are 19–28% of x87 memory µops in
  Spelunky and Bink. Repeated loads are 17–23%, but **all** of them have a
  store in between, so CSE alone removes 0. It needs store forwarding with
  alias proofs (M2, bit 0x1000000, covers only 32-bit GPR stores).
- **"Keep ST0/ST1 in wasm locals across µops"** (Neon #2). This is A0 plus
  register allocation, and the §27 window-slots-in-locals result
  (measured, left out) argues for caution. Not built.
- **"Bink is a counterexample to extrapolating from mixers"** (Codex).
  Confirmed: MW Phase A x87 is 4.3% of µops, and its ESP and SIB share is
  high.

### 30.4 The XLDOP prototype (off by default, `--uop-opt` bit 0x8000000)

- **07e.** `$uc_x87_insn` remembers the item index and EIP of the last
  native FLD m32/m64 (arms 91/92).
- When the very next x87 instruction compiles to XARM32/XARM64 (98/99)
  with no pop, no ST(i) result and no compare (`code & 0xC40000 == 0`),
  and nothing was emitted in between (`lo_at + len == nitems`, the FLD's
  next EIP equals this one), 07e sets bit 17 (0x20000) in the FLD's code
  word. Both µops stay in the program, so a side exit or budget stop at
  the second still lands on a real µop.
- **07d.** Arms 91/92 load the value, then branch to a shared tail.
  - If bit 17 is set: decode the next µop and do its window check.
  - On a window miss, a zero divisor (ZE) or an FMUL under PC 24, nothing
    is committed and the tail writes the FLD alone, as before. The second
    µop then runs normally.
  - Otherwise: compute `fa op fb` (swap for FSUBR/FDIVR), push once, write
    the result into ST(0) once, and skip both µops.
- **Unit test.** `test/test-uop-compiler.js` case `x87n-ldop` covers:
  - fadd/fmul/fsub/fsubr/fdiv/fdivr on m32 and m64 mixes;
  - a zero divisor, both directions;
  - FCOM/FCOMP, which must not fuse;
  - FMUL and FADD under PC 24;
  - both clocks, state compared against the service path.

  It passes on arm64 and x64 under the default mask and with the bit set.
  Changing the fused add to a sub fails it and the x87n-cmp cases, so the
  fused path executes.

**Native code** (arm64 laptop, `native/`):

- `$uop_fast` grows +320 B in Ion (20336 → 20656) and +448 B in TurboFan
  (16992 → 17440).
- The fused op 91 path is 137 instructions in V8: the fld (~42), the
  arithmetic (~60) and one ST(0) write (~32).
- The unfused pair it replaces is 59 + 13 (dispatch) + ~130, so it saves
  about 60–70 instructions per fused pair.
- An unfused FLD pays +3 (load, test, branch).
- SM's listing has the same structure, with redundant `fmov` pairs from
  the i64-reinterpret swap.
- x64 (box, V8 16.1.99 / SM 163.0 from jsvu, function #1642):
  - Ion 20736 → 21192 B (+456), TurboFan 21696 → 21952 B (+256);
  - no new calls (V8's four out-of-line stub calls are in both modules);
  - the frame size is unchanged;
  - `test-uop-fast-callfree` passes (7019 wasm instructions, no calls).
- Modules: control b7501 sha256 7b5bf4b6…, XLDOP 1b75aeb3….

**Exactness.** Box bx_gczg8yfw, x86-64, Node 24.22.1. The setup:

- Each arm boots its own snapshots, because the run-config fingerprint
  includes `--uop-opt`.
- The control is **nb**: the same module with an unused mask bit (28)
  set.
- Changing the mask value alone changes one guest page in Spelunky
  (0x8e4000+0x20, eight bytes). That page differs between any two masks,
  including two null masks (bit 23 vs bit 28), and never between two runs
  under the same mask. H3 never differs this way.

Results, XLDOP against nb:

- Boot snapshots: H3 guest memory identical; Spelunky identical apart from
  that page.
- Replays (spel 28400→28899, H3 load 4700→5540): crossings and crossing
  digest identical, and every host part except `desktop` identical,
  **including audio**. `desktop` is keyed on the mask and differs between
  null arms too. `memHash` differs because it covers the private µop arena,
  where the fused code words live.
- End snapshots (spel 28860, H3 5500): H3 guest memory identical; Spelunky
  identical apart from that page.

A methodology note. The first box pass used mask 0x2effdb7 for "xl". That
sets bit 23, the reserved KCALL bit, not bit 27, so that pass was a second
null arm. It is kept as `timing/runs-nb-kc.jsonl` and gives the null band
below.

**Timing.** Box bx_gczg8yfw, x86-64, Node 24.22.1:

- arms nb / xl / nbB, n=7 each, interleaved;
- fixed work: snapshot replay, spel 28400→28899 and H3 load 4700→5540;
- window CPU from `--cpu-window` (spel 28500:28900, H3 5320:5540) and
  process `instructions:u` from perf;
- deltas against nb's median; "paired" is the per-rep delta against the
  same rep's nb, median [min, max].

| workload | arm | window CPU | paired CPU | instructions | paired instructions |
|---|---|---|---|---|---|
| Spelunky | **xl (XLDOP)** | **−2.22%** | −2.45% [−7.7, −0.58] | **−2.41%** | −2.47% [−2.56, −2.27] |
| Spelunky | nbB (null) | +1.12% | −0.30% [−7.73, +9.2] | +0.02% | −0.04% [−0.08, +0.11] |
| H3 load | **xl** | +0.13% | +0.25% [−5.69, +9.05] | **−0.79%** | −0.85% [−0.97, −0.63] |
| H3 load | nbB | +1.13% | +1.13% [−5.45, +7.58] | +0.14% | +0.08% [−0.27, +0.73] |

The bit-23 pass (`timing/runs-nb-kc.jsonl`) is a second null run, with
"xl" the same as nb. It gave instructions −0.01% (Spelunky) and −0.05%
(H3), CPU +0.07% / +2.28%.

**Reading the results.**

- **Spelunky.** The instruction drop is 4.33 G over the replay. The census
  estimated ~4.8 G for 74.2 M fused pairs, so about 58 instructions per
  pair on x64. It is 20× the null band. The window CPU drop exceeds the
  null median, and every paired rep is negative.
- **H3 load.** Instructions fall 0.8%, also outside the null band. Its
  0.8 s window is too short for CPU to resolve a 0.5% effect.

**Landed off by default**, as bit 0x8000000. `test-uop-opt.js` gains arms
0x8000000 and 0xA6FFDB7.

`test-uop-opt-identity`'s "control vs mask 0" check fails on unmodified
main f8c750d1f too, with main as its own control (414 vs 418 lines,
`movsd-nfs-record-loop` optC3r). It expects a control built before
uop-opt existed. Not touched here.

**Next steps.**

- Make it default once a headful browser run confirms the Spelunky CPU
  gain: SM's listing is the same shape as V8's, but no browser timing was
  taken. **§33 (2026-12-10):** re-measured on another box; it still cuts
  instructions by 2.1% on Spelunky, but Spelunky's cycles did not move
  (n=10), so it stays off.
- Extend it to `fld; op; fstp` (ldopst, +43.3 M in Spelunky). The FSTP
  then needs its own window check before commit.

## 31. Script interpreters and call-heavy code: a cross-app census of B1–B4 (2026-12-08)

The question was which *generic* change would speed up guest script
interpreters and call-heavy Delphi/BCB code, without tying it to one binary
or one Game Maker version. The four candidates were:

- **B1**, Delphi/BCB idiom super-ops: SEH frame enter/leave, RTTI record
  helpers, LStr `lock inc/dec`;
- **B2**, function traces for heads declined as `no-backedge`;
- **B3**, data-specialized traces under page write stamps;
- **B4**, inline caches at data-dependent switch sites.

Evidence is in `scratch/runs/20261208-interp-eval/`. The census tool is
`tools/interp-census.js`, which reads a `--no-uop` run and a `--uop-census`
run of the same window. `test/run.js` gained `B:page-watch:0xADDR:LEN` and
`B:page-watch-report`.

### 31.1 Apps and what runs threaded

All runs are on the x86-64 box, from a gameplay window that replays the
same input.

| app | interpreter | window | threaded insns (uop on) | threaded CPU self |
|---|---|---|---|---|
| Spelunky Classic (GM8, Delphi) | GML AST walker | 28500–28900 | **59.8%** | 28.4% |
| `castle_gm5` (GM5, Delphi) | GML AST walker, same eval code as GM8 | 4600–5300 | **44.9%** | 49.7% (7.1% of it is MMX `th_mmx_rr`) |
| SimCity 2001 VB (`simcity_2001_vb`) | VB6 p-code, msvbvm60 | 20000–24000 | **78.2%** | 26.7% (host 41%) |
| Moorhuhn (Delphi, non-GM) | none | 1500–3000 | 1.7% | 10.2% |
| Heroes III demo (C++ control) | none | 4790–6000 | 4.3% | 21.7% |

The two GM runners are the only apps where the refused share is large and
CPU-relevant. Moorhuhn shows that Delphi alone is not the problem: its hot
code is one 4443-insn/entry renderer, and that compiles. VB's p-code loop is
threaded because `msvbvm60+0x66108e44` is `jmp [0x66106d14+eax*4]` with no
`cmp/ja` bound. That jump is refused (why=4), and the refusal takes 70 heads
with it (`no-backedge` 53.6% of threaded insns).

Threaded insns by verdict:

| verdict | Spelunky | castle | VB | H3 | Moorhuhn |
|---|---|---|---|---|---|
| poor | 30.3% | 31.1% | 28.4% | 12.5% | 9.3% |
| head-unsupported | 24.9% | 24.2% | 3.8% | 2.6% | 0.3% |
| no-verdict | 18.1% | 11.9% | 5.0% | 22.9% | 27.7% |
| live / installed | 20.0% | 27.2% | 9.1% | 56.8% | 59.4% |
| no-backedge | 6.8% | 5.6% | 53.6% | 2.7% | 3.3% |

In the GM runners, most `head-unsupported` weight is the Delphi fold entries:
`CopyRecord 0x40674c`, `FinalizeRecord 0x4064e8`, `InitializeRecord`,
`Move`, and the GM5 twins `0x405e4c`/`0x405be8`. Those run natively
(`$dfold_at`), so the PE instruction count overstates them. The rest is the
SEH frame link `push dword fs:[eax]`, which appears in the census as
`pfx64 push`:

| | heads | entry weight |
|---|---|---|
| Spelunky | 26 | 488k |
| castle | 26 | 1.2M |

The hot `poor` heads are the GML evaluator: `0x52786c`, 21 insn/entry,
recursive, 0.91 calls/entry, and the castle twin `0x4b6b18`. These are short
recursive functions whose programs exit at the first call or return.

### 31.2 Per-idea measurements

**B1, Delphi idioms.**

SEH enter/leave pairs per million guest insns:

| | pairs/M | share of insns |
|---|---|---|
| Spelunky | 2814 / 2911 | 2.9% |
| castle | 1914 / 1972 | 1.9% |
| H3 | 18 | |
| VB | 0 / 20 | |
| Moorhuhn | 0 | |

There are **no locked RMWs in hot code in any app**, so the LStr refcount
super-op has nothing to take. Spelunky's only LOCK weight is a
`lock cmpxchg` decline worth 137k.

Delphi fold fallback over the whole run (native / fallback):

| | FinalizeArray | FinalizeRecord | CopyRecord |
|---|---|---|---|
| Spelunky | 1.20M / 25k (2%) | 1.60M / 749k (32%) | 5.07M / 365k |
| castle | 545k / 90.6k (14%) | 2.95M / 197k | |

FinalizeArray's fallback is not the gap; FinalizeRecord's is. The SEH idiom
is 2–3% of instructions in the GM runners and ≈0 elsewhere. A super-op
would save a few dispatches per pair. Its real value is that today the FS
push kills the whole program around it.

**B2, function traces.** Forward traces already follow calls, and call/return
chaining exists (`0x200000`, EXITC/EXITI, `$uop_ret_chain`). Codex was right
on both points.

Exits per whole run with census on, total (with a program at the target):

| | exitr | exitc | exiti | unsup |
|---|---|---|---|---|
| Spelunky (111M enters) | 49.1M (16.5M) | 20.0M (10.1M) | 27.2M (9.6M) | 8.2M |
| castle | 20.3M (8.3M) | | | |
| H3 | 24.1M (16.1M) | | | |

The functions a trace from the entry would cover are the recursive GML
helpers listed above. The non-fold ones are `poor`, not declined. The
missing piece is not a µop call stack. It is that a 21-insn recursive body
pays a full enter/exit per call: `enter` is 3.2% of Spelunky CPU and 3.3% of
castle CPU.

Ceiling, taking all `poor`, `no-verdict` and `no-backedge` threaded CPU at
half its cost:

| | ceiling |
|---|---|
| Spelunky | ~8% |
| castle | ~12% |
| H3 | <1% |
| Moorhuhn | <1% |

The ceiling is an upper bound: `poor` already means a program was compiled
and lost.

**B3, data stability (GML AST).** I probed the AST node pointer at the eval
dispatch with `--no-uop --no-delphi-fold --gm-fold=0`. Fold natives write
memory without notifying page-watch, so they had to be off.

| | evals | distinct nodes | nodes for 50 / 90 / 99% | pages for 50 / 90% | node kind changes |
|---|---|---|---|---|---|
| Spelunky | 456k | 3789 | 375 / 2782 / 3448 | 21 / 161 | 0 |
| castle | 1.33M | 1028 | 17 / 322 / 506 | 1 / 39 | 0 |

Page writes after warm-up, on the pages that hold the nodes:

- **Spelunky:** 96.8% of evals are on pages never written. One page takes
  4476 writes and 9838 evals.
- **castle:** only 40.6% of evals are on unwritten pages. The hottest node
  page `0xcaf5000` takes **17,520 writes over 700 batches** and carries 715k
  evals (54%).

A 64-byte diff of that castle page at batches 4600/4601/4650/5299 shows
**no line changed**. Its 18 node lines are byte-identical at every snapshot.
On a second page, `0xc8fa000`, 15 lines changed, and none of them holds a
hot node. So the writes are silent: the same value is stored back, or the
bytes are written and then restored. Neon's false-sharing worry holds in a
stronger form. A 4KB write stamp fails on castle for a reason that a 64B line
stamp would also fail on. Only a value-checked guard would hold, for example
compare the node's kind word on entry.

`(eval_eip, root)` coverage needs 2.8k specializations on Spelunky to reach
90%. That is too many traces for the arena, and the node kind never changes
anyway, so per-node specialization buys only the switch it already predicts
well (B4 below). Codex's other-thread point does not bite here: GM
interpreters run the AST on the main thread.

**B4, inline caches.** Compare-chain and jump-table sites (union-find on the
selector):

| | sites | share of block entries | blocks/traversal | top-1 | top-2 |
|---|---|---|---|---|---|
| Spelunky | 63 | 8.6% | 1.39 | 78.4% | 93.5% |
| castle | 52 | 4.7% | 1.79 | 74.5% | 95.5% |
| H3 | 327 | 10.2% | 1.60 | 63.4% | 91.2% |
| VB | 81 | 45.3% | 3.60 | 63.9% | 71.7% |
| Moorhuhn | 17 | 0.4% | 2.30 | 63.1% | 72.4% |

The GML eval switch `0x527896` is polymorphic: top-1 55%, top-2 97%,
H=1.14. Neon was right about that.

Indirect call/jmp sites, entry-weighted top-1:

| Spelunky | castle | H3 | VB | Moorhuhn |
|---|---|---|---|---|
| 79% | 71% | 72% | 78% | 98% |

GML builtin calls (`call ebx`) are megamorphic: 25–41 targets, top-1 25–29%.

A hit saves (blocks/traversal − 1) ≈ 0.4–0.8 dispatches. That works out to
under 1% of CPU except on VB, whose 3.6-block chains are behind the refused
table jump anyway. §23 retired the FF /2 IC on the same evidence.

**Codex's f64 temp-value elimination.** Not measured as a separate arm. GML
`Value` records go through `CopyRecord`/`FinalizeRecord`, and those are
already folded natively. Their remaining cost is the 32% FinalizeRecord
fallback, not the record traffic. Escape analysis across a recursive
`call`/`ret` boundary needs B2's whole-function compile first.

**Codex's RTTI descriptor reuse.** The fold already keys natively on the
descriptor. The fallback rate above is the measured miss.

### 31.3 Ranking (measured cross-app payoff ÷ effort)

1. **B1-SEH as a uop form, not a super-op: built (31.4).** It is generic
   (Delphi/BCB and MSVC `__try` emit the same `push fs:[r]`), small, and
   exact. It lifts 26 heads per GM runner. Measured: −2.8% CPU on castle
   and neutral on Spelunky. The payoff is limited to apps with SEH frames
   in hot code.
   Next to it sits the **FinalizeRecord fold fallback** (32% of calls on
   Spelunky, 749k). It is cheap to chase: find which RTTI field kinds the
   native path refuses.
2. **Unbounded table-jump as a class-5 edge** (VB p-code, 53.6% of threaded
   insns there). This is generic, but VB is the only app measured with it
   hot, and its window is host-bound (41%). Next candidate, not built.
3. **B2, cheaper enter/exit for short recursive callees.** Ceiling 8–12% on
   the GM runners and ~0 elsewhere. Large effort: a callee-inline or
   whole-function program with a return stack.
4. **B4: no-go.** It is under 1% wherever the site is not already refused,
   and the hot GML switch is polymorphic.
5. **B3: no-go with page stamps.** Castle's hot node page is silently
   rewritten 17.5k times. Value-checked guards would hold, but 2.8k
   specializations are needed for 90% on Spelunky, and the node kind is
   already 100% stable.
6. **LStr `lock inc/dec` super-op: no-go.** It has 0 weight in every app.

### 31.4 Prototype: `--uop-opt 0x4000000`, the FS-prefixed push m32

`$uc_decode`'s FS branch gains one arm. `64 FF /6` (push dword fs:[r]) is
taken as kind 21, with `fs_base` added to the *source* operand (O0) only.
O1 is the `[esp-4]` SS slot, so it must not move, and an ESP-based source is
refused. The program is stamped with `fs_base` like every other FS form
(stamp bit 2). The write side of the idiom (`mov fs:[eax],esp`) was already
accepted under 0x20. The bit needs 0x20 to be set.

`test/test-uop-opt.js` adds arm `0x66FFDB7` and a check block:

- the push is refused without the bit;
- it compiles with the bit, and the result matches threaded code;
- an fs_base change drops the program and gives the threaded result.

It reports 53 arms × 2 clocks, PASS.

Census, seh arm vs control:

| | threaded block entries | uop blocks | enters |
|---|---|---|---|
| Spelunky | 21.85M → 16.73M (**−23%**) | 20.6M → 25.5M | 2.87M → 3.93M |
| castle | 64.5M → 60.8M (−6%) | | |

Exactness: end-of-window snapshots on the box, ctl vs seh, compared with
`tools/snapshot-mem-diff.js`.

- **Guest memory** is identical apart from a 3-byte dword (`GUEST_BASE+0x…02c`).
  The ctl-vs-ctl2 null pair differs in that same dword, so it is run noise
  and not the arm.
- **The emulator-private differences** are in the cache and decode regions:
  `UOP_*`, `THREAD_CACHE`, `PAGE_INDEX`, `PAGE_DIR`, `OP_INDEX`, `BX_RG`
  and `PAGE_OVFL_MEMO`.
- **The only differing global** is the thread-cache cursor.
- **Import-crossing digests** are equal.

Timing: window CPU (`--cpu-window`) from per-arm snapshots on the 4-vCPU
x86-64 box. The arms ctl, ctl2 (the null pair, using ctl's snapshot) and
seh were rotated each round and run serially. Rounds 1–6 covered all three
apps. Rounds 4–5 hit outside load (±40% swings), so rounds 7–14 were added
for the two GM apps. Each cell is the paired median of the per-round ratio
against ctl:

| app | n | seh / ctl | null ctl2 / ctl | rounds with seh faster |
|---|---|---|---|---|
| Spelunky | 14 | **+1.33%** (rounds 7–14: +0.53%) | −1.10% (−1.84%) | 5 / 14 |
| castle_gm5 | 14 | **−2.82%** (rounds 7–14: −1.67%) | +0.29% (−0.11%) | 13 / 14 |
| Heroes III | 6 | −4.75% | −5.04% | — (noise) |

On castle the result is outside the null band. On Spelunky it is inside,
even though Spelunky gains more in the census (−23% threaded entries
against −6%). The extra 1.06M program enters, and the unsup exits growing
from 8.2M to 24.7M, give back what the threaded entries saved. On H3 there
are too few SEH frames to matter.

Native code, x86-64 on the box: d8 V8 16.1.98 TurboFan and SM C163 Ion.
On arm64 on the laptop: node v24.21.0 and SM C155.

- **`$uop_fast`** has the same length and the same instruction sequence on
  both architectures and both engines. Only the run-specific `movabs`
  constants and the trailing data differ.
- **`$uc_decode`** grows:
  - SM: 905 → 1065 bytes;
  - V8: 7040 → 8320 bytes.

  It runs at compile time only.

The captures are under `native/`.

**Verdict: not landed.** The bit is exact and off by default. It costs
nothing on the hot path and is a −2.8% win on GM5. It is neutral on
Spelunky, the app the question was asked for, and 07e is owned by the
uop-compiler and uop-packed agents. The patch is `proto.diff`, including the
test. Turn it on by default only together with a fix for the unsup-exit
growth it exposes: the next unsupported instruction after the frame link,
typically the call into the SEH-protected body.
## 32. Formation churn from stale stamps (landed), and the zero-idiom fold (measured, not landed) (2026-12-08)

§26.6 item 2, both halves. Evidence: `scratch/runs/20261208-uop-compiler/`
(`result.json`, box scripts, `timing/`, `native/`, `tools/`). Base
b896ff295 (after §28's native x87). The workloads and windows are §26's:
H3 save load 5320–5540, End Turn 4742–4940, Spelunky 28500–28899, all under
`--branch-clock`. The arms are control (main), **B** (the formation fix,
landed), **A** (the zero idiom) and **A+B**. Each arm has its own snapshot.

### 32.1 Formation churn: a stale stamp flushed every program

**Counters.** `uop_cstat 39..43` (07e `$uc_attempt1`, `$uop_compile`;
printed on the `uop form:` line) count:
- compiles begun;
- scans (`$uc_attempt1` runs, each one scan, decode and lowering);
- the instructions those scans decoded;
- failed scans;
- compiles skipped because the lock was busy.

In the H3 windows before the fix (diagnostic base c53aabb7a, same routes):

| window | compiles | scans | instructions decoded | failed scans |
|---|---|---|---|---|
| H3 load | 323 | 1849 | 961 K | 1528 |
| End Turn | 729 | 3673 | 1.87 M | 2972 |

`tools/churn-window.cjs` classified the `--uop-census` compile records. In
the load window, 244 of 292 compiles (84%) came right after a whole-arena
flush, which means a head compiled before, dropped, and compiled again from
nothing. In End Turn it was 402 of 752.

**Cause.** The flush came from `$th_uop_enter_opt`. When a program's
header stamp no longer held (`$uop_hdr_bad`: LOCK_MODE, fs_base, the fold
epoch or the branch clock changed since it compiled), entering it called
`$uop_flush`, which drops every program. Heroes III goes stale twice in the
load window and once in End Turn, so after each event every hot head
recompiled, including the ones whose assumptions still held.

**Fix (07d).** Kill only that program, with `$uop_kill` +
`$uop_drop_ranges`, as the megamorphic kill does. That is enough because
every other entry path checks the stamp itself and declines a stale
program: `$uop_ret_chain`, `$uop_call_chain` and `$uop_s1_pick`'s variants.
Otherwise `$uop_run` is reached only through `$th_uop_enter`, which hands
stamped programs to `$th_uop_enter_opt`. A stale program can never run, and
every other program keeps its code.

| window (diagnostic base) | compiles | scans | instructions decoded | failed scans |
|---|---|---|---|---|
| H3 load, flush | 323 | 1849 | 961 K | 1528 |
| H3 load, kill one | **78** | **527** | **276 K** | 450 |
| End Turn, flush | 729 | 3673 | 1.87 M | 2972 |
| End Turn, kill one | **528** | **2662** | **1.34 M** | 2162 |

On b896ff295, from the snapshot (batch 4700) to the end of the window,
control flushes 8 times in the load run and 6 in End Turn; B flushes once in
each.

**Also fixed (07e): the CLI main instance never had A1's arena.** A1
(0x8000, in the default mask) gives the main instance the 3 MB
`$UOP_ARENA_BIG`. Two things pick the arena. `set_uop_opt` returns early
when the mask equals the initializer. `init_thread(0)` is called only by a
Worker main. So `node test/run.js` ran on the 1 MB arena, and Heroes III
filled and flushed it during boot.

`$uop_compile`'s first call now picks the arena before anything is placed.
That removed every arena-full flush in the H3 runs. On its own it barely
moved the windows: 323 → 311 compiles in the load window. It also corrects
`docs/design/uop-optimizer-pipeline.md`, which claimed "the main instance's
init already picks A1".

**Where the window CPU goes.** These are V8 `--cpu-prof-window` profiles on
the box (`prof-n/`). Formation is the inclusive time under `$uop_try`:

| window | control | B | A+B |
|---|---|---|---|
| H3 load | 8.4% | **3.5%** | 3.0% |
| End Turn | 11.7% | **8.8%** | 12.0% |
| Spelunky | 0.0% | 0.0% | 0.0% |

In the load window, scan/blocks/trace drops from 5.7% to 2.3%, and decode
from 1.3% to 0.6%. Each row is one profile. The A+B End Turn figure is a
single sample, and its compile counts match B's (6753 against 6650 scans).

**What is left.** After the fix, End Turn's scans are mostly first
compiles of heads it had not run before. Of 2134 failed scans in the
window, 2080 stop at the scan limit (reason 1). The retry ladder then
halves the span, and `$uc_attempt` repeats a failed attempt with C2 and R2
off.

Two possible next steps:
- **Skip the C2/R2-off retry when neither pass touched the failed attempt.**
  Tried and not kept. Only 65 of 3040 retries qualified (the H3 load run to
  batch 5540), under 1% of scans.
- **A per-head memo of the rung that last succeeded.** This is the next
  lever. It is not built.

**Spelunky's mixer thread has its own churn.** The mixer runs on tid 2 with
a small per-thread arena. A `--uop-census` full boot shows it flushing that
arena 73 times (p50 120 KB at the flush), recompiling every mixer head
50–65 times. The hot table thrashes as well: 124 K slot takeovers in 512
slots. No compile lands in the window. Which programs are live in it
depends on where the last flush fell, which in turn depends on every
program's size. That is the phase effect in §32.3, and it is the next
formation target: a larger thread arena, or a flush that keeps the
hottest heads.

### 32.2 The zeroing idiom (07e `$uc_zero_idiom`, `$uc_zx_fold`) -- not landed

Before this change, `xor r32,r32` lowered like any XOR: a MOV of the
register into a temp, then the XOR. When `mov r8l,[m]` followed (the
pre-`movzx` idiom), it also took a MERGE8L. §26.4's adler loop spends 3 of
its 6 µops per byte on it.

- **The idiom.** `$uc_alu` emits one constant MOV of 0 for `xor r,r`
  (the same 32-bit register, part 0). `$uc_recipe` records the flags as a
  logic op whose operands and result are the immediate 0.
- **The fold.** Suppose the very next item is `mov r8l,[m]` or
  `mov r16,[m]` into that register. Nothing else may come between them, no
  forwarded value may be pending, and the address may not use the
  register. Then `$uc_zx_fold` drops the MOV and emits the zero-extending
  load (`$uc_load` with a full-register destination).
- **Flags.** The load's deopt stub resumes at the xor with the record-less
  flag state (`$UC_G`). The xor rewrites the whole lazy record, so nothing
  from before it is needed.
  - The first version carried the pre-xor state into the stub instead.
  - That state can be dead, and `$uc_rec` then declined the head (reason
    15).
  - 17 `test-uop-compiler` cases caught it.
- **No new engine op.** `$uop_fast` is unchanged.
- **Other zeroing forms were not built.** §26's census showed only
  `xor r,r`.

It is exact. `test-uop-compiler` and `test-uop-opt` pass on A alone and on
A+B, and A and A+B match control on every full-boot route in §32.4. It
removes the µops §26 predicted. Executed µops in the window (the engine
histogram, summed over every instance):

| workload | control | A | B | A+B | §26 estimate |
|---|---|---|---|---|---|
| H3 load | 502.29 M | **−10.2%** | +1.3% | −9.4% | −11.5% |
| End Turn | 487.82 M | **−8.4%** | +1.1% | −7.7% | −7.3% |
| Spelunky | 1510.05 M | **−2.3%** | +4.9% | −1.7% | −1.2% |

B runs more µops than control because it keeps more blocks in the tier:
+1.1% blocks on H3 load, +8.0% on Spelunky.

It is not faster everywhere (§32.3), so it did not land.
- The patch is in the evidence directory (`zero-idiom.patch`), against the
  landed commit.
- It uses `uop_cstat 44/45`, which are left free for it.
- Its µop cut is real: −10.3% µops per tier block on H3 with or without
  B.
- What blocks it is Spelunky. It changes the mixer thread's program set
  (above): threaded handler dispatches in that window go from 207 M
  (control) to 244 M with A, and to 274 M with A+B against B's 185 M.
- Land it after the mixer's arena churn is fixed, and measure it again
  then.

### 32.3 Timing

Box: x86 Boat (AMD EPYC, 4 vCPU), Node 24.22.1. The measure is window CPU
(user+sys, `--cpu-window`) from each arm's snapshot. Arms are interleaved
with the order rotated per rep. The null band, ctlB, is the control module
run as a second arm. Results are paired per-rep medians, with the [min,
max] range and the change in median.

| window | n | ctlB (null) | B | A | A+B |
|---|---|---|---|---|---|
| H3 load | 12 | +0.6% / +1.2% | **−3.3% / −3.5%** | −4.9% / −5.4% | −8.9% / −6.6% |
| End Turn | 12 | +0.9% / +0.9% | **−2.1% / −3.6%** | +4.5% / +5.1% | −5.7% / −4.0% |
| Spelunky (snapshot 28400) | 6 | +0.8% / +3.0% | −5.2% / −6.4% | +1.7% / +1.7% | +9.3% / +12.9% |

The ranges are wide. Every series has a per-rep spread of about ±15%
(`timing/summary-n.txt`).

B's H3 gain matches its profile: formation falls 4.9 points on load and
2.9 on End Turn, and CPU falls 3.3–3.5% and 2.1–3.6%. On an older base
(3894fd7cf, `timing/summary.txt`), A+B measured −11.3% on load and −4.2%
on End Turn against nulls of −2.2% and +1.7%.

Spelunky's arm order changes when the snapshot moves. The window was fixed
at 28500–28900 and only the snapshot point moved (`box-spel2.sh`, n=6,
paired):

| snapshot | A | B | A+B |
|---|---|---|---|
| 28200 | +6.2% | −1.9% | +1.4% |
| 28300 | −2.8% | +5.0% | +3.1% |
| 28400 | +1.7% | −5.2% | +9.3% |

B has no consistent sign on Spelunky. That fits a window that compiles
nothing and whose live set is a flush phase (§32.1). A is slower at two of
the three points, and A+B at all three.

**Verdict:**
- **B lands.** It is exact and faster on both H3 windows, by about its
  formation share.
- **A does not land.**

### 32.4 Exactness

- Tests on the landed tree:
  - `test-uop-compiler`, `test-uop-opt-identity`, `test-uop-fast-callfree`
    pass.
  - `test-uop-opt` passes: 52 arms × 2 clocks, 32 invalidation checks.
    Two arms first timed out at 300 s on a laptop at load 54 and passed
    when rerun.
  - `test-uop-compiler` and `test-uop-opt` also pass on A and A+B.
- Full boots on the x86 box (`box-exact.sh`, `tools/exact-compare.cjs`)
  compared control with A, B and A+B. They are identical on all three
  routes:
  - the API count and batches;
  - the window's block count;
  - the end PNG.
- The new `B:guest-hash` input in `test/run.js` hashes all memory except
  the emulator-private regions, plus EIP/EFLAGS/FPU of every instance. On
  H3 it is identical at both window edges.
- On Spelunky the hash differs between two boots of the *same* control
  module. A per-MB hash plus a word diff puts the whole difference in one
  guest dword (linear 0x8e402c), set at boot and constant afterwards. Every
  arm matches control in every other byte at both window edges.
- Solitaire smoke: the same 2562 API calls, batches and end PNG.

### 32.5 Native code

Captures were made with `tools/wasm-native.js --index` from each build's
`watx-facts.json` (`native-capture.sh`), comparing control against the
landed build. Engines:
- arm64 (laptop): SpiderMonkey shell C155.0 Ion, d8 15.4.49 TurboFan.
- x64 (box): SpiderMonkey C163.0 Ion, V8 16.1.98 TurboFan, GNU objdump 2.42.

`$uop_fast` is the same code on all four. The bytes match except for
patched absolute addresses: jump-table words and code-relative constants
(`tools/native-bytes.cjs`, `tools/native-same-data.cjs`):

| | sizes (bytes) | difference |
|---|---|---|
| arm64 Ion | 20336 / 20336 | 292 inline data words + 2 movs |
| arm64 TurboFan | 16992 / 16992 | 2 movs |
| x64 Ion | 20736 / 20736 | 291 six-byte immediates |
| x64 TurboFan | 21696 / 21696 | 290 six-byte immediates |

`$uc_alu` and `$uc_insn` are unchanged.

The changed functions (instructions, control → B):

| function | arm64 Ion | arm64 TF | x64 Ion | x64 TF |
|---|---|---|---|---|
| `$th_uop_enter_opt` | 674 → 680 | 2643 → 2512 | 531 → 535 | 2330 → 2235 |
| `$uop_compile` | 57 → 79 | 228 → 457 | 44 → 58 | 203 → 450 |
| `$uc_attempt1` | 64 → 82 | 117 → 140 | 52 → 64 | 84 → 107 |

The `$th_uop_enter_opt` change is in its stale-stamp branch, which is
cold. TurboFan now inlines `$uop_kill` + `$uop_drop_ranges` where it used
to call `$uop_flush`. `$uop_compile` grows from the first-call arena check
and the counters. It runs once per compile, not per block.

**Not captured:**
- JSC.
- The A arms on x64 (captured on the old base only, `native/base-3894fd7cf/`).
- A profile of thread 2 alone: the CPU profiles cover the whole process.

## 33. What is default-on, and the remaining off-by-default levers measured (2026-12-10)

Evidence: `scratch/runs/20261210-uop-land/` (`result.json`, `scripts/`,
`timing/`, `native/`). Base main `1980763f2`. The question was which parts
of the µop stack still had to be landed default-on.

### 33.1 State on main

| piece | state on main | where |
|---|---|---|
| µop tier (07d engine, 07e compiler) | **on** since 2026-09-28 (CLI and browser); `--no-uop`, `uop:false`, `?no-uop` | §8, `runner-experiments.js`, `host.js` |
| trace heads, retry ladder (mask 7; mask 15 since 2026-12-12, §43), MMX/x87/LEAVE/REP kinds | **on** | §13, §24 |
| stacked optimizer `--uop-opt` | **on**, `$uop_opt` initializer `0x26ffdb7` since 2026-11-30 (`028eb9578`), `0x66ffdb7` (+ SEH push) since 2026-12-12 (§39), `0x266ffdb7` (+ PPF push/pop) since 2026-12-13 (§44), `0x666ffdb7` (+ S48 0x40000000: native CMPPS/MOVMSKPS/SHUFPS/MIN/MAX/UNPCK/SQRT/RCP forms and GETCF in the fast loop) since 2026-12-13 (§48); `--uop-opt=0` is the old tier | uop-optimizer-pipeline §10.15 |
| X87N native x87 arms (bit 0x80000), call-free `$uop_fast`, lazy 80-bit images, stale-stamp kill | **on** (in the default mask or unconditional) | §27, §28, §32 |
| Delphi RTTI/LStr fold (fold-bench "arm D", handler 395) | **on** since 2026-11-25 (`28b658ece`, `bc5f3b2fb`); `--no-delphi-fold` | known-routine-framework.md |
| GM folds (`--gm-fold`, default 0x3C7F) | **on** | `017daefe9`, `088db1f91`, `95e835326` |
| XLDOP (bit 0x8000000) | off | §30.4, this section |
| M2 store forwarding (0x1000000) | off, neutral | uop-optimizer-pipeline §10.15 |
| FS push m32 (0x4000000) | not landed (patch only) | §31.4 |
| zero-idiom fold | not landed (patch only) | §32.2 |
| SSE kind 34 + native ops, ladder bit 8 | **on** since 2026-12-12; `--no-uop-sse`, `--no-uop-sse-native`, `--uop-retry-ladder=7` | §25, §43 |
| `--uop-icall`, `--uop-iat`, `--aggressive-stack` | off | §15, §24 |
| mul/imul r/m32 (muldiv mask bit 0); bswap, shld/shrd imm, rol/ror r32 (`--no-uop-intx`) | **on** since 2026-12-10; div/idiv (mask bit 1, `--uop-muldiv-mask=3`) off | §36 |
| eviction strike rule `--uop-evict-strikes=2:4096:2048` (unpaid evictions keep a head threaded, per instance) | **on** since 2026-12-13; `--uop-evict-strikes=0` | §50 |
| a churning worker cuts a bigger arena from its own threaded-code cache (`--uop-opt2` 0x40) | **on** since 2026-12-18; `--uop-opt2=0x19` | §58 |
| a linear dword search skips its non-matching passes (`--uop-opt2` 0x100) | **on** since 2026-12-31; `--uop-opt2=0x59` | §59 |
| `--branch-clock` | off: a measurement clock, not a speed lever | below |
| MMX in the tier | **declined**: `$uc_mmx_insn` returns 22 (`arg`) for every MMX form since `d1c848083` (2026-11-25) | below |

Branches: `uop-opt`, `opt/uop-flags`, `opt/uop-sse`, `fix-uopgate` and
`opt/gm-fold3` are fully merged. `perf/uop-x87-fast`, `perf/uop-coverage`,
`claude/uop-emms`, `uop-sse-bench` and `uop-trace-default` are merged by
patch or superseded on main. Two are not merged:
- `uop-loop-opts` (2026-12-02, 5 commits, ~2600 behind): bits A/B/C/D. They
  were never measured (`docs/perf/uop-bits-quiet-bench-20261202.md`), and
  its B bit is 0x8000000, which main now uses for XLDOP. A port would need
  new bit numbers.
- `uop-opt-rglazy-main` (`--uop-reguard-lazy`): off on the branch and not
  re-measured.

**`--branch-clock`.** It charges one budget block per executed x86 branch,
not one per threaded block cut. A threaded cut depends on decode history,
and a fold charges its own way. So under the default block clock, a batch
stops on a different instruction with the tier on or off, and two arms'
guest timing drifts apart (§8). The branch clock makes the stop point a
property of the guest program, which is what lets an A/B demand the same
API counts and frames. It is not a speed-up. "H3 −51%" was measured with
`--branch-clock` in both arms, and the tier does not need it to run.

Turning it on by default would:
- change how much guest work a batch is, so every app's `--batch-size` /
  `cliTickMsPerBatch` tuning, every recorded route, snapshot fingerprint and
  frame hash would shift;
- switch off the RLE_RUN fold, which cannot stop mid-row (Caesar III's
  sprite rows, uop-optimizer-pipeline §10.15);
- change how LUT_RUN is charged.

The browser has no use for cross-tier exactness, so it stays a test and
benchmark flag.

### 33.2 Box A/B

Box `bx_65zfka6v`, AMD EPYC 4 vCPU (KVM), Node 24.22.1. Snapshots per arm
were saved under `--branch-clock`, because the fingerprint covers execution
flags. Every arm replays a fixed range from its own snapshot. The measures
are whole-process `/usr/bin/time` user CPU and `perf stat`
`instructions:u` / `cycles:u`. The end guest hash, the `Stats:` line and
the end PNG were recorded too. The arms are runtime flags on one module,
so they are the same wasm:
- `ctl`: defaults;
- `nul`: `ctl` again (null band);
- `xl`: `--uop-opt=0xA6FFDB7`;
- `sse`: `--uop-sse --uop-sse-native --uop-retry-ladder=15`.

Workloads (routes from `scratch/runs/20261130-bench-more-apps/routes-all.json`):

| key | app, snapshot → end batch | why |
|---|---|---|
| spel | Spelunky Classic 28400 → 28900 | GM8 (Delphi runner), x87 mixer |
| h3 | Heroes III 4700 → 5540 | Miles audio thread, x87 polyphase (§30.1) |
| sc | StarCraft 4700 → 6000 | integer |
| castle | Castle (GM5) 4560 → 5300 | Delphi app |
| jazz2 | Jazz Jackrabbit 2 14400 → 22000 | MMX |

**Sweep:** n=6, interleaved, arm order rotated per rep. The table gives
the paired per-rep median Δ against `ctl`.

| wl | nul user / ins | xl user / ins | sse user / ins |
|---|---|---|---|
| castle | −4.97% / −0.03% | −5.88% / **−0.25%** | −2.81% / +0.21% |
| h3 | +0.60% / −0.06% | +8.96% / **−1.63%** | −2.02% / +0.03% |
| sc | −6.99% / −0.02% | −3.77% / −0.02% | −12.17% / −0.16% |
| jazz2 | −11.28% / −1.07% | −3.63% / −0.86% | −19.23% / −0.78% |
| spel | +1.34% / +0.00% | +0.47% / **−2.06%** | +1.10% / −0.00% |

User CPU does not resolve anything on this box:
- The `nul` per-rep ranges reach [−23%, +31%].
- IPC on identical instruction counts moved from 1.84 to 2.38 (sc).
- `--no-wasm-dynamic-tiering` did not help: it took +20% instructions and
  was still ±8% (`timing/tier.jsonl`).

`instructions:u` is stable to about ±0.1% on spel/sc/h3 and ±1% on
jazz2/castle.

**Focused XLDOP runs** (`cycles:u` median, minimum in brackets, G):

| wl, n | ctl | nul | xl | xl instructions |
|---|---|---|---|---|
| spel, 10 | 65.0 [62.2] | 64.0 [61.3] | 65.1 [63.4] | −2.09% [−2.20, −1.94] |
| h3, 10 | 55.4 [52.4] | 55.3 [52.7] | 53.4 [51.0] | −1.66% |
| h3, 12 | 53.9 [51.8] | 54.0 [51.9] | 52.6 [50.8] | −1.69% [−2.47, −1.23] |

**Correctness.** Within each workload, every arm gave the same `Stats:`
line (API calls, batches) and the same end PNG; castle's and spel's PNGs
equal the shas recorded for those routes on 2026-11-30. The end guest hash
is equal across all arms on h3 and sc. On castle, jazz2 and spel it differs
between arms, but a second boot of `ctl` itself (`ctl2`,
`timing/ghash.jsonl`) also differs from `ctl` with identical Stats and PNG.
So that is boot-to-boot variance in a snapshot taken from a fresh boot,
not divergence caused by an arm. Spelunky's boot-constant dword is §32.4.

**Native code** (x64, this box; module `bd223f3e…`, `native/`):

| function | SM C163.0 Ion | V8 16.1.127 TurboFan |
|---|---|---|
| `$uop_fast` | 21160 B, 0 calls | 21952 B, 4 calls (V8's out-of-line stubs, as in §30.4) |
| `$uop_run` | 2053 B | 14528 B |

Each listing is shared by all four arms, which differ only at run time.
XLDOP's fused tail is already compiled into `$uop_fast` on main. The arm64
listings are §30.4's, unchanged since; this box only measured x86-64.

### 33.3 Verdicts

- **XLDOP: stays off.**
  - It is exact, and it cuts instructions by 2.1% on Spelunky and 1.7% on
    H3.
  - Spelunky, the app it was built for, shows no cycle gain: median
    65.1 G against 65.0 G.
  - H3's −2.4% / −3.5% median cycles sits inside the per-run spread.
  - Re-measure on a box with a ~2% null band before flipping. If it
    flips, change only `$uop_opt`'s initializer to `0xa6ffdb7`.
- **`--uop-sse --uop-sse-native` + ladder 15: stays off** (superseded:
  default-on since 2026-12-12, §43). No measurable
  effect on these five non-SSE workloads (instructions within ±0.2%), so
  ladder bit 8 costs nothing here. §25.6's other preconditions still stand:
  a second SSE-heavy app in gameplay.
- **Nothing else is pending.** The Delphi fold and the stacked optimizer
  are default-on and have been since 2026-11-25 and 2026-11-30.

### 33.4 MMX and x87 in the tier (for the Miles audio folds)

- **Registers are not in locals.** GPRs, MMX registers and x87 registers
  all live in memory across a program; nothing is held in wasm locals.
  - Operands are absolute vreg addresses.
  - §26.3 measured promotion as a no-go for now (~1–2% on H3).
  - §27.2's window-slot locals were slower.
  - x87 values are the f64 slots in `$fpu_base`, with lazy 80-bit images
    (§28).
- **x87 runs natively** in `$uop_fast` under X87N (0x80000, in the default
  mask). `d1c848083` had turned it off; it came back on 2026-11-27 and
  2026-12-08. The native forms (07e `$uc_x87_native_op`):
  - FLD/FST/FSTP m32/m64, FILD m16/m32/m64, FIST/FISTP;
  - D8/DC arithmetic and compares on m32/m64 and registers, DE pops;
  - FLD/FXCH/FST/FSTP ST(i);
  - FUCOM(P)(P), FCOMPP, FNSTSW AX, FLDCW/FNSTCW.

  These go to `$svc` (06's executor, one service op each, still inside the
  program): the other D9 register forms (FCHS, FABS, FLD1/FLDZ, FSQRT,
  transcendental), m80 forms, FMUL under PC 24, and NaN, Inf or denormal
  operands. A live FILD m64 shadow also sends the native arms to 06.
- **MMX does not run in the tier at all** (until §34, which restores it with
  option (a) below). Since `d1c848083`,
  `$uc_mmx_insn` returns 22 for every MMX instruction, so any loop that
  contains one stays threaded (06c, one dispatch per instruction).
  - The ops built in §16 (`$uc_mmx_body`, 07d 72–77/86) are still in the
    source, but nothing reaches them.
  - That undid §16's −50% Deus Ex / −35% Unreal SE.
  - On this box, jazz2's replay declined 72 heads and h3's 36 with reason
    22. Reason 22 also covers stack-slot forwarding, so not all of those
    are MMX.
  - It is the likeliest reason why a Miles thread's MMX ADPCM loop, and
    any x87 code in the same loop, runs threaded.
- **Why it was disabled, and what re-enabling needs.** Since `d1c848083`,
  an MMX register write is `$phys80_write`: it writes the f64 slot, clears
  the raw-shadow bit, and publishes the mantissa, SE = 0xFFFF and the
  image-valid bit. Completion is `$mmx_enter` (TOP = 0, tags all valid),
  and only when the instruction did not redirect. A read is
  `$phys80_materialize`. 07d's MXOP family wrote the cells directly
  ("Type7 direct stores cannot publish exact80 metadata at fault
  boundaries"). Re-enabling needs MX ops that keep the same contract
  without calls in `$uop_fast`. Either:
  - (a) inline the publish: three stores plus the mask word, and TOP/tag
    once per MMX op; or
  - (b) a lazy form like §28's: mark the f64 slot stale and let
    `$phys80_sync` in the run() epilogue, and any x87 reader through
    `ux-img-get`, derive it.

  Then flip `$uc_mmx_insn` back to `$uc_mmx_body`, run the §16.3 `mmx-*`
  cases plus `test-mmx-x87-alias`/`-images` against the tier, and finish
  with an exactness pass on Jazz2, Deus Ex and Unreal.
- **Probe-before-run already exists in the tier.** A program's memory
  windows are guarded before the µops that use them, and a window miss or
  a fault exits through a deopt stub at the instruction boundary before
  any write of that µop (§3, §9). So an address that could fault is
  already never touched after a partial commit. What `d1c848083` needed
  was not an address probe but the register-image metadata at every exit.
  That is (a) or (b) above, owned by 07d/07e, not by 06/06c/07b.

## 34. MMX back in the tier, on the physical-image contract (2026-12-10)

§33.4's option (a): the 07d MX ops keep 06c's 80-bit register-image contract
themselves, inline, and `$uc_mmx_insn` lowers MMX again. `$uop_fast` stays
call-free.

### 34.1 What the ops do

MMn is physical x87 slot n. Its mantissa is the `$MMX_FILE` cell; its SE and
the image-valid / stale masks are at `$fpu_image_base` (06 `$phys80_*`).

- **Write** (`mx-put`, every op that writes a register: 72 LDX64, 74 MXOP,
  75 MXSHI, 76 MXFROM32). The same stores `$phys80_write(n, v, 0xFFFF)`
  makes, inline:
  - the cell;
  - the f64 slot, as `$phys80_decode` gives it for SE 0xFFFF: −0 for a zero
    mantissa, −inf for `0x8000…`, otherwise the −NaN `0xFFF8…`;
  - the raw-shadow bit cleared, SE 0xFFFF, the valid bit set (the stale bit
    untouched, as in 06).

  Then `$mmx_enter`: TOP 0, every tag valid. Cell 8 (staging for a memory
  source) is not a register and does neither; the MXOP that consumes it
  does both.
- **Stores** (73 STX64, new 114 MXST32 for `movd m32,mm`, 77 MXTO32): the
  enter comes after the store, so a fault or window miss leaves the
  instruction to threaded code with nothing changed. `movd m32,mm` used to
  be MXTO32 into a scratch slot plus a 32-bit store; the staging op set
  TOP/tags before the store could miss. MXST32 is 73's arm with size 4.
- **Reads.** 06c reads through `$mmx_get` = `$phys80_materialize` first. In
  the tier an op checks the valid bit of every register it reads (`mx-bad`)
  and, when one is clear (x87 wrote that slot: a stale image, a live FILD
  shadow, or none), goes to `$svc` before writing anything. `$uop_run`'s
  `$uop_mx_svc` materializes exactly the registers 06c's handler would
  read (73/114 s, 77 a, 75 a, 74 b, and 74 a unless movq) and re-enters the
  same op. `uop_mx_svcs()` counts these; `run.js` prints `mx-svc=`.
- **EMMS** (86) now also sets TOP 0, as `$th_emms` does.

So every exit a program can take — a budget check, a window-miss deopt, a
fault, a side exit — leaves the image state threaded code would have left at
that instruction boundary.

### 34.2 Compiler and refusal reasons

`$uc_mmx_insn` lowers through `$uc_mmx_body` again. Reason 22 was split by
real cause:

| code | name | meaning |
|---|---|---|
| 28 | `mmx-declined` | `--uop-mmx=decline` (`set_uop_mmx(2)`): every MMX instruction refused, the tier as it was from `d1c848083` to this change. The A/B control; in the browser `?uop-mmx=decline` (and `?no-uop-mmx` for 0), reaching the main instance, the guest Worker and spawned threads (`test/test-browser-uop-mmx-param.js`). |
| 29 | `mmx-form` | a subop with no MXOP arm (`psadbw`); `$uc_mx_sub_ok` checks the arm mask |
| 30 | `stack-fwd` | an instruction that cannot take a stack slot forwarded to an elided push's temp (was lumped into 22) |

`--no-uop-mmx` (0) still turns the family off. Per-thread `uop[thread …]`
lines now carry `mx-svc=` and the thread's decline counts (the decline
counters are shared memory, so they read the same on every thread).

### 34.3 Exactness

- `test/test-uop-mmx-image.js` (new, unit tier): 160 random MMX loops (every
  lowered form, register and memory; x87 FLD/FILD/FADD/FSTP mixed in so MMX
  meets stale, shadowed and pushed slots; epilogues FNSAVE/FRSTOR, FXAM,
  FSTP m80/m64 with and without EMMS), threaded vs installed tier, batch
  budget 1–4 under `--branch-clock` so budget exits land mid-loop. It
  compares after every batch: registers, EIP, CW/SW/TOP/tags/raw tags, the
  FPU file (f64 slots and live shadows), image metadata, the MMX file and
  output memory. Plus 10 cases where a walking load or store leaves its
  page, trapping and SEH-redirected. 956 `$uop_mx_svc` calls across the
  run. A mutation (no SE store in `mx-put`) fails 38 of 50.
  - Two things are masked. A shadow whose raw-tag bit is clear is
    unreadable, and x87N's FLD1 leaves a 1 there that threaded code does not
    (pre-existing; no MMX involved). And at a hard trap, threaded code's EIP
    is its block entry while the tier's is the faulting instruction's
    boundary; every other field must match.
- `test-uop-compiler.js`: the §16.3 `mmx-*` cases run in the tier again
  (`d1c848083` forced them to `declines:true`). The two `mmx-sat` copies
  first failed `mmx-form`: the subop mask missed `psubusb`/`psubusw`
  (40/41); fixed.
- `test-mmx-entry.js`: the uop blocks again require the loop to compile and
  enter, with the same literal results and fault state.
  `test-mmx-x87-images.js`: the mixed x87/MMX loop compiles and keeps the
  full images.
- The seven `test-mmx-*-prefix.js` tests fail identically on c1e448052
  without this change (66-prefixed SSE2 forms now accepted); not touched.

Real apps, box bx_65zfka6v, `--branch-clock`, per-arm snapshots (§34.4):

| app | API calls | batches | end PNG | guest hash |
|---|---|---|---|---|
| Jazz2 demo | 774311 = | 22000 = | = | varies boot-to-boot in both arms |
| Heroes III demo | 86265678 = | 5540 = | = | **= (4a739e339cadc21e in every run)** |
| Deus Ex demo | 1265978 = | 800 = | = | varies: two ctl boots differ, two mmx boots differ |
| Unreal SE | 5788882 = | 1800 = | = | varies boot-to-boot |

Full boots without snapshots (ctl twice, mmx twice on Deus Ex) gave the same
PNG and API counts. Deus Ex's guest hash differs between two boots of the
*same* arm, so it cannot decide; Heroes III's is stable and identical across
arms.

### 34.4 A/B on bx_65zfka6v

- **Box and module.** bx_65zfka6v: AMD EPYC KVM, 4 vCPU, node v24.22.1.
  The module was built on the box from c1e448052 plus the change, sha256
  `8b82e1b1…`, byte-identical to the laptop build.
- **Arms.** Runtime flags on that one module:
  - `ctl` = `--uop-mmx=decline`;
  - `mmx` = defaults;
  - `nul` = ctl again, from ctl's snapshot (null band).
- **Method.** As in §33.2: per-arm `--branch-clock` snapshots, a fixed-work
  replay to the end batch, arm order rotated per rep, one run at a time,
  n = 10.
- **Workloads.**
  - Jazz2: 14400 → 22000.
  - H3: 4700 → 5540.
  - Deus Ex: 450 → 800, with the §16.4 flags.
  - Unreal SE: 900 → 1800, with the §16.4 flags.
- **Columns.** Each cell is the median of the paired per-rep change vs ctl,
  with [min, max]. Evidence: `scratch/runs/20261210-uop-mmx/`.

| workload | arm | instructions:u | cycles:u | user CPU |
|---|---|---|---|---|
| Jazz2 | mmx | **−6.81%** [−8.04, −4.24] | −0.86% [−12.6, +12.6] | +3.7% [−20.6, +17.7] |
| | nul | +0.13% [−1.35, +0.99] | +4.88% [−15.6, +16.8] | +5.8% [−21.6, +20.3] |
| Heroes III | mmx | −0.32% [−0.65, −0.07] | +0.47% [−11.6, +20.7] | +0.1% [−10.5, +26.1] |
| | nul | −0.10% [−0.33, +0.30] | −3.13% [−25.7, +31.6] | −1.6% [−28.9, +53.5] |
| Deus Ex | mmx | **−40.52%** [−40.58, −40.44] | **−36.42%** [−49.5, −32.4] | **−34.3%** [−51.5, −31.2] |
| | nul | +0.04% [−0.12, +0.12] | +2.86% [−17.6, +27.8] | +4.8% [−20.1, +40.4] |
| Unreal SE | mmx | **−39.86%** [−39.87, −39.85] | **−37.25%** [−49.4, −33.0] | **−36.4%** [−50.3, −31.1] |
| | nul | −0.00% [−0.02, +0.01] | −2.50% [−13.7, +22.9] | −3.0% [−16.2, +27.6] |

- **Deus Ex and Unreal SE.** These get §16.4's win back: −50% / −35% user
  CPU then, −34% / −36% now, with the new image publishing in every MX op.
- **Jazz2.** −6.8% instructions. Cycles are within the null band.
- **Heroes III.** Neutral. The window's MMX (36 heads, the Miles service
  thread and Smacker) was not a large share. Per thread, the tier's enters
  on the Miles thread (`tid=1`) are unchanged at 24.9M. The 36 refused
  heads became installs, plus 3 `head-unsupported` and 1 `call-indirect`.
  `mx-svc` = 0 on every thread of every app: no app loop met a
  stale-image read. Only the unit test's mixed loops did (956 services).

Refused heads, ctl → mmx (decline counters at the end of each replay):

| app | `mmx-declined` (ctl) | after |
|---|---|---|
| Jazz2 | 72 | 0; no-backedge 31→30, call-indirect 10→9, program-too-big 2→3 |
| Heroes III | 36 | 0; head-unsupported 36→39, call-indirect 18→19 |
| Deus Ex | 89 | 0; no-backedge 164→165 |
| Unreal SE | 197 | 0; no-backedge 67→65 |

No head was refused with 29 `mmx-form` (psadbw) or 30 `stack-fwd` in these
windows.

### 34.5 Native code

The program is `$uop_fast`, which stays call-free with no added spills.
Captures are in `native/`, made with `tools/wasm-native.js`.

| | base c1e448052 (`bd223f3e…`) | this change (`8b82e1b1…`) |
|---|---|---|
| x86-64 SM 163.0b2 Ion | 21160 B | 22168 B, 0 calls, no rsp/rbp spills |
| x86-64 V8 16.1.127 TurboFan | 21952 B | 23168 B, only the 4 out-of-line trap/stack-guard stubs |
| arm64 SM 155.0b4 Ion | 20632 B | 21672 B, 0 calls, sp refs 5 = base |
| arm64 V8 15.4.49 TurboFan | 17440 B | 18528 B, 4 stub `bl` = base, 52/30 sp stores/loads = base |

`mx-put`'s publish is about 1 KB of code across the five writer arms: a
select pair for the f64, an and-not for the raw tag, a store16, an
or-into-mask and two global sets. `$uop_mx_svc` (242 B Ion / 832 B
TurboFan on x86-64) is cold: it is reached only from `$uop_run`, and its 4
calls are `$phys80_materialize`.

### 34.6 The MMX write's x87 side is lazy (2026-12-10)

The question was whether MMX↔x87 coherence (d1c848083) could be switched
off. The census answered it: across ten MMX apps (Deus Ex 2.4 G MMX
instructions, Unreal 2.6 G, Jazz2, Comanche Gold, Outcast, UT, Heroes III,
Age of Wonders 2, UT2003, Serious Sam), no x87 instruction ever read an MMX-written
register without an intervening EMMS or FINIT. No FSAVE or FRSTOR ran with MMX
state live, and no MMX instruction read an x87-written register other than the
PXOR/PSUBD zeroing idiom. So no app depends on the aliasing. Dropping the image
outright is still not exact, though: Unreal's run diverged without it.
`scratch/runs/20261210T1020Z-mmx-x87-sync/` has the evidence.

So the eager x87 side of an MMX write was made lazy instead. Turning it off per
app was rejected. An MMX write stores only the mantissa (06c `$mmx_set`, 07d
`mx-put`). It sets bit n of `$mmx_pend` and closes 06's `$fpu_direct` gate;
`$fpu_direct_on` holds the user setting. `$mmx_flush` then writes the eager
bytes: the f64, a cleared raw-tag bit, SE 0xFFFF and the valid bit.

The flush runs wherever code can observe the x87 side:
- `$fpu_exec_mem_plain`, which pending state reaches because the gate is closed;
- `$fpu_exec_reg` and `$th_ftol_native`;
- the 07d native x87 arms, through `$mp` → `$svc`;
- `$win32_dispatch` and `$win16_dispatch`;
- the win16 bridge save, before its raw-tag word;
- the Delphi gmf fold;
- `$phys80_sync`, which every return to the host runs. Between `run()` calls,
  memory therefore holds exactly the eager bytes.

MMX reads treat a pending slot as a current image. In `$uop_fast`, `$mp` is the
loop's local copy of `$mmx_pend`. The loop makes no calls, and the hist hook
re-reads the global.

Checks:
- `test-mmx-x87-lazy-fuzz.js` compares one-block execution against per-instruction
  stepping, and uop loops against stepped execution, over random MMX/x87
  interleavings. Its dumps are byte-identical to the eager build.
- A mutant that never closes the gate fails 14 of 400 cases.

Results:
- Box instruction counts: Deus Ex −8.6% (530.7 G → 484.8 G) and Unreal −8.0%
  (1156.3 G → 1063.6 G). Guest hashes and API counts are identical to main.
- perf-suite: micro/mmx −4.45%, heroes3 −0.34%, mcm −0.11%.
- The one regression is micro/x87_chain at +0.66%, the `$mmx_pend` test still
  paid by `$fpu_exec_reg`.

## 35. Folds vs the µop tier: who takes a hot loop, and the x87/MMX folds deleted (2026-12-10)

Question: with x87 lowered natively (X87N) and MMX back (§34), does a
decode-time loop fold still earn its keep, and if a loop is both foldable and
µop-compilable, which one runs it? Evidence:
`scratch/runs/20261210T0745Z-fold-vs-uop/` (box bx_x6wssaer, main 208dcdabd).

### 35.1 The tier has priority by construction

- **Compile does not see the fold.** A head is compiled when its hot counter
  trips at a taken transfer (`$bx_hot_bump` in 07c, from `$branch_end_at` /
  `$chain_hot_ok` in 04), through `$uop_try` → `$uop_compile`. 07e lowers the
  **guest bytes**, not the threaded stream, so a fold in the threaded block
  cannot hide a loop from it or change what it lowers.
- **Enter comes first.** `$uop_install` retires the page, so the block is
  re-decoded, and `$decode_block` emits the enter op (H470) ahead of
  everything else whenever `$uop_map_get(start)` has a program. A fold behind
  it runs only as the threaded fallback: iterations before the head got hot,
  and exits.
- **A program never enters a fold handler.** A form 07e does not lower
  natively goes to `$svc` (06's per-instruction executor); exits land in
  threaded blocks.

So a fold runs in steady state **only in loops the tier refuses**, and there
is no refusal reason "fold" (none exists in the 07e reason table, §34.2).

### 35.2 Counts (folds on vs off, same build, `--branch-clock`)

| run | µop installs | enters | API calls / end frame | fold activity (folds on) |
|---|---|---|---|---|
| Heroes III, window 1945..2445 | 905 = | 20,973,509 = (T1 10,470,482 =) | 12,944,125 = / = | T1 pipeline4 7033 sites / 35.6M runs, island 3801 / 9.7M; main island 30 / 17.9k; 0 probe fallbacks |
| Motocross Madness, 150000..185000 | 872 = | 9,484,097 = | 2,057,957 = / = | pipeline4 316 / 90.9k runs, island 1587 / 12.1M |

Every µop counter is identical between the arms (installs, enters, blocks,
every decline reason), so the folds changed no tier decision. On Heroes III's
T1 (Miles mixer thread) the folded loops are the ones the tier **declines for
non-x87 reasons**: `bswap` (10 heads in mp3dec.dll), one-operand
`imul m32` (mss32.dll's integer resampler, weight 2.83M; needs `--uop-muldiv`),
`lock inc/dec`, no-backedge and retired-poor heads. T1 handler mix in the
window: 144.6M dispatches, raw x87 29.6M (20.5%), fused 14.5M (H449 11.49M,
H451 3.02M), H470 enters 8.68M.

MW3's projection loop (mech3demo.exe 0x4fd394, the loop the island fold was
built for, the body the deleted `tools/bench-mw3-mixed-kernel.js` ran; harness `mw3k.js` in the evidence dir), 20 rounds × 50k
vertices, `perf stat` medians of 5, whole process:

| arm | instructions:u | cycles:u | island runs |
|---|---|---|---|
| tier on, folds off | 3.14 G | 0.941 G | 0 |
| tier on, folds on | 3.19 G (+1.6%) | 0.931 G (−1.1%, noise) | 256 (pre-hot only) |
| tier off, folds off | 5.07 G | 1.427 G | 0 |
| tier off, folds on | 5.57 G (+9.8%) | 1.369 G (−4.1%) | 1,000,000 |

The tier compiles it (one install) and runs it at ~0.6× the threaded
instructions; with the tier on the fold only covers the 256 iterations before
the head got hot. `test/test-fold-uop-priority.js` pins the ordering on a fold that stays (LUT_RUN): tier off, the fold runs every call; tier on, it runs only until the head is hot (255 of 3000 calls) and the compiled program runs the rest, with the same guest state in every arm.

### 35.3 Suite A/B (`tools/perf-suite.js --variant=…`, reps 3, 4 lanes)

Instructions:u, candidate vs baseline (same build); band = the null arm.

| workload | null | x87 folds on | MMX copy64 off | all folds on vs all off |
|---|---|---|---|---|
| heroes3 | −0.06% (1.74) | **+2.53%** (0.40) | +0.03% | **+2.65%** (0.25) |
| quake2_soft | +0.06% (0.06) | **+1.01%** (0.06) | −0.00% | **+1.01%** (0.10) |
| castle_gm5 | +0.00% (0.22) | **+1.06%** (0.30) | −0.01% | **+1.25%** (0.19) |
| mcm | −0.09% (0.38) | +0.31% (0.47) | −0.07% | +0.41% (0.14) |
| jazz2 | +0.93% (2.68) | −0.90% (3.62) | +1.83% (1.69) | +0.94% (2.13) |
| ut2003 (boot, 100..290) | −0.01% (0.22) | +0.04% | −0.11% (0.04) | +0.11% (0.23) |
| starcraft / heroes2 / moorhuhn | ≤0.01% | ≤0.07% | ≤0.01% | ≤0.08% |
| micro x87_chain (threaded only) | 0.00% | **+3.29%** | 0.00% | **+3.55%** |

Cycles:u spreads were 5–20% at 4 lanes, so no cycles delta is significant;
none points the other way. Every series had identical end frames and API
counts. UT2003 copy64 fired 24,619 times in its window; turning it off moved
nothing beyond the null band.

### 35.4 Verdicts (applied)

- **x87 folds (H449–H453), `$x87_fuse_pass`: deleted.** They win nowhere:
  they lose 1–2.7% instructions wherever they fire, and the one loop they were
  built for is compiled by the tier. The recognizers, handlers (slots retired,
  not renumbered), the 07c region-JIT span plumbing, the switches
  (`--x87-folds`, `--x87-fusion`, `--x87-fuse-debug`,
  `--no-x87-island-predecode`, `x87Folds`/`x87Fusion` app keys) and their tests
  are gone.
- **MMX copy64 (H419 0x80000001): deleted**, neutral on UT2003, its only user
  (the exact 78-byte body exists only in UT2003/UT2004 modules in the 7089-file
  corpus scan). Its disabled siblings (stream, pipelined, fill64) were dead and
  went with it, as did `$fold_probe` and `--no-fold-probe`, which only they
  used.
- **Policy for any future fold: tier first.** A fold is only worth adding for
  a loop the tier refuses, and the measurement is fold-on vs fold-off *with
  the tier on*. Before writing one for such a loop, check whether teaching 07e
  the refused form is cheaper: Heroes III's Miles loops are refused for
  `bswap` and one-operand `imul m32`, not for anything x87. Done in §36
  (T1 dispatches −40%, Heroes III −5.8% instructions).

## 36. Integer forms the Miles and SoftDrv loops were refused for (2026-12-10)

§35.4 left one lever on Heroes III's Miles thread: teach 07e the forms its
loops are refused for, instead of folding them. This section also covers two
forms from the Deus Ex / Unreal profile
(`docs/re-notes/deus-ex-unreal-where-time-goes-20261210.md`, lever 3).
Evidence: `scratch/runs/20261210T1240Z-uop-int-forms/` (boxes bx_4g8duhhn
and bx_65zfka6v). The commit A/B was against main 47aa4a602.

### 36.1 What 07e lowers now

| form | 07e kind | 07d | flags | switch |
|---|---|---|---|---|
| `bswap r32` | 36 | new op 115 BSWAP | none | `--no-uop-intx` |
| `shld/shrd r32,r32,imm8` | 37 | existing shifts + OR | `$set_flags_double_shift`'s raw record (mode 8: CF, OF = sign change, result) | `--no-uop-intx` |
| `rol/ror r32` by imm8, 1 or CL | 38 | new op 116 ROTF | exact mode 9 as `$set_flags_rotate` writes it | `--no-uop-intx` |
| `mul/imul r/m32` (F7 /4 /5) | 25 | existing MULW/SETMULF | as before | `--uop-muldiv-mask` bit 0, **now default on** |
| `div/idiv r/m32` (F7 /6 /7) | 26 | existing DIVW | as before | mask bit 1, **stays opt-in** (`--uop-muldiv-mask=3`; bare `--uop-muldiv` means 3) |

- **Rotates.** A rotate writes CF and OF and keeps ZF/SF/PF/AF from the
  record before it. That is why rotates were declined (§21: Indeo 4's
  `cmp / ror / jz`).
  - Kind 38 writes the incoming record to the globals first (`$uc_rec`; the
    program declines if it cannot). ROTF then packs the old ZF/SF/PF/AF with
    the new CF/OF into raw mode 9, exactly as `$set_flags_rotate` does.
  - A CL count of 0 leaves the value (the engine's variable shifts mask like
    wasm's, so `x<<0 | x>>32` is `x`) and the record (ROTF tests the count)
    untouched.
  - OF is computed for every count, as `$do_shift` does: rol `msb ^ CF`, ror
    `bit31 ^ bit30`.
  - Kind 38 skips the record entirely when no consumer reads it
    (`$uc_rec_skip`).
- **muldiv as a mask.** `$uc_muldiv` was a flag that was off. The A/B below
  shows mul wins and div loses, so it is now a mask: `set_uop_muldiv(1)` is
  the initializer, and the worker inheritance passes the mask through.

### 36.2 A pre-existing shift-OF bug, and what fixing it cheaply took

The fuzz cases found a divergence from threaded code: the tier's shift
records (kinds 11 and 18) wrote **OF = 0**, while `$do_shift` has recorded
mode 8 with `flag_b = OF` since 5113f1363. So `shl r,1; jl/jg/seto` read the
wrong flag after a compiled shift. The new `shift-of` case pins it for
shl/shr/sar by 1, by an immediate and by CL, through seto/setl/jg.

The first fix computed OF at every shift whose record could be written
anywhere. That cost **Heroes II +3.6% instructions** (attribution run: the
same tree with the OF code disabled came out at +0.08%).

The landed version computes OF only where it is needed:
- **shl:** OF is bit w-1 of the result ^ CF. It is derived inside
  `$uc_rec` from the result and the CF temp, so a loop pays nothing per
  iteration; the two ops run only when a record is written.
- **sar:** OF is the constant 0.
- **shr:** OF is bit w-1 of the operand, which the result no longer holds.
  It costs one SHRI at the shift, because `$uc_valof` zero-extends at w, so
  no mask is needed.
- **Kind 18:** dropped a redundant mask.

After this change Heroes II is −0.03%.

### 36.3 Census: Heroes III T1, window 1945..2445, `--branch-clock`

c0 is main and c1 is the candidate. Both runs had the same 12,944,125 API
calls and the same end frame.

| | c0 | c1 |
|---|---|---|
| T1 dispatches | 229.7 M | 138.4 M |
| threaded block entries in window | 16.97 M | 4.30 M |
| raw x87 handlers | 129.5 M | 107.8 M |
| H470 enters | 8.67 M | 2.49 M |
| refused forms (weight) | imul 2.83 M, bswap 1.78 M (10 heads), lock inc/dec ~5.5 k each | lock dec 11.1 k, lock inc 5.6 k |
| not taken: installed / no-verdict / live / no-backedge / poor / head-unsupported | 25.5 / 11.8 / 18.1 / 11.2 / 16.0 / 17.4 % | 48.3 / 32.3 / 11.6 / 5.1 / 2.2 / 0.4 % |

- **No-backedge and poor heads.** The task listed these as their own
  refusal. In c0 they were not: they were consequences of the imul/bswap
  refusals.
  - The mss32 resampler's `0x210192bf` was retired poor with its exit at the
    refused `imul` (`+0x210192cd`).
  - mp3dec's poor heads all exited at a refused bswap (`+0x220039f9`,
    `+0x22003cca`).
  - They went away with those forms; nothing was done for them directly.
- **`lock` forms.** What remains is `lock inc/dec`: about 17 k entries in
  the window, a single increment or decrement of a refcount. They are not
  worth lowering (atomic RMW on shared guest memory), so they are left
  declined.

### 36.4 Unreal Nyleve and Deus Ex Training (gameplay windows 1550..2290, 1600..1990)

These are full-boot censuses with the profile's gp.sh routes. Arms:
`--no-uop-intx` vs default, same wasm.

| | Unreal base | Unreal cand | Deus base | Deus cand |
|---|---|---|---|---|
| threaded block entries | 243.5 M | 238.2 M (−2.2%) | 56.5 M | 55.8 M (−1.3%) |
| `rol cl` refusals (weight) | 10.2 M (4 heads) | 0 | 1.12 M (5 heads) | 0 |
| loop-too-big (share of not-taken) | 0 | 5.1% (5 heads) | 2.5% | 3.5% |

- **SoftDrv's span-setup heads** (`softdrv+0x1091f32e/37a/395/6e1/70a`) now
  scan and are declined **loop-too-big**. The outer span loop is 132–160
  instructions.
  - `--uop-retry-ladder=15` (§24 bit 8, halve on loop-too-big) compiles them:
    threaded entries fall to 230.4 M (−5.4%).
  - But whole-process instructions **rose** 0.2% on Unreal and fell 0.3% on
    Deus (2 reps each), so bit 8 stays off.
- **fire.dll** (`+0x10412e00/2e/50`, 17.3 M weight, 7% of threaded entries)
  is the other half of lever 3. It is **not** a missing decode form: the
  procedural texture code patches the disp32 operands of its own
  `mov r8,[ebp+disp32]`. `$uop_vol_note` therefore marks those dwords
  volatile, and the scan declines any instruction overlapping one; the
  census names the decline by the opcode.
  - `--no-uop-volatile` makes it worse (+0.48% instructions, code-write
    kills and recompiles).
  - Compiling it needs operands whose displacement is read from guest code at
    run time, which is a new operand class, not a form. Left as follow-up.
- **Expected vs measured.** The profile expected ~10–15% on Unreal SoftDrv,
  from "36% of executed blocks". That 36% is the whole threaded share
  (241 M of 673 M blocks), not these heads; the rol and fire.dll heads are
  ~15% of threaded entries.
  - Measured whole-process (3 reps, null band 0.01–0.18%): Unreal −0.44%
    instructions, Deus +0.02%, same frames and API counts.
  - Cycles at 3 lanes were noise (null arm −7.5%/+1.4%).

### 36.5 Commit A/B (perf-release-runner, 5 reps, 2 lanes, null = control again)

Control is main 47aa4a602 (wasm `25af4778…`). The candidate is the landed
patch (wasm `eb8429a1…`). All runs used `--branch-clock` workloads from
`tools/perf-release-workloads.json`. Values are instructions:u medians;
cycles and user CPU are window medians.

| workload | instructions | null | cycles | user |
|---|---|---|---|---|
| heroes3 | **−5.83%** | −0.06% | −6.01% (null +1.78%) | −3.90% |
| starcraft | **−0.78%** | −0.00% | noise (null −10.8%) | noise |
| heroes2 | −0.03% | 0.00% | noise | noise |
| mcm | **+0.40%** | +0.09% | noise (34–59 G within one arm) | noise |
| micro (11 shapes, native insns per guest insn) | ≤0.1% except rep_string +0.74% | rep_string +0.96% | | |

Every arm had identical end frames, API counts and block counts.

- **mul vs div** (same-wasm A/B: off / mask 1 / mask 3, 5 reps):

  | workload | mask 1 | mask 3 |
  |---|---|---|
  | heroes3 | −4.92% | −3.94% |
  | starcraft | −0.53% | +1.44% |
  | heroes2 | +0.01% | +0.36% |

  Hence div stays off by default.
- **MCM's +0.40%.** About 0.2 points of it is unconditional: it is there
  with every lever off. The rest is the shift-OF exactness. It is not
  attributed further.

### 36.6 Native code

`$uop_fast` was disassembled for control and candidate with V8 TurboFan
(node 24.21) and SpiderMonkey Ion (C155): arm64 on the laptop, x86-64 on
bx_65zfka6v.
- The two new arms add 80–100 instructions in total.
- No calls on either engine; the 4 V8 `bl`s are the trap stubs, present in
  control too.
- V8 frame traffic is identical to control: arm64 51 stores / 31 loads to
  `[sp]`; x64 120/133 `(%rbp)`.
- SpiderMonkey's x64 `-0x4(%rbp)` pc store at each arm's tail is +2, one per
  new arm, the same pattern as every existing arm.
- ROTF's PF is a `popcnt` on x64 (both engines). On arm64, V8 uses
  `cnt/addv` and Ion uses a 12-instruction SWAR sequence. It sits on the
  record-write path only (flags live out).

### 36.7 Tests

- **`test/test-uop-compiler.js`**, compared bit-for-bit against threaded
  code. The state compare now includes AF (new `uop_af` export).
  - New cases: `intx-bswap-shxd`, `intx-shrd/shld-N`, `intx-mss32-resample`,
    `shift-of`, `intx-rotate` (CL counts 0..31, imm, by-1, over
    add/inc/logic/rotate/byte-cmp records) and `intx-rotate-exit` (a rotate
    between `dec` and `jnz`).
  - Result: all modes PASS, 1288 compiled.
- **Other suites, all pass:** `test-x86-basic-shift-flags` (81,840),
  `test-uop-fast-callfree`, `test-uop-fast-entry-state`,
  `test-fold-uop-priority`, `test-uop-mmx-image`, `test-uop-opt-identity`.
- **Block-clock note.** Back-to-back jcc diamonds in a fuzz body trip a
  hot-stop mismatch under the block clock that predates this work, so the
  cases use setcc/add.

### 36.8 Left

- **fire.dll's patched-displacement loads:** needs a run-time displacement
  operand (§36.4).
- **div/idiv:** find why DIVW loses on StarCraft (+1.4–2%) before turning
  mask bit 1 on.
- **SoftDrv span setup:** compiles under ladder bit 8 but does not pay. The
  span body's x87 service exits (re-notes lever 5) are the larger cost.
- **`lock` RMW and `shld/shrd` by CL:** weight ≈ 0 in every census here.

## 37. The hot gate: rate, not aliasing; a tagged 4-way table, a 4-way verdict map, a shared epoch (2026-12-10)

Quake III's gameplay window left about 65% of threaded block entries as
`no-verdict` heads, nearly all of the QVM code Q3 JIT-compiles onto the heap
(`0x7b16xxxx`) among them. `uop-census.js` said those entries sat "in hot slots
shared with another listed block", which read as aliasing. It was not, mostly.

Evidence: `scratch/runs/20261210T1950Z-uop-alias/`. Window: q3dm1 batches
4801–5101 (225 frames), the inputs of `tools/perf-quake3-active.cjs`.

### 37.1 What kept the heads out

- **The census heuristic was wrong.** With 512 direct-mapped slots and ~10.5K
  listed blocks, *every* block shares its slot with ~20 others, so "in a shared
  slot" was true of 100% of no-verdict entries. It said nothing.
- **Measured split of base's 12.97M no-verdict entries** (of 19.98M threaded),
  by turning each limit off on its own (`--uop-hot-age=0`, the tagged table):
  - aliasing alone: ≈0.49M (2.5% of threaded entries). The 4-way table by
    itself takes no-verdict from 64.9% to 62.7%;
  - the §22 rate gate alone (a head needs ~128 entries per 32K bumps): ≈7.07M;
  - both together: 11.55M. 1.42M stay below the threshold with neither.
  - Not causes: SMC (19 code-write kills, 9 flushes, 1 flush-all in the
    window); cache partitions (never full); heap code is not treated
    differently from image code anywhere in the gate.
- **Per head** (`tools/uop-hot-watch-preload.cjs`, one sample per batch):
  - base: QVM head `0x7b160a5f` owned its legacy slot in 2 of 403 samples
    (competitors `0x7b6b5a5e`, `0x46fa5c`, `0x41825d`, `0x422a5c`);
    `0x7b16102e` in 10 of 403;
  - tagged table, age 32K: `0x7b160a5f` keeps its way in 365 of 403 samples,
    but its count stays at 0–1. Its bump rate is far below its entry rate:
    most entries do not bump. Fallthroughs and unchained entries are the
    likely reason; this was not traced per entry. The 32K halving erases
    what little it gets. With no age it reaches ~138 and compiles. Exe heads such as
    `0x458e50` sit at a median count of ~65–77 under the 32K age.
- So the cause is the *rate*, and aliasing is a minor second. Q3's hot code is
  flat (4.7K heap blocks, no dominant loop), so few heads clear 128 entries per
  32K bumps.

### 37.2 Admitting more heads exposes the next limits

| Arm (block clock) | no-verdict | threaded entries | compiles (repeats) | flushes |
|---|---|---|---|---|
| base, age 32K | 64.9% | 19.98M | 1650 (11%) | 9 |
| tagged 4-way, age 32K | 62.5% | 19.96M | 1622 (10.7%) | 9 |
| tagged, age 128K | 37.1% | 14.76M | 2401 (15.5%) | 10 |
| tagged, age 512K | 21.0% | 13.30M | 4051 (30.8%) | 12 |
| tagged, age 0 | 9.5% | 14.92M | 21227 (71%) | 38 (arena full) |

By address, at age 128K vs base:

- exe no-verdict entries: 10.11M → 3.45M;
- heap no-verdict entries: 2.86M → 2.02M;
- the QVM heads at `0x7b16xxxx` leave the top-no-verdict list entirely. What
  remains on the heap is code entered ~10K times per window, spread over
  ~5.1K blocks.

- **The verdict map aliased.** It had 2048 sets × 2 ways. With a 2-way map,
  age 512K made 1007 of 1250 repeat compiles; age 0 made 14384 of 15105. A
  live program evicted from the map keeps running through its enter op, but
  it recompiles after the next re-decode or flush. 4 ways over the same 32 KB
  take age 512K's map-caused repeats from 1007 to 343.
- **Compile cost.** One compile is about 1 ms of `$uc_form_loop` (702 ms in
  the age-512K window vs 30 ms in base). Above ~128K the tier compiles more
  than it saves. Age 0 fills the arena (38 flushes) and costs +14.6%.

### 37.3 Change

- **07c hot table:** a new region `$UOP_HOT` (64 KB): 2048 sets × 4 tagged
  ways of {eip, packed count}. Set = `(eip * 0x9E3779B1) >>> 21`, so heap
  heads spread over all sets instead of meeting on eleven low address bits.
  - A miss wears down the coldest way, the same sticky rule as §21.5. A hit
    adds one.
  - Ageing is lazy and exact: the word is `epoch << 16 | count`. Reading a
    way halves its count once per epoch since it was written (`hot-eff`),
    which equals the old walk over every slot.
  - The epoch is 16 bits, so a way left untouched for exactly 65536+k
    epochs reads as aged k. That revives a sub-threshold count; it never
    gives a wrong verdict.
  - The hit path makes no call: `hot-eff`/`hot-pack` are macros and the set
    search is inline in `$bx_hot_bump`. Ion did not inline the helper
    functions (§37.5).
  - The table is shared by every thread's instance, as `$BX_RG_BASE`'s
    was. So the **epoch is shared too**: word 4096 of `$BX_RG_BASE`
    (`$BX_HOT_EPOCH`), which the old slots freed. Each instance still
    counts its own bumps toward the next halving, as each one used to run
    its own halving walk.
    - The first version kept the epoch in a per-instance global. One
      thread then read another's counts as aged by the difference of their
      epochs. Heroes II's second thread saw the main thread's ways as empty,
      and the reverse.
    - That cost Heroes II **+8.2% instructions** at age 32K (+12.3% at
      128K). The extra was all compile work on the second thread: the main
      instance's window compile volume was identical, 50 compiles and
      ~331 scans in both arms. The shared epoch brings Heroes II back to
      −0.03%.
  - New exports: `uop_hot_way_eip(eip,k)`, `uop_hot_way_count(eip,k)`.
- **07d verdict map:** 1024 sets × 4 ways in the same 32 KB, with the same
  multiplicative hash. A full set evicts the way whose program has the fewest
  enters. Free-way choice: the head's own way, then an empty way, then a
  dead marker.
- **The default age stays 0x8000.** 128K is Quake III's best point
  (−1.04%, §37.4), but on the suite it costs Quake II +3.56% and StarCraft
  +1.82%. Use `--uop-hot-age=131072` for Quake III. The real fix for Q3 is
  cheaper compiles, not a different gate (§37.7).
- **`tools/uop-census.js`:** the shared-slot heuristic now models the new
  table: a set is contested when it holds more than 4 listed blocks. The
  verdict-map aliasing count is the 4-way one.
- Heap and JIT code go through exactly the same gate as image code. A code
  write still kills programs through the existing SMC path. The hot table
  holds only counts, so a stale count for rewritten code costs at most one
  early compile, and that compile is validated like any other.

### 37.4 Measurements (box, x86-64, perf `instructions:u`, `--branch-clock`)

Q3 window, whole process (the software GL renderer is ~86% of CPU in the CLI,
so emulator deltas are diluted ~8×). All arms have the same `end.png`
(`7e421d164a276cf9`):

| Arm | reps (G instructions) | mean | Δ | µop enters |
|---|---|---|---|---|
| base 5777ab2d5 | 516.17 515.64 515.63 515.76 515.79 | 515.80 | — | 17.21M |
| tagged + 4-way map, age 32K | 515.44 515.14 | 515.29 | −0.10% (noise) | 17.51M |
| tagged + 4-way map, age 128K | 510.33 510.51 | 510.42 | **−1.04%** | 19.00M |
| tagged + 4-way map, age 512K | 546.15 535.05 | 540.60 | +4.8% | 18.92M |

The noise arm is the five base reps: 0.10% spread, against −1.04%.

Perf suite (`tools/perf-suite.js`, 3 reps, instructions in the fixed window,
baseline 5777ab2d5). A delta counts when it is past max(1%, 2× band):

| workload | age 128K, per-instance epoch (9a15dd79e) | age 128K, shared epoch (4fb8856ab) | **landed: age 32K, shared epoch (86f3acda0)** |
|---|---|---|---|
| heroes2 | +12.32% | −0.03% | +0.20% (band 0.08%) |
| heroes3 | +1.48% | +2.17% | +0.50% (band 6.85%) |
| jazz2 | +4.55% | +1.29% | −0.94% (band 3.74%) |
| moorhuhn | +0.50% | +0.51% | −0.17% (band 0.01%) |
| quake2_soft | +3.39% | +3.56% | −0.95% (band 0.06%) |
| starcraft | +1.16% | +1.82% | **−1.59%** (band 0.03%) |

Age 32K with the per-instance epoch (`--candidate-args=--uop-hot-age=32768`
on 9a15dd79e) gave: heroes2 +8.21%, moorhuhn −0.20%, quake2_soft −1.20%,
starcraft −0.71%. Heroes III and Jazz2 have wide bands (6.9%, 3.7%); their
instruction counts depend on thread timing, as on main.

Q3 at the landed build (86f3acda0, wasm sha256 ad7548c2…; same box; all
`end.png` 7e421d16):

- base: 7 reps, 515.63–516.28 G, mean 515.92 G. This is the noise arm,
  0.13% spread.
- landed (age 32K): 515.07 and 515.45 G, −0.13% and −0.09%, inside the
  noise. A third rep read 504.22 G (−2.3%). The same config gave a ~2%
  low outlier once before (§37.4 history), so it is not counted.
- landed with `--uop-hot-age=131072`: 510.42 and 511.03 G, **−1.0%**, and
  19.00M µop enters vs 17.21M.

So at the default the landed change is neutral on Q3 and helps StarCraft
and Quake II. Q3's gain needs the 128K age, which the suite does not
accept yet (§37.7).

### 37.5 Native code

Captured with `tools/wasm-native.js` on the box (x86-64): SpiderMonkey
JavaScript-C163.0 Ion, and V8 16.1.135 TurboFan (`--engine=v8`). Node is
v24.22.1. Modules: base 26f54dfa…, the first fix 2-way→4-way a00c8c51…,
landed ad7548c2…. Files are in `disasm/` of the evidence directory. The
laptop has no ARM64 `objdump`, so ARM64 was not captured.

- **`$bx_hot_bump`, Ion.**
  - base: 457 B, with calls to `$bx_hot_halve` and `$bx_hot_slot` on
    every bump.
  - first fix: 547 B, with calls to `$bx_hot_find`, `$bx_hot_eff` and
    `$bx_hot_pack` on the hit path. That is why they became macros.
  - landed: 733 B. The only call before the threshold is
    `$bx_hot_victim`, on a miss.
- **`$bx_hot_bump`, TurboFan.** base 3008 B, landed 7040 B: TurboFan
  inlines the victim scan and the four way-reads. The hot path is the same
  set-address multiply, ≤4 compare-and-branch steps, one epoch load and the
  count update. In steady state a bump is rare, because installed heads and
  settled "never" pages stop bumping. Heroes II's window has ~100K bumps
  against 43M threaded blocks.
- **`$branch_end_at` / `$chain_hot_ok`:** unchanged in Ion (985 B,
  202 B) and TurboFan (3840 B; 320 B landed vs 704 B base). They still
  call `$bx_hot_bump` out of line.
- **`$uop_map_get`:** identical size in both engines (Ion 135 B, calling
  `$uop_map_slot` + `$uop_live`; TurboFan 320 B). The 4-way slot scan
  is in `$uop_map_slot`, reached once per program entry lookup and not
  per dispatch.

### 37.6 Tests

- `test/test-uop-compiler.js` case `hot-alias`: two ping-pong loops whose
  four blocks share legacy slot 1 (the fixture asserts that). Both loops must
  install.
  - On 5777ab2d5 it fails with 0 installs and 0 compile attempts.
  - With the fix: 2 installs.
- `hot-age` is unchanged: it restores the default, 0x8000.
- `cc-short-leaf` "no trace was formed" under the branch clock was
  order-dependent on main: it fails alone (`UOP_CASE=cc-short-leaf`).
  - The leaf and its calling loop reached the threshold on the same
    iteration, the loop won, and the leaf was never tried.
  - In a full run, a count left in the leaf's shared slot by an earlier case
    was enough to tip it.
  - The case now calls the leaf twice per iteration. It passes alone and in
    the full run.
- Local (laptop) run of the landed tree, all PASS: `test-uop-compiler`,
  `test-uop-opt`, `test-uop-opt-identity`,
  `test-same-block-self-modifying-code`, `test-code-write-granularity`,
  `test-hot-block-counters`, `test-fold-uop-priority`,
  `test-uop-fast-callfree`, `test-uop-fast-entry-state`,
  `test-uop-ldx32-window-base`, `test-uop-mmx-image`.
  - On the box checkout, `ssen-scalar-ss` ("memory differs"),
    `test-uop-opt` and `test-uop-opt-identity` failed on 5777ab2d5 too,
    with the same cases. They pass on the laptop, so this is the box
    environment, not this change.

### 37.7 Left

- **Compile cost is what bounds admission.** One loop formation is
  ~77 µs of `$uc_form_loop` per scan, and there are about 5–6 scans per
  attempt: the ladder retries, and most scans fail at `$UC_MAX_SCAN`
  (600 instructions). Q3's flat QVM code would pay at 128K only if
  attempts were cheaper. Two ways to get there:
  - a cheaper failed scan, for example remembering where a head's scan ran
    out;
  - an O(n log n) record sort. Today it is an insertion sort, but it runs
    only after a scan succeeds.
- **QVM heads whose entries do not bump.** `0x7b160a5f` is the example
  (§37.1): it is entered far more often than it is bumped. Done in §37.8:
  the unbumped path is `$run`'s desk. Counting it does not admit these
  heads at the 32K age and costs StarCraft, so it is an opt-in knob.

### 37.8 Desk entries do not bump; counting them is a knob, off (2026-12-11)

Evidence: `scratch/runs/20261211T0200Z-uop-bump/`. Q3 window as in §37
(q3dm1 batches 4801–5101); StarCraft is the perf suite's route (window
4800–5300). Per-path counts come from a measurement-only counter build
(`census/census-instrumentation.diff`, never landed) whose end frame matches
the base build exactly.

**Where a block head is entered, and which entries bump** (Q3 window, base
4a1ff3a3b; entries over the whole window, all threads of the main instance):

| Path into a block head | Entries | Bumped |
|---|---:|---:|
| `$branch_end_at`, target unmarked (taken Jcc, `jmp`/`call rel32`, `ret`, `call [mem]`, `jmp [disp+r*4]`, `loop`, block end, µop side exits) | 13,975,646 | all |
| `$branch_end_at`, target marked no-bump (installed or settled "never") | 2,863,199 | none, by design |
| `$branch_end_at` early return (guards, budget, SBH, resolve miss) | 445 | all (`$uop_fast_bump`) |
| Jcc inline fast path (05-alu; marked targets only) | 316,928 | none, by design |
| Jcc adjacent fall-through (not a transfer) | 1,785,277 | none, by design |
| **`$run` desk, target unmarked** (includes the 445 early returns, already counted above) | **1,431,551** | **none** |
| `$run` desk, target marked / resolve miss | 12 / 549 | none |
| block chaining (`$chain_hot_ok`) | 0 (off by default) | — |

The desk's entries by producer: `jmp [mem]` (`$th_jmp_ind`) 902,508; API
returns (`$th_call_ind`'s thunk branch and the other thunk paths) 353,740;
other 130,325; `call [reg+disp]` (`$th_call_ind_ro`) 44,845; batch starts
240; `call reg` 9; `jmp reg`, `jmp [reg+disp]`, `jmp [disp+eax*4]` 0. These
handlers set `$eip` and `return`, so the next block is resolved by `$run`,
which never called `$bx_hot_bump`.

Per head: `0x7b160a5f` has 6,089 entries through `$branch_end_at` (all
bumped) and 16,961 through `jmp [mem]` at the desk (none bumped), so 74% of
its entries do not count. `0x7b16102e`: 900 bumped against 16,955 unbumped
(95%). The exe head `0x458e50`: 34,188, all through `$branch_end_at`.
StarCraft's window has far fewer: 279,478 unmarked desk entries against
9.57M through `$branch_end_at` (API returns 111,003, `jmp [mem]` 68,794).

**Arms** (all measured on the box, x86-64; the perf suite with 3 reps and
its null arm, StarCraft band 0.01%):

- **A, the desk bumps** (`$desk_hot_bump` from `$run` for an unmarked
  target, under `$uop_fast`; the early returns move there so they still
  count once). Q3: `0x7b160a5f` keeps its way in 301 of 301 samples and its
  count rises from 0–1 to a median of 109 (max 238). That is still below the
  256 threshold, so it is not compiled, and the window does not move: base
  503.94/503.82/503.84 G, A 504.20/503.59/504.68 G (+0.06%). Suite:
  **StarCraft +1.68%** (steps +1.52%), `micro/call_ret` +2.02% (each
  `call [ebp+eax*4]` target is now a bump); the rest are unchanged.
- **B2, only the guest indirect forms count**: the six desk-returning
  `jmp`/`call` handlers end in `return_call $branch_end` (a bump and a
  direct dispatch, no desk trip) and the desk itself still does not bump.
  **StarCraft +1.29%** (steps +1.12%), `api_storm` −1.60% (band 0.60%),
  `call_ret` unchanged.
- **A2, A without advancing the age clock** (a desk bump gives its age
  tick back, so the epoch stays 32K taken transfers long). Q3 unchanged
  (556.02/556.28 G vs 555.91/556.36/556.53 G on main 194c2271d).
  **StarCraft +13.9%**.

**Why StarCraft loses.** It is not the cost of the bump: StarCraft's window
has 0.28M desk entries, and +1.7% is ~1G instructions. With the same compile
count (1381 vs 1378 over the run), A has 9.5% more call-PIC misses (7.25M →
7.94M), 8% fewer TLB hits and 6% more halvings. `--uop-census` names the
reason. 132 heads that base installs are never installed in A, and 112 new
ones are. Base's long-running loop heads inside the 0x461xxx and 0x441dxx
functions (for example `0x441d66`: 3,360 enters for 4.04M blocks) are
replaced by heads at other entry points of the same functions: the targets
of indirect calls, which now reach the threshold first. The age makes the
gate a race, and counting the desk changes who wins it. A2 shows the
direction: the more desk entries count, the worse StarCraft gets. With no
aging at all (`--uop-hot-age=0`) the order flips: B2 180.56 G against base
189.97 G (−5%). But no aging is 3.3× slower than the default anyway.

**Landed: `--uop-desk-bump` (`set_uop_desk_bump`), default off.** With it
on, `$run` calls `$desk_hot_bump` for an unmarked target under `$uop_fast`,
and `$uop_fast_bump` stands down so an early return of `$branch_end_at`
still counts once. Off, the only addition is one more global test in the
desk's existing `$uop_fast` branch. The perf suite (61d0b234a against
main 194c2271d, 3 reps) measures it neutral: StarCraft +0.02% (band 0.01%),
steps −0.02%, every other row "same". jazz2_steps was void in both arms,
because the main baseline itself never reaches step 3000. Nothing on the dispatch path changed. The knob is for
the day attempts are cheap enough (§37.7) to admit more heads. The first
experiment then is A with `--uop-hot-age` raised, so that the age does not
turn the extra counting into a different race.

**Native code** (box x86-64, `tools/wasm-native.js` with `--wasm`/`--wat` on
the suite's clean builds: main 194c2271d `7504fe49…`, knob 61d0b234a
`c0e7f9ce…`; SpiderMonkey JavaScript-C163.0 Ion, V8 16.1.135 TurboFan, Node
v24.22.1; files in `disasm-knob/`; ARM64 not captured):

- `$run`: Ion 4152 → 4206 B, TurboFan 17344 → 17408 B, with one more call
  site (`$desk_hot_bump`, 230 vs 229 calls in TurboFan). In Ion the desk now
  does two global loads, `and`, `test` and `je`, then the existing `and -2`.
  Off, that is the whole cost, about five instructions per desk trip, and
  the desk runs only between blocks. Q3's window has 1.4M desk trips against
  20M threaded block entries. Nothing in a handler or in `(dispatch-next)`
  changed.
- `$desk_hot_bump`: Ion 123 B, TurboFan 384 B. A probes-counter load, the
  `$bx_hot_bump` call, a compare, and `$page_resolve` only if the bump
  reached `$uop_try`.
- `$uop_fast_bump`: Ion 83 → 100 B (the `$uop_desk_bump` test), TurboFan
  128 B both. `$branch_end_at` (Ion 985 B, TurboFan 3840 B) and
  `$bx_hot_bump` (733 B / 7040 B) are byte-for-byte the same size.
- Arm A, earlier, on 4a1ff3a3b (`disasm/`): the same desk shape, with the
  `$uop_fast` test alone, and `$branch_end_at` 985 → 949 B in Ion without its
  four `$uop_fast_bump` calls.

**Test.** `test/test-uop-compiler.js` `desk-entry`: a callee reached only by
`call ebp` (`$th_call_r`) or `call [ebp+8]` (`$th_call_ind_ro`) from a loop
the tier cannot lower. It gets no compile attempt with the knob off. With it
on, it gets 1 attempt, 1 install and 256 enters. On main, before this, it
got 0 attempts.

## 38. Ring eviction: a full arena keeps its hot programs (`--uop-evict=N`, default 1, 2026-12-12)

Evidence: `scratch/runs/20261212T0130Z-uop-evict/`. Base b71dc6c51.

### 38.1 Why

UT2003's census (re-notes `ut2003-where-time-goes-20261211.md`, "Hot table
and verdict map") put 98.7% of its repeat compiles after a full-arena flush:
42% of all compiles were a head compiling again because `$uop_flush` had
dropped every program when the 3 MB big arena filled, 15 times in a
300-batch window. GTA III's driving window repeats 23.9% of its compiles.

### 38.2 Change (07d `$uop_place`, `$uop_reclaim`, `$uop_tile_hot`)

`$uc_compile_locked` no longer flushes a full arena itself; it asks
`$uop_place(bytes)` for the address. With `--uop-evict=0`, or with S1
variants on (`--uop-opt` 0x200: they link programs by address through the
stamp at +36), `$uop_place` is the old bump allocator and full-arena flush,
byte for byte. With N > 0 it is a CLOCK ring:

- The program header grows 48 → 64 bytes. +48 is the tile's extent, +52 a
  "chained into" mark, +56 the enter count when the cursor last passed.
- `[0, $uop_top)` is tiled by placements: a live program, a dead one (a
  kill, a code write, a poor retirement) or a gen-0 filler. `$uop_alloc` is
  the cursor.
- A placement takes the tiles under `[cursor, cursor + bytes)`, wrapping to 0
  at the end of the code area. A tile in the way that is live and was
  entered N times since the cursor last passed (+16 against +56), or chained
  into at all (+52, set by `$uop_ret_chain` and `$uop_call_chain`), is hot:
  the cursor clears its marks and the placement restarts after it.
- Every other tile in the way is reclaimed: census kind 20, the map way
  cleared if it names the program, gen word 0, start bit cleared, and every
  range whose program lies in the reclaimed span swap-removed.
  Slack of 64 bytes or more after the new program becomes a filler tile;
  less is absorbed into the program's extent.
- Marks are cleared as the cursor passes, so a placement ends within two
  laps. A third wrap, or a tile smaller than a header (a broken tiling),
  falls back to `$uop_flush`, which is always a correct answer.

**Exactness.** Programs never move. An evicted program loses exactly what a
flush takes from it: its start bit and gen word (`$uop_live` fails), its map
way and its ranges. The only references that outlive it are enter ops in the
thread cache and the chain hints at EXITC/EXITI sites, and both already
check the head EIP, because a flush reuses addresses the same way. The
code-write filter keeps its bits for dropped ranges (`$uop_cw_stale` is set,
as for a kill), which can only cost a false positive. Worker instances run
the same code over their own 256 KB arenas. `set_uop_evict` flushes when the
policy changes, so neither allocator ever sees the other's layout; the
setter is an inherited runtime policy (`lib/worker-imports.js`).

### 38.3 Census (UT2003, boot to batch 1800, thread 0, shipped 3 MB arena)

| | `--uop-evict=0` | default (N=1) |
|---|---:|---:|
| compiles | 5502 | 4053 (−26%) |
| repeat compiles | 2361 (42.9%) | 927 (22.9%) |
| flushes, arena empty (start-up knob setters) | 9 | 8 |
| flushes, arena full (2.93–2.95 MB in use) | 7 | 0 |
| evicted programs | 0 | 2290 |

Every flush left is at start-up, with nothing allocated. Of the 927
repeats, 885 are heads the cursor evicted, 29 lost map ways and 13
decline/poor markers. `tools/uop-census.js` classifies a repeat after an
eviction as "evicted (--uop-evict cursor)"; `tools/uop-census-diff.js`
counts kind 20 as a program lifetime.

### 38.4 Measurements

Box: Boat, 4 vCPU x86-64, Node v24.22.1. Fixed work with `--branch-clock`,
perf counting only the batch window (`tools/perf-window-preload.cjs`). Every
arm is paired with a control built at the **same big-arena size** (only the
`$UOP_ARENA_BIG` size changes, `lib/region-map.generated.js` regenerated),
because size alone moves UT2003 by −0.65..+1.79%. Arms: `c` control, `e0`
this change with `--uop-evict=0` (the 64-byte header and the chain marks,
old allocator), `e1` default (N=1), `e4` `--uop-evict=4`.

**UT2003**, batches 1500..1800 (240M blocks), 2 reps per arm and size,
order rotated. Instructions are deterministic per arm (reps agree within
0.01%); cycles and task-clock are not (the control's own task-clock
spread reaches 15% on this box). Deltas against the same-size control:

| big arena | e0 ins | e1 ins | e1 cycles | e1 task-clock | e4 ins |
|---|---:|---:|---:|---:|---:|
| 0x2C0000 | −0.12% | −1.55% | −0.86% | −5.63% | −1.90% |
| 0x2D0000 | −0.19% | −2.39% | −1.29% | −1.51% | −2.81% |
| 0x2E0000 | −0.57% | −1.46% | −1.70% | −4.27% | −2.10% |
| 0x2F0000 | −0.03% | −1.78% | −0.69% | −1.40% | −2.17% |
| 0x300000 (shipped) | −0.04% | −0.99% | −1.36% | −1.85% | −1.00% |
| 0x310000 | −0.54% | −2.06% | −2.05% | −2.56% | −1.91% |
| 0x320000 | −0.67% | −2.43% | −2.36% | −1.03% | −2.11% |
| 0x330000 | −0.26% | −2.81% | −2.81% | −5.08% | −3.03% |
| 0x340000 | −0.35% | −2.42% | −4.17% | −5.16% | −2.74% |
| **mean** | **−0.31%** | **−1.99%** | **−1.92%** | **−3.17%** | **−2.20%** |

e1 is below its control at all nine sizes in instructions, cycles and
task-clock. Against the e0 column (the same build with the policy off), the
policy itself is −1.7 pp of instructions. N=4 saves a little more
instructions and a little less time; the difference is inside the noise, so
the default is the simplest threshold, 1.

**GTA III**, Callahan Bridge drive, batches 215000..225000 (40.5M blocks,
identical in every arm under `--branch-clock`), 5 reps per arm and size,
each arm from its own snapshot saved under its own build and flags at batch
214000. GTA III's instruction count is bimodal run to run (a +5% mode,
thread timing) and its task-clock spread reaches 119%, so only instructions
are read, as median and minimum per block:

| big arena | c median / min | e0 vs c, median / min | e1 vs c, median / min |
|---|---:|---:|---:|
| 0x2D0000 | 1282.7 / 1271.7 | +0.71% / +0.65% | −4.36% / −4.47% |
| 0x300000 (shipped) | 1265.3 / 1247.9 | −1.07% / −0.95% | −2.62% / −2.86% |
| 0x330000 | 1287.3 / 1241.2 | −3.81% / −0.73% | −0.51% / −2.09% |

By minimum, e1 is the lowest arm at every size. From snapshot load to the
window's end, the main instance compiles 2260 programs instead of e0's 2793
(−19%), flushes 0 times instead of 3, and runs 728.9M blocks in the tier
instead of 717.7M (the exit stats in `box/gta3/uop-stats.txt`, shipped
size, rep 0).

**StarCraft**, batches 4800..5300 (141.7M blocks in every arm), shipped size
only, 3 reps, medians against control:

| arm | instructions | cycles | task-clock |
|---|---:|---:|---:|
| e0 | +0.25% | +0.93% | +3.8% |
| e1 | **−1.41%** | +0.71% | +0.86% |

Instructions are deterministic per arm (reps within 0.02%); cycles and
task-clock are not (the control's own range is 3.3%), so StarCraft's time
is flat within this box's noise and its instructions drop.

**Deus Ex** (Training walk 340000..377000) is **not measured**: under
`--branch-clock` each arm is deterministic (e0's two reps agree to 0.02%),
but the arms run different work: 53.3M, 51.7M and 53.7M blocks and 6.54M,
6.18M and 7.29M API calls for c, e0 and e1. The route diverges between
builds, so it was stopped after four runs. uop-hottable saw the same
divergence in its first Deus Ex pair.

**Final build.** The sweep above ran the first patch, whose chain mark sat
after the window reset (§38.5). The landed build (`7145d08b…`, same base)
was re-run on UT2003 at three sizes, 2 reps:

| big arena | e0 ins | e1 ins | e1 cycles | e1 task-clock |
|---|---:|---:|---:|---:|
| 0x2D0000 | −0.20% | −2.40% | −1.68% | −3.10% |
| 0x300000 | −0.05% | −1.01% | −0.52% | +0.59% |
| 0x330000 | −0.26% | −2.82% | +0.27% | +2.77% |

Instructions repeat the sweep to within 0.01 pp at every size. Time is
weaker in this rerun (cycles mean −0.64%; the control's task-clock spread
was 4–12%). Over the twelve paired sizes of both runs, e1's cycles are
negative at eleven. The claim is therefore **−2% instructions**, and a
smaller time gain that this 4-vCPU box cannot pin down beyond "about
−1%, never a loss outside the noise".

### 38.5 Native code

`tools/wasm-native.js`, control (b71dc6c51 at the shipped size, wasm
`9d56c02c…`) against the final build (`7145d08b…`). x86-64 on the GTA III
box: SpiderMonkey JavaScript-C163.0 Ion and V8 16.1.146 TurboFan (jsvu
shells), Node v24.22.1. ARM64 on the laptop: SpiderMonkey C155.0 Ion, V8
15.4.49 TurboFan. Files
in `disasm/x64/` and `disasm/arm64/`.

| function | Ion x64 | TurboFan x64 | Ion arm64 | TurboFan arm64 |
|---|---|---|---|---|
| `$th_uop_enter` | 1301 → 1301 B | 6784 → 6784 B | 1600 → 1600 B | 7040 → 7040 B |
| `$uop_ret_chain` | 404 → 416 B | 1344 → 1408 B | 504 → 516 B | 1280 → 1280 B |
| `$uop_call_chain` | 733 → 757 B | 4288 → 4608 B | 844 → 872 B | 4000 → 4288 B |
| `$uop_map_get` | 135 → 135 B | 320 → 320 B | | |
| `$uop_place` (new, cold) | 713 B | 6912 B | 852 B | |
| `$uop_tile_hot` (new, cold) | 144 B | 256 B | | |

- The enter op, the dispatch path and the map lookup do not change: the
  header size is a constant only the compiler and the chain returns add.
- The heat mark is one `movl $0x1,0x34(base,op)` (x64) / `str` (arm64) on
  each path that reaches a program by chaining: after the head-EIP test in
  `$uop_ret_chain`, and in `$uop_call_chain` on a PIC hit and on a map fill.
- TurboFan's `$uop_call_chain` grows by more than the store: +56
  instructions, 3 more out-of-line calls and 11 more frame-slot accesses on
  x64. A probe build without the store is 4000 B again on arm64. With the
  store after the window reset it was 4352 B; before the S1 test, or on
  each path as landed, 4288 B. So it is the store itself: after it TurboFan no longer
  reuses loads it had kept across the inlined window reset. The cost is per
  call chain (GTA III: 9.3M in its window), and the e0 arm, which executes
  it with the policy off, is −0.31% on UT2003 across the sweep.
- `$uop_place` and `$uop_reclaim` run once per compile.

### 38.6 Tests

- `test/test-uop-evict.js` (new): 6500 generated loops of 24 add/xor pairs,
  each compiled and installed with the explicit exports, at 256-byte
  stride. A hot set of 6 loops is entered every 4 compiles. With N=1:
  thousands of evictions, no flush, all 6 hot programs still live at the
  end, evicted heads reused, and every loop's result exact. A guest store
  into hot loop 0's immediate must kill its program and the rerun must use
  the new value. With N=0: flushes and no evictions.
- Laptop, final build: `test-uop-evict`, `test-uop-compiler`,
  `test-uop-opt` (54 arms × 2 clocks, 32 invalidation checks),
  `test-uop-opt-identity`, `test-same-block-self-modifying-code`,
  `test-uop-fast-entry-state`, `test-code-write-granularity`: all PASS.

### 38.7 Left

- **The heat signal.** "Entered or chained into since the cursor last
  passed" removes 61% of UT2003's repeat compiles (2361 → 927); 885 heads
  are still evicted and compiled again. Candidates: weight by blocks charged
  (+20) rather than enters, or a two-bit age so one entry per lap is not
  enough to stay.
- **Arena size.** With the flushes gone, size no longer reorders which
  programs live, so a size sweep now measures capacity. The shipped 3 MB was
  not re-tuned.
- **S1 variants (0x200)** still use the full flush, because variants link
  programs by address. They are off by default.
- **Workers.** The 256 KB worker arenas use the same ring. GTA III's Miles
  thread (82% repeat compiles, ~0.2% of the process) was not re-censused.
- Spelunky was not measured.

## 39. Delphi helpers as a service op (`--uop-opt 0x10000000`, off), the SEH push on by default, short ret/call traces (2026-12-12)

Evidence: `scratch/runs/20261212T0400Z-uop-svc/` (box tables in `box/`,
native code in `native/`, main-thread profiles in `prof/`). Base 12f1b9493.

### 39.1 What was expected

Spelunky's guest main thread ends a µop program at every call into a
Delphi fold helper (`_LStrClr`, `_LStrAsg`, `_FinalizeRecord`,
`_FinalizeArray`, `_CopyRecord`, `_InitializeRecord`, ...): `$uc_form_loop`
marked the helper's entry unsupported. The re-notes put 19% of the main
thread in tier enter/exit and bounded the lever at 1.1–1.3×, paired with
the §31.4 SEH push (0x4000000), whose gain these exits were said to cancel.

### 39.2 Change

- **10 `dfold-body`.** `$th_delphi_rtti`'s body is a macro over the caller's
  locals with one parameter, `$SVC`. It is expanded twice, so neither caller
  pays a call or a `$SVC` test. `$th_delphi_rtti` (threaded, `$SVC` 0)
  behaves as before. `$dfold_run(op, entry)` (`$SVC` 1) answers 1, before
  anything is written, ticked or charged, on every path that is not the
  native one: the partial paths, the fallback and the GM paths. A first
  version made the threaded handler call `$dfold_run`; that cost +0.04% of
  window instructions and was undone.
- **`$dfold_epoch`** is bumped by `$dfold_code_write`. An op compiled under
  another epoch leaves the program.
- **07e `$uc_dfold_rec`.** Under 0x10000000, a CALL target that `$dfold_op`
  folds (ids 1–9 and 29, no GM form bit) becomes a kind-24 RET record whose
  +32 holds the op word and +36 the epoch. `$uc_writes` (23) and
  `$uc_flag_class` (3) treat it as a helper. `$uc_emit_dfold` emits
  `151 DFOLD op entry epoch t x`, then the RET's candidate chain on t.
- **07d `$uop_dfold`.** It leaves to x, the deopt stub at the helper entry,
  when any of these holds: the epoch moved, a recorder is on
  (`thread_return_slot`, null transfer, CS or callback feed), the return
  address is 0, or `$dfold_run` declines. The threaded op 395 then takes
  the same path itself, so `dfold_tick` and the branch clock are exact.
  Otherwise it does the RET's pop (with the `pending_pop` seam) into t. The
  op is reached from `$uop_run`'s 147–150 arm, so no other service op pays
  a compare for it. `uop_dfold_stat(k)` and run.js's
  `uop dfold: records= runs= head-outs= declines=` count it.
- **07e `$uc_decode_pfx`.** `$uc_decode`'s F0/64 prefix arm, with the SEH
  push in it, moved out of line. With the push inline, `$uc_decode` was too
  big for V8 to inline into the scan. Every build carrying the prototype
  then ran **+0.56% instructions** on Spelunky with identical ledgers. Split
  out, the gap is +0.08%.
- **Default mask 0x66ffdb7**: 0x26ffdb7 plus the SEH push.

### 39.3 Spelunky (rtd window 28401..29400, `--branch-clock --d3d9-gps=null`, 3 rotated reps, 4 vCPU box)

| arm | mask | instructions:u (median) | vs ctl | enters | charged blocks |
|---|---|---|---|---|---|
| ctl 12f1b9493 | 0x26ffdb7 | 967.15G | | 191.3M | 1.659G |
| new build, old default | 0x26ffdb7 | 967.88G | +0.08% | 191.3M | 1.659G |
| SEH | 0x66ffdb7 | **957.12G** | **−1.04%** | 190.4M | 1.683G |
| SEH + DFOLD | 0x166ffdb7 | 970.12G | +0.31% | **102.1M** | 2.969G |

- **Exact in every arm**: 390,016,121 blocks and 7,128,442 API calls.
- **DFOLD counts** (fs arm): 17,918 records, 132.6M helpers run inside
  programs, 12.8M declines, 0 head-outs.
- **Cycles** move within the box's noise (medians 247 / 244 / 236 / 255G).
- **Main-thread profile** under `--threads` (V8 sampled wasm self time,
  2 reps each): ctl 3933/3937 ms, new default 3855/4216 ms, SEH+DFOLD
  3785/3864 ms. That is −2..−4% at best.
- **Where DFOLD's cost goes**: `$uop_fast` +300 ms. It takes over what
  `$th_delphi_rtti`, `$branch_end_at` and the enter ops shed (−330 ms),
  because the blocks now run in the tier cost about what they cost threaded.

**Verdict.** Enters halve, as designed. Enter/exit was never 19% of the
instructions, though, and each of the 12.8M declines runs the helper's
checks twice (in the op and again threaded). DFOLD stays **off**. The SEH
push alone is −1.0% on Spelunky's instructions and is now **on**.

| other games | arm | result |
|---|---|---|
| UT2003 (1500..1800) | new build, SEH+DFOLD | 240,000,000 blocks, 7,936,041 APIs, 122 presents in every arm; instructions +0.05% / +0.05% vs ctl |
| StarCraft (4800..5300) | new build, SEH+DFOLD | 141,721,426 blocks, 4,820,259 APIs in every arm; −0.02% / −0.02% |
| GTA III (215000..225000) | new build, SEH, SEH+DFOLD | identical ledger, no FS push and no fold compiled; instructions bimodal per run (49.1 / 52.2G in every arm) |

The UT2003 and StarCraft rows ran the earlier build, without the decode
split; their ledgers show nothing compiled for either bit.

### 39.4 GTA III: short ret/call traces (lever 2, not landed)

The census (snapshot from boot under `--branch-clock --uop-census`,
window 215000..225000) shows 2405 compiles over 2084 heads and 513
programs retired poor. Of the block entries left to threaded code:

| reason | share of entries |
|---|---|
| no verdict | 17.4% |
| live | 16.2% |
| poor | 14.3% |
| declined: no-backedge | 2.7% (107 heads) |

The declined heads are tiny: `mov eax,1; ret` at 0x5b3d32, 2
instructions, and `call [..]` heads.

`--uop-trace-heads=MIN,MAX,CHAINED` now sets the chained floor (default 3,
was the constant `$UC_TRACE_MIN_CHAINED`). Results:

- **CHAINED=1** admits them: no-backedge drops 2.7% → 0.3%. The admitted
  programs are retired poor instead: poor 14.3% → 16.6%, retirements
  513 → 584.
- **Instructions** (5 rotated reps, medians): n 52.15G, CHAINED=1 52.24G
  (+0.17%). **CHAINED=2** in the census run: 63.95G vs 64.00G.

Null, so the default stays 3. An arena sweep would only add pressure to a
change that makes no difference at the shipped size.

The real lever is the poor class: call-cut traces averaging about one
block per entry, such as 0x5e4000 exiting at 0x42c798. Crediting chained
exits in `$uop_poor_check`, or not judging chain-entered programs poor,
would address it.

### 39.5 Tests

- `test/test-delphi-fold.js` has a new tier pass. Each of its 492 cases
  runs a driver loop (`mov regs; call helper; dec; jnz`) compiled and
  installed with 0x10000000. The run is checked against the threaded run
  after 6 trips, and at every budget for the string/record helpers:
  20,067 DFOLD runs and 15,870 declines, all exact.
- `test/test-uop-opt.js` has the SEH arms (55 arms × 2 clocks, 33
  invalidation checks).
- All PASS on the final build: `test-uop-opt-identity`, `test-uop-compiler`,
  `test-uop-evict`, `test-same-block-self-modifying-code`,
  `test-code-write-granularity`, `test-uop-fast-entry-state`,
  `test-mmx-x87-images`, `test-mmx-x87-lazy-fuzz`, `test-x87-fast-arms`,
  `test-uop-context-flags`.

### 39.6 Native code (arm64, final build; `native/final/`)

| function | V8 TurboFan | SM Ion |
|---|---|---|
| `$uop_run` | 13984 → 14304 B | 2396 → 2472 B |
| `$uop_dfold` | 2528 B | 544 B |
| `$dfold_run` | 17280 B | 3932 B |
| `$th_delphi_rtti` | 20128 B | 7644 B |
| `$uc_decode` | 1056 B | 300 B |
| `$uc_decode_pfx` | 960 B | 1144 B |

The extra `$uop_run` compare sits in the chain-op arm only.

## 40. Verdict census: what keeps hot code out of the tier, and a poor-score bug (2026-12-12)

Evidence: `scratch/runs/20261212T1100Z-uop-verdicts/` (`census/` logs and
`*.census.txt`, `ab/` perf tables, `native/`). Base b38bff54a. Box x86-64,
`--branch-clock`, perf counts over the batch window only.

### 40.1 The histogram counted tier work as threaded work

The block histogram is recorded at the `$run` desk. A µop enter op sits at
the head block, so every enter was counted as a threaded entry of that head,
and the program then ran its blocks in the tier. Census tools that read the
histogram therefore put tier work in the `live` and `installed` rows. In
x87-tier's UT2003 window, 7.06 M of 40.8 M "threaded" entries were enters.
Its "33% live" x87 class was mostly x87 that already ran in the tier.

Fix (census only, the hot path unchanged): `$uop_census_exit` calls new 04
`$hot_block_hist_unrecord(head)` when the handler histogram is on. That takes
the enter back out of the window, and the JSON gets `tierEnters`. In every
run below, `tierEnters` equals the window's enters (sol smoke: 445 = 445).
`tools/uop-census.js` now also decodes each block to its first control
transfer, reports every verdict class as entries **and** x86 instructions,
and lists the top blocks by instructions (`--verdict=V` filters them).

### 40.2 Census: threaded x86 instructions left out of the tier, by verdict

Each run is a 100-batch window of thread 0 on the default build.
The "tier share" row is tier blocks / (tier blocks + threaded entries).

| | UT2003 1600..1700 | Deus Ex 1700..1800 | Unreal SE 1800..1900 | StarCraft 4900..5000 |
|---|---:|---:|---:|---:|
| tier share of blocks | 64% | 87% | 85% | 88% |
| threaded x86 insns decoded | 247.1 M | 81.5 M | 12.4 M | 7.2 M |
| no-verdict | 35.8% | 51.8% | 24.2% | 75.5% |
| poor | 27.0% | 36.0% | 59.2% | 2.9% |
| declined:head-unsupported | 24.5% | 0.4% | 1.1% | 6.6% |
| declined:no-backedge | 9.3% | 3.2% | 10.0% | 4.8% |
| declined:loop-too-big | – | 7.8% | – | – |
| declined:call-indirect | 1.1% | 0.2% | 2.8% | 0.4% |
| installed / live | 2.3% | 0.7% | 2.7% | 9.9% |

Per game:

- **UT2003.** Nearly all of head-unsupported is the SSE code in engine.dll
  0x1042efxx–0x1042f2xx (movaps/movlps/xorps, 19–58 instructions per
  block; 0x1042f270 alone is 7.4%). `--uop-sse --uop-sse-native
  --uop-retry-ladder=15` takes the decoded total from 247 M to 176 M.
- **Deus Ex.** loop-too-big is softdrv.dll's span loops. Ladder bit 8
  (`--uop-retry-ladder=15`) clears it: 81.5 M → 72.5 M.
- **StarCraft.** Mostly storm.dll no-verdict code. That is the hot gate
  that uop-hottable (§37 and re-notes) measured with no win.
- **Unreal SE.** Short poor traces that exit into a shared epilogue
  (core.dll+0x101011b0, `ret 0xc`, 26% of entries).
- **GTA III** (from boot, window 216000..218000, entries only: the tool
  does not decode the portable exe).
  - The tier runs 55% of the blocks.
  - Threaded entries by verdict: no-verdict 71.6%, poor 19.3%, no-backedge
    3.6%, call-indirect 2.8%.
  - The poor programs are §39's short ret/call traces (exe+0x5e4000/
    0x5e4075 exiting at 0x42c798). The leading call-indirect heads are
    exe+0x5c4f80/88.
  - With the 40.4 fix, poor falls to 14.7%.

### 40.3 What each verdict protects

| verdict | protects | relaxable? |
|---|---|---|
| head-unsupported, call-indirect, unreached-block, overlap, seam-ambiguous, scan-limit | correctness: forms or control flow the compiler does not lower exactly | only by lowering more forms (SSE: §25, still opt-in) |
| loop-too-big | arena/program size; ladder bit 8 halves and retries | profitability, opt-in bit 8 |
| no-backedge | profitability: a trace under `$uc_trace_min` (8) instructions costs more to enter/exit than it saves | measured in §39 (short traces null) |
| poor | profitability: retires a program whose enters do too little work (blocks < 2×enters and WORK/16 < enters) | yes; see 40.4 |
| no-verdict | the hot gate (rate threshold, desk entries unbumped) | §37: table/map changes measured null |
| live / installed | not a refusal: the program is (or was) in the arena at the window's end | – |

### 40.4 Bug: a trace leaving through EXITR credited no work

`$uop_poor_check` credits a trace with the x86 instructions named by each
exit's WORK op (op 84, §21.1). Kind-0 stubs (deopt to an eip) emit WORK.
Kind-3 stubs did not. Those are the EXITR stubs a RET with no named
candidate leaves through under `--uop-opt 0x800`, which is on by default, and
`$uc_emit_dfold`'s fold exit. So every trace that ended by returning to a
caller it could not name scored **zero** work. After 256 enters it was
retired poor, however long it ran. Examples:

- UT2003: core.dll+0x101038a0 (15 instructions, `fld … ret`), 4.7% of the
  threaded instructions.
- Deus Ex: core.dll+0x1011a100 (61 instructions), 8.0%.

Fix (07e): `$uc_ret_work(R)` gives the RET's depth + 1 (0 for loops). It is
stored in the kind-3 stub's +8, and `$uc_flush_stubs` emits WORK before the
EXITR. No wasm on the hot path changes. Census effect:

| | UT2003 | UT2003 + `--uop-poor-work=8` | Deus Ex | Unreal SE | StarCraft |
|---|---:|---:|---:|---:|---:|
| threaded insns decoded | 247.1 → 229.7 M | → 207.9 M | 81.5 → 65.5 M | unchanged | 7.24 → 7.25 M |
| poor share | 27.0 → 19.5% | → 9.6% | 36.0 → 20.3% | 59.2% | 2.9% |
| retired poor (whole run) | 919 → 832 | → 553 | 474 → 451 | 192 | 81 → 78 |

Unreal SE did not move: its poor traces are short and do not exit through
EXITR.

### 40.5 Box A/B (x86-64, `--branch-clock`, perf over the window only)

The arms run interleaved with rotation. `instructions:u` repeats to 0.003%
on UT2003, Deus Ex and StarCraft. GTA III is bimodal between runs
(48.5–49.0 G or 52 G). Cycles carry ±3–5% box noise even on a quiet box, so
the table gives medians as well as means.

| workload (window) | reps | instructions | cycles mean | cycles median |
|---|---:|---:|---:|---:|
| UT2003 1500..1800, round 1 | 4 | −0.93% | −3.36% | −3.43% |
| UT2003, round 2 | 4 | −0.93% | −4.69% | −5.60% |
| Deus Ex 1600..1990, two rounds pooled | 8 | −0.71% | −0.89% | +0.90% |
| StarCraft 4800..5300 | 3 | −0.10% | −0.03% | +3.04% (n=3) |
| GTA III 215000..225000 (snapshot) | 10 | −0.98% | −4.17% | −2.29% |

On UT2003 all 8 paired reps were between −6.3% and +0.03% in cycles.
Other arms measured:

- **`--uop-poor-work=8` on top of the fix.** UT2003 −1.03% instructions,
  Deus Ex −0.67%: no gain over the fix alone, with noisier cycles. The
  default stays 16.
- **`--uop-retry-ladder=15` (bit 8: halve on loop-too-big).** Deus Ex
  −0.81% instructions, cycles median −3.96%, 3 reps. It clears softdrv's
  loop-too-big. Left for whoever flips the SSE set (§25.6 needs the bit-8
  check on H3/SC/c3).
- **`--uop-sse --uop-sse-native --uop-retry-ladder=15`.** UT2003 −0.48%
  instructions and cycles noise, although threaded instructions in the
  census fell 29%. The SSE block is not where UT2003's host time goes.

**Verdict: the WORK fix lands default-on** (a scoring bug that §21.1's rule
never intended). `--uop-poor-work` is unchanged.

### 40.6 Tests and native code

- Tests, all PASS: `test-uop-compiler`, `test-uop-opt` (every arm),
  `test-uop-opt-identity`, `test-uop-context-flags`, `test-uop-evict`,
  `test-uop-fast-callfree`, `test-uop-fast-entry-state`,
  `test-mmx-x87-lazy-fuzz`, `test-delphi-fold`,
  `test-same-block-self-modifying-code`.
- Native code, arm64 (laptop; `native/` in the run), base b38bff54a → this
  change:

  | function | SM Ion | V8 TurboFan |
  |---|---|---|
  | `$th_uop_enter` | 1600 → 1600 B | 7040 → 7040 B |
  | `$th_uop_enter_opt` | 2720 → 2720 B | 9920 → 9920 B |
  | `$uop_run` | 2472 → 2472 B | 14304 → 14304 B |
  | `$uop_census_exit` (census only) | 276 → 324 B | 224 → 608 B |
  | `$uc_flush_stubs` (compiler) | 1008 → 1084 B | 2720 → 2912 B |

  The hot path is unchanged. The census work lives in `$uop_census_exit`,
  which only a `--uop-census` run calls, and the compiler change is cold.
  x64 was not captured: the bench box had no SpiderMonkey or d8 shell.

### 40.7 What is left, by size

- **no-verdict** is the largest class everywhere except Unreal: UT2003
  36%, Deus Ex 52%, StarCraft 76%. That is the hot gate, which §37 and
  uop-hottable measured null as a table/map change. A leading single
  block: engine.dll+0x10424ac0 (5 instructions, 6.5% of UT2003 entries).
  It is a callee entered from the desk, too short for a trace on its own.
- **poor** after the fix:
  - UT2003 19.5% and Deus Ex 20.3%: short traces (7–15 instructions),
    where `--uop-poor-work=8` did not pay.
  - The `0/256 blk/entry, exit at head` programs (engine.dll
    0x10453c72/c91/cc8, x87 stores) fail a guard at their first access on
    every enter. That is the poor rule doing its job; why the guard fails
    is the open question.
- **live**: under 3% of threaded work everywhere once enters are no longer
  counted, so the live-settle idea (§37) has nothing to win.

## 42. Why no-verdict code never reaches the gate: it does, the profile is flat (2026-12-13)

Evidence: `scratch/runs/20261212T2350Z-uop-hotgate/` (`census/` logs, JSON
and `*.census.txt`; `ab/` perf tables; `scripts/`). Base 10567d197. Box
x86-64 (4 vCPU), `--branch-clock`, perf counts over the batch window only.

§40 left `no-verdict` as the largest threaded class: code whose head the
hot gate never fired on. There are three possible reasons. Its entries
might not count (paths that skip the bump). It might be hot but spread
over many heads, each below the bar. Or it might be cold. A census-only
switch answers this.

### 42.1 The census: `--hist-gate-paths`

`--hist-gate-paths` (implies `--edge-hist`) adds two kinds of marker
edge to the borrowed edge table. The hot path is unchanged.
- `{ffffffff → eip}`: one per hot-table bump. 04 `$uop_fast_bump` and
  `$desk_hot_bump` call `$hist_gate_bump_mark`. The inline bump in
  `$branch_end_at` runs only when no histogram is armed. With the
  histogram on, every transfer leaves through `$uop_fast_bump`.
- `{fffffffe → eip}`: one per µop exit landing, from 07d
  `$uop_census_exit`.

The JSON also carries `gate.halvings`, the epochs that passed in the
window. `tools/uop-census.js` splits `no-verdict` by:
- arrival;
- bump rate per epoch against the firing bar (threshold/2 = 128 bumps
  per epoch in steady state);
- entries;
- desk-starved blocks (entered above the bar, bumped below it);
- the dominant-predecessor owner.
It also lists the would-be heads. `test/test-hist-gate-paths.js` is the
smoke test.

### 42.2 Result: counted, warm, flat

Each window is 100 batches of thread 0 (Spelunky 200, GTA III 2000). Shares
are of `no-verdict` x86 instructions (GTA III: entries, because its exe does
not decode).

| | UT2003 | Deus Ex | StarCraft | GTA III | Unreal SE | Spelunky |
|---|---:|---:|---:|---:|---:|---:|
| no-verdict, % of threaded | 38.6 | 63.3 | 81.0 | 67.0 | 24.2 | 11.6 |
| arrived by a bumped transfer | 83.0 | 96.9 | 97.5 | 91.1 | 44.7 | 75.4 |
| arrived by a µop exit landing | 0.3 | 0.0 | 0.0 | 0.1 | 0.6 | 0.0 |
| heads over the bar (≥128 bumps/epoch) | 0 | 0 | 0 | 0 | 0 | 0 |
| 32..128 bumps/epoch | 0.0 | 4.3 | 22.2 | 2.0 | 0.0 | 0.0 |
| 8..32 | 6.9 | 58.4 | 39.0 | 46.2 | 11.1 | 7.2 |
| 1..8 | 58.2 | 27.7 | 31.4 | 31.8 | 49.4 | 47.3 |
| under 1, or never bumped | 35.0 | 9.6 | 7.3 | 20.1 | 39.5 | 45.5 |
| in blocks with ≥1K entries in the window | 80.7 | 86.2 | 65.6 | 55.2 | 62.3 | 61.5 |
| desk-starved | 9.9 | 0 | 0 | 1.9 | 49.7 | 0 |

The answers:
- **The paths count.** 83–98% of the work arrives through a transfer
  that bumps. The exceptions are Unreal SE and Spelunky; see the
  desk-starved row.
- **It is not cold.** 55–86% of it is in blocks entered 1K–10K times in
  100 batches.
- **It is flat.** No no-verdict head reaches the rate bar in any game.
  The bulk sits 4–128x below it, at 1–32 bumps per epoch. Every head
  that would carry it is one of thousands. A bumped would-be head carries
  0.5–3% of the class at most. The larger owners are declined or
  desk-starved heads, not cold ones:
  - UT2003 msvcr70+0x7c00306a, 9.9%: `call [esp+0x128]`, call-indirect.
  - Spelunky exe+0x4a36e9, 21.8%: no-backedge, `call [eax+0xfc]`.
  - Unreal SE core.dll+0x10105730, 14.4%: desk-starved.
- **Side-exit targets are not the gap.** Exit landings are 0.0–0.6%, and
  the owner walk ends at a bumped no-verdict head for 72–99% of the work.
  This code is not next to compiled programs, so compiling exit targets or
  growing regions out of existing traces would not reach it.
- **Desk-starved code is real in two games.**
  - Unreal SE: 49.7% of its no-verdict work. core.dll 0x10105730,
    0x10104ef0 and 0x10105bb0 are entered 170–260 times per epoch and
    bumped ~1. msvcrt 0x78009cb0/0x78009d1e are entered 520 times and
    bumped 0: they are reached through `call [mem]` and API returns,
    which return to the desk (§37.8).
  - UT2003: 9.9%, all of it engine.dll+0x10424ac0, entered 1710 times
    per epoch and never bumped (the §40.7 callee).

### 42.3 Loosening the gate pulls the flat code in, and loses to compile churn

There are three arms. Each moves the bar toward the 1–32 bumps per epoch
where the work sits:
- `a512`: `--uop-hot-age=524288` (bar 128 bumps per 512K, 16x lower);
- `a0`: `--uop-hot-age=0` (no aging; 256 lifetime bumps fire);
- `k64`: `--block-exec-walk-k=64` (bar 32 per epoch).

How each workload runs:
- UT2003, Deus Ex, Unreal SE and StarCraft run from boot with the
  launch flag (`wl.sh perf`).
- Spelunky and GTA III load a snapshot. Their arm is set at the first
  window batch by the new `--input=B:uop-gate:AGE[:K]`, because the
  flags are execution flags and a snapshot refuses them.

All arms are interleaved with rotated order: 3 reps, Spelunky and
StarCraft 1. The counts are x86-64 `instructions:u` over the window, and
reps of one arm agree within 0.5% (GTA III excepted, §38.4). Cycles were measured on a box
running 4–5 lanes at once, so only the instruction column is read here;
§42.5 has quiet-box cycles.

| arm vs base | UT2003 | Deus Ex | GTA III | Spelunky | StarCraft | Unreal SE |
|---|---:|---:|---:|---:|---:|---:|
| a512 | +63.1% | −0.87% | +33.4% | +75.0% | +18.5% | −0.15% |
| a0 | +192.2% | +36.2% | +320.1% | +94.2% | +83.3% | +0.57% |
| k64 | +119.3% | −0.86% | +1.1% (bimodal, §38.4) | +217.0% | −0.19% | −0.36% |

The census of the arms shows where the time goes. Each row is a
gate-path census of the arm against base, over the same window.

| | UT2003 base → k64 | Deus Ex base → a512 | GTA III base → a512 |
|---|---:|---:|---:|
| compiles (boot to window end) | 3965 → 181090 | 2229 → 6670 | 2325 → 17688 |
| distinct heads | 3058 → 6757 | 1934 → 3729 | 2055 → 6288 |
| repeat compiles | 22.9% → 96.3% | 13.2% → 44.1% | 11.6% → 64.5% |
| evicted programs | 2291 → 178381 | 790 → 4707 | 1008 → 14967 |
| threaded entries in the window | 28.9 M → 29.7 M | 9.89 M → 6.54 M | 3.78 M → 2.36 M |
| no-verdict share of threaded | 38.6% → 22.8% | 63.3% → 19.3% | 67.0% → 27.5% |
| installed (compiled, then evicted) | 4.6% → 13.4% | 0.8% → 3.7% | 1.7% → 8.9% |

What the census shows:
- **The loosened gate finds the flat code.** Deus Ex's no-verdict share
  falls from 63% to 19%, and its threaded x86 instructions fall from
  65.7 M to 35.2 M per 100 batches. GTA III's tier blocks rise by 33%.
- **The arena cannot hold the bigger program set.** It is the shipped
  3 MB `$UOP_ARENA_BIG`. UT2003 already evicts 2291 of its 3684
  installs at base. At k64 it installs 6177 heads, and ring eviction
  (§38) churns: 96% of its 181K compiles are recompiles of an evicted
  head. The work moves from `no-verdict` to `installed` (compiled, then
  evicted, so threaded again), and the threaded total does not fall.
- **A compile costs about 1M x86-64 instructions.** UT2003 k64 compiles
  203K more programs for +228 G instructions. Most no-verdict heads are
  entered 1K–10K times per 100 batches, which does not repay that before
  the head is evicted.
- Deus Ex (−0.9%), Unreal SE (−0.4%) and StarCraft k64 (−0.2%) are the
  only arms that do not lose instructions. They are the small working
  sets: Deus Ex reaches 3.7K heads at a512.

So there is no default-on gate setting. The flat no-verdict code could
pay only if programs were cheaper to keep and to make. That means an
arena that holds a 4–7K-head working set (several times today's 3 MB;
the memory map has no room for it below the high band, see
[memory-map.md](memory-map.md)), or a much cheaper compile.

### 42.4 Native code of the census hooks

The census hook adds one call per bump on two paths that are cold in a
normal run:
- `$uop_fast_bump`, the early-return path of `$branch_end_at`;
- `$desk_hot_bump`, which runs only with `--uop-desk-bump`.

The inline bump in `$branch_end_at` is untouched. Sizes, base 10567d197
→ this change (`tools/wasm-native.js`; `scratch/runs/20261212T2350Z-uop-hotgate/native/`):

| function | x86-64 SM Ion | x86-64 V8 TurboFan | arm64 SM Ion | arm64 V8 TurboFan |
|---|---|---|---|---|
| `$branch_end_at` | 985 → 985 B | 3840 → 3840 B | 1176 → 1176 B | 4224 → 4224 B |
| `$uop_fast_bump` | 100 → 109 B | 128 → 192 B | 132 → 148 B | 128 → 224 B |
| `$desk_hot_bump` (`--uop-desk-bump` only) | 123 → 132 B | 384 → 768 B | 172 → 188 B | 384 → 640 B |
| `$uop_census_exit` (census only) | 255 → 329 B | 640 → 1152 B | 324 → 412 B | 608 → 1024 B |

TurboFan inlines `$hist_gate_bump_mark`, which is three global tests
ahead of the bump call. Ion calls it. Tests:
- `test-hist-gate-paths`, `test-hot-block-counters`, `test-uop-compiler`,
  `test-uop-opt`, `test-uop-opt-identity`, `test-uop-fast-entry-state`,
  `test-uop-fast-callfree`, `test-uop-evict`, `test-mmx-x87-lazy-fuzz`,
  `test-same-block-self-modifying-code` and `test-fold-uop-priority`
  pass.

### 42.5 The candidates that do not lose, and the desk

`--uop-desk-bump` (§37.8) targets the desk-starved rows of §42.2 (Unreal SE
50%, UT2003 10%). The quiet-box rows run one lane on an idle box, 5
interleaved reps:

| arm | instructions (median, paired range) | cycles (median, paired range) |
|---|---:|---:|
| Unreal SE desk-bump (quiet) | +0.62% [+0.42..+0.97] | −0.94% [−6.45..+6.52] |
| Unreal SE k64 (quiet) | −0.47% [−0.53..−0.16] | −1.77% [−1.77..+3.56] |
| UT2003 desk-bump (3 reps, loaded box) | +0.22% [+0.18..+0.26] | noise |
| Deus Ex k64 (quiet) | −1.05% [−1.41..−0.62] | +3.22% [−10.66..+13.71] |

Even on an idle box, Deus Ex and Unreal SE cycles spread ±5–10% from run
to run, and no arm separates from that spread. A ~1% instruction saving in
the two smallest working sets is the whole profitable part at today's
compile cost and arena. It does not justify a gate that costs UT2003
+63..+192% and Spelunky +75..+217%. **Nothing lands default-on.** What
lands:
- the census (`--hist-gate-paths`, the `uop-census.js` gate split);
- `--input=B:uop-gate:AGE[:K]`;
- `test/test-hist-gate-paths.js`.

### 42.6 What is left

- **Arena capacity is the binding limit for loosening the gate.** UT2003
  already evicts 62% of its installs at base. Any gate that admits the
  flat code first needs room for a 4–7K-head working set. A cheaper
  compile would only make the churn cheaper.
- **Compile cost.** One compile is ~1M x86-64 instructions. A head
  entered 5K times has to save ~200 host instructions per entry to repay
  it, but threaded blocks here average 7–8 x86 instructions per entry
  (UT2003 229.7M over 28.9M entries). The flat code does not repay a
  compile in a 100-batch window, and an eviction resets the bill.
- **Declined owners carry more than any single bumped head:**
  - UT2003 msvcr70+0x7c00306a, `call [esp+0x128]` (call-indirect, 9.9%
    of no-verdict);
  - Spelunky exe+0x4a36e9, `call [eax+0xfc]` (no-backedge, 21.8%).
  These are form questions, not gate questions.
- Side-exit target compilation, call/ret target counting and region growth
  from existing traces were not built. The census rules them out:
  - exit landings are 0.0–0.6% of no-verdict work;
  - `ret` and `call rel32` targets already bump (83–98% of the work
    arrives through a bump);
  - the owner walk ends at a bumped no-verdict head, not at a compiled
    program, for 72–99% of the work.

## 41. JIT ceilings: hot µop programs as wasm functions, guard-hold census, the levers ranked (2026-12-12)

Evidence: `scratch/runs/20261212T1600Z-uop-jit-bench/` (`dumps/` per-game
program dumps, side-by-side reviews `*-review.txt`, `top10.md`,
`lever-census.txt`, `native-share.txt`, `guard-census.jsonl`; `ab/` perf
tables; `native/` SM Ion and V8 TurboFan x86-64 code; `compile.txt`;
`scripts/`). Base 2b51b99e0. Box x86-64, `--branch-clock`, perf counts over
the batch window only (the census window of each workload), arms
interleaved. This is a benchmark study: nothing here is on by default, and
runtime wasm codegen stays off the table for the shipped emulator.

The owner asked whether the tier is aggressive enough, and which JIT tricks
(registers in locals, stack-slot promotion, flags as values, inlining,
speculation) the real hot loops would reward. The method: dump the hot
programs of a fixed window, read them next to their x86, count the guards
each speculation would need, then build the most aggressive translation as
a ceiling and measure it.

### 41.1 Tools (opt-in, all landed)

- 07j per-µop census. While the op histogram is on, `$uop_fast_hist`'s
  dispatch head also counts the µop's program address. The table is a
  65536-entry open-addressed hash in the main instance's unused 1 MB
  `$UOP_ARENA` (unused because the instance runs on `$UOP_ARENA_BIG`). It
  matches the op histogram exactly: sol 21841 = 21841.
- 07j guard-hold census (`uop_spec_arm`, armed with it). Before each µop it
  checks the guard each speculation would need and counts how often it
  holds (41.3).
- `tools/uop-prog-dump-preload.cjs`: `UOP_PROG_DUMP='out=F'` plus run.js's
  `--cpu-window=A:B`. It arms both censuses at the top of batch A and, at
  batch B, dumps every live program: header, window slots, code words,
  per-µop counts and x86 ranges.
- `tools/uop-ops.js`: the µop table (op, operand kinds, flags) and a program
  decoder. 105 XARR is 8 bytes when code bit 24 is set, else 32.
- `tools/uop-hot-review.js DUMP --top=10 [--json=F]`: x86 next to the µops,
  with counts, per program. Each program is annotated with: classes; vreg
  traffic; regs read/written; stack slots and their counts; loads/stores by
  base; flag records; branches, back edges, exits, service ops, x87/MMX;
  iterations per enter.
- `tools/uop-aot-jit.js DUMP --cover=F --level=a0|a1|a3|a3w [--count]`: the
  AOT region JIT (41.2). It writes `src/07k-uop-jit-gen.wat`, split into
  parts under WATX's 4 MB per-file cap with main.watx listing them, for
  benchmark trees only. The committed 07k is a stub that hands everything to
  `$uop_fast`. `$uop_run` calls `$uop_jit_dispatch` only while 07j's
  `$uop_jit_on` is set (`set_uop_jit`, or
  `tools/uop-jit-on-preload.cjs` with `UOP_JIT=1`).

### 41.2 The AOT region JIT (idea A) and its levels

Each selected program becomes one wasm function with `$uop_fast`'s contract:
`(pc, budget) -> pc`, plus `$uop_io_kind` and `$uop_io_budget`.

- Layout. Blocks are emitted in program order inside
  `(loop $top (block $Ln … (block $L0 (br_table …)) B0) B1 …)`. A forward
  branch is a `br`. A back edge sets the label and branches to `$top`.
  Entries are the program start and the op after every service op.
- Exits keep the tier's semantics: EXIT, EXITB, EXITR, the CHK/CLOCK budget
  arms, the RETX conditions and the seams' skip test.
- Service ops return io kind 1 to `$uop_run`, which runs them and
  re-dispatches. A window miss, or an op the generator does not translate,
  hands over to `$uop_fast` at that op (deopt).
- Dispatch is a binary search over the entry pcs. It also checks the
  program's head eip and 4 sampled code words, then tail-calls the
  function. Any other pc goes to `$uop_fast`.

Levels:

- **a0** removes the dispatch only. Operands become constants; vregs stay
  in memory.
- **a1** puts every guest register and temp in a wasm local. Locals are
  loaded at entry only when live-in, and flushed per exit site only when
  that site may have written them (liveness plus may/must-def dataflow).
- **a3** additionally keeps the flag record (flag_op/a/b/res/sign_shift,
  saved_cf) in locals and flushes it only at exits.
- **a3w** additionally loads each window's lo/span/delta into locals once
  per entry.

Exactness: every level gave state lines identical to the interpreter on sol
(11 programs, armed mid-run). On the box, the a3w logs of StarCraft and
Deus Ex were byte-identical to the JIT-off logs at the same blocks and API
count. UT2003 and Spelunky arms ran the same blocks and API counts as their
off arms.

One generator bug is worth recording. WATX compiled an unnamed
`(block (local.set …) (br $F0))` inside `(if … (then …))` with a branch
depth one too deep, so `br $F0` landed on the enclosing loop. That hung sol
in `$uop_jit_0`; wasm2wat of the build showed `br 41 (;@3;)` where @2 was
meant. The generator no longer emits unnamed blocks. Root cause (fixed
2026-12-13, `tools/watx-src/CHANGELOG.md`): the `if` was innocent; any
`$label` branch crossing an unnamed `block` or `loop` was one short per
unnamed scope, because only labeled scopes entered the compiler's label
stack. Regression test: `test/watx-compiler-br-depth.test.js`. The
generator's named labels are kept; they are correct either way.

### 41.3 What the hot loops look like (binding review), and how often guards hold

`dumps/*-review.txt` holds the top 10 programs per game, x86 next to µops,
and `top10.md` puts one row per program. Coverage of the window's µops by
the top 10 / top 50 programs:

| game | top10 | top50 | µops/enter | back edges/enter |
|---|---|---|---|---|
| UT2003 | 33% | 62% | 102 | 2.4 |
| StarCraft | 56% | 87% | 334 | 11 |
| Spelunky | 39% | 80% | 109 | 2.0 |
| Deus Ex | 87% | 95% | 511 | 15 |
| GTA III | 33% | 74% | 138 | 2.4 |

What the reading shows:

- **StarCraft.** #1 (18.5%) is a byte-stream decoder at 0x7c0063. Its state
  lives in stack slots ([esp+0x24], [esp+0x18], [esp+0x38]) that are
  read-modify-written every iteration. EBP is the *output pointer*, not a
  frame. A2 stack promotion is a direct fit here. The other StarCraft
  programs are long loops (1.5K-6K iterations per enter) with almost no
  exits.
- **Deus Ex.** The top 4 programs (80%) are the SoftDrv span/texture loops:
  73-85% MMX µops, 240-4500 iterations per enter, 2% stack traffic.
- **UT2003 and GTA III.** Flat profiles with short programs (60-760
  µops/enter), heavy call/ret traffic (16-18 EXITC/EXITR/RETX per 1000 µops)
  and 12-78% x87 in their top programs.
- **Spelunky.** Interpreter-style code (GameMaker runner): 65% of memory
  µops hit the stack, and 32 call/ret exits per 1000 µops.

Static lever census over every program, count-weighted
(`lever-census.txt`):

| game | reg share of vreg accesses (A1) | ESP/EBP slot µops (A2) | flag records (A3) | dead records | call/ret exits /1000 µops (A4) | x87+MMX µops |
|---|---|---|---|---|---|---|
| UT2003 | 59.7% | 14.3% | 4.4% | 3% | 18.4 | 15% |
| StarCraft | 58.7% | 10.4% | 5.2% | 5% | 4.4 | 0% |
| Spelunky | 63.6% | 18.2% | 4.0% | 0% | 32.2 | 2.5% |
| Deus Ex | 32.2% | 3.7% | 3.2% | 0% | 3.6 | 51% |
| GTA III | 55.8% | 13.7% | 3.1% | 1% | 16.6 | 23% |

The tier already deletes dead flag records (RECSUB/RECADD folds), so A3 has
3-5% of µops to work on, and almost none of them are dead.

Guard-hold census, dynamic, per execution over the census window (07j
`$uop_spec_note`):

| guard (speculation) | UT2003 | StarCraft | Spelunky | Deus Ex |
|---|---|---|---|---|
| ESP delta at a program exit equals the last at that exit (constant-ESP) | 99.69% | 99.97% | 99.78% | 99.48% |
| non-ESP/EBP access stays out of [ESP-0x200, ESP+0x1000) (stack window not aliased) | 85.8% | 96.0% | 89.2% | 93.9% |
| RETX/EXITR/EXITI target equals the last at that µop (indirect/ret target stable) | 65.9% | 91.8% | 82.2% | 67.3% |
| JTBL index equals the last at that µop | 31.7% | 98.9% | 95.7% | 0.1% |
| non-stack load returns the value it returned last time at that µop (value unchanged) | 48.2% | 54.6% | 69.5% | 62.4% |
| x87<->MMX class flips per FPU-class µop (mode flips) | 0.06% | 0 | 0 | 0.03% |

From the run logs: StarCraft page invalidations were 745K over the whole
run against 149M enters, with PIC hits 80.8M and misses 6.3M (the tier's
call PIC already holds 92.7%). The FS base was not instrumented: it changes
only at thread switches.

What the guard rates mean for each speculation:

- **Constant ESP** and **no mode flips** are near-certain. An
  entry-checked guard is enough.
- **Stack window not aliased** fails on 4-14% of non-stack accesses, more
  than toyvm's DOOM loops show. Promotion needs a per-access range check
  (one compare per non-stack access) or a per-loop alias proof, not an
  entry guard.
- **Ret/indirect targets** are 66-92% stable. That is good enough for an
  inline cache with a fallback (which the tier has), but not for guard-only
  inlining.
- **Value speculation** on general loads is a coin flip, 48-70%. It is only
  viable per site after a site-level census, which the table does not keep.
- **JTBL** speculation is good only in StarCraft and Spelunky.

toyvm-jit-bench's DOS census agrees on in-loop guards (99.98-100%), and
also finds stack aliasing in Duke3D (43-59%).

### 41.4 The ceiling, measured

Setup:

- Every arm runs the same fixed work from a cold start: the same boot
  input, the census window's batches, and `--branch-clock`.
- perf counts `instructions:u` and `cycles:u` over the window only.
- Arms rotate order each rep. The JIT-off arm runs the a3w tree with the
  switch off, so the module is the same and only the dispatch differs.
- The box was shared (load 1-9 during the runs). Cycles carry ±10%
  run-to-run noise; instructions are stable to ±0.3%.
- Rows are in `ab/*.tsv`, with columns rep, arm, instructions, cycles,
  task-clock ms, blocks, API calls.
- Blocks and API counts are identical across arms in every lane, and the
  JIT-on logs match JIT-off byte for byte (timing lines excluded).

| game (window) | covered by JIT | arm | instructions (median) | Δ | cycles (median) | Δ |
|---|---|---|---|---|---|---|
| StarCraft (4900-5000), 3 reps | 61 programs, 90% of window µops | off | 11.509 G | | 3.810 G | |
| | | a3w | 11.098 G | **-3.6%** | 3.789 G | -0.6% (noise) |
| Deus Ex (1700-1800), 3 reps | 5 programs, 83% of µops, 49% of them MMX (deopt) | off | 72.223 G | | 16.767 G | |
| | | a3w | 72.602 G | +0.5% | 17.243 G | +2.8% (noise) |
| UT2003 (1600-1700), 2 reps | 123 programs | off | 64.299 G | | 21.89 G | |
| | | a0 (dispatch removed, vregs in memory) | 61.417 G | **-4.5%** | 21.37 G | -2.4% (noise) |
| | | a1 (+ regs/temps in locals) | 62.221 G | -3.2% | 21.78 G | noise |
| | | a3w (+ flags, window in locals) | 63.328 G | -1.5% | 21.70 G | noise |
| Spelunky (28600-28700), 2 reps | 84 programs | off | 100.788 G | | 26.99 G | |
| | | a0 | 100.319 G | -0.47% | noise | |
| | | a1 | 100.362 G | -0.42% | noise | |
| | | a3w | 100.425 G | -0.36% | noise | |

The per-level StarCraft lane did not finish before the box was deleted.

**A1/A3 make short programs worse, not better.** In UT2003 (102 µops per
enter), a0 beats a1 by 1.3 points and a3w by 3 points. Loading live-in
locals at entry and flushing at each exit costs more than the vreg traffic
they save, and the extra locals spill (41.6). Spelunky's window is 1500 host
instructions per µop, so the tier is a small part of its time and no level
moves it. The win that does show up is a0's: the dispatch and operand
decode go away, and A1 and A3 add nothing on top of that.

JIT entries per window: StarCraft 4.43 M, Deus Ex 15.5 M. Deus Ex enters
the JIT often, but every MMX µop deopts to `$uop_fast`, so it pays the
dispatch twice.

### 41.5 Runtime-generation costs

- **Size.** Generated wasm per program is 14.6 KB on average (Spelunky a3w:
  84 programs, +1.2 MB; StarCraft 61 programs, +1.1 MB; UT2003 123
  programs, +1.9 MB). The WAT text is 9 MB for 84 programs.
- **Compile, whole module, box (loaded).**
  - SpiderMonkey Ion: 575 ms → 1006 ms with Spelunky's 84 functions, about
    **5 ms per program**.
  - SpiderMonkey baseline: about 0.4 ms per program.
  - V8 eager single-threaded TurboFan takes 13-14 s for the whole 2.8 MB
    module, about 5 ms/KB, so an estimated ~70 ms per generated program.
    Whole-module deltas drown in the noise; `compile.txt` has them.
- **Break-even.** Using StarCraft's measured saving (~87 cycles per entry),
  break-even is about 20M cycles / 87 ≈ **230K entries per program** with
  Ion. That is roughly 1 minute of guest time for the average StarCraft
  program; only the top 2-5 programs of each game pass within seconds.
- **Install path.** A runtime JIT needs:
  - a second module instantiated against the same memory and the exported
    `$uop_fast` and globals (wasm cannot add functions to a live module);
  - a `call_indirect` table slot per program;
  - per-worker propagation (each thread instance compiles or shares the
    module);
  - SMC invalidation tied to `$uop_gen` or the program's live bit, which
    the dispatch guard already checks;
  - CSP `wasm-unsafe-eval` on the page.

  None of this was built; the AOT ceiling says whether it is worth building.

### 41.6 Ranking and recommendation

Superinstruction candidates (idea C), from the count-weighted µop pair census:

- **Push/pop pairs.** STX32+ADDI (push) is 4.6% of pairs in UT2003, 7.8%
  in Spelunky and 5.1% in GTA III. LDX32+ADDI (pop) is 2.5-4.6%.
- **Load pairs.** LDX32+LDX32 is 1.9-3.1%.
- **Byte merge.** LDX8U+MERGE8L is 2.0-3.5%.
- **Deus Ex** is LDX64+MXOP / MXOP+MXOP / MXOP+LDX64 at about 10% each.

A fused PUSH32/POP32 µop removes one dispatch and one vreg round trip per
pair, at most 2.5-4% of dispatches in the call-heavy games. That is the
same order as the whole a3w ceiling, at none of its cost.

| # | lever | ceiling measured / bounded | guard hold | cost / complexity | risk | verdict |
|---|---|---|---|---|---|---|
| 1 | translate MMX and x87 inside the tier (no deopt) | Deus Ex 49% of µops deopt on MMX; UT2003 13%, GTA III 23% on x87 | n/a | in progress in uop-sse/x87 lanes | exactness of FPU state | prerequisite for any JIT win in Deus Ex, UT2003 and GTA III |
| 2 | C: fused PUSH32/POP32 and LDX32 pairs | ≤2.5-4% of dispatches (Spelunky, GTA III, UT2003) | none needed | small: 2-3 µops + compiler peephole | low | **do next**, measure as a tier lever |
| 3 | A1+A3: regs and flags in wasm locals (AOT function per program) | StarCraft -3.6% insns; UT2003 a0 -4.5%, a1 -3.2%, a3w -1.5%; Spelunky -0.4%; Deus Ex neutral; cycles within noise everywhere | entry only (constant ESP 99.5-99.97%) | large: generator, a second module at runtime, 5 ms (Ion) to ~70 ms (V8) per program | compile pauses, install and SMC plumbing, CSP | **not worth runtime codegen**; keep it as a benchmark tool |
| 4 | A2: stack-slot promotion plus push/pop elimination | bounded by stack µops: 10-18% (3.7% Deus Ex) | 86-96% per access; needs a per-access range check | medium (needs A1 first) | aliasing through EBP-as-pointer code (StarCraft #1) | only inside a JIT; inside the tier, the fused push/pop gets most of it |
| 5 | A4: inline small callees with a return guard | call/ret exits 4-32 per 1000 µops | 66-92% target stable; the existing PIC already hits 92.7% | medium | deopt storms on UT2003 (66%) | low; the PIC already covers it |
| 6 | B: value speculation on loads | n/a | 48-70% | — | high | reject |
| 7 | B: JTBL index speculation | StarCraft/Spelunky only | 96-99% there, 0-32% elsewhere | small | low | no win: JTBL is <0.1% of µops |

**Recommendation.** The tier is not leaving a large JIT-shaped win on the
table. With every guest register, temp, flag record and window base in
locals and no dispatch at all, the best case (StarCraft, 99% translatable)
saved 3.6% of host instructions. Cycles stayed within the box's noise. The
time goes into guest memory traffic and long loops, not into the dispatch
loop: µops per enter run 100-500 and iterations per enter run up to 6K.

- Do not build runtime wasm codegen. Compile cost (5-70 ms per program)
  needs about 230K entries per program to break even, and only the top
  2-5 programs per game get there.
- Spend instead on:
  1. MMX and x87 coverage inside the tier (Deus Ex, UT2003, GTA III);
  2. fused push/pop and load-pair µops (Spelunky, GTA III, UT2003);
  3. later, a stack-slot cache inside the tier with an explicit range
     check, if a census of loop-resident slots shows reuse.

Native code (`native/`) shows why the gain is small:

- SpiderMonkey Ion compiles Spelunky's a3w program 1 to 5575 instructions,
  of which 1700 reference stack spill slots. With ~40 live wasm locals, the
  register allocator spills most of the "promoted" guest state back to the
  native stack.
- V8 TurboFan makes it 10727 instructions with 1439 spill references.
- The a0 version (vregs in guest memory) is 3732 instructions with 173 spill
  references, and its loads go to the same L1 lines.
- arm64 (laptop, the same box-built module) shows the same shape: Ion 6194
  instructions with 1535 stack-frame references; TurboFan 10545 with 1086.

Promotion to locals therefore turns memory vregs into stack spills. The
saving is the dispatch and operand decode, not memory traffic.

## 43. SSE in the tier and ladder mask 15 on by default; two costs found and removed (2026-12-12)

Owner decision: turn on `--uop-sse --uop-sse-native` (kind 34 and its native
07d ops, §25) and retry-ladder bit 8 (mask 15), unless a case is known
where they cost. This section is that search. Evidence:
`scratch/runs/20261212T1300Z-uop-sse/` (`ab/*.tsv`, `native/`, `tests/`).

### 43.1 Why they were off

§25.6 set three preconditions: x86-64 disassembly, a second SSE-heavy app
in gameplay, and ladder bit 8 checked on the ladder corpus. §33.3 kept them
off because the five non-SSE workloads showed no effect. None of these was
a measured regression. XLDOP (bit 0x8000000) is a separate lever and stays
off (§33.3).

### 43.2 Method

- Three Boat boxes (4 vCPU EPYC, Node 24), one lane each. Workloads run
  from boot with `--branch-clock` (UT2003, H3, Unreal SE, Deus Ex,
  StarCraft, Spelunky HD on headless GL), or from a snapshot (Spelunky
  Classic, GTA III).
- The snapshot fingerprint covers the uop flags, so every arm saved its
  own snapshot with its own flags.
- `perf stat instructions:u,cycles:u` over the batch window only. Arms are
  interleaved and rotated, 3-4 reps, with a null arm (the control
  repeated).
- Cycles on these boxes swung ±10-40% between identical runs (box A had
  7-27% steal). Cycles therefore only bound large effects, and
  instructions decide. Instructions are stable to ±0.05% except on H3
  (±1.5%) and GTA III (bimodal ±4%), both multi-threaded; the null arm
  shows the spread.
- Frame identity is every run's final PNG sha256. Spelunky HD draws
  through headless GL (the GPU route).

### 43.3 Sweep 1: each lever alone and both, on main as it was

Arms: c (old defaults), s = SSE + native, l = ladder 15, sl = both. The
table gives instructions vs c.

| workload | SSE sites | s | l | sl | null |
|---|---|---|---|---|---|
| Spelunky HD | 3030 (2641 native) | **−10.6%** (cyc −17.6%) | 0.0% | **−11.5%** | 0.0% |
| UT2003 | 2200 (1101 native) | +0.02% | −0.34% | +0.23% | 0.00% |
| Deus Ex | 0 | +0.17% | −0.57% | −0.69% | +0.03% |
| StarCraft | 0 | **+0.08%** | **+0.24%** | **+0.34%** | −0.01% |
| Spelunky Classic | 0 | **+1.20%** | +0.01% | **+1.21%** | 0.00% |
| Unreal SE | 0 | +0.06% | +0.18% | +0.06% | +0.07% |
| H3 / GTA III | 0 | within the null arm (±1.5% / ±4%) | | | |

All runs of a workload ended on the same frame. Two costs showed up:

1. **SSE with no SSE sites still cost instructions.** Spelunky Classic was
   +1.20% and StarCraft +0.08%, with the tier's counters identical to c.
   The cost was compile time. `$uc_decode` called `$uc_sse_decode` for
   every scanned instruction, and that call read three guest bytes
   before giving up. Spelunky Classic's GM8 thread recompiles all the time
   (663k installs on thread 2), so the scan runs constantly. Fix, exact
   because `$uc_sse_decode` answers 0 in both cases:
   - the call is made only when the opcode byte is 0F or F2;
   - with no prefix, `$uc_sse_decode` returns before reading the ModRM
     byte when the 0F opcode is outside 10-17/28-2F/50-5F/C2/C6, which
     covers Jcc rel32, SETcc, MOVZX and IMUL.
   Fuzz discovery still finds the same 178 forms.
2. **Ladder bit 8 replaced good programs on StarCraft.** It halves the span
   on loop-too-big, and it also did so in the calls-followed rungs.
   There, a head that used to compile as a full-span nocall program
   became a half-span calls-followed one. On StarCraft that was 19 heads
   (ok-halved 67→86, ok-nocall 185→165), 2 of them retired poor, +0.24%.
   Fix: bit 8 now halves only where calls are not followed (no call met,
   or the nocall rungs, `$uc_halve_on_calls` in rungs 1-2). A head whose
   nocall region still passes MAX_LOOP is rescued as before; the Spelunky
   HD mixer and the unit case `ladder-loop-big` both still compile.

### 43.4 The landed defaults vs the old ones

Same tree, d = new defaults, o = `--no-uop-sse --no-uop-sse-native
--uop-retry-ladder=7`, n = o repeated. Three reps each.

| workload | d instructions | d cycles (min / median) | null n |
|---|---|---|---|
| Spelunky HD | **−11.46%** | **−20.6% / −19.9%** | −0.02% |
| Deus Ex | **−0.92%** | −6.1% / −4.6% | −0.04% |
| StarCraft | +0.03% | noise (n +9.5%) | +0.01% |
| Spelunky Classic | +0.04% | +0.9% / −0.3% | 0.00% |
| UT2003 | −0.02% | noise (n +5.5%) | −0.03% |
| Unreal SE | 0.00% | +1.9% / +1.9% | 0.00% |
| H3 | −1.30% | noise | −0.69% |
| GTA III (4 reps) | −3.68% (bimodal, see below) | +6.7% / −4.8% (noise) | −0.17% |

- GTA III instructions are bimodal in every arm: each run lands near 49.0G
  or near 52.5G. Within the low mode, d is 48.96–49.32G and o is
  48.77–49.54G, so there is no measurable effect either way. The −3.68%
  only reflects how the runs split between the two modes. The cause is
  V8 background work, not the guest; §44.8 explains it and remeasures
  every lever on GTA III with a 0.23% null band.
- Frames are identical within every workload: 9/9 each here (12/12 on
  GTA III), plus all sweep-1 runs.
- On H3, Unreal SE and UT2003, ladder mask 15 compiles exactly what mask 7
  did (same ladder counters).
- UT2003's SSE sites run, but they take 50M window-miss services per run
  (memory forms whose window guard fails). Their saving and that cost
  cancel. That is the open lead for UT2003 (§43.6).

### 43.5 Exactness and native code

- New `test/test-uop-sse-fuzz.js` (about 16 s):
  - discovers every kind-34 form the compiler takes (178: 88 memory,
    10 with imm8, 2 group);
  - runs random loops over F32/F64 specials (NaN payloads, signed zeros,
    denormals, rounding ties, CVT range edges) through threaded, hot and
    pre-compiled, with native ops on and off, under both clocks, and
    compares XMM/memory hashes, registers, flags and stop points;
  - checks memory operands across a non-contiguous page seam;
  - checks that loops writing MXCSR (LDMXCSR/STMXCSR) never compile.
    MXCSR is not modelled (reset state only, round-nearest-even, no
    DAZ/FTZ), so the tier refusing those writes is the whole DAZ/FTZ and
    rounding-mode story.
- Three seeds × 2000 loops pass. Three injected bugs in 07d's native arms
  were each caught (MOVSS load not zeroing 32-63, ANDNPS operand swap,
  CVTSI2SS unsigned).
- Also PASS with the new defaults: `test-uop-compiler` (FEAT_DEFAULT now
  includes sse/sse_native; `ladder-loop-big-old` pins mask 7),
  `test-uop-sse-scalar-nan`, `test-uop-opt`, `test-uop-opt-identity`,
  `test-uop-context-flags`, `test-uop-evict`, `test-uop-fast-callfree`,
  `test-mmx-x87-lazy-fuzz`, `test-same-block-self-modifying-code`,
  `test-sse-fast-handlers`, `test-dispatch-macro`,
  `test-worker-wasm-globals`, `test-browser-uop-mmx-param`,
  `test-cli-main-worker-boot`. `test-delphi-fold` fails on main already
  (gm_fold mask, unrelated).
- Native code. The flip changes global initializers and the compiler, not
  the engine.

  | function | SM arm64 | V8 arm64 | SM x64 | V8 x64 |
  |---|---|---|---|---|
  | `$uop_fast` | 22872 B, 0 calls | 18976 B, 6 bl | 24678 B, 0 calls | 23808 B, 6 calls |
  | `$uop_run` | 2472 B | 14304 B | 2170 B, 29 calls | 15232 B, 169 calls |
  | `$th_uop_enter` | 1600 B | 7104 B | 1301 B | 6784 B |
  | `$th_uop_enter_opt` | 2720 B | 9920 B | 2231 B | 10304 B |

  `$uop_fast`, which holds the native SSE arms (07d ops 120-142), stays
  call-free under SpiderMonkey on both architectures. V8's 6 are its
  out-of-line stubs, as before.

### 43.6 Plumbing, and what is left

- **CLI:** `--no-uop-sse`, `--no-uop-sse-native`, `--uop-retry-ladder=N`.
  `--uop-sse` / `--uop-sse-native` are accepted and change nothing. An app
  can set `uopSse: false` / `uopSseNative: false`. Both setters are now
  always called and inherited by thread instances, as with MMX.
- **Browser:** `?no-uop-sse`, `?no-uop-sse-native`. host.js used to
  record `set_uop_opt(0)` for spawned threads when there was no
  `?uop-opt`, which ran every browser guest thread with the optimizer off.
  Threads now inherit the module's mask (`get_uop_opt`).
- **Left:**
  - UT2003's SSE memory forms miss their window 50M times per run. Find
    which guard fails, as with the `0/256 blk/entry` programs of §40.7.
  - A second SSE-heavy title: crimsonland and BW2 were not run.
  - Cycles on Boat boxes need longer windows or a quieter host to resolve
    effects under 5%.

## 44. Fused push/pop, native packed SSE1, and what x87/MMX cost in the tier (2026-12-13)

Three levers from §41's ranking: MMX/x87 inside the tier, fused push/pop
µops, and UT2003's SSE "window misses" (§43.6). Evidence:
`scratch/runs/20261213T0400Z-uop-mmxfuse/` (`ab/*.tsv`, `xcost-*.tsv`,
`native/`, `tests/`, `dumps/utd.json`).

Result, instructions:u on fixed work vs the old defaults: UT2003 **−8.6%**
(native packed SSE −6.7%, PPF the rest), Spelunky Classic **−2.8%**,
StarCraft **−0.9%**, Deus Ex −0.4% (noise level). PPF and the new SSE
natives are on by default. Lever 1 (x87/MMX) found the cost, but its one
change measured negative, so nothing from it landed. §44.8 remeasures
each lever alone, flag against flag on one wasm and one snapshot per game,
GTA III included: PPF is worth less than the tree-vs-tree numbers here
(Spelunky Classic −0.36%, not −2.8%).

### 44.1 Method

- One Boat box (4 vCPU, Node 24), two lanes. Workloads from boot with
  `--branch-clock` (`scripts/wl.sh`: UT2003 benchmark, StarCraft Terran 1,
  Spelunky Classic, Deus Ex). `perf stat instructions:u` over the batch
  window only. Arms interleaved and rotated, 2-3 reps.
- Arms are trees on one host: `m` = base 4a36ea164, `b` = the PPF tree with
  PPF off (the null arm: same mask, the wasm adds the unused arms), `p` =
  PPF on; round 2 `s` = final tree with PPF off (native packed SSE only),
  `f` = final tree with its defaults (everything).
- Every arm of a workload ran the same guest work: identical block and
  API-call counts in the window.
- Per-op host cost: `scripts/xop-cost.js` (box, V8 x86-64, `--no-liftoff`).
  A loop of 16 copies of one form, each copy reading its own `[esi+4k]` so
  nothing folds; `(insns(401000 iters) - insns(1000 iters)) / 6.4M`, so
  both runs compile the same functions. A form's cost is its line minus its
  base line (`fadd m32` for x87, `add r,m32` for integer).

### 44.2 Lever 1: x87 and MMX in the tier

Step 0, what happens to those µops today. §41's dumps
(`20261212T1600Z-uop-jit-bench/dumps`) and the static census
(`tools/uop-cost-census.js --with-head --hist=`):

- They are not refused, not services, and do not exit. UT2003: x87 is
  13.6% of µops, the generic X87R service 0.25%. GTA III: x87 23.9%, X87R
  0.73%. Deus Ex: MMX 49.2% (MXOP 28.7%, LDX64 11.3%), all native arms of
  `$uop_fast`. The "deopt" in §41 was the JIT generator falling back to
  `$uop_fast`, not the tier.
- What they cost is the native arms themselves. Weighted by each game's mix,
  x87 arms are 34% of `$uop_fast`'s static wasm instructions on UT2003 and
  50% on GTA III. MMX arms are 68% on Deus Ex.

Measured per-op host instructions, V8 x86-64 (`xcost-ppf-tree.tsv`):

| form | host insns over its base | for scale |
|---|---|---|
| `add eax,[esi+d]` (LDX32 + ADD) | 58 per copy | integer µop ≈ 29 |
| FXCH ST(1) (103) | +145 | |
| FLD ST(1) + FSTP ST(2) (102 + 104) | +228 | |
| FST ST(2) (104) | +108 | |
| FADD ST,ST(1) (105) | +108 | |
| FMUL m32 (98) | +129 | |
| FLD m32 + FSTP m32 (91 + 94) | +155 | |
| FNSTSW AX (107) | +19 | |

The register moves are 4-5× an integer µop. Each must prove the 80-bit
image is derivable from the f64 (`ux-mv-bad`: slot load, exponent class,
raw-shadow bit, image-mask bit, and for a valid image a re-derivation and
compare), swap or copy f64 and shadow words, and mark images stale with a
read-modify-write of the mask word. That mirrors 06's
`$phys80_exchange` / `$phys80_copy`, which move values through the 80-bit
image and re-derive the f64. No helper call and no exit is involved.

Tried: read `$fpu_base`, `$fpu_image_base` and `$mmx_base` once into
locals at `$uop_fast`'s entry (FXCH made ten and six global reads). That
made every x87 form 3-10 instructions dearer (FXCH 277.7 → 286.4, FMUL m32
262 → 273, `xcost-fb-tree.tsv`). Three more loop-carried locals cost spills
in a function this size. V8 reads a non-imported mutable global with one
load off the instance. Dropped.

Not done, the open lever: cheaper register moves need a different image
contract. One option is a move that carries the image bits with the value
(swap image mantissa, SE and valid/stale bits) so that no guard is needed,
together with 06 doing the same so both tiers leave the same mask. That
changes 06's exactness argument (§10.11, §28), so it needs its own pass.

### 44.3 Lever 2: PUSH32 / POP32 (`--uop-opt 0x20000000`, on by default)

07e `$uc_esp_step` replaces the ESP step of every PUSH (kind 21, both call
pushes) and POP (kind 22). When the item just emitted is the matching
STX32 `[ESP-4]` (or LDX32 `[ESP]` whose destination is not ESP), it turns
that item into 117 PUSH32 (118 POP32) instead of emitting `ADDI ESP,∓4`.
The arm is the STX32/LDX32 arm with ESP's update folded in: the address
from ESP, the window check, the access, ESP written. A miss goes to
`$miss` before any write, so `$uop_run` re-guards 4 bytes (117/118 joined
the 4-byte list) and re-runs the op, or deopts to the same stub. `uop opt
ledger` prints `ppf-fused=` (`uop_opt_stat(28)`).

Measured: a PUSH+POP pair costs 107 host instructions unfused and 59 fused
(`xcost`, 2 reps each).

| workload | m | b (null) | p (PPF) | p vs b |
|---|---|---|---|---|
| UT2003 | 193.08G / 193.05G / 193.08G | 193.32G / 193.12G / 193.19G | 189.26G / 189.41G / 189.40G | **−2.0%** |
| StarCraft | 58.37G / 58.35G (r0 128.6G, see below) | 58.36G / 58.32G / 58.32G | 57.83G / 57.83G / 57.82G | **−0.9%** |

Each window ran the same blocks and API calls in every arm: UT2003 240M blocks
and 7,935,847 calls, StarCraft 141,127,164 and 4,272,969. StarCraft's first
`m` run counted 128.6G for those same blocks and calls. It was the box's
first run of that tree after a build (compiling cold, the page cache), and
its later reps agree within 0.04%, so it is left out. The null arm `b`
(PPF's wasm, PPF off) is within +0.1% of `m`.

Spelunky Classic and Deus Ex, base vs the final tree (2 interleaved reps,
`ab/sp2.tsv`, `ab/dx2.tsv`). Neither runs SSE (`uop sse: sites=0`), so
the delta is PPF:

| workload | m | f | delta |
|---|---|---|---|
| Spelunky Classic (155.2M blocks) | 390.20G / 390.21G | 379.16G / 379.15G | **−2.8%** |
| Deus Ex (311.8M blocks) | 282.04G / 281.56G | 280.45G / 281.08G | −0.4% (reps spread ±0.2%) |

Exactness: new `test/test-uop-pushpop-fuzz.js` (120 random loops of PUSH
r/ESP/imm8/imm32/m32, POP r, `[esp+d]` reads and writes inside the live
depth, half of them with the slots across the stack's page seam; threaded vs
hot vs pre-compiled, PPF off and on, both clocks: registers, flags, buffer,
stack pages, batch stops; PPF on must fuse). Three seeds pass, about 8.6k
fused pairs each. An injected POP32 bug (the slot at a page end read as 0)
fails 8 cases. POP m32 (`8F /0`) ends the tier's scan, so the fuzz pops into
a register and stores that.

### 44.4 Lever 3: UT2003's SSE "window misses" were service ops

`uop sse: ... miss-services=` counts every call of `$uop_sse_svc`. In
`$uop_fast`, 109 SSEM / 110 SSEMS always leave for `$svc`: they are
service ops whose handler runs through `call_indirect` from `$uop_run`, hit
or miss. So the 36-50M per run was every execution of a non-native SSE
memory form, not failed guards. 108 SSER (register forms, `$uop_cold_arm`)
is the same trip and is not counted at all.

UT2003's census window (batches 1600-1700, `dumps/utd.json`,
`scripts/ssesub.js`). Non-native SSE executions by subop:

| form | share | sites |
|---|---|---|
| SHUFPS xmm,xmm (108) | 26.8% | 120 |
| ADDPS / MULPS / SUBPS xmm,xmm (108) | 12.2 / 9.7 / 6.3% | 179 |
| MOVHPS / MOVLPS xmm,m64 (109) | 12.1 / 12.1% | 101 |
| MULPS xmm,m128 (109) | 8.3% | 25 |
| CMPPS + MOVMSKPS (108) | 5.6 + 5.6% | 40 |

Native now (`--uop-sse-native`):

- **133**, the packed register op that took XORPS/ANDPS/ANDNPS/ORPS, also
  takes ADDPS 8, MULPS 9, DIVPS 15 and SUBPS 16 (06c's `f32x4` op) and
  SHUFPS 7. The imm8 rides in k's bits 8-15, and the arm makes 06c
  `$sse_shufps`'s four dword picks, all reads before the write.
- **119 XPMEM** (109's layout, a miss is 109's service op): MOVLPS 30 /
  MOVHPS 4 `xmm, m64` loads (raw qword into lanes 0-1 / 2-3) and
  ADD/MUL/DIV/SUBPS `xmm, m128` (no alignment check, as 06c's
  `$th_sse_rm`).
- Left non-native: CMPPS (predicate semantics, `$sse_cmp_lane`), MOVMSKPS,
  SHUFPS m128 (0.7%).

Exactness: `test-uop-sse-fuzz.js` never generated SHUFPS or CMPPS. Its
discovery skipped every no-prefix opcode ≥ 0x60 as MMX, and 0F C2 / 0F C6
are SSE. With that fixed it finds 182 forms (90 memory, 14 imm8). Three
seeds × 500 loops pass. Injected bugs: ADDPS as SUBPS fails 2 cases, MOVHPS
writing the low qword fails 6, and SHUFPS lane 3 from the wrong register
fails 5. Before the discovery fix that last one passed 1000 loops.

Measured: UT2003, 3 interleaved reps (`ab/ut2.tsv`), same 240M blocks
and 7,935,847 API calls in every arm:

| arm | instructions:u | vs m |
|---|---|---|
| m (base) | 193.06G / 193.07G / 193.08G | |
| s (final, PPF off: native packed SSE only) | 180.12G / 180.27G / 180.13G | **−6.7%** |
| f (final defaults: + PPF) | 176.54G / 176.55G / 176.39G | **−8.6%** |

`uop sse:` in the same windows, m → s: sites 1871 → 2026, native 925 →
1802, `$uop_sse_svc` calls 49.95M → 6.42M. Why the site count rises
(more or longer programs compiled) was not looked into. The §43.6 open
item is closed: there were no window misses to fix, only service ops.

### 44.5 Native code

`tools/wasm-native.js` (`native/`, `scripts/natsum.sh`), bytes and call
instructions, base → final:

| function | arm64 SM Ion | arm64 V8 TurboFan | x86-64 SM Ion | x86-64 V8 TurboFan |
|---|---|---|---|---|
| `$uop_fast` | 22872 → 23584 B, 0 calls | 18976 → 19616 B, 6 | 24678 → 25438 B, 0 | 23808 → 24576 B, 6 |
| `$uop_fast_hist` | 25712 → 26432, 7 | 25600 → 26272, 114 | 25075 → 25803, 10 → 7 | 31680 → 32448, 113 → 114 |
| `$uop_run` | 2512 → 2572, 30 | 14336 → 14368, 171 | 2207 → 2235, 30 | 15296 → 15296, 170 |
| `$th_uop_enter` | 1600, 12 | 7104, 65 | 1301, 13 | 6784, 64 |

`$uop_fast` grows 3.0-3.4% for 3 new arms and the widened 133. The call
counts do not change, apart from x86-64 SM `$uop_fast_hist` (10 → 7) and
V8's (113 → 114), which come from out-of-line paths in the histogram copy.

`$uop_fast` stays call-free under SpiderMonkey on both architectures.
V8's 6 are its out-of-line stubs, as in §43.5.

### 44.6 Tests

PASS on the final tree: `test-uop-compiler`, `test-uop-opt`,
`test-uop-opt-identity`, `test-uop-fast-callfree`, `test-uop-evict`,
`test-mmx-x87-lazy-fuzz`, `test-uop-mmx-image`, `test-uop-sse-fuzz` (3
seeds × 500), `test-uop-sse-scalar-nan`, `test-sse-fast-handlers`,
`test-uop-context-flags`, new `test-uop-pushpop-fuzz`.

### 44.7 Left

- x87 register moves (FXCH, FLD/FST(P) ST(i)) at 108-145 host
  instructions: the image contract (44.2). §45 tried a global
  "extended may be live" flag: exact, but a loss. The cost is the state
  each move updates, not the proof.
- MMX: Deus Ex's MXOP/LDX64 arms are 68% of its weighted static cost.
  Per-op dynamic cost was not measured here (xop-cost.js has no MMX
  shapes yet).
- CMPPS / MOVMSKPS native (11% of UT2003's remaining non-native SSE).
- GTA III was not run (snapshot route not set up on this box). Done in
  §44.8.

### 44.8 Remeasured: each lever alone, one wasm and one snapshot per game (2026-12-13)

§43.4 and §44.3 compared trees, or arms from separate snapshots, with 2-4
reps. GTA III was bimodal and was never resolved. Here every lever is
switched off alone, by flag, on one wasm (origin/main 6bfd0313a; µop code
is unchanged up to 4ae21e335), and every arm of a game loads the same
snapshot. Evidence: `scratch/runs/20261213T0900Z-uop-remeasure/`
(`ab/*.tsv`, `scripts/`, `census/`, `logs/`).

**Method.**
- Three Boat boxes (4 vCPU EPYC, Node 24.22), one lane each.
- One snapshot per game, saved on that box under the defaults with
  `--branch-clock` (`scripts/w.sh snap`, routes in `scripts/wargs.js`).
- Every arm loads it with `--snapshot-retranslate --branch-clock`, under
  `node --predictable` (see the bimodality finding below). perf counts
  `stat instructions:u` over the batch window only.
- Arms are interleaved, with the order rotated each rep. `d` = defaults,
  `n` = defaults again (null), `s0` = `--no-uop-sse`, `l7` =
  `--uop-retry-ladder=7`, `p0` = `--uop-opt=0x066ffdb7` (PPF off), and
  `k0` = `--no-uop-sse-packed`. `k0` is new: `set_uop_sse_native(2)`
  keeps §43's natives and drops §44's packed ones (133 ADD/MUL/DIV/SUBPS
  and SHUFPS, 119 XPMEM). It is translation-only.
- Every arm of a game ran the same blocks and API calls and ended on the
  same frame (PNG sha256).

Arm vs `d`, median instructions:u. A positive number means turning the
lever off costs that much:

| game (window, reps) | d | null n | no SSE | no packed SSE | ladder 7 | PPF off |
|---|---|---|---|---|---|---|
| UT2003 (1500..1800, 3) | 183.65G | −0.01% | **+7.18%** | **+7.04%** | −0.04% | **+1.31%** |
| Deus Ex (1600..1990, 6) | 290.05G | 0.00% (reps ±0.02%) | +0.09% | | **+0.77%** | **+0.32%** |
| GTA III (219000..229000, 5) | 59.38G | +0.02% (reps ±0.23%) | 0.00% | | −0.12% | **+1.18%** |
| StarCraft (4800..5300, 4) | 76.90G | 0.00% | −0.01% | | 0.00% | **+0.64%** |
| Spelunky Classic (28500..29400, 4) | 481.21G | 0.00% | 0.00% | | 0.00% | **+0.36%** |
| Spelunky HD (213550..221550, 3) | 64.96G | −0.22% (bimodal ±0.25%) | +0.60% | +0.02% | −0.32% | +0.45% |
| Spelunky HD (213550..237550, 3) | 191.66G | +0.14% (reps ±0.16%) | **+0.80%** | −0.02% | +0.14% | **+0.89%** |

On Spelunky HD, SSE is now worth 0.8%, not §43's 11.5%. §43 measured
boot runs, and each arm carried its own guest state. Here guest thread 2,
the one with no tier programs (`installs=0`), sleeps through the window
(sleepCount 17842). Whether the mixer that §43 timed still runs in this
window was not checked: **open**.

Readings:
- Every lever pays or is neutral. None should be turned off. The one
  negative cell, ladder 7 on Spelunky HD, sits inside that game's 0.25%
  null band (min vs min −0.08%), and its ladder counters equal `d`'s.
- PPF is smaller than §44.3 said where §44.3 compared trees. Spelunky
  Classic drops from −2.8% to −0.36%, StarCraft from −0.9% to −0.64%, and
  UT2003 from −2.0% to −1.31%. §44.3's Spelunky and Deus Ex rows put base
  4a36ea164 against the final tree, so they also carried code layout and
  every other difference between the trees. Deus Ex agrees: −0.4% there,
  −0.32% here.
- Ladder mask 15 is worth −0.77% on Deus Ex (§43.4 said −0.92%, from
  the old defaults with SSE). Elsewhere it is 0.
- UT2003's SSE win is almost all §44's packed natives: 7.04 of 7.18 points.
- Under dynamic tiering (no `--predictable`, 4-6 reps) Deus Ex and UT2003
  give the same deltas within 0.3 points (`ab/dx-dyn.tsv`, `ab/ut-dyn.tsv`).

**GTA III's bimodality was V8, not the guest.** In every run the window
ran the same blocks (40,981,512) and API calls (7,733,753) and ended on
the same frame, but instructions spread 51.3-54.9G (7%). Splitting
`perf record -e instructions:u -c 2000000` by thread and dso
(`scripts/rec.sh`) shows where the extra goes:

| mode | main thread, wasm/JS `[JIT]` | main thread, `node` (runtime, GC) | V8Worker threads |
|---|---|---|---|
| low | 42.79G | 5.12G | 2.89G |
| high | 42.98G (+0.4%) | 6.11G | 5.45G |

The guest code differs by 0.4%. The rest is V8 runtime and background
work, GC and tier-up compiles, that lands inside or outside the window
depending on timing. These measures did not fix it:
- a window 4000 batches later still spread 1.7%;
- `--no-liftoff` loses the Liftoff feedback inlining (+5% instructions) and
  still had outliers;
- counting only `[JIT]` samples still spread 0.8%.

`node --predictable` (single-threaded, deterministic GC and compiles) took
the null spread from 5.6% to 0.23%, and costs about 8% more instructions
on the main thread, the same in every arm. Use it for any A/B on a
multi-threaded or JS-heavy game ([perf-method.md](perf-method.md)).

**GTA III guard-hold census** (§41.3's table, which failed before on a
stale snapshot). Window 219000..221000 of the drive snapshot, 250 live
programs, 59.1M counted µops (`census/g3-dump.json`,
`census/g3-guard-census.txt`):

| guard | GTA III |
|---|---|
| constant ESP at a program exit | 99.84% |
| stack window not aliased | 83.1% |
| ret/indirect target stable | 69.4% |
| JTBL index same as last | 74.3% |
| non-stack load value unchanged | 51.9% |
| x87<->MMX flips per FPU-class µop | 0.012% |

GTA III sits between UT2003 and Spelunky on every guard. Its stack alias
rate (83%) is the lowest of the five games, so promoting stack slots
would need per-access checks here too.

## 45. x87 register moves under an "extended may be live" flag (2026-12-13)

§44.2 left the x87 register moves (FXCH, FLD ST(i), FST/FSTP ST(i)) at
108-228 host instructions each, against about 29 for an integer µop. Each
move had to prove, per slot, that the 80-bit image could be derived from
the f64. This section replaces that per-slot proof with one global flag,
in both the threaded 06 FPU and the µop tier. Evidence:
`scratch/runs/20261213T0900Z-uop-x87img/`.

### 45.1 The contract

A physical slot p holds three things:

- an f64;
- an optional exact-integer shadow (`+64+p*8`, bit p of `$fpu_raw_tag`);
- an optional 80-bit image (mantissa in the MMX file, SE word, and bits p
  (valid) and 8+p (stale) of the mask at `$fpu_image_base+16`).

A stale image is the *derivation* of the f64 (`$phys80_materialize`'s
f64 branch). If a raw shadow is live, the derivation comes from the
shadow instead.

`$fpu_ext` = 0 promises, for every **tagged** slot p:

1. a valid image is the derivation of the f64 (`$phys80_derived_eq`);
2. a live shadow is an integer with |raw| ≤ 2^53 and
   `f64(raw)` equal to the f64 bit for bit (so -0 never carries raw 0).

Under that promise the slot's 80-bit value is a function of its f64 alone.
A move can copy the f64 (and the shadow word and bit, which are then
redundant but kept so that both tiers leave the same state), and leave the
destination's image stale. The destination then derives the bytes the
source would have shown, and `$phys80_copy` would have published those same
bytes. The move does not need to look at the image. The cheap path
(06's `x87-mv-cheap`, 07d's `ux-mv-cheap`) needs:

- `$fpu_ext` = 0;
- the source slot tagged;
- the source f64 neither a denormal nor a NaN other than the default QNaN.

The class test keeps the older proof's exclusions. The NaN half is needed:
`$phys80_copy` writes the destination's f64 by decoding the image, and
decoding canonicalizes a NaN payload, so the exact path changes the f64
(s1 in 45.3 is caught). The denormal half is redundant, because the decode
goes through `$host_math_pow2`, which is exact (s2 is not caught). It costs
a few instructions. Anything else takes the pre-§45 path: `$fpu_mv_exact` /
`ux-mv-bad`, then `$phys80_copy` / exchange.

**Raised (set to 1)** by every write that could break 1 or 2:

- `$phys80_publish` of an image that is not the derivation (FLD m80 of a
  full mantissa, PC=64 results, FSQRT/FPREM/transcendental images,
  constants with a 64-bit mantissa);
- tier FILD m64 with |y| > 2^53;
- `$fpu_raw_audit`, which runs after the shadow setters, `$phys80_sign`,
  `$phys80_copy` and `$phys80_exchange`, and raises when a live shadow is
  not exactly its f64;
- every way a slot becomes tagged without a value write:
  `$fpu_unpack_tag_word` (FLDENV/FRSTOR/FXRSTOR), `$mmx_enter` / `mx-enter`
  and the 06c tag-255 forms;
- the win16 bridge's image restore.

**Cleared (set to 0)** in one place only: `$fpu_ext_rescan`, called from
`$phys80_sync` at every host return. It walks the tagged slots and
re-checks 1 and 2. It does not run while an MMX write is pending
(`$mmx_pend`), because the image is then the MMX register, not a derivation.
A new thread starts with 0: every slot is zero, which is its own derivation.

Untagged slots are outside the contract. FFREE, EMMS and pops leave stale
f64s, shadows and images behind, and a slot can only rejoin the contract
by a value write (which publishes or derives) or through a tagging path
that raises. Fuzz case 291 (45.3) was this gap: a shadow copied out of an
empty slot by `$phys80_copy`. The audit after the copy closes it.

**The precision control (PC) does not enter the contract.** 06 and the tier
compute in f64 whatever PC says, and round to PC when they publish. A PC=64
result whose image carries bits beyond the f64 is a non-derived publish,
so it raises. A PC=53/24 result is derived. The flag therefore tracks
*values*, not the control word. The owner's "PC=64 raises" is covered
whenever PC=64 matters, and code that sets PC=64 but only moves f64-exact
values (Delphi's 0x1332 default) stays on the cheap path. The census
(45.4) still counts µops by PC for reference.

### 45.2 B: `--x87-double` (opt-in, inexact by design)

`--x87-double` (or app policy `x87Double: true` in `lib/apps.js`) sets
`$x87_double`, which makes every register move take the cheap path
whatever the flag says. A move of an extended value then drops the bits
beyond the f64. It is guest-visible, so it stays in the snapshot
fingerprint (snapshot.md, Translation-only). No app sets it.

### 45.3 Exactness evidence

The new `test/test-x87-image-fuzz.js` runs random sequences of:

- FLD/FST(P)/FXCH ST(i), FLD m80 / FSTP m80 round trips (f64-exact, full
  mantissa, m80 denormal, NaN payload, out of f64 range, f64-denormal
  range, ±Inf, >2^53 integers), FILD m64, FCHS/FABS, arithmetic,
  FLDZ/FLD1 constants;
- FLDCW flips across 0x037f / 0x027f / 0x007f / 0x0f7f / 0x1332 (Delphi) /
  0x0e7f, mid-sequence;
- FNSAVE / FRSTOR of earlier saves, FNSTENV, FLDENV of an earlier save
  with a random tag word, FFREE, EMMS, MOVQ to MMX.

It compares the default build against `set_fpu_ext_pin(1)`, which holds
the flag at 1 so every move takes the pre-§45 path, in three modes:
block, single-stepped (06 alone), and tier loops (threaded pre → tier body
×3 → threaded tail). The digest covers outputs, saves, MMX, the f64 file,
the mask/SE/shadow metadata, TOP, tags, SW, EAX and all eight registers as
m80 (FNSAVE). With `X87_IMAGE_REF=<base wasm>` it also compares against
the pre-§45 build. It asserts that both flag states are reached and that
the tier loops are entered.

PASS: 600 cases (288 with the flag live at the end, 312 clear, 91 tier
loops all entered), and 500 cases against the base build.

Sabotages (one anchored edit each, `scripts/sabotage2.js`, logs in
`sabotage/`):

| sabotage | image fuzz (600) | lazy fuzz |
|---|---|---|
| s1 06 class test ignores NaN payloads | caught (8) | not caught |
| s3 non-derived publish does not raise | caught (93) | caught |
| s4 no shadow audit after `$phys80_sign` | caught (4) | caught |
| s5 rescan skips the image check | caught (107) | caught |
| s7 06 cheap move ignores the source tag | caught (153) | caught |
| s8 rescan checks no slot's image | caught (107) | caught |
| s9 no shadow audit after `$phys80_copy` | caught (1) | not caught |
| s10 `$fpu_unpack_tag_word` does not raise | caught (17, needs the FLDENV generator) | not caught |
| s2 07d class test ignores denormals | not caught: redundant (pow2 exact) | |
| s6 tier FILD m64 > 2^53 does not raise | not caught: redundant (the shadow travels with the value and derives exactly) | |

### 45.4 Step 0 census: how often is the flag clear?

`tools/uop-prog-dump-preload.cjs` now records `hist.x87`: µops 88-107
executed, bucketed by `$fpu_ext` and PC=64 (`uop_hist_stat` k=3..6).
These are the tagged-slot builds' census windows (`wl.sh dump`; GTA III
`g3dump.sh`, 100 batches after the snapshot + 2000), in
`box/out/census-x87.txt`:

| workload | x87 µops | flag clear, PC 53/24 | flag live | PC=64 (clear / live) | moves 102 / 103 / 104 |
|---|---|---|---|---|---|
| UT2003 | 89.2M | 5.95M (6.7%) | 83.3M (93.3%) | 0 / 0 | 5.96M / 3.43M / 4.14M |
| GTA III | 0.49M | 0.45M (92.9%) | 34k (7.1%) | 0 / 0 | 23k / 3.7k / 43k |
| Deus Ex | 30.1M | 9.38M (31.1%) | 12.2M (40.4%) | 2.74M / 5.83M | 1.64M / 2.48M / 0.26M |
| Spelunky Classic | 1.51M | 0.20M (13.5%) | 1.24M (82.0%) | 15k / 53k | 17k / 0 / 0 |
| StarCraft | 0 | | | | |

The flag is live for most x87 work in UT2003, Deus Ex and Spelunky.
`$fpu_ext_rescan` runs only at host returns, and one tagged slot whose
value is extended (or whose shadow is not exactly its f64) keeps the flag
live until that slot is popped or overwritten *and* a host return comes.
The rule is per frame, not per move. The first, untagged build was worse
(Deus Ex 69%, Spelunky 85% live): empty slots' leftovers held it up.

### 45.5 Per-op cost

`xop-cost.js`, V8 x86-64 `--no-liftoff`, host `instructions:u` per loop
copy, 2 reps each, Boat box. Base is `bc7407218`, §45 is the final tree.
The bench keeps the flag clear, so §45's moves run the cheap path:

| shape | base | §45 (cheap first) | variant: old proof first, flag rescues |
|---|---|---|---|
| xbase (loop) | 133.3 | 131.8 | 132.4 |
| FXCH ST(1) | 279.0 (+145.7) | 284.6 (+152.8) | 306.8 (+174.4) |
| FLD ST(1) + FSTP ST(2) | 360.1 (+226.8) | 370.1 (+238.3) | 371.1 |
| FST ST(2) | 241.5 (+108.2) | 247.8 (+116.0) | 245.8 |
| FADD ST,ST(1) (untouched) | 242.0 | 241.4 | 241.9 |
| FLD m32 + FSTP m32 (untouched) | 287.0 | 287.7 | |

The moves got 6-11 instructions *dearer*. The guard is not where the cost
is. Probes on the earlier build (`box/out/xcost-probe*.tsv`; the table
above is `box/out/xcost2.tsv` and `xcost-y.tsv`), FXCH over xbase:

- an empty arm: +13;
- only the f64 swap: +25;
- f64 swap and the shadow swap: +48;
- f64 swap and the mask read-modify-write: +50;
- guard and swap: +82;
- the full arm: +138.

Every piece of state the arm touches costs 20-30 instructions in
`$uop_fast`. That function is large enough that V8 reloads `$fpu_base`,
`$fpu_image_base` and the globals for each access, and spills around each
`if` (§44.2 saw the same when it hoisted the bases). Replacing the per-slot
proof (a slot load, a class test and two mask bits for a stale image) with
a flag test, tag test and class test saved nothing. The extra code made the
whole arm a few instructions dearer. The proof-first variant adds the
rescue path behind the proof and is dearer still.

### 45.6 Games (fixed work, `--branch-clock`, perf `instructions:u` over the window)

Interleaved arms, order rotated per rep, 3 reps, one Boat box (x86-64,
V8). `m` is base `bc7407218`, `n` is the same tree again (null arm), `x` is
A (§45 default) and `xd` is A with `--x87-double` (B). The windows are
`wl.sh`'s: UT2003 1500:1800, Deus Ex 1600:1990, and GTA III 215000:217000
from per-arm snapshots at batch 214000. Medians are in G host
instructions, and every arm of a workload ran the same guest blocks.
`box/out/ab-*.tsv`:

| workload | m | n (null) | x = A | xd = B | A vs m | B vs m |
|---|---|---|---|---|---|---|
| UT2003 | 176.39 | 176.39 | 178.85 | 176.68 | **+1.39%** | +0.17% |
| Deus Ex | 274.55 | 274.44 | 278.11 | | **+1.30%** | |
| GTA III | 10.57 | 10.47 | 10.46 | 10.77 | -0.6% (noise: m/n spread 1-5%) | +1.9% (own snapshot) |
| Spelunky Classic (guard) | 379.14 | 379.14 | 379.95 | | +0.21% (1 rep) | |
| StarCraft (guard) | | | | | not run: 0 x87 µops in the tier (45.4) | |

UT2003 and Deus Ex are clean: the null arm is within 0.04%, and A is
1.3-1.4% *more* work on every rep. The cause is the census in 45.4. The
flag is live for 60-93% of their x87 work, so a move first fails the cheap
test and then runs the old proof, which is strictly more work than base.
Each host return with the flag live also runs `$fpu_ext_rescan` (eight
slots, `$phys80_derived_eq` on each valid image) and usually fails.

B, which skips every test and the rescan's effect on moves, is back at
base (+0.17%) and so 1.2% under A. It is not under base, because the moves
it frees were never the cost (45.5). GTA III's window is too short for its
noise (11 G instructions, with m and n 1-5% apart across reps). Its B arm
needed its own snapshot, booted with `--x87-double`, so its guest state
differs, and it shows nothing measurable either way.

### 45.7 Native code

`tools/wasm-native.js`, bytes and call instructions, base → §45:

| function | arm64 SM Ion | arm64 V8 TurboFan | x86-64 SM Ion | x86-64 V8 TurboFan |
|---|---|---|---|---|
| `$uop_fast` | 23584 → 24224 B, 0 → 0 | 19616 → 20384 B, 6 → 6 | 25438 → 26310 B, 1 → 0 | 24576 → 25280 B, 6 → 8 |
| `$th_fpu_reg` | 5780 → 6404 B, 15 → 15 | 16160 → 16704 B, 103 → 103 | 5038 → 5798 B, 22 → 22 | 16448 → 17152 B, 102 → 102 |

`$uop_fast` grows 2.7-3.9% for three cheap paths, and V8 x86-64 gains two
out-of-line calls. 06's cheap paths are inline, but the old
`$fpu_mv_exact` call stays behind them, so the call count does not move.

### 45.8 Verdict

**Not landed.** A is exact (45.3), but it is a loss: +1.3-1.4% host
instructions on UT2003 and Deus Ex, and 6-11 more per move in the
microbench. B is not a gain over base either. B is inexact by design, so
it would need a win to justify it. The patch stays in the evidence run
(`scripts/x87img.patch`, with `x87img-y.patch` the proof-first variant)
together with the fuzz test, which needs the patch's
`set_fpu_ext_pin` export.

What this rules out, and what is left:

- **A flag cannot make the moves cheap.** The per-move cost is the state
  each move must update: the f64 swap or copy, the shadow word and bit,
  the image-mask read-modify-write, and C1. That state costs 20-30
  instructions apiece in `$uop_fast`'s register allocation. Even the
  flag/tag/class guard for two slots measured +57 over the bare swap,
  about what the per-slot proof it replaced had cost. An FXCH near an integer µop (~29) needs
  the state itself to shrink: for example, one combined per-slot
  "derived" bit in a register-resident word in place of three bookkeeping
  words, or the shadow folded into the f64 when it is exact. That is a
  representation change across 06, 06c and the tier, not a guard.
- **The flag's coverage is per frame.** One extended or shadowed tagged
  slot holds it for everything until a host return proves it again. A
  per-slot version is exactly the old proof.
- **PC is irrelevant to exactness here.** Both tiers compute in f64. What
  matters is whether a *value* is extended, so the census's PC=64 buckets
  (Deus Ex 28%, Spelunky 4.5%, Delphi 0x1332) do not change the analysis.
- `test-delphi-fold` fails on main as before ("set_gm_fold(0xFF) kept ff,
  want 7f"), with and without this patch.

## 46. The two refused hot heads: an indirect-call retry for qsort, and why GM8's D3D call stays threaded (2026-12-13)

§42 ranked what owns the no-verdict work. Two heads led their games and were
declined by the compiler, not by the gate:

- UT2003 `msvcr70+0x7c00306a`, `call [esp+0x128]`, declined call-indirect.
  It held 9.9% of UT2003's no-verdict work.
- Spelunky Classic (GM8) `exe+0x4a36e9`, `call [eax+0xfc]`, declined
  no-backedge. It held 21.8% of Spelunky's no-verdict work.

This section disassembles both, makes the first compile, and shows why the
second is not worth a program. Evidence:
`scratch/runs/20261213T0350Z-uop-refused/` (`ab/*.tsv`, `census/`,
`native/`, `result.json`).

### 46.1 What the two heads are

**UT2003: msvcrt qsort.** The head is the first loop of qsort's
partition step:

```
7c003062  sub esi,ebp            ; lo -= width
          cmp esi,edi
          jbe 7c003078
          push edi
          push esi
          call [esp+0x128]       ; comp(lo, mid), the comparator argument
          add esp,8
          test eax,eax
          jg 7c003062
```

- Its siblings are `+0x7c0030c6` and `+0x7c0030ed`, the other partition
  loops, with the same `call [esp+0x128]`.
- shortsort's max scan is at `+0x7c003230`, with `call [esp+0x24]`.
- The comparator is qsort's own argument on the stack. It is the same for
  the whole qsort call and changes between calls: UT sorts several kinds of
  objects.

`$uc_icall_class` never cached a call through ESP (§23.1), and the cache
was off besides (`--uop-icall`, §23.5: cost on Rodent/StarCraft/H3 program
shapes). callx (`--uop-opt 0x200000`) excludes ESP slots too. The loop
therefore declined as reason 27.

**Spelunky: GM8's D3D8 state calls.** `exe+0x4a36e9` is one of a run of
device-vtable calls:

```
mov eax,[0x58fbe4]   ; IDirect3DDevice8*
mov eax,[eax]        ; vtable
call [eax+0xfc]      ; SetTextureStageState
```

- The same shape repeats for `+0xf4` SetTexture, `+0x130`
  SetVertexShader and `+0x120` DrawPrimitiveUP.
- Every target is a COM thunk, which means a host call.
- The region from the head is about one instruction long, below
  `trace_min` (8), so the head declines no-backedge.
- There is nothing to keep in registers between two host calls.

**Ceiling.**

| head | x86 work in the window | host instructions in the window | verdict |
|---|---|---|---|
| UT2003 qsort | call-indirect heads hold 1.1% of x86 instructions; qsort is 9.9% of the 38.6% no-verdict share | 0.2-0.35% if lowered | attempt |
| Spelunky 0x4a36e9 | about 0.69 M x86 instructions per 200 batches | about 0.01% of 1080 G | not worth a program |

The UT row was the estimate. The measurement (46.4) came out much larger,
because one compile also takes in the loop the call sits in.

### 46.2 The retry (`$uc_icall_retry`, on by default)

There is no new µop and no new guard. The design reuses §23's ICG
(op 71), which checks the slot *before the push* and leaves with the entry
flags on a mismatch.

1. `$uc_compile_locked` compiles as before.
2. If the head fails, and `$uc_why_icall` (the FF /2 scan split out of
   `$uc_decline`) says the reason is call-indirect, the head gets one more
   `$uc_lower_head` with `$uc_icall_force` set.
3. Under force, `$uc_icall_class` accepts every FF /2 form except an ESP
   *index*:
   - `[esp+disp]` is accepted. The guard reads the slot at run time, so no
     static ESP delta is needed. The ut2003 note's open item 3 assumed one
     was.
   - A target that is a thunk or unmapped falls through to callx's class-3
     exit, not to `$uc_unsup`.
4. Heads that compile without the retry keep exactly the program they had.

The flag changes nothing else. It is a different thing from `--uop-icall`,
which turns the cache on for every head.

**Re-specialization (`--uop-icg-respec=N`, default 0 = off).** shortsort's
`call [esp+0x24]` sees a new comparator on every qsort. Its guard fails,
and at 32 fails §23's megamorphic rule refuses the site for good.

- With the new rule, a site that reaches the bar instead has its program
  killed and its fail count reset, up to N times. The head then recompiles
  around the target the slot holds at that point.
- The slot's fail word keeps the fails in its low 16 bits and the
  re-specializations above them.
- After N re-specializations the old rule applies.
- In the UT window: rs4 makes 4 re-specializations and rs16 makes 16. Each
  one costs a compile, about 1 M host instructions.

**Reason accounting.** A head that is still declined after the retry
reports the retry's reason, usually no-backedge, because its call is now
lowered. In the UT census, call-indirect entries fall from 7.6% to 2.8% and
no-backedge rises from 13.8% to 15.5%.

### 46.3 Census (UT2003, window 1600..1700)

| | base | retry |
|---|---|---|
| icall sites kept / guard pass / fail | 0 / 0 / 0 | 28 / 12.5 M / 40 |
| retries / compiled | — | 36 / 18 |
| megamorphic sites | 0 | 1 (shortsort, 32 fails) |
| repeat compiles | 940 | 839 |
| tier blocks in window | 56.3 M | 59.0 M |

- `+0x7c0030c6` is now the largest live program: 72 instructions,
  38.1 M blocks, 348.6 blocks per entry.
- `+0x7c003234`, the code after shortsort's call, is the third largest at
  23.1 M blocks.
- Spelunky: the retry fires 4 times and compiles none of them, as 46.1
  predicts.

### 46.4 A/B

Method:

- Box x86-64: Boat, 4 vCPU, Node 24.
- `--branch-clock`.
- Fixed work: the same blocks and API calls in every arm.
- `perf stat instructions:u,cycles:u` over the window.
- Interleaved arms with the order rotated each rep, a null arm, and
  3 reps.
- UT2003, StarCraft and Deus Ex run from boot. Spelunky and GTA III run
  from a snapshot, with the flag set by `--input=S+1:uop-icall-retry:V`.

Instructions:u, mean of 3 reps, relative to base:

| workload | retry | retry + respec 4 | retry + respec 16 | null | spread |
|---|---|---|---|---|---|
| UT2003 (tree 1) | **−2.44%** | | | +0.01% | ±0.02% |
| UT2003 (tree 2) | **−2.44%** | **−2.58%** | **−2.58%** | −0.02% | ±0.05% |
| StarCraft | −0.02% | 0.00% (1 rep, partial) | | +0.03% | ±0.03% |
| Deus Ex | −0.17% | about −0.1% (2 reps, partial) | | +0.06% | ±0.4% |
| Spelunky (snapshot) | +0.01% | | | +0.01% | ±0.02% |
| GTA III (snapshot) | +0.05% (low mode) | | | | bimodal ±4%, as in §43 |

- UT2003 cycles with respec 4: −3.5% (base 55.6 G, rs4 53.7 G, null
  +0.5%).
- The final frame's sha256 is the same in every UT arm (`e6b326925efb2b73`).
- Tree 1 was the first patch on 4a36ea164. Tree 2 is this commit's code
  on 9a59c8bcc.

### 46.5 Native code

The retry runs in the compiler, and §23's ICG op is unchanged. The engine
hot loop is therefore the same: `$uop_fast` has an identical mnemonic
stream before and after the change, on both engines and both
architectures (`native/`).

| function | SM arm64 | V8 arm64 | SM x64 | V8 x64 |
|---|---|---|---|---|
| `$uc_icall_class` | 192 → 284 B | 192 → 256 B | 160 → 248 B | 192 → 256 B |
| `$uc_compile_locked` | 3220 → 3428 B | 17504 → 18336 B | 2636 → 2812 B | 19456 → 20160 B |
| `$uc_decline` (scan moved out) | 376 → 160 B | 2592 → 384 B | 331 → 110 B | 2688 → 448 B |
| `$uc_why_icall` (new) | 320 B | 1856 B | 294 B | 1920 B |
| `$uop_icg_count` (fail path only) | 224 → 340 B | 192 → 288 B | 186 → 311 B | 192 → 320 B |
| `$uop_fast` | 22872 B, same | 18976 B, same | 24678 B, same | 23808 B, same |

### 46.6 Plumbing

- **CLI.** `--no-uop-icall-retry`, `--uop-icg-respec=N` (default 0, the old
  rule), and the app policy `uopIcallRetry: false`. `--uop-icall-retry` is
  accepted and changes nothing.
- **Mid-run.** `--input=B:uop-icall-retry:V[:R]` drops every program and
  verdict.
- **Browser.** `?no-uop-icall-retry`.
- **Snapshots.** Both globals are translation-only (xlat_policy 42/43,
  `TRANSLATION_ONLY`), so one snapshot serves every arm.
- **Counters.** `uop_cstat` 44/45 count retries and compiled retries;
  `uop_icg_respecs()` counts re-specializations. All three are on the
  runner's `uop widen` line.
- **Tests.** test-uop-compiler cases `icall-retry-*` and `icall-respec*`
  (exact against the threaded run, including a comparator that changes
  every trip and one that changes once). `icall-off` now turns the retry
  off too.

### 46.7 What is left

- **Spelunky's GM8 D3D calls.** These need no tier work. A cheaper COM
  thunk path is the only lever, and it is worth about 0.01%.
- **Spelunky thread 2.** On main, thread 2 shows a compile churn of
  664-742 K installs, cumulative since boot. It is not caused by this
  change, and is noted in `re-notes/spelunky-classic.md`.
- **Unreal SE.** It had the largest call-indirect share in §42 (2.8% of
  x86 instructions). It was not measured: on the bench box it needs system
  DLLs the box did not have.
- **Re-specialization stays opt-in.** It is worth +0.14 percentage points on
  UT2003 only. The StarCraft and Deus Ex guard runs are partial (the box
  expired). Turn it on by default only after guards on more workloads.

## 47. Arena size study, and MXCSR: what the guest code asks for (2026-12-13)

Two questions from §42 and the SSE work.
- **Arena.** §42 found that loosening the hot gate thrashes the 3 MB
  `$UOP_ARENA_BIG`. How much bigger would the arena have to be, and what
  would the space cost?
- **MXCSR.** The tier refuses `LDMXCSR`/`STMXCSR`, and SSE math ignores
  MXCSR. Which games set it, and to what?

Evidence: `scratch/runs/20261213-uop-mxcsr-arena/`.

### 47.1 Where more arena space could come from

Read `node tools/region-layout.js` and [memory-map.md](memory-map.md):
- **Growing the region costs guest memory.** `$UOP_ARENA_BIG` sits inside
  `$DIRECT_WINDOW`, and the window is full. The regions just above it
  end where `$GUEST_FIXED_POOL_B` begins. The fixed pools are guest
  memory that a program may reserve at exactly those addresses
  (Crusaders of Might and Magic). Every MB the arena grows is taken from
  that guest range. 2x needs +3 MB, 4x +9 MB and 8x +21 MB. 8x is larger
  than pool B.
- **A carve from the pool's tail shrinks the pool.** The 288 MB sparse
  pool would drop below what Black & White 2's HeapReAlloc series needs,
  as the D3D arena's 32 MB carve did (`test-heap-arena-release`).
- **A runtime mapping moves no region.** The prototype maps the arena
  from the sparse pool at runtime, the way the software D3D arena maps
  its slot: `$virtual_alloc_committed`, then `$mapped_view_register`,
  so a guest `VirtualFree` refuses it. It costs only the
  pool span it uses, and only in an instance that asks for one. That
  span is still guest-visible: UT2003's API count moved by 573 of
  7.93 M calls at 12 and 24 MB, because later guest allocations land
  elsewhere. The frame was identical.

### 47.2 The knob

- **`set_uop_arena_mb(mb)`** maps an `mb` MB arena for the main instance
  and answers its base, or 0. `mb = 0` restores the region arena and
  unmaps. Workers keep their tid slots. Each switch flushes every program.
- **`--input=B:uop-arena:MB`** calls it at batch B. That is a snapshot
  arm, like `uop-gate`.
- **The tail scales with the arena.** Past 6 MB, the map doubles its
  sets once per doubling of the arena: `$uop_map_shift` is no longer the
  constant 22. Ranges scale as size/384, and starts as size/128.
  Without this, a 12 MB arena stops at 4096 live programs: the 1024x4
  map, not the code area, is the limit.
- **The default is unchanged.** The default layout is byte-identical:
  `codeBytes` is 2940928 as before, and there are 8192 ranges.
- **Native code.** The only hot-path change is `$uop_map_set`: one
  global load plus a variable shift in place of the immediate 22.
  `$uop_map_get` and `$uop_map_slot` are instruction-identical on V8
  x86-64 and SM x86-64. In size:
  - SM x64 map_set: 36 to 45 bytes;
  - V8 x64 map_set: 64 bytes in both builds (`shr %cl`);
  - SM arm64: 68 to 84 bytes;
  - V8 arm64: 96 bytes in both builds.
- **Tests.** `test-uop-evict` gains a 12 MB scenario: 6500 programs, 0
  evictions, layout asserts, and the round trip back to the region
  arena.

### 47.3 The curve

The measurement:
- Box: Boat x86-64.
- Counter: `instructions:u` over the window, under `node --predictable`.
- Every arm loads one shared snapshot with `--snapshot-retranslate`
  and `--branch-clock`.
- The arm's inputs fire at S+1, so a mapped arm starts with a flush.
  `m3` (a mapped 3 MB arena) is therefore the control for the mapped
  arms; `b` is the region arena.
- The gate arms are §42's: `k` = `uop-gate:32768:64`, `a` =
  `uop-gate:524288`.
- "evict" counts the evictions inside the window.
- Blocks, API calls and the final frame matched across all arms, apart
  from the UT2003 API note in 47.1.

| arm | UT2003 | evict | Deus Ex | evict | Spelunky | evict |
|---|---:|---:|---:|---:|---:|---:|
| b (3 MB region) | 180.65 G | 0 | 290.15 G | 0 | 461.07 G | 0 |
| m3 / m6 / m12 / m24 | −0.25 / −0.25 / −0.16 / −0.22% | 0 | −0.17 / −0.16 / −0.20 / −0.20% | 0 | −0.00% (all) | 0 |
| k, 3 MB | +130.1% | 127 934 | −2.69% | 225 | −0.14% | 0 |
| k, 6 / 12 / 24 MB | −5.06 / −4.97 / −5.04% | 68 / 0 / 0 | −2.78 / −2.78 / −2.78% | 0 | −0.14% | 0 |
| a, 3 MB | +79.6% | 63 764 | −2.39% | 890 | −0.09% | 0 |
| a, 6 / 12 / 24 MB | −5.80 / −5.94 / −5.97% | 635 / 0 / 0 | −3.16 / −3.20 / −3.19% | 0 | −0.09% | 0 |
| b2 (null) | −0.03% | 0 | −0.02% | 0 | | |

What the table shows:
- **At the default gate, size is irrelevant.** No workload evicts
  inside its window at 3 MB, and 6 to 24 MB changes nothing beyond the
  flush that m3 also pays.
- **The loosened gates need space, and then they pay.** UT2003's
  working set does not fit in 3 MB: 130 K evictions, +130%. At 6 MB, 68
  evictions are left; at 12 MB, none. At 12 MB, `a` is −5.9% on UT2003
  and −3.2% on Deus Ex.
- **The knee is 6 to 12 MB.** That is 2x to 4x. Past 12 MB nothing
  changes.
- **Unreal SE gives no signal.** On this box its window is idle: 0.25 G
  instructions and 45 installs in every arm. It still lacks the system
  DLLs, as in §46.7.
- **Spelunky is flat in every arm.** §42 measured +75% at a512 in
  another window; this window has no evictions at any size.

Two more workloads were run with fewer arms and one rep each:
- **GTA III**: a 3000-batch window after the 214000 save.
- **StarCraft**: the 4800..5300 window.

| arm vs b | GTA III | evict | StarCraft | evict |
|---|---:|---:|---:|---:|
| b | 20.52 G | 0 | 76.92 G | 0 |
| m3 | +0.26% | 0 | +0.14% | 0 |
| k, 3 MB | +143.3% | 7578 | +0.04% | 185 |
| k, 12 MB | +3.66% | 0 | −0.75% | 0 |
| a, 3 MB | +84.6% | 1787 | +7.19% | 1026 |
| a, 12 MB | +24.4% | 0 | +1.51% | 0 |
| b2 | +0.02% | 0 | +0.00% | 0 |

**A 12 MB arena removes the thrash everywhere, but not the compile
cost.** GTA III's flat code does not repay its compiles even with no
evictions: +24% at `a`. StarCraft's `a` loses 1.5%, and its `k` wins
0.75%. Only UT2003 and Deus Ex gain. So a bigger arena is necessary
for a looser gate, but not sufficient. There is still no single
default-on gate (§42 stands). A per-app gate plus a 12 MB arena would
take UT2003 −5.9% and Deus Ex −3.2%.

### 47.4 Default-size null, base vs patch

A snapshot loads only into the build that saved it, so each build made
its own save at the same batch. Deus Ex, 3 interleaved reps:
- base (origin `087f8f162`): 290.072 / 290.093 / 290.136 G;
- patched `b`: 290.088 / 290.098 / 290.087 G.

The means differ by −0.003%, inside the ±0.02% spread. Installs (2142)
and the frame are identical. The knob is neutral at the default size,
so it lands, off by default.

### 47.5 Not measured

- Unreal SE (idle window, see above).
- Repeat runs for GTA III and StarCraft. GTA III is bimodal between
  runs (§38.4), so read its row as a direction, not a size.

### 47.6 MXCSR

**What the emulator models: nothing.**
- In the threaded path, `0F AE /2` (LDMXCSR) and `/3` (STMXCSR) decode
  to `$th_bad_opcode`, a fail-fast trap. Only `0F AE F8` (SFENCE) is
  decoded.
- The µop compiler refuses both forms.
- SSE arithmetic always rounds to nearest-even. It has no DAZ, no FTZ
  and no exception flags.

**The census** comes from the new `tools/mxcsr-census.js`. It is a
static sweep of every PE under `test/binaries`. It reports:
- the load and store sites;
- the MXCSR constants written within 40 bytes before each load;
- the CPUID SSE/SSE2 tests nearby.

The result:
- 83 files carry the encoding, and 31 have paired save/restore sites.
  Most are CRT `_controlfp` and DirectX runtime DLLs (`d3d8`, `d3d9`,
  `d3dim700`), which load the reset value 0x1F80.
- **GTA III** (`gta3.exe` 1.0 and 1.1) sets and clears FTZ, using the
  masks `or 0x8000` and `and 0xFFFF7FFF`. This is RenderWare's SSE
  path. It sits behind a flag, which a CPUID test at 0x5d7530 sets from
  EDX bit 25 or 26.
- **Black & White 2** and **The Movies** set the rounding control with
  `and 0xFFFF9FFF | rc`.
- Spelunky HD 1.1.7 runs the MSVC CRT `_controlfp`, behind
  `__sse2_available`. UT2003 has no sites.

**Conclusion.**
- The default CPU personality is a Pentium II with MMX. It reports no
  SSE, and `IsProcessorFeaturePresent` denies it.
- Every site found is behind such a test, so no game in the corpus
  reaches LDMXCSR or STMXCSR today. The trap has never fired.
- Only `cpuSSE` apps (UT2003) advertise SSE, and UT2003 has no sites.
  So there is no loop for the tier to enter. Building MXCSR modes into
  both paths now would be untested code with no workload.
- **The first real user** would be GTA III under `--sse`: FTZ around
  RenderWare's SSE transforms.
  - The probe confirms it (`g3sse/`). With `--sse`, the CPUID test
    sets the flag, and the run reaches the STMXCSR at 0x5b78c0 in
    batch 497 (EAX=1) and traps (`unreachable`).
  - Without `--sse`, the test runs once and 0x5b78c0 is hit 0 times.
  - GTA III's registry entry does not advertise SSE. If SSE is ever advertised to it:
  1. Decode both forms into a real `$mxcsr`, whose reset value is
     0x1F80.
  2. Honour FTZ and DAZ in the SSE arithmetic handlers, and RC in
     CVTSS2SI and CVTPS2PI.
  3. Extend `test-uop-sse-fuzz` over the four RC modes, with FTZ and
     DAZ on and off.

### 47.7 What is left

- **A per-app gate.** UT2003 and Deus Ex would use `a` with 12 MB;
  GTA III, StarCraft and Spelunky keep the default.
- **A default 12 MB arena with `a`.** This means 9 MB of pool span for
  the main instance. Before it is turned on, B&W2's heap-growth series
  (`test-heap-arena-release`) needs a guard, and so does the D3D arena's
  32 MB slot, which comes from the same pool.

## 48. The rest of UT2003's slow SSE, and GETCF inside the fast loop (2026-12-13)

After §44, UT2003 still ran about 5.1 M kind-34 SSE instructions per 100
batches through a handler call (108 SSER, 109 SSEM). §46's qsort compile
added a second cost: 55 GETCF, which leaves `$uop_fast` for `$uop_run`'s
`$get_cf` on every trip of the partition loop's DEC. Both are fixed here,
behind one `--uop-opt` bit, 0x40000000 (S48), which is on by default
(mask `0x666ffdb7`). Evidence: `scratch/runs/20261213T2004Z-ut-sse/`
(`census/`, `tests/`, `disasm/`, `result.json`).

### 48.1 What the slow SSE was

The census is over batches 1600..1700 of the UT2003 botmatch snapshot, at
ba47184ce. It counts kind-34 records that did not lower to a native op:

| form | executions | share | sites |
|---|---:|---:|---:|
| SHUFPS xmm, xmm, imm8 = 0 | 2,733,798 | 53.1% | 59 |
| CMPPS xmm, xmm, pred | 1,080,920 | 21.0% | |
| MOVMSKPS r32, xmm | 1,080,920 | 21.0% | |
| SHUFPS xmm, m128 | 144,736 | 2.8% | |
| MOVHLPS, MOVLHPS | 51,777 each | 1.0% each | |

The biggest row was a rule gap, not a missing op. §44 sent SHUFPS to 133
only when the imm8 was nonzero ("an imm8 form keeps the handler"). An imm8
of 0 (broadcast lane 0) therefore fell through to the generic path.

### 48.2 What runs native now

07d's new macro `ux-ps-op K I DA SA` (07d, next to `ux-ps-arith`) takes the
two operand addresses, so the memory form (119) and the register form (133)
share one body. It reads every operand before it writes, and it never
calls, so `$uop_fast` stays call-free.

- **CMPPS / CMPSS**: `ux-cmpps`, predicate `& 7`.
  - EQ, LT and LE are false on NaN; NEQ, NLT and NLE are true.
  - UNORD and ORD come from the self-compares.
  - CMPSS replaces lane 0 only.
- **MOVMSKPS**: `i32x4.bitmask` into the general register's slot. The
  compiler gives 133's `d` the GPR slot for subop 32, as it does for
  CVTTSS2SI.
- **Lane ops**: SHUFPS (any imm8, register or m128), UNPCKLPS, UNPCKHPS
  (register only, because 06c checks the m128 form's alignment), MOVLHPS,
  and MOVHLPS.
- **Arithmetic**: MAXPS and MINPS as `pmax`/`pmin(s, d)`, which matches
  x86's "second operand on NaN or equal" rule. MINSS and MAXSS use lane 0
  of the same. Also SQRT, RSQRT (1/sqrt) and RCP (1/x), each as PS and as
  SS.
- **Logic**: XORPS, ANDPS, ANDNPS and ORPS from m128, as well as between
  registers.

The selection is `$uc_ssen_ps` in 07e. It is off under
`--no-uop-sse-packed` and when the S48 bit is clear.

After the change, all 3117 of UT2003's kind-34 sites are native (2980
before). SSER drops from 5.0 M executions to 0, and SSEM from 145 K to 0.

### 48.3 GETCF in the fast loop

`ux-cf` is `$get_cf`'s body spelled out: the same `flag_op` cases, in the
same order, all of them global loads. Op 55 now stores it and moves on.
Without the S48 bit, the arm still `br $svc`s.

- In UT2003, 6.74 M GETCFs per 100 batches. 57% of them are in qsort's
  copy loop (`msvcr70+0x7c00306a`'s program): ADDI, GETCF, RECF DEC.
- Before this change, each one was a full exit from `$uop_fast` and a
  re-entry.

PPUSH and PPOP (ops 79 and 80) were the other big service ops in the
census. They are already stepped over inside `$uop_fast`'s `$svc` block,
by `--uop-opt` 0x004, while neither observer is armed. Giving them their
own arms would save only a few compares.

### 48.4 Exactness

- **test-uop-sse-fuzz** now records which forms went native. A
  MUST_NATIVE list fails the test if any form falls back. 108 of 182
  kind-34 forms are native, up from 96.
  - Seeds 1-3 at 500 cases each pass.
  - 12 injected bugs, applied one at a time, are all caught
    (`tests/sabotage.tsv`): NLT as GE, UNORD as ORD, an unmasked
    predicate, MOVMSKPS reading the destination, MAXPS operands swapped,
    CMPSS writing all lanes, MOVHLPS wrong half, UNPCKLPS swapped, MINSS
    swapped, SQRTSS upper lanes taken from the source, RCPPS computed as
    RSQRTPS, and SHUFPS m128 lane 3 taken from the destination.
- **GETCF**: 4 injected bugs, all caught by test-uop-compiler
  (`tests/sabotage-cf.tsv`): INC/DEC CF read from `flag_b`, ADD carry as
  `<=`, SUB borrow with operands swapped, and raw packed CF unmasked.
  test-uop-context-flags alone missed all four.
- **Bit gating**: test-uop-opt-identity checks that an unset mask equals
  the default mask set explicitly. This caught that `set_uop_opt` clears
  bit 31, so S48 is bit 30, the last free bit.

### 48.5 Measured

**Setup.**
- **Build**: one build, ba47184ce plus this change. Each game was
  snapshotted on it, and `--snapshot-retranslate --branch-clock` was used
  on every arm.
- **Arms**: b = `--uop-opt=0x266ffdb7` (S48 off), n = the default, and
  z = the default again (the null arm).
- **Runs**: 3 interleaved reps under `node --predictable`, on Boat boxes,
  measuring perf `instructions:u` over the window only.
- **Frames**: every arm's PNG is identical within each game.

| game (window) | b | n | n vs b | paired per rep | null z vs n |
|---|---:|---:|---:|---:|---:|
| UT2003 botmatch (1500..1800) | 180.777 G | 173.720 G | **−3.90%** | −4.07..−3.81% | −0.04% |
| StarCraft (4800..5300) | 76.923 G | 75.933 G | **−1.29%** | −1.29..−1.29% | +0.01% |
| Deus Ex (1600..1990) | 278.736 G | 278.741 G | +0.00% | −0.03..+0.04% | −0.01% |
| Unreal SE castle flyby (2460..3300) | 1186.598 G | 1186.533 G | −0.01% | −0.01..−0.00% | 0.00% |
| Spelunky Classic HD (213550..221550) | 112.671 G | 112.665 G | −0.01% | −0.05..+0.06% | −0.04% |
| GTA III (215000..225000) | 69.455 G | 69.420 G | −0.05% | −0.06..−0.04% | +0.24% |

- **Two games gain.** UT2003 gains the most. StarCraft also gains, and
  its −1.29% is the same in every rep.
- **The other four are flat.** Each sits inside its own null arm.
- **GTA III is noisier.** It is the known bimodal one: its null arm moves
  0.24% even under `--predictable`.
- **The Unreal SE route matters.** The `un` route with the Nyleve args
  sits on the FirstRun dialog for the whole window (1480 blocks).
  `un2` dismisses the dialog with Enter at batch 1000, saves at 2400, and
  measures the flyby.

S48 is on by default.

### 48.6 Native code

`tools/wasm-native.js --func='$uop_fast'`, V8 TurboFan and SpiderMonkey
Ion, on x86-64 (box, jsvu, final rebased build against its base
70cb97221) and arm64 (laptop). The files are in `disasm/`.

- **Dispatch**: the loop head is the same instructions before and after
  on all four. That is the op load, the `cmp $0x98`, and the indirect
  `jmp` through the table. SM keeps `$pc` in the same frame slot as
  before (`-0x4(%rbp)`, pre-existing).
- **Calls**: none added. test-uop-fast-callfree still finds no wasm call
  in `$uop_fast` (9020 wasm instructions).
- **Spills**: SM arm64 has no stack accesses outside the prologue and
  epilogue, before and after.
- **Size**:

| | x64 before | x64 after | arm64 before | arm64 after |
|---|---:|---:|---:|---:|
| SM Ion | 25,438 B | 28,126 B | 23,584 B | 25,848 B |
| V8 TurboFan | 24,576 B | 27,328 B | 19,616 B | 21,696 B |

### 48.7 What is left in UT2003's service exits

- **Window misses** of the native SSE memory ops: 4.74 M per 100 batches,
  which go through `$uop_sse_svc`.
- **ICHK and EXITI**: 2.44 M each.
- **BCC**: 1.56 M, which needs `$eval_cc`'s OF/SF paths.

The window misses are the next lever. They are the same re-guard question
as the integer LDX/STX misses (§47's arena and §42's TLB), so they belong
with that work.

## 49. x87 compact side state: one "needs 80" bit per slot; Mode B `--x87-double` (2026-12-13)

§45 kept the old per-slot side state and added a global flag on top of it;
the flag was exact but cost +1.3-1.4% on UT2003 and Deus Ex, because it was
live most of the time and every state touch still paid for the old layout.
This section removes the old layout instead. Evidence:
`scratch/runs/20261213T2040Z-x87-compact/`.

### 49.1 The layout

Before, a physical slot p carried an f64, an optional exact-integer shadow
(`$fpu_base+64+8p`, bit p of `$fpu_raw_tag`), an optional 80-bit image
(mantissa in the MMX file, SE word) and two mask bits (valid p, stale 8+p,
at `$fpu_image_base+16`). Every f64 write cleared the shadow bit and did a
read-modify-write of the mask word; every move had to prove, per slot, that
the image could be derived (`$fpu_mv_exact`, `ux-mv-bad`: ~20 loads/compares).

Now a slot is its f64, its tag, and **one bit of `$fpu_ext`**:

- **clear**: the 80-bit value is the *derivation* of the f64
  (`$phys80_materialize`: the f64's exact extended encoding, a NaN keeps its
  payload). The image bytes in memory are scratch.
- **set**: the image (MMX-file mantissa + SE word) is the value, and the f64
  is its `$phys80_decode` (an MMX read keeps a NaN payload in the f64, see
  below).

`$phys80_write(p, mant, se)` stores the f64 = decode, the bytes, and sets the
bit only when the image is not the derivation of its own decode
(`$phys80_derived`: a zero, or a normal with J set, an f64 exponent and the
low 11 mantissa bits clear). So FLD m80 of an f64-exact value, FRSTOR of
ordinary values and FILD m64 up to 53 significant bits (`$phys80_write_i64`)
stay on the f64 side; the shadow is gone (its only reader was materialize,
and it always coexisted with an image that had the same value).

f64 writers (`$fpu_set`, `$fpu_push`, `$fpu_set_phys`, 06 `fx-wr`, 07d
`ux-wr`) clear the bit: one `global.set` instead of the shadow clear plus the
mask RMW. FNINIT, FLDENV and pops do not touch it (a bit on an empty slot is
harmless: it still describes the slot's bytes, and the next value write
clears or sets it).

**Moves.** A move from slot S is cheap when its bit is clear and its f64 is
not a NaN other than the default QNaN (`$phys80_decode` canonicalizes NaNs to
±0x7FF8.., and the general path writes the destination through decode, so a
payload must take it). One compare does the NaN half:
`((f64bits << 1) ^ 0xFFF0..) - 1 <u 0x001F..F` is true for every NaN except
the default QNaN, and for infinities (conservative). The cheap move copies the
f64 bits, sets the tag, clears the destination bit (FLD ST(i), FST/FSTP
ST(i)); FXCH swaps the f64s and leaves both bits clear. Anything else goes to
`$phys80_copy` / `$phys80_exchange` / `$phys80_push_copy`, which materialize
the source and `$phys80_write` the destination. Same macros in 06
(`fx-mv-bad`) and 07d (`ux-mv-bad`).

**MMX.** An MMX register is a slot with the bit set. `$mmx_flush` publishes
with the bit set; an MMX read of an x87-written register (`$mmx_get`, 07d's
`$uop_mx_ready`) calls `$phys80_own`: materialize, set the bit, keep the f64
(so a payload NaN's f64 is untouched, as the old valid image left it; a move
from it then canonicalizes exactly as before). The tier's MX ops test
`($mmx_pend | $fpu_ext)` instead of loading the mask word.

**Host returns.** `$phys80_sync` (run() epilogue) flushes MMX and writes
every clear slot's derivation into the image bytes, so between run() calls
memory holds the architectural bytes for tests, snapshots, the win16 bridge
and the host (the old sync did the same for stale slots). The `get_mmx`
export reads without `$phys80_own`'s state change.

### 49.2 Mode A is exact

`test/test-x87-compact-fuzz.js` runs random x87/MMX sequences on the new build
and on a build of the old layout (`X87_COMPACT_REF=`) and compares every
guest-visible byte: output area, FNSAVE areas, the f64 file, the image bytes
in memory after run() (SE words and mantissas, read before any export
materializes), MMX values, TOP/tags/SW/EAX, and every register as m80 via
FNSAVE at the end. Arms: one block run, one run() per instruction, and
installed µop loops (threaded pre, tier body x3, threaded tail) with native
x87 µops on and off. Generators cover FLD m80 with full mantissas,
denormals, NaN payloads, beyond-f64 exponents, FILD m64 beyond 2^53, FLDPI /
FLDL2T, FLDCW over PC 24/53/64 and all four RC, FNSAVE/FRSTOR/FNSTENV/FLDENV
(random tag words), FSTP m80, FBSTP, FIST(P) m16/m32/m64, FXAM, FCOMI,
FCMOV, FCHS/FABS, FSQRT/FRNDINT, MMX writes, MOVQ m64,mm reads of
x87-written registers and PADDQ. FXSAVE/FXRSTOR are not implemented (the
decoder stays loud), so they are not in it.

400 cases, 0 failures; 339 of them reach a slot with the bit set, 86 tier
loops, all entered. Sabotage, 200 cases each against the same reference:

| sabotage | caught |
|---|---|
| 06 move test without the NaN half (`fx-mv-bad`) | 6 |
| tier move test without the bit (`ux-mv-bad`) | 16 |
| `$phys80_derived` accepts low mantissa bits | 114 |
| tier FILD m64 never publishes its image | 1 |
| `$phys80_sync` skips the materialize | 221 |
| `$mmx_get` skips `$phys80_own` | 23 |

The x87 tests that read the old mask word or the shadow directly now check
`get_fpu_ext()` or an unchanged (zero) word: extract-{image,special,
subnormal,zero}, fcmov-images (the taken move copies the f64 only),
fxam-subnormal (bit set for every 80-bit denormal, clear for zero),
crt-fpreset (FNINIT leaves the bits, which are not architectural),
gl64-fault-sequencing (materializing is already the sync boundary). The
sqrt-* image tests need a Linux /home and pass on the bench box.
fprem1-rounding and sqrt-isqrt fail the same way on the base build.

### 49.3 Mode B: `--x87-double`

`--x87-double` (CLI) or `x87Double: true` (lib/apps.js) calls
`set_x87_double(1)` before the first block, in the main instance and every
thread instance. Under it:

- `$phys80_write` never sets the bit: FLD m80, FRSTOR, FLDENV images and
  the exact FSQRT roots round to f64 (decode).
- The moves skip the test: 06 `fx-mv-bad` is ANDed with `!$x87_double`;
  the tier compiles FXCH / FLD ST(i) / FST(P) ST(i) with code bit 17
  (`$uc_x87_insn`), so `ux-mv-bad` is not emitted and FXCH clears both bits.
- Integers stay exact: FILD m64 sets the bit when the value needs more than
  53 bits (`$phys80_write_i64`, tier op 93), and MMX registers own their
  slots as in Mode A. The first Mode B build rounded FILD m64 too, and the
  GameMaker 8 runner (Spelunky) called through NULL at batch 40: Delphi's
  System.Move copies 8-byte fields through FILD/FISTP m64, and a rounded
  pointer pair is a wild pointer.

Not exact by design: FSTP m80 of an FLD m80 value with more than 53
significant bits returns the rounded value, and an 80-bit-only value (beyond
f64 range, a denormal) is an f64 infinity or zero. It is in the snapshot
fingerprint (docs/snapshot.md), so a save from one mode refuses to load in
the other.

Verified under it (Boat A/B of 49.4, same blocks, API calls and end frame
sha as Mode A): UT2003, Unreal SE (flyby), Deus Ex, StarCraft and Half-Life Uplink (menu); Spelunky (GameMaker 8) and GTA III ran the same work (their headless D3D frames have no pixels).

### 49.4 Cost

**Method.** Two Boat boxes (4 vCPU x86-64, node v24), base ba47184ce.
Trees: `m` = base, `a` = base + this change, `b` = `a` with the FILD m64
fix of 49.3 and `--x87-double` (Mode A code is identical in both). Each
tree boots the same route and saves its own snapshot (a module hash or the
`--x87-double` fingerprint refuses another tree's save), then each arm
replays the same batch window under `node --predictable`, loaded with
`--snapshot-retranslate`, `perf stat -e instructions:u` over the window
only (perf-window-preload). Three reps, arm order rotated per rep; arm
`n` is `m` again (null). Half-Life runs its window from boot. Medians, %
vs `m`:

| workload, window | m (G insns) | null n | A | B | work, frames |
|---|---|---|---|---|---|
| UT2003 botmatch, 1500..1800 | 180.353 | -0.05% | **-2.97%** | -3.32% | 240M blocks, frame identical |
| Unreal SE flyby (u2), 2460..3300 | 953.403 | +0.00% | **-2.70%** | -2.81% | 665M blocks, frame identical |
| Spelunky (GM8), 28500..29400 | 504.900 | +0.36% | **-3.99%** | -3.99% | 358M blocks, same work |
| Deus Ex, 1600..1990 | 278.708 | -0.00% | **-1.86%** | -2.00% | 312M blocks, frame identical |
| GTA III, S+1000..S+11000 | 69.455 | +0.00% | **-1.78%** | -1.89% | 40M blocks, same work |
| StarCraft guard, 4800..5300 | 76.909 | +0.00% | -0.03% | -0.03% | 141M blocks, frame identical |
| Half-Life Uplink boot, 1500..4000 | 222.743 | +0.02% | +0.01% | +0.02% | menu, frame identical |

Every arm of every workload ran the same blocks and API calls, and its end
frame has the same sha256, Mode B included. Cycles on these VMs are not
usable for a ~2% effect: the same arm varies 20-35% between reps when
another process shares the box (UT2003 a 64.9-93.0 G cycles); the quiet
rep (UT2003 rep 2) has A at -4% cycles. A `perf record -e cycles:u` of m
against a on UT2003 has the same top functions in the same proportions.

**Per form.** `xop-cost.js` (16 copies of a shape in one tier loop, host
instructions:u per copy, TurboFan, mean of two reps; a shape's own cost is
its line minus `xbase`, one FADD m32):

| shape | m | A | B |
|---|---|---|---|
| `xbase` (FADD m32) | 131.7 | 118.6 | 119.0 |
| + FXCH ST1 | +145.6 | +71.0 | +44.6 |
| + FLD ST1, FSTP ST2 | +228.7 | +142.0 | +104.1 |
| + FST ST2 | +108.5 | +62.5 | +42.2 |
| + FLD m32, FSTP m32 | +155.6 | +139.7 | +139.7 |
| + FADD ST,ST1 | +109.6 | +96.1 | +94.0 |
| + FNSTSW AX | +20.6 | +19.1 | +19.5 |
| integer `ibase` (ADD r,m32) | 58.6 | 58.0 | 58.5 |

**Native code.** jsvu V8 and SpiderMonkey, whole-function captures of
`$uop_fast` and `$th_fpu_reg` (bytes / calls / instructions):

| | x86-64 m | x86-64 A | arm64 m | arm64 A |
|---|---|---|---|---|
| V8 `$uop_fast` | 24576 / 6 / 6294 | 22720 / 7 / 5913 | 19616 / 6 / 4906 | 17952 / 6 / 4486 |
| SM `$uop_fast` | 25438 / 0 / 6412 | 23918 / 0 / 6196 | 23584 / 0 / 5900 | 22368 / 0 / 5596 |
| V8 `$th_fpu_reg` | 16448 / 102 / 3744 | 21312 / 279 / 4856 | 16160 / 103 / 4040 | 21088 / 281 / 5276 |
| SM `$th_fpu_reg` | 5038 / 22 / 1228 | 4998 / 18 / 1333 | 5780 / 15 / 1449 | 5548 / 11 / 1391 |

`$uop_fast` shrinks 6-8% on both engines and both architectures. The
tier's FST/FSTP ST(i) arm (x86-64 V8, `native-x64/x64/a-v8-uop_fast-fst-sti-arm.txt`)
is one bit-17 test, one shift of `$fpu_ext`, one f64 load, the
xor/sub/compare NaN test, the f64 store and the ext/tag updates: about 45
instructions where §44.2 counted 108-228 for the per-slot proof. V8's
`$th_fpu_reg` grows because `$fpu_exec_reg` (the threaded arithmetic
forms) is now small enough to inline into it: the wasm has fewer calls
(the five `$fpu_mv_exact` calls are gone), and the 279 native calls are
`$fpu_exec_reg`'s own helper calls, now inside its caller. The game windows
show no cost from it.

### 49.5 Verdict

Mode A is landed as the default: exact (49.2) and fewer host instructions
on every measured workload, flat on the StarCraft guard. Mode B is landed
opt-in (`--x87-double`, `x87Double: true`, which the browser host also
honors) and not enabled for any app: it buys a further 0.0-0.4% over Mode
A on these workloads, which does not pay for giving up exactness. Games
whose frames were identical under it: UT2003, Unreal SE (flyby), Deus Ex, StarCraft and Half-Life Uplink (menu); Spelunky (GameMaker 8) and GTA III ran the same work (their headless D3D frames have no pixels).

## 50. Worker-arena churn: Spelunky's audio thread, and the eviction strike rule (2026-12-13)

On main, Spelunky Classic's thread 2 ended a run with 664-742 K µop
installs (re-notes, §46 "open"). Evidence:
`scratch/runs/20261213T2010Z-spel-churn/`.

### 50.1 What churns

- Thread 2 is the supersound.dll Ogg Vorbis decoder thread. Every guest
  thread has its own instance and arena; a worker gets a 256 KB slot of
  `$UOP_THREAD_ARENAS`, 120 KB of which is code area.
- Its working set is about 296 KB of programs (`code=` with a 512 KB slot:
  295744 bytes in use). The CLOCK ring (07d ring eviction, `--uop-evict=1`, on by default)
  cannot hold it, so every lap evicts what the next lap needs.
- Census from boot to batch 28700: 578530 thread-2 installs, 96.4% of them
  heads compiled before, every one with cause "evicted". Heads 0x86be60 and
  0x87256c are just the two the window happened to show.
- A snapshot hides this. After a load with `--snapshot-retranslate` the
  workers are refrozen, so a window A/B shows identical worker counters.
  Worker churn has to be measured from boot.
- Other workers evict too. StarCraft's Storm worker evicts 342 programs over
  its whole boot, which is ordinary turnover. GTA III's thread 2 installs
  5114 programs by batch 214000, a milder churn of the same kind.

### 50.2 The rule

`--uop-evict-strikes=N[:BLOCKS[:REGIME]]`, default `2:4096:2048`, 0 = off
(07d `$uop_strike`, policy slots 44-46; per instance and inherited by every
worker).
- **A strike.** When the cursor evicts a program that ran fewer than BLOCKS
  blocks (header +20), the program did not pay for its compile. Its head's
  map way keeps the strike count as a small pc value, 2 + strikes.
  `$uop_map_get` and `$uop_way_live` read any pc below 16 as "no program",
  and `$uop_install` carries the count into the next program's header +60.
- **Dead.** At N strikes the way gets the dead marker (pc 1), the same one a
  retired program leaves, so `$uop_try` stops compiling the head until a
  flush-all. The arena keeps what it holds instead of recompiling the whole
  working set on every lap.
- **Regime gate.** An arena strikes only after its cursor has evicted
  REGIME programs since its last flush-all. Without it, StarCraft's
  boot struck 17 Storm heads that then ran threaded for good: +0.9%
  instructions:u from boot. With it, StarCraft never crosses the bar (its
  counters equal the off arm), GTA III's thread 2 crosses it and gains
  0.6%, and Spelunky's thread 2 crosses it within its first seconds.
- **Why evictions, not invalidations.** Invalidation deaths (code writes,
  failed guards) already end on the kill and retire markers. The waste here
  is capacity: an arena that cannot hold its working set. Only evictions
  show it, and the regime gate is what tells capacity churn from ordinary
  turnover.
- **Map pressure.** `$uop_map_free_way` reuses ways in this order: its own,
  an empty or stale-program way, a strike way, a marker way. A strike count
  can be lost to set pressure. That only costs a compile.
- **Self-modifying code.** A guest code write that flushes everything
  (`$uop_flush_all`) clears the markers, the counts and the regime counter,
  so Diablo's self-patching heads compile again as before.

### 50.3 Measured

Boat box, `perf stat -e instructions:u` over the whole `node --predictable`
process, 3 reps interleaved on / off (`--uop-evict-strikes=0`) / on2 (a
second on arm, the null). Tree: origin/main dc8f72204 plus this change.
Every arm of a game gave the same PNG.

| workload (route) | on (median) | off | on2 (null) | on vs off | thread counters |
|---|---|---|---|---|---|
| Spelunky Classic, boot to 28700 | 3021.69 G | 6859.80 G | 3021.66 G | **-55.95%** | T2 installs 2333 vs 589390, struck 36 |
| GTA III, boot to 214000 | 1023.47 G | 1029.57 G | 1024.69 G | -0.59% (null 0.12%) | T2 installs 2479 vs 5114, struck 67 |
| StarCraft, boot to 4550 | 1715.22 G | 1715.37 G | 1714.36 G | -0.01% (null) | identical: T2 385 installs, struck 0 |
| Diablo, boot route to 4100 | 7652.73 G | 7652.88 G | 7652.19 G | 0.00% (null) | identical: 633 installs, 0 evicted |
| Spelunky HD, snapshot window | 64.734 G | 64.720 G | 64.666 G | +0.02% (null 0.10%) | identical window counters |
| UT2003, snapshot window * | 180.17 G | 180.06 G | 179.88 G | +0.06% (null 0.16%) | identical window counters |
| Deus Ex, snapshot window * | 290.36 G | 290.34 G | 290.10 G | +0.01% (null 0.09%) | identical window counters |

\* Run on the regime-less first version (every eviction counted). That
version strikes a superset of what the gated rule strikes, and the window
counters were already identical across arms, so the gated rule cannot
differ there. Snapshot windows refreeze the workers (50.1), which is why
the boot routes carry the evidence.


- **Spelunky Classic, thread 2.** Installs fall from 589390 to 2333 and 36 heads end struck. Rep 0 of each arm saw a different thread interleaving (on: 2289 installs, 3134.7 G; off: 578530, 6701.2 G), so the medians are taken over the three reps. The first, regime-less version measured -53.0% on an older main.
- **A bigger worker arena does it too.** A 512 KB worker slot (1 MB is the
  same) holds the 296 KB working set: 78 installs, 2.576 T, -61.6% against
  base. That costs 3.75 MB more `$UOP_THREAD_ARENAS` for 15 slots, or a
  runtime-mapped arena per worker as §47's `set_uop_arena_mb` does for main
  (which refuses workers). The strike rule needs no memory, so it lands
  first; growing the one churning worker's arena is the follow-up.
- **wasm2c replay.** Spelunky 28600..28650, `wasm-replay gen-c`, clang -O2,
  each build replaying its own recording (hash ok): 44.71 G → 24.20 G
  instructions (-45.9%), pureMs about 2058 → 943. The compiler functions
  (`$uc_attempt1` 19.95%, `$d_first` 5.18%, `$uc_decode1` 4.54%, `$dfold_at`
  4.23%, `$uc_modrm` 1.53%, `$uc_hm_put` 1.44%; about 37% together) each
  fall below 0.31%. This recording predates the regime gate, which changes
  nothing here: thread 2 crossed the bar at boot.

### 50.4 Native code

jsvu V8 16.1.152 and SpiderMonkey on x86-64 (Boat box) and arm64 (laptop),
base dc8f72204 against this change:
- The hot path is unchanged. `$uop_map_get`, `$uop_way_live` and
  `$uop_try` are instruction-identical on V8 and SM x86-64. The only
  difference is the compare immediate for "no program" (0x10). Sizes:
  map_get 320 / 135 bytes (V8 / SM), way_live 192 / 84, on both builds.
- The eviction path grows. `$uop_reclaim` 1792 → 1920 / 424 → 442;
  `$uop_map_free_way` 512 → 576 / 218 → 275; the new `$uop_strike` is
  192 / 154 on x86-64 and 192 / 184 on arm64. All of them run once per
  eviction.
- `$uop_install` 1216 → 2944 on V8 x86-64: V8 now inlines its callees
  (no calls left, 4 before). SM 310 → 390. It runs once per compile.

## 51. Native SSE/x87 window misses through the inline TLB, ICHK inline, and a per-app gate + arena (2026-12-13)

§48.7 left three service exits on UT2003. This section takes the first two
inside `$uop_fast`, then revisits the two levers that lost alone (§42's looser
hot gate, §47's bigger arena) as one per-app setting. Evidence:
`scratch/runs/20261213T2245Z-uop-combo/`.

### 51.1 What changed in `$uop_fast`

- **Native SSE memory misses** (ops 119, 134-140). A window miss used to
  `br $svc`; `$uop_run` then re-guarded through `$uop_sse_svc` and ran the
  slow handler through `$uop_sse_mem`, never looking at the §42 TLB. Now
  the miss goes to `$miss` like an integer LDX/STX: a TLB hit installs the
  proved 64 KB block and re-runs the op without leaving the loop, a TLB
  miss leaves as kind 2 and `$uop_run` re-guards with the access size the
  arm proves (`$uop_xmiss_bytes`: m32 4, m64 8, m128 16, op 119 its own
  size) and re-runs the op. A failed re-guard deopts through the same stub
  (offset 28) the service used.
- **Native x87 memory misses** (ops 91-99): the same, with m32/m64 sizes
  (op 93 by its width bit). Their misses no longer reach `$uop_x87`, so
  test-uop-compiler's x87n-pc24/pc53 pins went from 4 x87 services to 0.
- **The TLB straddle bound** is now block+0xFFF0 (was 0xFFF8): an m128 is
  the widest access that reaches `$miss`.
- **ICHK (op 149)** has a call-free fast arm: it inlines
  `$uop_icall_refused`'s answer (target 0, at or above 0xFFFE0000, a REP
  store step, or inside the thunk zone: below `$thunk_guest_end`, or within
  `$THUNK_BASE_SIZE` of the base) and falls to `$svc` for every refusal.
  EXITI needs `$uop_call_chain` and stays a service op.
- **The switch** is `$uop_s51` (default 7; bit 1 SSE misses, 2 ICHK, 4 x87
  misses), `--input=B:uop-s51:N` for a snapshot A/B. `$uop_fast` is still
  call-free (test-uop-fast-callfree, 8647 wasm instructions).
- **Sabotage.** Skipping the op after a passed re-guard fails
  test-uop-sse-fuzz (36) and test-uop-compiler (176); making
  `$uop_xmiss_bytes` answer 1 hangs test-uop-sse-fuzz in a re-miss loop.

UT2003 census (300 batches, 1500..1800, identical blocks and exits): SSE
miss services 2.05 M → 0, re-guards 12.94 M → 8.88 M (−31%), TLB hits
11.46 M → 15.52 M. Of the integer misses that still re-guard, the census
build classes 8.37 M of 19.98 M arrivals as "another block holds this
direct-mapped slot under a live epoch": the 16-entry TLB's conflicts are the
next lever, but the windows area has no free room for a bigger table.

### 51.2 Measurements

Box, 3 interleaved reps under `node --predictable`, perf `instructions:u`
over the window only, one snapshot per game on this build with
`--snapshot-retranslate --branch-clock`. Arms: o = `uop-s51:0`, n = the
default, z = the default again (null), g = `uop-gate:524288` +
`uop-arena:12`, k = `uop-gate:32768:64` + `uop-arena:12`, a12 =
`uop-arena:12` alone. Frames are identical in every game; per-arm spread
is at most 0.25%.

| game (window) | n vs o | null z vs n | g vs a12 | k vs a12 |
|---|---:|---:|---:|---:|
| UT2003 botmatch (1500..1800) | **−2.31%** | −0.00% | **−7.13%** | −6.03% |
| Deus Ex (1600..1990) | **−0.20%** | +0.00% | **−3.40%** | −2.93% |
| Unreal SE flyby (2460..3300) | −0.08% | −0.00% | −1.17% | −1.17% |
| StarCraft (4800..5300) | −0.10% | +0.00% | +1.35% | −0.96% |
| Spelunky Classic HD (213550..221550) | −0.19% | +0.00% | +2.15% | −0.79% |
| Spelunky Classic (28500..29400) | +0.01% | +0.00% | −0.15% | −0.14% |
| GTA III (215000..225000) | −0.09% | +0.00% | +12.52% | +2.62% |

- **The §51 levers win everywhere** they apply and never lose (Spelunky
  Classic's +0.01% is inside its 0.07% per-arm spread). They are on by
  default.
- **The arena alone is noise** (a12 vs n within ±0.2%). UT2003's a12 arm
  runs 573 more API calls in the window than n (the mapped 12 MB is
  visible to the guest's memory queries); g and k match a12 exactly, so
  the gate columns compare the same work.
- **The looser gate wins only on the big Unreal-engine games** and loses
  on GTA III, StarCraft and Spelunky Classic HD, as in §42 and §47. It
  cannot be a default.
- **Audit (§55.7).** These rows ran while `$uop_rg_block_ok` still read
  the unflipped bitmap group, and the TLB kept its verdict. The old tree
  and the fixed tree run the same branch-clock work in all 9 audited
  games. No game had code above 0x40000000, so no barrier was missed.
  The rows and their exactness stand.

### 51.3 The per-app gate

`lib/apps.js` `uopGate: { age, arenaMb }` sets `set_uop_hot_age` on the
main instance, its guest Worker and every spawned thread (the inherited
setter table), and maps the main thread's arena with `set_uop_arena_mb`
once, right after `load_pe`, before guest code runs: test/run.js, host.js
(local and Worker main) and lib/browser-shell.js. `--uop-hot-age` on the
CLI still wins; `--no-app-uop-gate` keeps the defaults (it is in the
snapshot fingerprint, so a snapshot loads only under the same choice). A
pool with no 12 MB span keeps the region arena and logs it.

From boot through each window, one run per arm on the same build (p = the
app's gate, q = `--no-app-uop-gate`):

| game | p vs q | frames |
|---|---:|---|
| UT2003 | **−5.16%** | identical |
| Deus Ex | **−2.71%** | identical |
| Unreal SE flyby | +4.73% | identical |

Unreal SE gains 1.2% from a snapshot but loses from boot: the looser gate
keeps compiling new heads through the flyby (1898 vs 1198 compiles in the
window). So only `ut2003_demo` and `deus_ex_demo` carry `uopGate`. UT2003
runs software D3D9 headless; its D3D arena still maps beside the 12 MB
µop arena (same frames, no "no contiguous span" line). B&W2 and every
other app are untouched.

### 51.4 GTA III after the strike rule

The same arms on 27614f513 (main with §50's strike rule) plus this change,
GTA III snapshotted on that build: g +12.55%, k +2.63% against n, null
+0.02%, frames identical. The looser gate still compiles 5644 programs in
the window against 3744 (k 4933); evictions (835) are the same in every
arm and nothing is struck, so the strike rule does not touch this cost. GTA III's loss is compile volume on main, not churn:
the gate stays per-app.

### 51.5 Native code

`tools/wasm-native.js`, base e0a54bc81 against this change:

| | x64 before | x64 after | arm64 before | arm64 after |
|---|---:|---:|---:|---:|
| `$uop_fast` SM Ion | 26,526 B | 27,054 B | 24,600 B | 25,096 B |
| `$uop_fast` V8 TurboFan | 25,344 B | 25,856 B | 20,032 B | 20,480 B |
| `$uop_run` SM Ion | 2,235 B | 2,320 B | 2,572 B | 2,680 B |
| `$uop_run` V8 TurboFan | 16,384 B | 16,448 B | 15,552 B | 15,616 B |

- **No calls added** to `$uop_fast` on any engine (x86-64 V8 and SM on a
  Boat box via jsvu, arm64 on the laptop). V8's 6 `bl` on arm64 are its
  out-of-line trap stubs, before and after. The two extra `call` lines in
  V8 x86-64 (and the one in base SM) are jump-table data decoded as code:
  the same bytes `e8 24 5a 09 ea` between `or`/`add` table entries.
- **Dispatch**: the loop head (op load, `cmp $0x98`, indirect jump) has
  the same shape on all four; SM x86-64 now holds the op in `%eax` rather
  than `%edx`.
- **Spills**: SM arm64 has 2 stack accesses in `$uop_fast` before and
  after; V8 arm64 60 before and after. On x86-64, frame accesses go
  466 → 452 (SM) and 189 → 195 (V8).

### 51.6 Captain Claw current-source gate rejection (2026-12-15)

[Claw6512](perf/claw-gate-6512-20261215.md) re-earns the short Single
Player500/S1500 route on main `09b71d873`, with the source-verified
integration module `9d99865c`. Default, gate
`{age:524288,arenaMb:12}` and independent default null each perform
384 run calls, 10,329 guest ms and 73 presentations over 1500:1548;
all four PNGs match. Default/null match all raw memory bytes and globals.

**Claw keeps its defaults.** Gate differs in 855,085 END bytes and 112
instance/global values; 460,170 unequal bytes remain inside the original
GHASH spans. The actual private physical arena avoids the old guest VA
reservation, but neither this fact nor matching architectural/FP endpoints
and HOST backing state establishes maintained semantic equivalence.
Eight residual globals remain outside the maintained translation-state
classification. A fresh post-END breakpoint control returns first caller
4,931,473 for default/null versus 4,931,413 for gate; the original GHASH
also accepts a deliberately changed caller export. This is an unresolved
caller/liveness contract, not a claim that guest gameplay is incorrect.
The actual wait-return recovery consumer also changes destination under a
caller-only negative on unchanged guest code/stack, while GHASH accepts;
the natural END wait-return projection remains equal in all three arms.
The known private-memory hash gap alone was not treated as a guest failure.
Every raw inequality and source classification is retained, including two
explicit `xlat_policy_get` return differences. No masks, counter resets,
allocator changes or strict-guard rewrites were added. There is no accepted
quiet PMU result, app gate or performance/FPS claim, and no bench box was
created. [Recovery](perf/recipes/captain_claw_demo/current-main-6512/README.md)
pins the current default input; historical 6396 evidence is not relabeled.

### 51.7 Diablo current-source gate is unqualified (2026-12-17)

[Diablo6976](re-notes/diablo-uopgate-6976-20261217.md) proves canonical module/layout
identity, original6952 full512/all7003x3 strict FULL/GHASH replay, and current
production-importer A/C/R plus actual-cell verification before one policy A/B.
Fresh default, exact null and gate `{age:524288,arenaMb:12}` all retranslate the
original branch-clock snapshot and perform 180 batches/1,432 run calls, blocks
[25095099,5040,3453213], 161 main presents and 3,016 API calls. PNG, GPS and all
21 actual HOST parts/blobs match across arms. Every Worker and process scope
closes with awaited joins and BOTH_EOF.

Default/null match all raw state. Gate differs at END in 1,084,446 bytes and 150
instance/global values; eleven main globals remain outside the maintained
translation classification, including previous callers, effective-address state,
raw lazy-flag operands and compiler/loop temporaries. REGFILE/x87/XMM images match,
but `$flag_a/$flag_b` are 1/1 versus 0/0. Three explicit age-policy returns also
differ. GHASH includes 655,813 unequal bytes, including the actual private arena;
that known coverage issue alone does not establish a game failure. No residual
mask, new classification or ownership/caller/liveness exemption was added. Old
Claw sensitivity negatives stay closed.

**No Diablo gate is adopted.** Semantic prerequisites fail, so there is no PMU or
quiet-box sample, instruction-win/loss/noise number, engine-policy change or FPS
claim. This is UNQUALIFIED, not a game-regression finding. The original6952
qualification remains pinned to its original source; new cold-capture crossing
and run-loop differences are retained separately.

## 52. Per-iteration bookkeeping: the budget check fused into its branch, seams, and indirect-call guards (2026-12-13)

Three kinds of bookkeeping µops run inside hot loops and do no guest work:

- the 58 CHK budget checks;
- the 79 PPUSH / 80 PPOP transfer seams, which the run loop steps over while no observer is armed;
- the 71 ICG indirect-call guards.

This section removes the first one exactly, makes the second opt-in, and
measures the third. The new mask word is `--uop-opt2` / `?uop-opt2=` (07d
`$uop_opt2`), because `$uop_opt` has no bit left. Like `$uop_opt`, it is
translation-only: it is xlat_policy slot 47, and it is not part of the
snapshot fingerprint. Evidence: `scratch/runs/20261213T2330Z-uop-hoist/`
(`ab/*.tsv`, `census/`, `native/`, `result.json`).

### 52.1 CHKF: the check and the branch as one op (0x1, default)

**Before.** Every charged branch was preceded by `58 CHK x`:

- when the budget is spent, the program goes to stub `x`, which
  materializes the flags, takes the transfer and leaves through EXITB;
- otherwise the branch op runs and decrements the budget.

CHK was 6.5-15% of every game's executed µops.

**The fused op.** `$uc_chk_fuse` runs once at the start of
`$uc_encode_prepare` and compacts the item stream in place. A CHK item
followed at once by a charged branch becomes one op, 152-160:

| op | fused branch |
|---|---|
| 152 CJMP | JMP |
| 153 CBNEZ | BNEZ |
| 154 CBEQZ | BEQZ |
| 155 CBNE | BNE |
| 156 CBLTU | BLTU |
| 157 CBGEU | BGEU |
| 158 CBEQ | BEQ |
| 159 CBLT | BLT |
| 160 CBGE | BGE |

The fused op takes the branch's arguments and then `x`. "At once" means
that no label lies between the two items, so nothing enters between them.
The fused arm:

1. runs CHK's test (`budget <= 0` → `x`);
2. decrements the budget;
3. branches.

This is the same sequence as the pair, so every exit, stub and batch end
is unchanged.

**A flag record between the two.** The pattern `CHK x; R; branch`, where
R is a record that defines every flag, becomes `R; fused branch`. R is one
of:

- 28 REC of an add, sub or logic op;
- 144 RECSUB;
- 145 RECADD;
- 146 RECAND.

This is exact for two reasons:

- R only writes the flag globals, from registers the check does not touch.
- Stub `x` was built from the flag state before R, and it materializes
  over whatever R wrote.

56 RECF is excluded, because its CF is the one the globals already held.

**Ledger.** The runner prints `uop opt2: mask=.. chkf=.. coarse=.. chkrec=..`.

**Native code** (`native/`, arm64 laptop):

- *V8 CBGE:* `cmp w2,#0; b.le stub; sub w2,#1`, two operand loads, `cmp`,
  `csel` on pc, then back to the loop. The budget stays in a register.
- *SpiderMonkey CBNEZ:* the same shape, with `cmp w1,#0; b.gt`.
- *Spills:* the counts of sp-relative instructions are unchanged (V8 63,
  SM 5).
- *Size:* `$uop_fast` grows by 576 bytes (V8) and 664 bytes (SM) on
  arm64. On x86-64 (box, `native/x64/`) it grows by 768 bytes (V8) and
  712 bytes (SM).

**Exactness tests.** With the fusion on by default, these pass:

- test-uop-opt (55 arms x 2 clocks, against threaded code);
- test-uop-opt-identity;
- test-uop-evict, test-uop-sse-fuzz and test-mmx-x87-lazy-fuzz;
- test-uop-pushpop-fuzz and test-uop-context-flags;
- test-uop-fast-callfree;
- the Drakan and Stronghold observer tests. test-mdk2-native-pending-context
  cannot run anywhere: its `scratch/runs/20261104-mdk2-fresh-pending-scene`
  pins are gone.

Their logs are in `tests/`.

### 52.2 Results

Method:

- `instructions:u` over the snapshot window, `node --predictable`,
  `--snapshot-retranslate --branch-clock`, 3 interleaved reps per arm.
- Arms:
  - `b`: `--uop-opt2=0`
  - `n`: the default (0x1)
  - `z`: the default again (the null arm)
  - `s`: 0x3, which adds SEAMS
- Blocks and the final PNG hash were identical across b, n, z and s in every
  game.
- CHK share is CHK's share of executed µops in a 100-batch census, before
  (b) and after (n).

| game | b (G insns) | n vs b | null z vs b | s (+SEAMS) vs b | CHK share b → n |
|---|---|---|---|---|---|
| UT2003 | 168.27 | -0.96% | -0.97% | -1.43% | 8.46% → 2.26% |
| Deus Ex | 273.38 | -1.05% | -1.04% | -1.05% | 6.51% → 1.46% |
| Unreal SE (flyby) | 1155.42 | -0.52% | -0.52% | -0.54% | 2.81% → 0.20% |
| StarCraft | 75.82 | -1.45% | -1.45% | -1.57% | 8.51% → 3.16% |
| Caesar III | 36.56 | **-3.62%** | -3.62% | -3.91% | 15.09% → 5.20% |
| Spelunky Classic | 484.69 | -0.21% | -0.05% | -0.33% | 11.47% → 1.64% |
| Spelunky HD | 112.55 | -0.25% | -0.25% | -0.35% | 13.36% → 2.03% |
| Heroes III | 140.20 | -0.02% | -0.02% | -0.03% | 12.19% → 3.97% |
| GTA III | 68.21 | -0.18% | -0.18% | -0.17% | 10.65% → 3.02% |

**Why the size of the win varies.** The gain follows how much of the
window runs in the tier. In the Spelunky, H3 and GTA III windows the tier
runs only 1-2.5 M µops, so CHK's 10-13% share of them is small in host
instructions.

**What is left.** The largest unfused CHKs are followed by the ALU op
that computes a Jcc's condition into a scratch temp, for example
`CHK; ANDI t, eax, 0xff; BEQ t, k`:

| game | CHK then ANDI | CHK then ADDI |
|---|---|---|
| Caesar III | 4.35% | |
| StarCraft | 2.52% | |
| UT2003 | | 1.23% |

Hoisting that op above the check would also be exact if the temp is not
one the stub reads. Proving that needs the temp-slot assignment to model
stub reads, so it is left open.

### 52.3 SEAMS (0x2, opt-in) and COARSE (0x4, opt-in)

**SEAMS.** Under SEAMS, PPUSH and PPOP are not emitted while neither
observer is armed, that is, while `$dao_status` and `$pending_armed` are
both 0. Arming either observer drops every program
(`$uop_observer_armed`).

- It gains a further 0.1-0.5% (table).
- It is not the default, because of the Drakan observer contract. In
  `test-drakan-passive-actor-observer` ("precompiled CALL/RET observes
  completion without cache flush/tier change"), a program compiled
  *before* the observer arms must report its CALL/RET without a flush.
  That needs the seams in that program.

**COARSE.** COARSE drops the check from forward fused branches, so only
back edges check the budget.

- Batches then end at different instructions than threaded code's, so it
  is not exact. It needs 0x1 as well (`--uop-opt2=5`).
- It cannot be measured with this method: its batches run more work, so
  the batch-numbered window never opened (`<not counted>`).
- Its ceiling is two native instructions per forward fused branch. On
  Caesar III, the densest game here, that is at most 0.5% of window
  instructions.

COARSE is left opt-in and unmeasured.

### 52.4 ICG: entry-guarded specialization is not worth building

The owner proposed entry-guarded clones keyed by the comparator argument.
The census of every game (`census/*-b.json`, `scripts/icgprogs.js`) gives
the ceiling:

| game | ICG share | where |
|---|---|---|
| UT2003 | 0.216% of µops | one program, msvcr70 qsort `1149d0c6` (15.5% of tier µops), 1 ICG per 77 of its µops |
| Heroes III | 0.035% | |
| Deus Ex, Unreal SE, StarCraft, Caesar III, both Spelunkys, GTA III | 0 | |

A clone would remove only the LDX32 and ICG per call, about 0.43% of
UT2003 µops, because the comparator is already inlined (§46). ut-qsort is
replacing that qsort with WAT.

The callback-shaped work elsewhere is ICHK + EXITI (class-3 callx exits to
another program), at 0.1-1% per game. That is a program transition, not a
per-iteration guard.

No clone mechanism was built.

## 53. Runtime µop JIT: a wasm function per hot program, compiled while the game runs (2026-12-13)

**Benchmark prototype, opt-in, off by default.** The measurements were taken
on 2f6620b69, before §51 inlined ICHK and the x87/SSE window misses in
`$uop_fast`; §51 makes the tier this competes with faster, not slower. §52's fused
budget branches (CHKF, ops 152-160, default on) landed after the runs: the
translator does not know them yet, so on today's main each one hands over
to `$uop_fast` (still exact: pinball and sol frames, guest hash and the
"uop opt" line identical for off / a0 / a3). Runtime wasm codegen in
the main emulator stays parked by the owner rule
(`feedback_no_runtime_wasm_codegen`); it was re-opened for this measurement only.
Nothing ships it: the committed pieces do nothing unless
`tools/uop-jit-rt-preload.cjs` is loaded with `UOP_JITRT` set.
§41 measured the same idea ahead of time (programs from a census
dump, compiled into the build). This section measures it the way it would
have to run: programs found hot at run time, translated and compiled while
the game plays, compile cost inside the measured window.

### 53.1 How it runs

    UOP_JITRT='thresh=1000,level=a3' node --require ./tools/uop-jit-rt-preload.cjs test/run.js ...

- **Count.** `uop_jitrt_arm(thresh)` (07j) sets `$uop_jit_on = 2`; 07k's
  `$uop_jit_dispatch` then sends every `$uop_run` dispatch to
  `$uop_jitrt_dispatch`. A 16384-entry pc table in `$UOP_ARENA` (the 1 MB
  region arena, unused while the main instance runs on `$UOP_ARENA_BIG`;
  the preload arms after the first `run()` so the arena is picked) counts
  enters of program heads. At the threshold the head is queued (255 max).
- **Compile between batches.** After each outermost `run()` the preload
  drains the queue: `tools/uop-jit-rt.js` translates the program, the
  in-repo encoder `tools/uop-jit-wasm.js` (folded WAT subset to bytes, no
  WATX at run time) emits a one-function module importing the shared
  memory, and `new WebAssembly.Module` / `Instance` places it in a
  trampoline module's growable funcref table. The pc table then holds the
  slot for every entry pc of the program, with what the program must still
  look like for the slot to be used: header gen and head eip, its first
  window slot address, one code word from its middle. A dead or replaced
  program fails the check, drops the slot and counts afresh.
- **Call.** One new host import, `uop_jit_call(slot, pc, budget) -> pc`,
  bound by the preload to the trampoline's wasm export (a
  `call_indirect`): wasm to wasm, no JS on the path, no per-block round
  trip. lib/host-imports.js supplies a throwing default. The flag record,
  DF, the RETX/seam/pending guards go out through a mailbox in memory
  (`$UOP_ARENA` + 0x81000), and the exit state (how, eip, io kind,
  budget, bexit, counters) comes back the same way, so no main-module
  global is exported (an exported mutable global is an indirect cell in
  SpiderMonkey).
- **Translate.** Every op `$uop_fast` runs in integer form is native
  (§41's set plus GETCF, PUSH32, POP32); anything else (x87, SSE, MMX,
  services) hands the rest of the program to `$uop_fast` at that op's pc
  (how 3). Control flow is structured with Ramsey's "Beyond Relooper"
  (dominator tree, `loop` per back-edge target, `block` per merge node).
  Secondary entries (pcs after a service op where `$uop_run` re-enters
  the program) go through a virtual root that switches on the entry pc,
  plus a dispatch node per enclosing loop so the graph stays reducible.
  Levels: a0 keeps guest registers and the flag record in memory, a1
  promotes the registers a program touches to locals (flushed at every
  exit), a3 also keeps the flag record in locals.
- **Exactness.** CHK/CLOCK/charged-branch budget accounting, ICG pass
  counters, seam skips, DIVW exits and window misses are the same as in
  `$uop_fast`, op for op.

### 53.2 Results

Evidence: `scratch/runs/20261213T2355Z-uop-jit-rt/` (`boxA/`, `boxB/`
tables and logs, `disasm-*`, `scripts/`, `jit.patch`). Measured on base
2f6620b69 (before §51), x86-64 Boat boxes, `node --predictable`, one
shared snapshot per game, `--snapshot-retranslate --branch-clock`, perf
`instructions:u` over the window only, arms interleaved, 3 reps. Cycles
were noisy (null arm up to ±6%) and are not used. Every arm of every game
has the same blocks, API count, frame PNG and guest-memory hash
(`guestHash`) as the base arm: the JIT is exact.

Arms: **b** preload loaded, never armed; **z** the same again (null arm);
**p** armed and counting, threshold never reached (the lookup alone);
**j0** a0 at 1000 enters; **j3** a3 at 1000; **j3h** a3 at 20000.

| game | p | j0 | j3 | j3h | null z | calls (j0) | hand-overs | native µops / call | built in window |
|---|---|---|---|---|---|---|---|---|---|
| UT2003 | +1.60% | +0.99% | +1.98% | +2.62% | +0.02% | 35.4 M | 70% | 10 | 93 programs, 121 ms |
| Deus Ex | +0.41% | +0.10% | +0.25% | +0.50% | -0.01% | 23.7 M | 77% | 16 | 54, 59 ms |
| StarCraft | +0.36% | +3.86% | +13.86% | +4.77% | 0.00% | 9.0 M | 59% | 82 | 139, 222 ms |
| Spelunky | | -0.13% | -0.03% | +0.66% | -0.01% | 16.8 M | 53% | | |

Paired per-rep spreads are within ±0.2 points (j3 UT ±0.3). Build cost
outside the window (genMs JS translation + `new WebAssembly.Module`):
UT 431+46 ms for 383 programs, DX 226+32 ms for 168, StarCraft 280+23 ms
for 200.

**The decomposition.** p - b is what the lookup costs: every `$uop_run`
dispatch goes through 07k into `$uop_jitrt_dispatch`, which hashes the pc
into the 16384-entry table, validates the slot and bumps a counter. That
alone is +0.4% (DX, StarCraft) to +1.6% (UT2003, ~95 M enters in the
window). j0 - p is what the generated code does once it exists: UT2003
-0.6%, Deus Ex -0.3%, StarCraft +3.5% (with 139 programs still being built
inside the window). So the best case, with a free lookup (a slot in the
program header instead of a hash table), is about -0.6% on UT2003 and
-0.3% on Deus Ex.

StarCraft's window starts 250 batches after the snapshot, so most of its
builds land inside it. The same lane with the window moved to 5100-5300
(9 programs, 29 ms of build left inside it; 2 reps): p +0.39%, j0 -0.81%
(-0.09% and -1.54%: which programs are built by then varies). Steady
state, the generated code is worth about -1.2% against the lookup there.
§41's ahead-of-time ceiling was -4.5% (UT2003 a0) and
-3.6% (StarCraft a3w).

### 53.3 Why it loses

- **Hand-overs.** 53-77% of calls leave generated code for `$uop_fast`
  before the program ends (`hist=1` counts each by reason and op):
  - UT2003 (24.6 M): x87 42% (XFLD32 4.9 M, XFST32 3.7 M), ICHK 25%,
    window misses 21% (LDX32 3.7 M), SSE/MMX 9%, EXITC 3%.
  - Deus Ex (18.2 M): MMX 37% (LDX64 4.1 M, MXOP, MXSHI), x87 33%,
    ICHK 15%, window misses 14%.
  - StarCraft (5.3 M): ROTF 26%, COPY 23%, EXITC 20%, ICHK 18%, window
    misses 13%.
  A hand-over pays the call, the mailbox copy out and back, and then
  `$uop_fast`'s own entry: the op mix that makes the tier fast (x87, MMX,
  SSE, ICHK all run inline in `$uop_fast` since §34/§43/§51) is exactly
  what the generated code does not have. A window miss deopts instead of
  re-guarding, because `$uop_reguard` is internal to the main module.
- **Few µops per call.** UT2003 runs 10 native µops per call and Deus Ex
  16, against a fixed cost per call of the import (cross-instance
  `call_indirect`), ~20 mailbox loads and stores, and the counters.
- **a3 is worse than a0 everywhere.** Register and flag locals are loaded
  at entry and flushed at every exit; with 10-80 µops per call that is
  more traffic than it saves. StarCraft a3 is +13.9%. This repeats §41.4.
- **Build cost lands in the run.** JS translation is 1-3 ms per program
  (a3 twice a0), V8 compiles in background threads that `instructions:u`
  counts. StarCraft builds 139 programs inside its 500-batch window.

### 53.4 Native code

`$uop_fast` is 24.6 KB SM Ion / 20.0 KB V8 TurboFan on arm64 (6150 / 5008
instructions); on x86-64 26.5 KB SM / 25.3 KB V8.
Generated functions on x86-64 (`disasm-x64/`, the two first-built
programs of each game and level, both engines): UT2003 a0 1.4-3.1 KB, a3
1.8-4.7 KB; Deus Ex a0 4.0-6.9 KB, a3 4.6-7.4 KB. No calls in any of them
(window checks, flag record and counters are inline loads and stores). A generated a3 module
(pinball, 16 KB wasm) is 23.7 KB SM / 24.2 KB V8 on arm64: the prologue
loads every live-in register from memory and spills 0x170 bytes of
frame, the epilogue at each exit stores them back. The body itself is
what §41.6 showed: straight-line loads, adds and branches with the
dispatch gone.

### 53.5 Verdict

Not worth asking the owner to lift the rule for this design. The runtime
version gives back none of §41's ahead-of-time win: the lookup costs
0.4-1.6%, three quarters of calls hand back to `$uop_fast` at x87/MMX/
SSE/ICHK ops it runs inline anyway, and compile work lands inside the
game. What would have to change for it to pay: the slot in the program
header (no hash), x87/MMX/SSE/ICHK translated natively and `$uop_reguard`
callable from generated code (no hand-overs), a0 only, and compile off the
main thread. That is a second tier the size of `$uop_fast`, for a ceiling
§41 already put at 4%.

## 54. msvcr70 qsort as WAT, the game's comparator as its µop program (2026-12-13)

UT2003 sorts its render lists every frame through msvcr70.dll's qsort. The
tier ran that code's own loops as µop programs: the partition loops (§46),
shortsort's max scan and the byte-at-a-time swap loops. Those programs were
62% of the tier's µops in the benchmark window. This section replaces them
with one threaded handler that runs qsort's instructions natively and calls
the game's comparator as its compiled µop program. Evidence:
`scratch/runs/20261213T2315Z-ut-qsort/` (`ab/`, `native/`, `result.json`).

### 54.1 What runs

Handler 396 is `$th_qsort`. It is generated into
`src/10-helpers-qsort-fold-gen.wat` by `tools/gen-qsort-fold.js` from the
disassembly listing embedded in that generator. The glue is
`src/10-helpers-qsort-fold.wat`.
- **Same algorithm, instruction by instruction.** Each of qsort's 46 basic
  block starts is a state of one `br_table` loop over locals holding the
  eight guest registers. The handler runs the DLL's own pivot choice,
  compare order, swap order and stack of pending partitions. Equal keys
  therefore land exactly where msvcr70 puts them. There is no rewritten
  sort and no byte pattern of any comparator.
- **Flags.** Flags are written by the threaded setters
  (`$set_flags_add/sub/logic/inc/dec`, op 6 for IMUL,
  `set_flags_basic_shift`). A Jcc reads the setter's operands from locals
  when the last setter is known, else `$eval_cc`.
- **Swaps.** The five swap loops run as one native, width-aware swap (i64
  chunks when the spans are disjoint, the guest's byte order when they
  overlap). A swap is bounded by the budget: k = n when n ≤ budget, else
  budget + 1. The flags and registers are those of the last iteration, and
  INC/DEC keep CF.
- **The comparator.** `call [esp+N]` pushes the return site, looks the
  target up with `$uop_ret_chain` (every guard of a RET chain) and runs it
  with `$uop_run`. On return, `$qs_cmp_after` does what `$th_uop_enter`
  does after a run: xwork, icg retirement and EXITB. The handler continues
  in place only if all of these hold:
  - EIP is the return site;
  - ESP is the value the call left;
  - budget remains;
  - no code write reached the copy (`$uop_qs_gen`).

  Otherwise it leaves through `$branch_end` at whatever EIP the program
  left. A comparator with no program leaves to threaded code at its entry.
  Its RET lands on the return site's block, which starts with op 396
  again.
- **Off the branch clock a program's RET is lowered only as RETX** (07e
  `$uc_retx_ok`, --uop-opt 0x800). Where RETX cannot be emitted (under
  --aggressive-stack, or with 0x800 off) the program stops on the RET; the
  driver pops the return address itself and charges the two blocks threaded
  code would charge (answer 3 of `$qs_cmp_after`).

**Finding the copy.** The copy is found by its code bytes, never by its
address:
- A decoded block whose entry dword is qsort's, with the next 8 bytes
  matching, is checked by FNV-1a over the main piece (0x306 bytes) and the
  two BBT stubs (P+0xb6b9, 15 bytes). Up to 4 copies are registered.
- Op 396 (state, then P) is emitted in front of the entry block and the
  block at every return site (11 entries, `$qs_emit` from `$decode_block`).
  The threaded block behind it is the fallback.
- 07e refuses every registered byte (`$qs_at`), so no program covers
  qsort.
- A guest write into either piece reaches `$qs_code_write` (04-cache). It
  drops the pages' decoded code, forgets every copy and bumps
  `$uop_qs_gen`.

**Declines and bails.** The threaded block runs when any of these holds:
- a debug facility is armed, or the code is 16-bit;
- a yield is pending, or the pending-context observer, DAO, the census,
  native-store notes or a writer session is active;
- the budget is negative;
- the stack window [esp-0x140, esp+0x160) is not one affine span free of
  barriers.

Inside the handler, a bail leaves at the instruction it cannot do, charging
nothing. The causes are:
- a swap span that is not affine;
- a guest stack index outside the window;
- #DE.

`--uop-qsort` / `--no-uop-qsort` (on by default). The switch is snapshot translation
policy: xlat slot 48, and `uop-qsort` is listed in the session's
TRANSLATION_ONLY. `qsort_fold_stat(k)` reports keys 0..21, which run.js
prints as `qsort fold:`.

### 54.2 Block charging

- **Under `--branch-clock`.** One block is charged per executed branch: a
  Jcc taken or not, JMP, CALL, RET, and each swap iteration. When the
  budget is spent at a transfer, the handler leaves with EIP at the target,
  exactly where `$branch_end` stops. This is exact.
  `test/test-qsort-fold.js` checks the same registers, flags, EIP, array
  bytes and blocks, and every budget from 1 to a call's block count stops on
  the same instruction with the same state.
- **Off it (the default clock).** The handler also charges the page seam
  inside the main piece and every cut: straight-line code running into a
  branch target or a swap head. This is what 07e `$uc_block_ends` charges.
  - Threaded code cuts there only once a block has been decoded at the
    target, so this clock depends on decode history. The count is a
    steady-state one.
  - The test compares state exactly and reports blocks: −1.2% over its
    cases.
- `$steps` is only a bound on chain length and is not charged.

### 54.3 Results

`test/test-qsort-fold.js` (laptop, UT2003's own msvcr70.dll) covers:
- random, all-equal, few-distinct, sorted and reversed keys, with payload
  bytes that tell equal keys apart;
- widths 1/3/4/5/8/12 and counts 0..1000 (377 cases × 3 rounds);
- a comparator that side-exits on rare keys;
- a comparator that stores into qsort's code.

All of them are exact under both clocks, and every budget gives the same
state (697 batches).

UT2003, window 1500..1800 on one snapshot made with this build.
`--snapshot-retranslate --branch-clock`, `node --predictable`, Boat x86-64,
3 interleaved reps plus a null arm:

| arm | instructions:u (median) | vs off |
|---|---|---|
| off (`--no-uop-qsort`) | 173.05 G | |
| null (`--no-uop-qsort`) | 172.84 G | −0.12% |
| **on** (`--uop-qsort`) | **166.54 G** | **−3.76%** |

- **Identity.** The frame is identical in all 9 runs. So are the blocks
  (240 M) and the API calls (7928843).
- **cycles:u.** The on arm was lowest in every rep (56.6/59.7/63.0 G
  against off 57.2/62.6/66.3 and null 60.0/61.4/64.6). The box was also
  running other jobs, so cycles are indicative only.
- **Memory.** The two arms' `guest-hash` differs. `tools/snapshot-mem-diff.js`
  at batch 1650 shows that every differing page is emulator-private:
  - the thread cache, UOP_ARENA_BIG, the compiler scratch, the page index
    and page directory, the op index and BX_RG;
  - UOP_HOT. This heat table is not on `guest-state.js`'s private list,
    and the hash differs through it.

  No guest page differs.
- **The production block clock.** On a separate snapshot without
  `--branch-clock`, 2 reps: 163.83 G → 154.95 G (**−5.4%**). The frames
  are identical. The API calls differ by 1: that clock depends on decode
  history.
  - On that clock no comparator had a program (`cmp-prog=0`). Every
    compare left to threaded code and came back through op 396, and this
    is still the larger win.

The per-window counters on the branch clock, from the snapshot load (batch
1300) on:
- **qsort calls:** 11221, all from one caller (`0x10de08b5`).
- **Elements:** 853 K, average 76, largest 780, width 16.
- **Compares:** 7.27 M ran as programs and 1.61 M had none and left. None
  left elsewhere.
- **Native swaps:** 1.9 M, 30.5 MB.
- **Bails and declines:** none.

10.4 compares and 2.2 swaps per element is close to random order, not
nearly sorted.

### 54.4 Native code

`tools/wasm-native.js`, jsvu V8 TurboFan and SpiderMonkey Ion:

| function | V8 x64 | SM x64 | V8 arm64 | SM arm64 |
|---|---|---|---|---|
| `$th_qsort` | 41408 B | 17184 B | 36832 B | 20592 B |
| `$qs_swap` | 5888 | 1040 | 5312 | 1200 |
| `$qs_cmp_after` | 4672 | 754 | 4672 | 952 |

- **SpiderMonkey** keeps the register locals in registers: arm64 has 2
  `[sp]` references in 5148 instructions.
- **V8** does not. A third of `$th_qsort`'s instructions touch the frame
  (x64 3405 `rbp` references in 10177 instructions; arm64 3087 `[sp]` in
  9206), and it inlines the flag setters.
- That frame traffic is the next thing to cut. Fewer live locals across
  the `br_table`, or registers kept in the regfile, are candidates.

### 54.5 Other games

The handler only runs where the msvcr70 bytes match, so elsewhere its cost
is the decode-time check and 07e's `$qs_at` test. These were measured on
the same protocol (`--no-uop-qsort` / `--uop-qsort` / null, 3 reps):

- **Exactness.** Every arm of every game had the same frame, blocks and
  API calls as off.
- **Decode-time cost.** The first build cost +0.09% instructions on
  StarCraft. StarCraft generates its blitters at run time, so it decodes
  many blocks, and each decode paid for the 4-copy scan and `$qs_try_reg`.
- **The fix.** `$qs_none_at` rejects with one load while no copy is
  registered. It brought StarCraft to +0.013%, inside the null arm's
  spread. The other games were measured on that first build, except
  Spelunky HD and GTA III, which were rerun with the fix ("fix" rows).

| game (window) | off G insns | on vs off | null vs off |
|---|---|---|---|
| Deus Ex demo | 273.98 | −0.03% | 0.00% |
| Unreal SE | 1156.60 | −0.11% | 0.00% |
| GTA III | 65.78 | +0.20% | −0.06% |
| GTA III (fix) | 68.54 | +0.20% | +0.34% |
| StarCraft | 75.95 | +0.09% | −0.01% |
| StarCraft (fix) | 75.95 | +0.01% | −0.00% |
| Spelunky Classic | 484.64 | −0.08% | −0.01% |
| Spelunky HD | 113.06 | +0.13% | −0.05% |
| Spelunky HD (fix) | 113.07 | +0.06% | +0.05% |

- **GTA III.** Its windows are not repeatable from the snapshot: single
  reps move by 4%, in the null arm too, and its frame is identical in all
  arms.
- **On by default.** UT2003's gain is −3.8% on the branch clock and −5.4%
  on the block clock, and guest memory is identical. The switch is on
  unless `--no-uop-qsort` is given.
- **Baseline.** Every A/B here was measured on 2ab9870e2. That predates
  uop-combo's `ut2003_demo` `uopGate` (§51) and the fused budget check
  (§52, CHKF), which landed while this ran.
  - §51 covers misses and arena size.
  - Under §52, the qsort loops this handler replaces would also have run
    as CHKF programs, so the gain on today's main may be somewhat smaller.
  - The rebased build passes `test-qsort-fold` exactly.

## 55. The condition op hoisted into the fused budget branch, a 256-entry integer TLB, and the qsort frame ceiling (2026-12-14)

§52 and §54 left three levers. This section measured all three. Two of
them land default-on as new `--uop-opt2` bits, so the default is now
**0x19**. The third is a measured ceiling with no change.

### 55.1 CHKH (`--uop-opt2` 0x8): the condition op goes ahead of the check

§52.2 left `CHK x; ANDI t, eax, 0xff; BEQ t, k` unfused: the ALU op that
computes a Jcc's condition sits between the check and its branch.

`$uc_chk_fuse` (07e) now moves up to 3 *pure* ops ahead of the check, and
then fuses CHK with the branch exactly as §52 does. The full record of
§52's CHK-record-branch form may also sit between them, and stays in its
place after the pure ops. A pure op (`$uc_chk_pure`) only computes its
first argument, and that argument is a temp. It reads registers, temps and
constants. It touches no memory, no flags and no exit. The pure ops are:
- 1-12 (MOVI..SARI), 20 MERGE8L and 32 LEA;
- 41-50 (ORI..MERGE8H), 54 SLTU, 60 EXTH and 61 SLT.

**Why it is exact.** The only path that differs is the budget exit. There
the hoisted ops have run before the stub instead of not at all.
- Guest state does not change: they write only temps.
- The stub cannot see those temps. `$uc_stub_reads` scans stub x's items,
  from its label to the next stub label (kind 5), for the temp's name, and
  any match refuses the hoist. Temps get one slot per distinct name
  (UC_HM_TEMP), so a name that does not appear is a slot the stub does not
  read.
- Stubs are flushed after the program body. A stub whose label is not
  ahead of the compaction point is also refused, so the scan never reads
  items that have already moved.
- No hoist after 143 XSWSAHF. 07d's X87CB matches 143, CHK, ANDI,
  BNEZ/BEQZ in that order, and keeps it.

**What the tests show.** test-uop-compiler, test-uop-opt-identity,
test-uop-context-flags, test-uop-pushpop-fuzz, test-mmx-x87-lazy-fuzz and
test-uop-sse-fuzz all pass with the `$uc_stub_reads` refusal disabled. The
compiler test's program-arena digest is identical with and without the
refusal: in that corpus no CHK stub names a temp. The refusal is a static
guard, and no test has seen it fire.

A sabotage that let pure ops write guest registers also passed
test-uop-compiler. Because the passes are not sensitive to the guard, the
proof above rests on the scan and not on the tests.

**The refusal under test (follow-up).** test-uop-opt now has a fixture in
which the refusal has to fire. `uop_opt2_stat(4)` counts the hoists it
refused. A hook built only into the test (`$test_chkh_alias_run`, spliced
into `$uc_chk_fuse`) imitates a lowering that reuses temp names. The loop
is `L: mov al,[esi]; inc esi; cmp al,bl; mov eax,ecx; jnz L`:
- jnz's condition is BNE on two ANDIs, `bl` and `A & 0xFF`. A is the
  tag-10 temp that holds cmp's EAX once mov overwrites it.
- The budget stub reads A to materialize cmp's flags (144 RECSUB).
- The hook appends `MOV A <- ebx` after the two ANDIs. Where it stands
  that is exact, because the stub has already run if it ran at all.

The loop runs in 37-block batches on both clocks, and every run is
checked against threaded code:
- With the refusal (2 per clock), registers and flags are exact over 81
  budget exits. Under the branch clock every stop is exact as well.
- A second build whose `$uc_stub_reads` always answers "not read" hoists
  the MOV. The first budget exit then sees `bl - bl`, ZF = 1, and
  threaded code re-runs jnz and falls out. That build stops after 37 of
  the 3000 bytes, and the test asserts that it fails.

### 55.2 TLB256 (`--uop-opt2` 0x10): 256 hashed entries for §51's integer TLB

§51.1 counted 8.37 M of UT2003's 19.98 M window-miss arrivals as slot
conflicts in the 16-entry direct-mapped table, and the windows area had no
room left. The arena tail (`$UOP_TAIL`, `$uop_set_arena`) grows by 4 KB:
- the windows area is now 0x5000 bytes;
- the TLB is 256 × 16 bytes at windows+0x4000;
- the main 1 MB arena's code area shrinks from 0xDE000 to 0xDD000 bytes
  (test-uop-opt's layout assertion follows it);
- the map moves to code+0x9000.

The slot index is block bits 16-23 xor bits 24-31 (`$uop_tlb_slot`, and
the same inline formula in `$uop_fast`'s miss path). It uses the masks
`$uop_tlb_mask` and `$uop_tlb_mask2`, which `$uop_flush_all` sets from the
bit when it clears the table. Without 0x10 the masks give the old 16 slots
on bits 16-19. The entry still holds `block|1`, so a collision is a miss,
never a wrong hit.

Pinball smoke (600 batches, same frame and API calls): TLB fills fell from
4037 to 517 and re-guards from 4068 to 547.

### 55.3 Results

**Re-measured on fixed main (2026-12-14, §55.7).** The first version of
these tables ran on cf65fec57, before 9d8fe856b fixed the re-guard block
proof. The tables below are the same windows on 9d8fe856b. Its branch-clock
work (blocks, API calls, frame) equals the old table's work in all 9 games,
so the old rows compared the same work. The numbers moved by at most 0.4
points. Evidence: `scratch/runs/20261214T2034Z-uop-audit/`.

Box (Boat x86-64), 3 interleaved reps under `node --predictable`, perf
`instructions:u` over the window only. Each game uses one snapshot made on
this build with `--snapshot-retranslate --branch-clock`. The arms are:

| arm | `--uop-opt2` |
|---|---|
| b (before) | 1 |
| h | 9 (+CHKH) |
| t | 0x11 (+TLB256) |
| n (new default) | 0x19 |
| z | 0x19 again (null) |

Every arm of every game has the same frame hash, blocks and API calls.
The numbers are medians and the change is against b.

| game | b G insns | h | t | n | z |
|---|---|---|---|---|---|
| Caesar III | 36.26 | −1.58% | −0.08% | **−1.66%** | −1.66% |
| Deus Ex demo | 260.44 | −0.19% | −0.51% | **−0.67%** | −0.68% |
| UT2003 | 145.30 | −0.17% | −0.73% | **−0.74%** | −0.78% |
| StarCraft | 74.71 | −0.62% | −0.06% | **−0.66%** | −0.69% |
| Spelunky Classic | 483.56 | +0.07% | −0.21% | **−0.24%** | −0.17% |
| GTA III | 68.42 | −0.09% | −0.11% | −0.18% | −0.18% |
| Unreal SE | 1147.88 | −0.02% | −0.14% | −0.17% | −0.17% |
| Spelunky HD | 112.39 | −0.03% | −0.07% | −0.09% | −0.09% |
| Heroes III | 140.14 | −0.01% | −0.01% | +0.03% | +0.01% |

- **CHKH** carries Caesar III and StarCraft, which have the most CHK-then-ALU
  triples (§52.2: 4.35% and 2.52% of µops).
- **TLB256** carries Deus Ex and UT2003, the two big-working-set Unreal
  engine games.
- **Small changes.** Heroes III, Spelunky HD and GTA III move by less than
  their null arm, so those changes are noise. GTA III's windows are not
  repeatable (§54.5): one b rep reads 68.84 G.

**The production block clock.** A separate snapshot without
`--branch-clock`, arms b, n and z, 2 reps:

| game | b G insns | n | z |
|---|---|---|---|
| Spelunky Classic | 43.72 | **−3.00%** | −3.00% |
| UT2003 | 143.24 | **−1.59%** | −1.63% |
| Caesar III | 36.81 | **−1.46%** | −1.46% |
| Deus Ex demo | 247.62 | **−0.59%** | −0.57% |
| StarCraft | 75.16 | **−0.50%** | −0.50% |
| GTA III | 50.14 | −0.26% | −0.27% |
| Unreal SE | 1036.22 | −0.19% | −0.19% |
| Spelunky HD | 94.58 | −0.08% | −0.08% |
| Heroes III | 107.96 | +0.06% | +0.06% |

On fixed main every game, GTA III included, has the same frame, blocks and
API calls in every arm, so GTA III's block-clock row is now same-work.

**GTA III on the block clock, before the fix (cf65fec57).** In the first
measurement GTA III read 49.86 G and (−0.47%), with different work per
arm. Arms with TLB256 ran 0.09% fewer blocks
(40599418 against 40635252) and make 24 fewer API calls. The frame is the
same, and the arms are repeatable among themselves. A follow-up run of
single arms shows the bit responsible:
- h (CHKH only) and opt2=0 match b's work;
- t (TLB256 only) matches n's work.

That clock charges by decode history (§54.3), so its instruction delta is
not same-work and is shown in parentheses. On the branch clock GTA III's
work is identical in every arm.

**Why the TLB's size moved GTA III's work (follow-up, same day).** A TLB
hit and a re-guard should give the same answer. They did not, and the
difference came from a bug in `$uop_rg_block_ok`, not from the TLB.

The evidence comes from per-batch logs (eip, blocks, API calls,
`uop_stats` 0-20) of opt2 9 against 25. They were taken on the measured
tree (cf65fec57 plus the change) from one block-clock snapshot:
- the first counter to differ is `$uop_head_exits`, at batch 17484 of
  the window. TLB16 has 38 more head exits, which are programs leaving at
  their first access.
- the first eip differs at batch 40496 (0x5b50e8 against 0x5b50ed), and
  the API count differs from batch 40539.
- the totals are those of the A/B: 6412879 against 6412855 calls.

A head exit at the first access is a re-guard that refused. The TLB had
served the same miss, because the TLB keeps the verdict of
`$uop_rg_block_ok`, and that verdict was wrong.
`$uop_rg_block_ok` decides "no code page in this written 64KB block" with
one 16-bit load of the code-page bitmap. 04-cache's slot hash flips slot
bit 15 with ga bit 30, so a block's group is `(ga>>16 & 0xFFF)` with bit 11
flipped. The load left the flip out. Every block in
0x40000000-0x7FFFFFFF and 0xC0000000-0xFFFFFFFF therefore read another
block's bits: 4682 of 9363 sampled blocks.

A diagnostic build checked each accepted written block page by page with
`$store_page_needs_barrier`. It counted 1527 (TLB16) and 1391 (TLB256)
blocks wrongly accepted. The last one was GTA III's 0x785e3000.

> **Correction (§55.7 audit).** Those 1527/1391 blocks held no code. The
> bitmap is a conservative filter, and `$store_page_needs_barrier` reads the
> same aliased bitmap. With the bit-30 flip, a GTA III data block at
> 0x784xxxxx-0x794xxxxx lands on the slots of the exe's `.text` at
> 0x004xxxxx-0x014xxxxx. An audit build counted every code page marked at a
> ga with bit 30 set: there were none in any of the 9 games, on either
> clock (main instance). So the old proof's "accept" was right for these
> blocks, and no self-modifying-code barrier was missed. The fixed proof
> refuses them because of the alias, which costs a slow path but is safe.
> The first bullet below is what *could* have happened with real code
> above 0x40000000. It did not happen in these windows.

The consequences:
- A written window over such a block lets stores into a code page through
  without invalidation. That would be a missed self-modifying-code barrier
  if a real code page lived there (none did, see the correction).
- `$uop_reguard` re-proves the missed page itself with `$uop_window_set`,
  which tests the right bit. It refused, and the program exited to
  threaded code, which decoded a block there.
- A TLB hit kept the whole-block verdict and stayed in the program.
- How long a verdict lives depends on the TLB's size. So the refusals, the
  decoded blocks and the block clock moved with it. The branch clock does
  not charge decoding, so it never showed this.

**The fix** (07d, this follow-up):
- **Bitmap group.** `$uop_rg_code_group` computes the group as
  `(ga>>15 & 0x1FFE) ^ (ga>>18 & 0x1000)`. test-uop-opt checks it against
  `$code_page_slot` for every page of 21846 blocks spread over the 4 GB.
- **Straddles.** `$uop_reguard` used to refuse a page-straddling access
  before proving anything, while the TLB hit serves any access at or below
  block+0xFFF0. That was a second asymmetry of the same kind. It never
  fired in this window: the straddle count was the same in both arms. The
  re-guard now proves first and answers whether the window holds the whole
  access.

After the fix, on the same tree and a new snapshot, opt2 9 and 25 match
in every one of 45175 batches: eip, blocks and API calls (6258815). The
frame is unchanged (8cc941f9dfaa). A TLB hit now means exactly what the
re-guard would answer, so the TLB's size cannot change guest behaviour
under either clock. The A/B tables above are the re-measurement on the
fixed proof (§55.7).

### 55.4 Native code

`tools/wasm-native.js` on the box (x86-64; jsvu V8 TurboFan and
SpiderMonkey Ion), base against this build:

| function | V8 bytes | SM bytes | V8 frame refs | SM frame refs |
|---|---|---|---|---|
| `$uop_fast` | 26560 → 26560 | 27766 → 27782 | 210 → 214 | 509 → 510 |
| `$uc_chk_fuse` | 3008 → 4928 | 1097 → 1573 | | |
| `$uop_flush_all` | 3008 → 3008 | 410 → 461 | | |

- The TLB's inline hit path costs two global loads and a xor. It adds no
  spill.
- `$uop_fast` stays call-free (test-uop-fast-callfree).

**arm64 (follow-up).** On the laptop (M1), `tools/wasm-native.js` with
jsvu V8 TurboFan and SpiderMonkey Ion. The base is 904568c77 (before
§55, opt2 default 0x1 and the 16-entry TLB). The new build is this
follow-up (default 0x19, TLB256, the re-guard fixes). Cells are base →
new. "Frame" counts `[sp`/`[x29`/`[x28` operands, and "calls" counts
`bl`/`blr`.

| function | V8 bytes | V8 frame | V8 calls | SM bytes | SM frame | SM calls |
|---|---|---|---|---|---|---|
| `$uop_fast` | 21024 → 21024 | 60 → 60 | 6 → 6 | 25800 → 25824 | 2 → 2 | 0 → 0 |
| `$uop_reguard` | 2240 → 736 | 168 → 50 | 17 → 15 | 516 → 232 | 11 → 2 | 3 → 2 |
| `$uop_reguard_wide` | 3072 → 3072 | 223 → 223 | 47 → 47 | 548 → 548 | 2 → 2 | 4 → 4 |
| `$uop_rg_block_ok` | 1344 → 1376 | 91 → 91 | 10 → 10 | 384 → 304 | 2 → 2 | 2 → 3 |

- **`$uop_fast`'s TLB hit path** is the only part of `$uop_fast` that
  changes, in both engines. The slot index was `lsr`/`and #0xf0`/`add
  #0x2e00`, with constants. It is now two loads of the mask globals,
  `and` with `lsr #12` and `lsr #20`, `eor`, and `add #0x4000`. That is 4
  more instructions in V8 and 5 more in SpiderMonkey, two of them loads
  from the instance's globals area. The rest of the path is unchanged:
  the tag, epoch and rw compares, and the window store. The path adds no
  spill and no call.
- **`$uop_reguard`** shrinks, because the proof moved into
  `$uop_reguard_page`. Both are off the hot path: they run once per
  window miss that the TLB does not serve.
- **`$uop_rg_block_ok`** gains the bit-30 flip (`lsr #18`, `and #0x1000`,
  `eor`) in `$uop_rg_code_group`. SpiderMonkey's third call is consistent
  with that helper not being inlined; it runs once per 64KB block proved.

Disassembly: `scratch/runs/20261214T0830Z-ut-next-2/nat/`.

### 55.5 The qsort frame (§54.4): a ceiling, no change

perf record of the UT2003 window (n arm, `--perf-basic-prof`, 560 K
samples of `instructions:u`):
- `$uop_fast` is 51.4%;
- `$th_qsort` is 1.07%;
- `$qs_swap` and `$qs_cmp_after` are each below 0.17%.

A third of `$th_qsort`'s V8 instructions touch the frame. On x86-64,
SpiderMonkey's do too: 2624 of 4767 instructions reference `%rbp`/`%rsp`.
§54.4's arm64 count of 2 `[sp]` references missed them, because SM's arm64
frame goes through x28.

Removing every frame access would save at most about 0.35% of UT2003's
instructions, and a restructured generator would remove only part of them.
`tools/gen-qsort-fold.js` is unchanged.

### 55.6 Exactness tests

The A/Bs ran on cf65fec57 plus this change. On the box at the default
0x19, both that build and the one rebased onto 904568c77 (with §56's
PALF) pass:
- test-uop-fast-callfree (8904 and 8908 wasm instructions, no calls) and
  test-uop-compiler;
- test-uop-opt (55 arms × 2 clocks, with the new layout constant) and
  test-uop-opt-identity;
- test-uop-evict and test-uop-evict-strikes;
- test-uop-sse-fuzz, test-mmx-x87-lazy-fuzz and test-uop-pushpop-fuzz;
- test-uop-context-flags and test-qsort-fold.

On the rebased build, a 600-batch pinball run under `--uop-opt2=1` and
under 0x19 gives the same frame and 38252 API calls in both, with
chkh=30.

Evidence: `scratch/runs/20261214T0700Z-ut-next/`.

**Follow-up (§55.1 fixture, §55.3 fix).** The tree was 960926fde plus the
follow-up, at default 0x19, on the box. All of the tests above pass, and
so does test-code-write-granularity. test-uop-opt is still 55 arms × 2
clocks, with two new checks: the stub-read fixture and the bitmap group
of the re-guard block proof. The build passes.

GTA III, opt2 9 against 25, compared batch by batch (eip, blocks, API
calls):
- block clock: all 44503 batches identical, 6368799 calls;
- branch clock: all 44592 batches identical, 7863106 calls;
- the frame is the same in both, 8cc941f9dfaa.

Evidence: `scratch/runs/20261214T0830Z-ut-next-2/`.

### 55.7 Audit of the re-guard block-proof mismatch (2026-12-14)

The question: how long was `$uop_rg_block_ok` wrong, what depended on it,
and did any earlier result rest on wrong behaviour? Evidence:
`scratch/runs/20261214T2034Z-uop-audit/`, with 3 Boat boxes.

**History.**

| date | commit | what |
|---|---|---|
| 2026-09-28 | 05b7e768b | §14 wide 64 KB re-guard adds `$uop_rg_block_ok`. Correct then. |
| 2026-09-29 | 93b5cf9b2 | §21.7 slot fold (main's copy of 97dda357). It changes `$code_page_slot` and the inline `$gsN` tests and rewrites block_ok's comment, but not block_ok's load. The mismatch starts here. |
| 2026-11-30 | ff58f41fc, 028eb9578 | uop-optimizer-pipeline §10.14 inline TLB, then default-on. A TLB hit keeps block_ok's verdict. |
| 2026-12-13 | §51 | SSE/x87 window misses go through the TLB too. |
| 2026-12-14 | §55 TLB256 | A larger TLB keeps verdicts longer, which made GTA III's block clock move. |
| 2026-12-14 | 9d8fe856b | Fix: `$uop_rg_code_group`, and the re-guard proves before the straddle check. |

The other users of the bitmap index were already right: 03's inline `$gsN`
(5 sites), `$code_page_test`, 07b and 09a.

**Which games have code above 0x40000000.** An audit build
(`auditsnap.patch`) counted code-page marks at a ga with bit 30 set, and,
per block-proof call, the cases where the old and fixed group disagree:
- wa: old accepts, fixed refuses;
- wr: old refuses, fixed accepts.

The counts cover the main instance, from boot to the end of the window;
worker-thread instances are not counted.

| game | marks, bit 30 | wa (branch / block) | wr (branch / block) |
|---|---|---|---|
| GTA III | 0 | 296 / 20183, blocks 0x78400000-0x79400000 | 0 |
| Unreal SE | 0 | 0 | 15496 / 13598, DIB 0x50400000-0x506F0000 |
| UT2003, Deus Ex, StarCraft, Spelunky, Spelunky HD, Caesar III, Heroes III | 0 | 0 | 0 |

- **No game in the corpus set put code in 0x40000000-0x7FFFFFFF or at or
  above 0xC0000000.** So the old proof never let a real code write through.
- **GTA III's wa blocks are data.** Under the flip they alias the exe's
  `.text` slots, so the fixed proof refuses them (safe, slower), while the
  old proof's accept was correct.
- **Unreal SE's wr blocks are its DIB.** The old proof refused them at
  block level because it read the unflipped group, which is the `.text`
  alias that §21.7 removed.

**Same work: old tree against fixed tree.** O is 960926fde (just before the
fix). n is 9d8fe856b. Both run at the default opt2 0x19, and each tree has
its own snapshot of the same window.

| game | branch clock | block clock |
|---|---|---|
| Deus Ex, Spelunky, Spelunky HD, StarCraft, Unreal SE, Caesar III, Heroes III | same | same |
| GTA III | same | differs: O 40930560 blocks / 6393363 API, n 40446990 / 6368799; the old tree's snapshot already differed at save |
| UT2003 | same | differs: API 7520631 (O) against 7520855 (n), blocks equal |

All frames are the same. UT2003 has wa = wr = 0, so its block-clock change
comes from the straddle half of the fix.

**What this means for earlier claims.**
- Every branch-clock A/B, and every exactness claim made on the branch
  clock, stands. That covers §51.2, §55.3, and the pipeline §10.14 census
  and exactness. The fix does not change branch-clock work in any of the
  9 games.
- Block-clock rows for GTA III and UT2003 made before 9d8fe856b used
  slightly different work. That is the old §55.3 GTA III row, now replaced.
- §21.7's DIB fix reached the page path but not the 64 KB block proof
  until 9d8fe856b (see the note there).

**Cost of the fix.** The same-work branch-clock column O against n:

| game | O vs n |
|---|---|
| Caesar III | −2.60% |
| Unreal SE | +0.06% |
| UT2003 | +0.33% |
| others | within ±0.08%, inside each game's null-arm band |

Caesar III runs 2.6% more instructions on the fixed tree, with the same
µop counters: 5580698 re-guards, and the same enters and TLB fills and
hits. Two single-half arms do not reproduce the loss alone:
- P (the old straddle refusal restored): +0.03% against n;
- G (the old group load restored): −0.02% against n.

The profiles differ in how V8 lays out the re-guard path:
- fixed: `$guest_page_translate` 2.77% and `$page_watch_cell` 0.99% as their
  own frames;
- old: `$uop_reguard_wide` 1.27% and `$page_watch_any` 0.74%;
- `$uop_fast`: 54.58% fixed against 56.71% old.

This looks like a V8 inlining change, not more work. It is not resolved
here. The next step is native disassembly of `$uop_reguard` and
`$uop_reguard_wide` on both trees.

## 56. Palette blitters as service ops: Heroes III's map pan, opt-in (`--uop-opt2 0x20`, 2026-12-14)

Heroes III draws its adventure map with two 8-bit to 16-bit palette loops.
One is a 32-pixel Duff's device with a forward or reverse destination. The
other is a counted loop of 16 to 32 pixels that reloads its palette pointer
from the stack. `--uop-opt2 0x20` (PALF) compiles each loop as one service
op: 161 PALETTE32 or 162 PALETTECOUNTED. The service writes the whole span
in WAT, charges every skipped guest branch, and resumes the program at the
loop's exit with the registers and flags the guest would have. Before it
writes anything, it checks the source, destination and palette ranges. If a
check fails, or if the destination overlaps an input, it runs the ordinary
µops instead. The recognizer, guards and test are described in
`docs/design/uop-optimizer-pipeline.md` §10.16.

The folds come from ca3290b98 (2026-12-05). That commit was never landed,
and since then `$uop_opt` has run out of bits and ops 151-160 have been
taken. The rebase moved the folds to the second mask word and to ops
161/162. It also blocks them while `$nsm_depth` is set, like the other
pending-observer gates.

**Measurement.** The A/B ran on Boat box bx_9k6wk24x (x86-64, node 24) with
`node --predictable` and `instructions:u` over a fixed window: 3 interleaved
reps, plus a null arm. Evidence: `scratch/runs/20261213-wt-land/`.

- **Which window.** The usual `h3` window (4100..5200) shows the welcome
  dialog over a still map. The fold runs 0 times there, and all arms are
  equal. The new `h3p` workload starts from the same snapshot (batch 4000).
  It dismisses the dialog, then holds the cursor on the bottom edge and
  then the right edge, so the map pans (window 4150..5150).
- **What runs.** In the window the fold completes 3,737,376 Duff spans and
  1,243,750 counted spans in every rep.

| arm | G instructions:u (3 reps) | vs default |
|---|---|---|
| default (opt2 0x1) | 138.074, 138.045, 138.047 | — |
| PALF (opt2 0x1 + palette bit) | 107.904, 107.904, 107.901 | **−21.8%** |
| null (default again) | 138.047, 138.229, 138.056 | +0.01% (spread 0.13%) |
| main without the patch, own snapshot | 138.036, 138.062, 138.037 | −0.01% |

- **Exactness.** Every arm had the same final frame, the same 86,282,130 API
  calls and the same 200M blocks. `test-uop-compiler`'s palette-fold case
  checks three things. First, threaded, ordinary-µop and folded runs leave
  identical memory, registers and flags. Second, the µop runs stop at the
  same batch boundaries. Third, the fold declines in parallel mode, on an
  overlap and when the budget is short.
- **Cycles.** `cycles:u` fell about 19%.
- **Off by default.** The patch changes only `$uop_run`'s service chain and
  two `$uop_fast` table slots. With the bit clear it costs nothing outside
  the null spread, as the last row shows.
- **Why it stays opt-in.** It is one game's pair of loops, and only Heroes
  III has been measured. The counted fold also needs cooperative
  scheduling. Turning it on for `heroes3_demo` through an app profile is the
  next step. That needs no-regression rows for the other games in the set.
- **Native code.** Both engines' code was captured on ARM64 (laptop) and
  x86-64 (box). See `native/` in the evidence.
  - `$palette_span32_pixels` is a 4-pixel unrolled loop: 193 bytes of Ion
    and 320 bytes of TurboFan on x86-64, 200 bytes of Ion on ARM64.
  - Each pixel is a byte load, a 16-bit table load and a 16-bit store, with
    no bounds checks and no calls.
  - The loop's only branch other than the back edge is the interrupt check.

## 57. Spelunky's main thread after §39–§56: where the generic levers stand (census, no code change, 2026-12-15)

Evidence: `scratch/runs/20261215T0040Z-spel-generic/` (`census/`, `prof/`,
`result.json`). Base 6f13283c5, box (4 vCPU), `sp` route window 28500..28900
from boot for the census (`--branch-clock`, `--handler-hist-thread=0`),
28500..29400 from the 28300 snapshot for the A/B. Tools: `tools/uop-census.js`,
`tools/interp-census.js`, `tools/uop-prog-dump-preload.cjs`, and the run's
`scripts/` (`chainstat-preload.cjs` reads the tier's entry and chain counters
over the window, `dumpstat.js` and `rangeops.js` read the program dump).

### 57.1 Census (main thread, 400 batches, all arms 6,892,333 API calls)

- **Guest instructions.** 198.5M, of which 59.0M (29.7%) run threaded.
  Threaded by verdict: head-unsupported 44.1%, poor 42.5%, no verdict 10.1%,
  no back edge 2.1%.
- **Head-unsupported is Delphi fold heads.** `push r` 1.04M and op 31 0.58M
  weight are CopyRecord `0x40674c` (8.4% of all guest instructions),
  FinalizeRecord `0x4064e8` and InitializeRecord `0x406418`; then idiv 147k,
  lea 121k, cmp 107k. The SEH forms are no longer refused: `64 8F /0`
  (`pop fs:[0]`) has 296 weight. The SEH idiom is 2.9% of guest instructions
  and all of it runs in programs.
- **Program entries: 6.70M.**
  - 2.54M (38%) are threaded enters.
  - 2.85M (43%) are RET chains.
  - 1.31M (19%) are CALL chains; the site cache hits 1.29M of them.
  - 2.67M EXITC/EXITI leave at a CALL. 1.36M of those (51%) find no program
    at the callee, because the callee is a fold head.
  - Threaded enters by the block they come from: the RET of CopyRecord 25.5%,
    InitializeRecord 10.1%, other fold helpers about 5%. So about 40% of
    threaded enters are the return from a fold helper.
- **µops.** 217.4M in 2.54M enters (85.5 per enter). Exits: EXITR 3.13M,
  EXITC 2.47M, plain exit 0.90M, ICHK 0.28M, EXITI 0.20M. The GML runner's
  programs (heads 0x5259f0..0x529400) are 54.3% of µops. Op mix there: MOV
  16.2%, LDX32 14.1%, PUSH32 10.4%, ADDI 8.0%, POP32 5.8%.
- **Indirect transfers.** 109 sites, 447k transfers (2.25k per M
  instructions), entry-weighted top-1 81.3%. The two polymorphic sites
  (`0x525df8 call ebx`, 23 targets; `0x52719c`, 40 targets) are 101k
  together.

### 57.2 Host profile (perf instructions:u, `--perf-basic-prof`, cooperative threads)

| share of the process | what |
|---|---|
| 41.9% | `$uop_fast` |
| ~25% | supersound's mixer thread: `$th_fpu_mem_ro` 14.3, `$th_fpu_reg` 4.4, `$gl32_native` 2.4, and 3.6 of `$gs32`'s 4.97 (call graph: its x87 stores) |
| ~6.1% | enter and chain glue: `$th_uop_enter_opt` 1.90, `$th_uop_enter` 0.95, `$uop_run` self 1.44 (with the chains inlined), `$th_ret` 1.78 |
| 5.3% | `$th_delphi_rtti` inclusive (the fold helpers) |
| ~17% | the rest of threaded code, API dispatch, GM folds |

So the glue a cheaper CALL/RET could save is at most ~8% of the main
thread's host instructions, spread over 6.7M entries and chains. A lookup
skipped per chain saves ~20 host instructions, about 0.01% of the window.

### 57.3 The levers

| lever | measured share | verdict |
|---|---|---|
| (a) SEH frame ops in the tier | `pop fs:[0]` is the only form still refused: 296 weight, 0.0005% of guest instructions | nothing left; 0x4000000 has been on since §39 |
| (b) cheaper CALL/RET between programs | glue ≤ ~8% of main-thread host instructions. The RET chain's `$uop_map_get` and the call site cache already take 4.1M of the 6.7M entries | per-event savings are in the noise. §39 already halved enters (DFOLD) for +0.31% |
| (b′) negative site cache for a callee with no program | 1.36M misses × one map lookup ≈ 0.01% | not built |
| (c) polymorphic inline cache for indirect jmp/call | 447k transfers, top-1 81%. EXITI already keeps two targets; ICHK refuses 77k (thunks) | ceiling < 0.2% |
| poor-retirement floor (`--uop-poor-work`, runtime knob) | 42.5% of threaded instructions are in poor programs | **null**, see 57.5 |

### 57.4 The GML evaluator (`0x52786c`) levers the owner listed

Facts from the window: 496k evaluations. Kinds: 7–8 (`0x527530`) 37%,
1009 binary (`0x5277c0`) 29%, 5 (CopyRecord) 22%, 6 (`0x526fc0`) 10%,
1008 2%. 21.1 instructions and 0.91 calls per evaluation.

1. **Self-recursive calls reusing the resident program.** The recursion is
   mutual, not direct: `0x52786c` → `0x5277c0` (145k) → `0x52786c` twice
   (290k). Every step is already a chained CALL (site cache) and a chained
   RET (map). The evaluator's call and RET events are about 1.0M of the 6.7M
   entries, so its share of the glue is ≤ ~1.2% of main-thread host
   instructions. The RET from `0x5278f4` has 10 targets (top-2 58%).
2. **Prologue/epilogue push/pop in vregs.** The evaluator's 3 pushes and 3
   pops are 3.0M µops, 1.4% of all µops. All PUSH32/POP32 in the runner's
   programs are 8.8% of all µops. The stores must still reach memory, since
   the memory hash is exact. The pops run in a different program from the
   pushes (the epilogue `0x5278f4` is reached after the callee returns), so
   store-to-load forwarding has no pair to forward within one program.
   Ceiling ≈ the 1.5M pop loads, under 0.7% of µops.
3. **The kind switch `0x527896`.** 336k traversals, 1.89 blocks each, top-1
   54.3%, top-2 97.4%. In a program it is a chain of at most three compare
   branches. A 2-target cache saves at most one compare per traversal:
   about 0.5M µops, 0.2% of µops.
4. **Inlining small leaf callees.** The hot leaves are fold heads.
   CopyRecord (1.03M calls, 8.4% of guest instructions, 110k from the
   evaluator) and Init/FinalizeRecord (4.3%) are head-unsupported (`why=3`,
   the fold op). Inlining them is §39's DFOLD (+0.31%) and the Delphi RTL
   fold-fallback work. That belongs to another lane, so it is not done here.
   The non-fold leaves `0x4ad5e8` and `0x4afdb0` (9 instructions each, 2.2%
   of guest instructions) are already live programs.

### 57.5 Poor-retirement floor A/B (no code change)

The window was 28500..29400 from the 28300 snapshot, `--predictable`,
3 rotated reps, instructions:u medians. Arms: d and d2 (null), pw8 and pw2
(`--uop-poor-work=8`, `=2`). Every arm ran 358,166,311 blocks and 7,223,957
API calls, with the same end frame.

| arm | median | vs d |
|---|---|---|
| d | 482.728G | |
| d2 (null) | 482.518G | −0.04% |
| pw8 | 482.610G | −0.02% |
| pw2 | 482.774G | +0.01% |

castle_gm5 (window 4600..5300 from the 4500 snapshot) gives the same
result. Every arm ran 279,231,919 blocks and 10,352,132 API calls. Medians:
d 182.161G, d2 182.158G, pw8 182.148G (−0.01%), pw2 182.186G (+0.01%).

All the arms sit in the null band. The programs the poor rule retires are
the return landings after a fold helper. They stay threaded because a
threaded RET lands there, and the floor does not change which ones those
are.

### 57.6 castle_gm5: the rewritten AST page is not code churn

The owner asked whether castle's hot AST page, rewritten about 17.5k times
with no byte change (§31, B3), costs invalidations. Over window 4600..5300 it
does not: `--trace-code-writes` totals at batch 4600 and 5300 differ by 5
page invalidations and 5 dropped blocks, with 0 retiring guest code writes
in either run. The page holds data, so each write costs only the code-page
bitmap test and `$page_watch_write_one` (0.18% of Spelunky's profile). An
exact "same bytes do not invalidate" check therefore has no share here.
castle's census has the same shape as Spelunky's: threaded 26.8% of guest
instructions, head-unsupported 34.5% (Delphi record helpers `0x405e4c` and
`0x405be8`), poor 46.5%. Its evaluator `0x4b6b18` switch is top-2 97.9%.

### 57.7 What would move the main thread

The census points at the threaded RET out of a fold helper into a poor
landing block. That is about 40% of threaded enters, and its glue is in
57.2. Taking it needs the fold helpers to run inside the program, which is
DFOLD's shape, without DFOLD's double-checked declines. That is the Delphi
RTL fold-fallback work, which is another lane's. No generic lever measured
here clears the null band. None was landed.

## 58. A churning worker grows its arena into its own code cache (`--uop-opt2 0x40` GROW, default on, 2026-12-18)

Evidence: `scratch/runs/20261218-d2-shared/`.

### 58.1 The waste

Diablo II's Storm worker (thread 2, MPQ decoding) needs about 350 KB of
programs. Its 256 KB slot of `$UOP_THREAD_ARENAS` has a 116 KB code area, so
the CLOCK ring (§38) evicts each program before its next use. In an 8 s town
walk under DirectDraw it evicted 993 of 1,029 installs and spent 568 of its
1,433 ms in the compiler, 357 ms of that in `$uc_form_loop`. The strike rule
(§50) does not help: its regime gate opens at 2,048 evictions, and it would
leave the decoder threaded.

How much arena it needs, as whole-process instructions over the same replay:

| code area | installs of thread 2, boot included | instructions (G) |
|---|---|---|
| 116 KB (the slot) | 1,250 | 124.9 |
| 156 KB (the slot with its tables cut to a 256 KB arena's) | 978 | 122.2 |
| 220 KB | 753 | 119.5 |
| 284 KB | 669 | 117.9 |
| 348 KB | 534 | 116.3 |
| 500 KB | 506 | 116.4 |

Shrinking the 140 KB of tables in a slot is worth about a third of the gain.
Bigger slots for all fifteen workers would get all of it, but the region map
is full, and the 3.75 MB would have to come out of something else.

### 58.2 The rule (07d `$uop_grow_try`, called from `$uop_compile`)

A worker also owns a 768 KB partition of `$THREAD_CACHE_BASE` for threaded
code, and a worker whose loops run in the tier leaves most of it empty:
Storm's decoder uses 179 KB in Diablo II and 104 KB in StarCraft. So:

- A worker on its slot that has evicted 64 programs since its last flush-all
  moves `$THREAD_END` down by 512 KB and makes that its arena: 372 KB of
  code area, with 256 KB left for threaded code. 64 evictions are about one
  turn of a slot (116 KB of programs averaging 1.5 to 2 KB).
- It waits while threaded code reaches within 64 KB of the new end, or while
  the decoder is in its spill slot. A cache flush makes room later.
- It happens once. `$init_thread` sets both bounds afresh for the next
  thread, and clearing the bit puts both back.

Nothing is shared and no memory is added: the arena and the cache belong to
the same instance, so there is no owner to record, release or restore. A
false trigger costs that one worker a recompile of its live programs and a
smaller cache.

The first version lent the worker main's idle 1 MB `$UOP_ARENA` behind an
ownership word. It gave the same instruction count and was dropped: the
census tools of 07j clear that region without asking, and the loan of a
thread that exits outlives it.

### 58.3 Measured

One binary, bit on (0x59) against off (0x19), `--snapshot-retranslate`, the
Diablo II town walk, batches 9820..11820. Box: AMD EPYC VM, one replay at a
time, order on off null null off on, 6 runs an arm; "null" is the off arm
again. CPU is the interpreter's OS thread over the window.

| | on | off | null |
|---|---|---|---|
| DirectDraw, main guest thread (s, mean) | 6.38 | 6.43 | 6.58 |
| DirectDraw, guest workers (s, mean) | **0.84** | 1.39 | 1.43 |
| DirectDraw, all, ms per present mean / p50 / p95 | 35.5 / 31.5 / 57 | 38.4 / 31.5 / 70 | 39.9 / 32.4 / 76 |
| Direct3D, main guest thread (s, mean) | 6.86 | 7.04 | 6.83 |
| Direct3D, guest workers (s, mean) | 0.80 | 0.85 | 0.85 |
| Direct3D, all, ms per present mean / p50 / p95 | 38.0 / 35.0 / 53 | 39.6 / 36.5 / 60 | 38.0 / 35.0 / 60 |

Whole-process instructions on the laptop: DirectDraw 111.55 and 111.43 G on,
118.47 and 118.13 G off (−5.7%); Direct3D 110.43, 110.90 and 110.63 G on,
111.57, 111.22 and 111.35 G off (−0.7%; a first pair went the other way,
104.93 against 103.59).

In Chrome (DirectDraw, 8 s walk, a worker per guest thread, map seed not
fixed, so decoder time is per million blocks it ran):

| | on | off |
|---|---|---|
| decoder ms per million blocks (last 3 arms each) | 22.0, 22.1, 22.0 | 26.6, 34.6, 50.8 |
| programs compiled in the window (last 3 arms each) | 6, 8, 4 | 161, 423, 578 |
| main blocked on a wait, ms, all 8 arms each, mean | 293 (247 to 343) | 368 (245 to 656) |
| p10 fps, all 8 arms each, mean | 21.6 (20.4 to 23.2) | 21.2 (18.9 to 22.5) |

Main does wait for the decoder: in the slowest tenth of frames it is blocked
8 to 27 ms, against under 1 ms in the rest, and the decoder is computing for
most of that. The change lowers the mean wait, but the ranges overlap and one
pair of batches showed no difference, so a shorter wait is **not proven**; p10
**does not move out of its noise**; main's own work is untouched. It is worth
having for the worker CPU, not as an fps gain.

Frames: five of each walk are identical with the bit on and off, in both
renderers, and a snapshot saved with a grown arena loads exactly (plain,
retranslated, and retranslated with the bit off). Over 120 guest seconds of
walking the smaller cache never filled. StarCraft's Storm worker also grows:
same frame, same API count, no gain measured. Native code (V8 and
SpiderMonkey, arm64): `$uop_fast`, `$uop_run`, `$th_uop_enter` and
`$uop_live` have the same size in both builds; the new code runs once per
compile.

Test: `test/test-uop-evict.js`, scenario `grow`.

### LAHF and RDTSC as service ops (`--uop-opt2` 0x80, kind 39, off by default)

07e lowers LAHF (`9F`) and RDTSC (`0F 31`) as op 108 service calls into the
threaded handlers 213 (`th_lahf`) and 426 (`th_rdtsc`). LAHF first writes the
pending flag record to the globals with `$uc_rec`, as SAHF does. Exact on
both clocks (`test/test-uop-compiler.js` cases `opt2-lahf` and `opt2-rdtsc`;
`nobump-mark` now uses DAA, which stays unlowered).

On the Braid city checkpoint it adds +0.7% charged blocks on the block clock
and +1.3% on the branch clock, with no laptop CPU change. The heads it frees
stop at their `ret` instead: they are hot function bodies with no back edge.
The RET exit, not more instruction coverage, is the lever. Evidence:
`scratch/runs/20261220-braid-uop-lahf-rdtsc/`.

### RET exits on the block clock through RETX (2026-12-21)

A RET whose return address no call in the region names used to decline the
whole head off the branch clock. It now compiles when --uop-opt 0x800 RETX
can pop the address and leave to it (`$uc_retx_ok`). That is the threaded
RET's own transfer, so no head appears at the RET and the block clock stays
exact. The deopt-at-RET form still needs the branch clock and otherwise
declines; stamp 8 marks only that form (`$uc_n_retx` != `$uc_n_retd`).
RETX also stopped handing every RET of a secondary thread to threaded code:
only the RET at the thread's return frame (ESP == `$thread_return_slot`)
needs `$th_ret`'s recorder.

Braid city on Boat (block clock, --null-gpu, ABC x3 interleaved): user CPU
median 18.74 s -> 15.50 s (-17.3%). UT2003's msvcr70 qsort driver on the
default clock: cmp-out 114142 -> 519, as on the branch clock. `$uop_fast`:
SpiderMonkey +24 bytes, V8 unchanged. Evidence:
`scratch/runs/20261221-braid-retx-block-clock/`.

## 59. A linear dword search skips to its match (`--uop-opt2 0x100` SCAN, default on, 2026-12-31)

```
H: cmp [p],v ; jz out ; inc i ; add p,4 ; cmp i,n ; jl/jb H
```

L'Abbaye des Morts runs this loop (`0x407a30`, add to a list if absent) about
466k times a frame: 70% of its blocks. The general pattern is in 430 of the
4,040 corpus programs scanned (`scripts/idiom.js` in the run folder). Presence
is not cost: no game but L'Abbaye has been measured to gain.

`$uc_scan_regs` (07e) matches the two blocks: either compare encoding, `inc`
and `add` in either order, distinct registers, no ESP, both blocks whole in the
region. It then puts op 163 SCANSKIP in front of the ordinary code at H.
`$uop_scan_skip` (07d) searches with SIMD, one guest page at a time, and
advances i and p over k passes. It stops before a match, before the last pass
and before the batch budget, so the program's own ops run the pass that leaves.
Exits, flags and faults are therefore theirs, and flags are dead at H because
its `cmp` rewrites them all. It charges 2k blocks, as the passes would. Under
four passes, an unaligned p, or an unmapped page means no skip.

Threaded code is unchanged. Nothing is written and no host call is made.

| | before | after |
|---|---|---|
| that loop, 960 entries, arm64 | 16.3 ns/pass | 0.72 ns/pass |
| call with 1 / 5 / 16 / 64 entries | 114 / 192 / 387 / 1149 ns | 113 / 143 / 147 / 321 ns |
| L'Abbaye in Chrome, median fps | 35.5, 37.5 | 44.4, 44.6 |

The second "before" fps run started under a much higher load average (21.9).
Viriax held 58 fps. Native code, x64 only: `$uop_scan_skip` is 1,600 bytes in V8 and 683 in
SpiderMonkey, with the SIMD compare inline in both; `$uop_run` grew 64 and 59
bytes, `$uop_fast` 0 and 8.

Test: `test/test-uop-scan-skip.js` compares threaded, tier, and tier with the
op: registers, flags and every batch stop, on both clocks.
Evidence: `scratch/runs/20261231-gm-remaining-perf/`.

**Widening the matcher: measured, not built (2026-12-31).** Search-only loops of
some form are in 2,012 of 2,583 distinct corpus programs (string scans, fixed
and register bounds, struct strides; `scratch/runs/20261231-search-loop-census/`).
The one other hot case on record is GTA2's two-key backward search
(`0x4ef8c6`, `0x4ef901`, `0x4ef940`, `0x4ef97b`). In its opening Wild Demo scene
it is 15.5% of guest blocks with the tier off, but only 252,020 passes in 900
batches, about 17k a frame. At an assumed 20 ns a pass that is 0.3-0.4 ms a frame.
L'Abbaye makes 466k a frame. Block share alone is not the test: multiply passes
per frame by the cost of a pass first. A busier GTA2 scene was not measured.
Evidence: `scratch/runs/20261231-gta2-search/`.
