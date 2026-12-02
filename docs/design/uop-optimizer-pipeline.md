# The uop optimizer as one pass stack: value specialisation plus an optimising region pipeline

Status: design only, 2026-11-25. No emulator code is written here. Evidence is in
`scratch/runs/20261125-optimizer-pipeline-design/`. The measurements it builds on
are in `scratch/runs/20261125-fold-arms-bench/` (fold-bench arms A/B/C/D),
`scratch/runs/20261125-spelunky-classic-gameplay-profile/` (Spelunky Classic
gameplay profile and uop census) and `scratch/runs/20261125-uop-sse/` (SSE in
the tier). The tier itself is described in `docs/uop-tier-design.md`. This
document cites that file by section number and does not restate it.

## 0. Thesis and one-paragraph answer

Our compiler optimisations keep measuring neutral because each one has been
tested alone, and most of them only pay when a pass before them has already
run. The clearest case has been measured, on the fold-bench branch (Spelunky
Classic gameplay, x86_64 box, window 29600:32600, null band 0.2 %):

| Arm | What it does | Result |
|---|---|---|
| A | Helper bodies become programs | +0.4 % |
| A+B | Adds seam elision | −3.5 % |
| A+B+C | Adds read-only folding at absolute addresses | −2.4 % |
| D | Hand-written native bodies for the same Delphi RTTI helpers | **−16.2 %** |

D wins because it does five things at once:
- it removes the call/ret round trips and the entry/exit cost;
- it knows the TypeInfo record is constant;
- it resolves the kind ladder;
- it runs the field loop the known number of times;
- it executes `lock inc`/`xchg` natively.

A, B and C each do one of those things, and each needs at least one of the
others first. C cannot fold anything inside `_CopyRecord`, because the address
it would need, `[ecx+6]`, is constant only after ECX is known. ECX is known
only after a lattice carries the caller's `mov ecx,[0x5436f0]` into the inlined
callee. And the callee's facts are per call site only after inlining clones the
callee per site. Today the tier shares one body between call sites (§1.3).

This document designs the passes as one ordered stack, with each dependency
explicit:

1. vocabulary
2. region formation with per-context inlining
3. a constant/copy lattice with read-only folding
4. value specialisation, which seeds the lattice
5. branch folding
6. unrolling
7. memory forwarding
8. residency in locals

It also defines a measurement protocol that only tests a pass with its
prerequisites present: cumulative prefixes, plus leave-one-out from the full
stack. §8 makes the predictions this design stands or falls on, including
which earlier "neutral" verdicts should flip.

## 1. What the tier has today

### 1.1 Shape

- **Engine (07d).** `$uop_fast` and `$uop_run` form one `br_table` loop over a
  program that is *data* in the per-instance arena. There is no runtime wasm
  codegen, which is a hard constraint (`feedback_no_runtime_wasm_codegen`).
  - Operand words are vreg byte addresses. Vregs 0–7 *are* the guest
    registers in `$REGFILE`, so entry and exit move nothing.
  - Temps live in scratch memory.
  - `$uop_fast` makes no call. Any op that needs a call (window miss, GUARD,
    GETCF, BCC, x87/SSE service, MMX) hands back to `$uop_run`, which keeps
    `pc` in a machine register (§8 of the tier doc).
- **Compiler (07e, in WAT).** It is a single forward lowering, not an IR with
  passes:
  1. `$uc_decode` produces 256-byte x86 instruction records, keyed by
     **address** in `UC_HM_INSN`.
  2. `$uc_form_loop` keeps everything reachable from the head that can reach
     it again. It follows calls within `UC_SPAN`.
  3. If that fails, `$uc_form_trace` builds a forward trace of 8–160
     instructions with cut exits (§13, §21.3).
  4. `$uc_build_blocks` builds the blocks.
  5. `$uc_liveness` / `$uc_flow` run the flag dataflow, with merge
     materialisation and first-iteration peeling.
  6. Snapshots are demand-driven and iterated to a fixed point.
  7. The emitter writes a symbolic item stream with deopt stubs, then encodes
     it in three passes.

  Optional sub-passes:
  - `$uc_sp_block`, the push/pop elision of `--aggressive-stack`, opt-in;
  - `$uc_try_mcopy`, which coalesces load/store pairs;
  - jump tables (kind 28), the `FF /2` inline cache (`--uop-icall`, off),
    MMX, native x87 forms, and SSE as handler calls (`--uop-sse`, off).
- **What "passes" exist, by toyvm's list (§4):**
  - promote: implicit, since registers are vregs;
  - flag forwarding (`cmp/test/dec + jcc` to compare-and-branch) and flag
    liveness;
  - window guard hoisting;
  - clock;
  - mcopy and stack elision.

  **There is no value lattice.** `$uc_valof` knows a constant only when the
  operand is an immediate. **There is no branch folding** beyond the flag
  forwarder, **no unrolling** (peeling is the one duplication), **no
  load/store forwarding** in the tier, and **no LICM**.

### 1.2 Guards and side exits

**Guards:**
- **Window GUARD.** A `$g2w_affine_span` proof is made per address stream,
  re-guarded per page and kept across entries under `$UOP_WIN_EPOCH` (§9).
- **Code-page test** for store windows.
- **ICG** is the indirect-call target guard.
- **RET candidate check.** A RET is kept only if
  `$uc_ret_targets` gives it one or two candidate return addresses. It
  compares the popped address and deopts on any other.
- **CHK** before every charged branch.

**Exits:**
- Every exit is a stub that sets EIP and materialises the lazy flag record
  exactly as threaded code would. A failed access exits *before* its effect.
- **Retirement.** A program is retired as "poor" when
  `enters >= 256 && blocks < 2*enters`.
- **Kills.** A code write into any of a program's guest byte ranges
  (`$uop_add_range`, which also marks the pages as code) kills the program.

### 1.3 Calls today: one shared body, return dispatched

The scan follows `E8` calls within span, so a callee's records join the
region **once per address**. A RET returns to at most two candidate addresses
by compare-and-branch. Callee code reached from two call sites is therefore
one body. That is correct, and it is cheap to compile. But any per-call-site
fact meets at the callee entry: `System.Move` is called with ECX = 16 from one
`_CopyRecord` site and ECX = 4 from the other (§3.1), and a lattice over a
shared body sees ⊤. **Per-context cloning is the first structural change the
pipeline needs** (§2, R2). It is not an optimisation in its own right.

Fold-bench's "B, inline small callees" did not inline anything. It steps over
the pending CALL/RET seam ops 79/80/87 in `$uop_fast` when no observer is armed
(`dao_status | pending_armed == 0`). Its −3.5 % is the price of those seams,
which is worth knowing on its own (§8, P-3).

### 1.4 Clock charging

**Branch clock.** Under `--branch-clock`, a batch is a count of executed x86
branches. A program charges one block per branch op (B*, JMP, BCC) and per
threaded block end it replaces. Each charge is preceded by a CHK. When the
budget is gone, the CHK's stub materialises the flags, takes the transfer and
ends in EXITB at the target, so the batch stops on the same instruction with
the tier on or off.

**Historical clock** (the default). It also charges cuts, which depend on
decode history. Features that cannot match it (trace cut exits) are restricted
to the branch clock. Every A/B runs `--branch-clock` in both arms (§8, §13).

### 1.5 What it declines, measured on Spelunky Classic gameplay

From `20261125-spelunky-classic-gameplay-profile/headless/run-b/uop-census.txt`,
window 29600..32600, 398 M threaded block entries:

**Untaken entries, by the head's verdict:**

| Verdict | Share |
|---|---|
| declined: no-backedge | **54.7 %** |
| live | 17.9 % |
| declined: head-unsupported | 9.8 % |
| poor | 8.4 % |
| no-verdict | 7.5 % |
| installed | 1.2 % |
| declined: call-indirect | 0.5 % |

**Unsupported forms in declined scans.** The weight is block entries at the
head:

| Form | Weight | Note |
|---|---|---|
| `ret` | 141 M | 121 M of it is no-backedge |
| `call` | 80 M | |
| `sahf` | 20 M | GML real compares: `fcomp / fnstsw ax / sahf / jcc` |
| `ret imm` | 12 M | |
| `jmp` (as a head) | 7.4 M | |
| `xchg r/m` | 6.8 M | `_LStrAsg` |
| `fs:` forms (`pfx64 mov/push/pop`) | ~9.2 M | Delphi SEH frames |
| `push` | 5.2 M | |
| `lock dec` / `lock inc` / `lock cmpxchg` | ~1.6 M combined | |

**Other counters:**
- 5308 compiles over 1694 heads, **68.1 % of them repeats**, caused by
  verdict-map aliasing. `exe+0x4abf8d` was compiled 471 times.
- Profile buckets:
  - `uop_fast` is 33.0 % of all samples;
  - `th_uop_enter` is 2.4 %, from 87.8 M enters at 48.9 ns self each, the
    most expensive threaded handler per call;
  - `uop_run` is 2.0 %;
  - threaded handlers are 16.3 %;
  - x87 is 10.5 %.
- Guest code split by function:

  | Code | Threaded instructions | uop live blocks |
  |---|---|---|
  | Delphi record RTTI | 33 % | 27 % |
  | GML interpreter | 18 % | 28 % |
  | GM instance core | 22 % | 22 % |
  | Collision | 13 % | 12 % |

**Why the shape is "no-backedge".** The RTTI helpers are called from about 22
sites each. The hot head is the helper entry. Its region has no cycle through
the head, and its final RET has no in-region return candidate, so the trace
is trimmed and declined. Arm A (RET as an exit) fixes the decline, but each
helper then becomes a short program paying ~49 ns to enter. That is the
measured +0.4 %.

## 2. The target pass stack

The passes are grouped by what they produce. Running order and dependency
order differ in one place: value specialisation runs first, to seed the
lattice, but it is *designed* after the lattice, because the lattice is what
picks its keys and makes it worth anything.

```
                         ┌──────────────────────────── vocabulary (lowering coverage) ───────────────────────────┐
                         │ V1 lock/xchg (LOCK_MODE 0)   V2 sahf, fnstsw+sahf+jcc   V3 fs: base   V4 rep ret     │
                         │ V5 SSE native arms (scalar)                                                             │
                         └──────────────┬──────────────────────────────────────────────────────────┬───────────────┘
                                        │ (a region can no longer be broken by these forms)        │
                                        ▼                                                          │
   R1 RET exit (fold-bench A) ──► R2 per-context inlining: records keyed (address, context) ──► R3 seam elision (B)
                                        │  context = call-site chain ≤3 | peel copy | unroll iteration
                                        │  + stack-slot facts (push/pop pairs, callee-saved regs, stack args)
                                        ▼
   S1 value specialisation ═══seeds═══► F1 constant/copy lattice over guest regs, ESP-relative slots, FS base
      (guarded variants, VPROF)            │            ▲                     │
      ▲ keys chosen by F1's                │            │ new facts           ▼
      │ "what-if" (wish list)              ▼            │            F2 read-only memory fold (C generalised:
      └────────────────────────────── C1 branch folding + CFG prune + region re-formation   address is any lattice
                                           │   (iterate R2→F1→F2→C1 to a fixed point, ≤3 rounds)   constant, SMC-guarded)
                                           ▼
                                      C2 unrolling of known-trip-count loops (per-iteration context → F1/F2/C1 again)
                                           │
                                           ▼
                                      M1 store→load forwarding + redundant-load removal (facts by value number;
                                           │   window-disjointness guard; reloaded values become F1 facts)
                                           ▼
                                      C3 dead-flag / dead-snapshot elimination (consumes everything C1/C2/M1 deleted)
                                           │
                                           ▼
                                      E1 residency in wasm locals (last; only if native disasm says vreg traffic dominates)
```

### 2.1 Passes, prerequisites, expected effect

The workload columns are **predicted** effects on the measured window, in
user CPU on the x86_64 box. "Alone" is the pass with nothing above it on
today's tier. "Stacked" is the pass's marginal effect when everything before
it is present. The workloads are:
- SC1, Spelunky Classic tutorial gameplay, 29600:32600;
- SHD, Spelunky Classic HD, gameplay 1-1, 213550:237550 (from the uop-sse run);
- H2/SC, Heroes II demo map 1000:1800 (the control) and StarCraft fast-route
  gameplay.

| Pass | Needs | SC1 alone → stacked | SHD | H2 / SC |
|---|---|---|---|---|
| V1 lock/xchg plain RMW while `$LOCK_MODE == 0` | none | ~0 → −1..−2 % (LStrAsg/LStrClr bodies stay in a program) | 0..−1 % | 0 / 0 |
| V2 `sahf`, `fnstsw ax+sahf+jcc` → x87 compare-branch | x87 natives (have) | −0.5 → −1..−2 % (20 M weight of GML real compares) | small | 0 / 0 |
| V3 `fs:` forms (base = per-instance constant) | none | ~0 → −0.5 % (SEH frames in Delphi try/finally) | small | 0 |
| V4 `rep ret` | none | ~0 | ~0 | 0 |
| V5 SSE scalar native arms (movss/movsd, cvtss2sd/cvtsd2ss/cvtsi2ss, add/sub/mul/div sd/ss, comis* → branch) | `--uop-sse` coverage (have) | n/a | **−3..−6 %** on top of −4.6 % | 0 |
| R1 RET exit | none | +0.4 % measured → prerequisite | 0..−1 % | ±0.5 % |
| R2 per-context inlining + stack-slot facts | R1, V1 | **+1..+3 % alone** (compile cost, bigger programs) → −2..−4 % (enters per x86 insn drop ≥30 %) | −1..−3 % | 0 / −1..−3 % (Storm call chains) |
| R3 seam elision | R2 | −3.1 % measured (A+B − A) → −2..−3 % | −1 % | 0 |
| F1 lattice | R2 | ~0 alone (no consumer) | ~0 | 0 |
| F2 RO fold | F1 | −0.5 % (absolute only, as C) → **−4..−7 %** with F1 | −0..−1 % | 0 |
| S1 value specialisation | F1, F2, C1 | ~0 alone → −1..−3 % (helper heads entered from threaded code) | 0..−1 % | 0 |
| C1 branch folding / prune | F1/F2 (+S1) | ~0 alone → −2..−4 % (RTTI kind ladders, Move size ladder) | small | 0 |
| C2 unrolling (trip ≤ 8) | C1, F1 | ~0 alone → −1..−3 % (field loop, Move qword loop) | small | 0 |
| M1 STLF / redundant loads | F1 (value numbers), windows | ~0 alone (toyvm: loads −28..−42 %, time flat) → −0.5..−1.5 % | −0.5 % | 0 / −0.5 % |
| C3 dead flags / snapshots | C1, C2 | 0 → −0.5 % | 0 | 0 |
| E1 residency in locals | all | toyvm +14..22 % on loops; predicted −1..−3 % here | −1..−3 % | −1 % |
| **Full stack** | | **−10..−14 %** (D alone: −16.2 %; full stack + D: −17..−19 %) | **−6..−10 %** (incl. V5) | H2 within null band; SC −2..−5 % |

Each prerequisite edge in the diagram has a concrete reason:

- **V → R.** An unsupported instruction ends the region. `_LStrAsg` contains
  `lock inc` and `xchg`, so without V1 a region rooted at `_CopyRecord`
  stops at its first string field. `_FinalizeArray` calls `_LStrClr`
  (`lock dec`).
- **R1 → R2.** A callee-rooted region needs a RET that may leave the program.
  Without R1, a helper head declines no-backedge, and an inlined callee has to
  return into the region.
- **R2 → F1.** Facts are per context. A shared callee body meets the
  constants of its call sites into ⊤ (§1.3). R2 also brings the stack-slot
  facts. Every Delphi helper opens with `push ebx/esi/edi` and closes with the
  matching pops, and Delphi's register convention passes the first three
  arguments in EAX/EDX/ECX. A callee-saved register pushed and popped around
  an inlined body is a fact the lattice must see through.
- **F1 → F2.** C folds a load only when its address is a bare disp32. Inside
  the helpers every RTTI read is `[reg + k]` (`mov cl,[edx+0x1]`,
  `mov edi,[ecx+edx+6]`, `mov ebp,[edi-4]`). It becomes `[const]` only from
  F1.
- **F2 → F1 (cycle).** A folded load produces a new constant, such as the
  field count, the field typeinfo pointer or the field offset. That is a new
  fact. F1 and F2 are one fixed-point iteration, not two passes.
- **F1/F2 → C1.** `cmp al,0x0a / jz` folds only when AL is known.
- **C1 → R2 (re-formation).** Pruned arms free scan and record budget
  (`UC_MAX_SCAN` 600, `UC_MAX_LOOP` 400) that the dead ladder arms were
  using. The region is formed again over the live CFG. Bounded to three
  rounds.
- **C1 → C2.** A trip count is known only when the loop's entry test and
  bound are folded. Unrolling then gives each iteration its own context, so
  F1/F2/C1 run again per iteration. That is where field i's kind and offset
  become constants.
- **F1 → S1.** The lattice's symbolic element `entry(r) + k` says which
  entry inputs would unlock folds. That is how S1 picks keys (§3.2). Without
  the lattice, specialisation has no consumer.
- **F1 → M1.** Forwarding compares addresses by value number, which F1
  provides. M1 also feeds F1: a stack argument stored and reloaded becomes a
  fact.
- **C1/C2/M1 → C3.** Flag producers whose only consumer was a folded branch
  die. Snapshots demanded by exits that no longer exist die.
- **everything → E1.** Residency is worth doing only on what remains. toyvm
  measured +14..22 % on loops and a store-forward stall on narrow writes
  (`project_toyvm_resident_vregs`), so it goes last and is gated by native
  disassembly.

### 2.2 Worked example: `_CopyRecord(RValue)` through the stack

The bytes are in `static/rtti-helpers.asm`, `static/copyrecord-callsites.asm`
and `static/typeinfo-bytes.txt` of this run. Every caller does
`mov ecx,[0x5436f0]` (`8b 0d f0 36 54 00`) and then `call 0x40674c`.

The TypeInfo record at 0x5436f4 is in `.text`, a non-writable section:
- `0e` = tkRecord;
- `06 'RValue'` = the name;
- `18 00 00 00` = size 24;
- `01 00 00 00` = 1 field;
- `cc 10 40 00` = the field's PPTypeInfo, where `[0x4010cc]` = 0x4010d0, the
  tkLString `string`;
- `10 00 00 00` = the field's offset, 16.

| Step | Pass | What becomes known or disappears |
|---|---|---|
| 1 | F2 (as C today) | `ecx = [0x5436f0]` folds to 0x5436f4 |
| 2 | R2 | the call is inlined into the caller's context. Without R2 the fact stops at the call |
| 3 | F1+F2 | `al=[ecx+1]`=6, `edi=ecx+6+0xa`=0x543704, `ebp=[edi-4]`=1 (count), `ecx=[edi-8]`=0x18 (size), `ecx=[edi+4]`=0x10 (offset). Five loads fold |
| 4 | C1 | `sub ecx,eax / jle` (16 > 0) folds. `System.Move` is called with ECX=16, a per-context constant |
| 5 | R2+F1+C1 in Move | `cmp ecx,0x20 / ja` and `sub ecx,8 / jg` fold. The `jmp [0x403100+ecx*4]` is never reached for 16. The FILD/FISTP qword copy at 0x4030bd remains, with its count known |
| 6 | F1+F2+C1 | `edx=[[edi]]`=0x4010d0, `cl=[edx]`=0x0a: the 7-way kind ladder (`cmp cl,0xa..0x11`) folds to the tkLString arm 0x4067b7 |
| 7 | R2+V1 | `_LStrAsg` is inlined. Its refcount tests, `lock inc` and `xchg` stay, because they are data |
| 8 | C1+C2 | `dec ebp / jnz 0x406766` with EBP=1: the loop runs once and the back edge disappears |
| 9 | F1+C1 | tail: `ecx = 24 − (16+4)` = 4 > 0, so `System.Move(…, 4)` takes Move's small-size arm, folded the same way |
| 10 | R2 stack facts | the four callee-saved `push`es and `pop`s around the body become slot facts, spilled only at exits |

**What remains:** two qword loads and stores (Move 16), one dword copy
(Move 4), `_LStrAsg`'s ~10 data-dependent ops, the RET guard, and the charge
for the branches the body would have executed.

**What threaded code ran:** ~55 instructions with ~12 branch ends, three
calls and three returns.

That residue is D's native body, derived without a signature. The same chain
applies to `_FinalizeRecord`, which reaches FinalizeArray with EDX=0x4010d0
and ECX=1 (the 93.6 % case), so it folds to "`_LStrClr(rec+16)`". It also
applies to `_InitializeRecord`.

## 3. Value specialisation

### 3.1 Why both mechanisms, specialisation and context constants

`scripts/arg-profile.js` reads fold-bench's passive `--count-census` logs
(window from batch 29600). The values are the register at helper entry,
keyed with the return address. Output in `arg-profile.txt`:

| Helper | Reg | Calls | Top-1 value (share, call sites) | Top-2 cum. |
|---|---|---|---|---|
| `_CopyRecord` | ECX (TypeInfo) | 420,164 | 0x5436f4 **97.7 %** (22 sites) | 100 % |
| `_FinalizeRecord` | EDX (TypeInfo) | 670,634 | 0x5436f4 **98.5 %** (21 sites) | 100 % |
| `_FinalizeArray` | EDX (elem TypeInfo) | 706,051 | 0x4010d0 **93.6 %** (1 site) | 100 % |
| `_InitializeRecord` | EDX | 681,763 | 0x4010d0 93.4 % (1 site) | 100 % |
| `System.Move` | ECX (count) | 842,828 | 0x10 51.0 % (2 sites), 0x4 48.7 % (1 site) | 99.7 % |

Two lessons for the design:

1. **The outer helpers are monomorphic across many call sites.**
   `_CopyRecord` takes the same TypeInfo from 22 sites. One guarded variant at
   the callee head serves every caller entering from threaded code. Cloning
   `_CopyRecord` into 22 caller regions would multiply compile work for no
   new fact.
2. **The inner callees are polymorphic per callee but monomorphic per call
   site.** `System.Move` is 51/49 % between 16 and 4, and each value comes
   from one call site inside `_CopyRecord`. Specialising Move at its head
   would need two variants and two guards. R2's per-context clone gets both
   values from the lattice with **zero** guards.

**Design rule: specialise at program heads, propagate inside programs.** A
guard is paid once, at the boundary where threaded code enters. Inside a
program, the lattice carries everything.

The census also shows what *not* to key on. `_LStrAsg`'s ECX is 0x0a in
98.2 % of calls, but that is the kind byte CopyRecord left in CL; LStrAsg
writes ECX before reading it. `_LStrClr`'s EDX is 6, also dead. A
profile-first design would waste variants on both. So the compiler, not the
profiler, picks the keys (§3.2).

### 3.2 Where profiles come from, and keying

**1. Wish list at tier-1 compile.** When a head compiles for the first time
(tier 1, no specialisation), F1 runs with every entry input symbolic:
- EAX..EDI as `entry(r)`;
- the first four dwords above the return address as `entry([esp+4k])`.

Every load, branch, jump-table index or loop bound whose operand is
`entry(x) + k`, or is derived from such a value through folds, is charged to
input x, with a weight:

| Event | Weight |
|---|---|
| a load at `entry(x) + k` that would fold if x pointed into a read-only image section | 1 |
| a branch | 2 |
| a loop bound | 4 × the static body size |

Inputs with weight ≥ 4 make the **wish list**: at most two inputs, in weight
order. The analysis is static and costs one extra lattice run.

**2. VPROF in the tier-1 program.** If the wish list is non-empty, the tier-1
program begins with one `VPROF` op per wish-list input.
- The op updates a 4-entry value sketch in the program header: Misra–Gries
  counters over (value, count), plus an `other` count.
- It costs two loads, a compare chain of at most 4 and one store per entry.
- This is the "cheap counter". It sits at the callee **entry**, not at each
  call site, because the entry is where the guard will go. The return address
  may be recorded as a fifth word, but only for the census tool.
- VPROF is a fast-path op with no call, so it costs `$uop_fast` nothing.

**3. Tier 2.** After `V` profiled entries (default 256), the head recompiles.
- **Key.** A value becomes a variant key when its share is ≥ 1/8 and
  re-running F1/F2/C1/C2 with it bound would delete at least `G` dynamic ops
  per entry (default 6 uops, or any loop trip or kind ladder).
- **Variant identity** is `(head eip, input location, value)`, with at most
  two inputs per variant. Value equality is exact. Equality alone is enough,
  because the folds come from the value pointing into read-only memory.

### 3.3 Guards, layout, cap

- **One compound program per head.** The layout is
  `[header][key dispatch][variant 1][variant 2][variant 3][generic]`, with
  one window table and one range set for all of them.
- **Guard.** The dispatch is a chain of existing ops: `BNE reg, pool(k) →
  next`. That is two loads and one compare per key, about 3–4 native
  instructions on the fast path, and needs no new op.
  - Variants live in **one** program because a jump into another program
    would skip that program's enter-op epoch check (§9). The compound layout
    avoids new engine mechanics entirely.
- **Cap.** Three variants plus generic, which Spelunky needs at most (two
  values cover ≥ 99.7 % on every helper above). The compound program must also
  fit `uop_code_bytes / 4` (decline 24). A head that would need more is
  **megamorphic**:
  - it keeps the generic body only;
  - it is marked so VPROF is not re-armed;
  - this mirrors `--uop-icg-mega` (§23.4).
- **Guard-failure accounting.** Each variant entry and the generic
  fallthrough get a counter in the header. If, after 4096 entries, the
  generic share exceeds 50 %, the head re-profiles once, then goes
  megamorphic.

### 3.4 Invalidation

**Code writes.** A specialised variant depends on code bytes, exactly like
today's programs, so the existing range kill covers it.

**Read-only data.**
- Every read-only dword F2 folded, in any variant, is registered as a
  program range. This is fold-bench C's soundness rule, kept: soundness rests
  on the write-kill, never on the section flag.
- Ranges are coalesced per contiguous run, so one TypeInfo record is one
  range, not five. That keeps `UOP_RANGES_MAX` (decline 25) from binding.
- `$uop_add_range` marks those pages as code, so a store to them takes
  `$code_write_hit` and kills the compound program.
- Read-only pages are written only after `VirtualProtect`, so the cost on
  writable data stays nil.

**Mapping and protection changes.**
- An unmap or protection change of a page holding folded data is not a store,
  so it does not trip the range kill.
- The `$guest_page_clear_range` path and VirtualProtect on image pages must
  kill programs with ranges there. Today they only bump the window epoch.
- A page made writable by VirtualProtect is also removed from F2's
  foldable set for the rest of the run.

**Profiles.** These are hints, not premises. A stale profile costs guard
failures, never correctness.

**Code flush** (`uop_flush`). Variants die with their program. The head
re-profiles from tier 1 next time, which is cheap compared to correctness
risk.

## 4. Exactness

### 4.1 The clock: charge the block ends the body would have executed

Fold-bench D made a native helper exact under `--branch-clock`:
- every native path charges the branch ends its body would have executed;
- a partial path charges up to its resume point;
- a path the budget cannot pay for falls back to the body's first instruction.

The general form for an optimised program:

- **Segments.** A *segment* is a maximal run of the optimised program with
  no runtime branch and no exit. Branches folded by C1, back edges removed by
  C2, and inlined CALL/RET/JMP all live *inside* segments.
- **Charge per segment.** The charge `C(s)` is the number of block ends the
  threaded execution of the same x86 path would charge:
  - every executed x86 Jcc/JMP/CALL/RET and every resolved loop trip;
  - under the historical clock, also every cut the tier's per-instruction
    block-end model (`$uc_block_ends`) places on that path.

  `C(s)` is a compile-time constant. Folding removes *work*, never *charge*.
- **Emission.** One `CHK n` at segment entry, then one `BUDGET n`. A runtime
  branch that remains still charges itself as today.
- **Running out mid-segment.** If the budget left is below `n`, the CHK stub
  exits to the **segment's entry instruction** in the state the threaded code
  would have there, and threaded code runs the segment. It stops at the exact
  transfer where the budget runs out.
  - This is D's "a path the budget cannot pay for falls back", generalised.
  - It is exact by construction, because a segment entry is always a precise
    x86 instruction boundary with a materialisable state (§4.2).
  - It costs at most one deopt per batch.
- **Per-budget exactness test.** For every unit-test program, run batches cut
  at every budget `1 .. blocks + 1`. Registers, flags, memory hash and EIP
  must be identical to threaded code. That is `test-fold-arms.js`'s check,
  promoted to a property of the optimiser.
- **Which clock.** A pass computes `C(s)` from the same block-end model the
  tier uses today, so it is exact under whichever clock the tier is exact
  under. Wherever today's tier restricts a feature to `--branch-clock` (trace
  cut exits), the new passes inherit the restriction.

### 4.2 Precise side-exit state

**Registers.** The core invariant: **the optimiser removes computation, never
a guest-visible write.**
- Vregs 0–7 are the guest registers, so every guest register write still
  lands.
- A constant-folded write becomes `MOVI r, k`.
- An unrolled induction variable is written with its per-iteration constant
  before any exit of that iteration.
- So every stub sees architected registers without reconstruction. A future
  write-sinking pass would need a per-stub materialisation list. The existing
  demand-snapshot machinery is the model for one.

**Flags.**
- A folded compare whose flags are live at an exit gets its record
  materialised in the stub from pooled constants. The REC operands are
  vregs, and constants are pool vregs already.
- Folded `sahf`: the stub materialises what `sahf` writes (SF, ZF, AF, PF,
  CF from AH) on top of the lazy state, as the threaded `$th_sahf` does.

**Stack.**
- Push/pop pairs elided by R2's slot facts spill at every exit they span.
  `$uc_spill_at` already does this for `--aggressive-stack`.
- An inlined CALL still writes its return address to the guest stack, unless
  an elided pair spills it at exits.
- An inlined RET checks the popped address against its context's return
  address, and deopts on any other.

**Memory.**
- M1 removes loads, never stores.
- No dead-store elimination of guest memory is in scope, except stack
  push/pop pairs.

**Faults.**
- A folded read-only load cannot fault: its page was mapped at compile time,
  and an unmap kills the program (§3.4).
- Each remaining memory access keeps its own deopt stub. That includes each
  unrolled copy, whose stub writes its iteration's constants first.
- `#DE`, window misses and ICG mismatches work as today.

**Locks.** V1 lowers `lock inc/dec/add/xadd/cmpxchg [m]` and `xchg [m],r` to
plain read-modify-write.
- This is exactly what threaded code does when `$LOCK_MODE == 0`: the
  cooperative scheduler interleaves instances only at slice boundaries, so the
  ordinary handlers run (05-alu.wat, handler 499 comment).
- The program records the `$LOCK_MODE` it was compiled under, and the enter
  op compares it, a single global load.
- Under `$LOCK_MODE == 1` (Worker threads), V1 declines in phase 1. Phase 2
  is a CAS op over the aligned qword, the same as handler 499, with
  split-lock fallback to the service path.

### 4.3 Self-modifying code and threads

**Self-modifying code.**
- A compound program's ranges cover:
  - every x86 byte of every context, including all inlined callee bodies and
    each unrolled copy's source bytes;
  - every folded read-only dword.
- A write to any of them kills all variants together.
- A region that stores to a constant address inside its own bytes is refused
  at build time, as toyvm's `patchesItself` refuses it.

**Threads.**
- Arenas, compiled programs and VPROF sketches are per instance. The compile
  scratch is shared under the existing try-lock.
- Cross-instance invalidation of folded data follows the same path as code
  writes today: the shared code-page bitmap, plus the writer's
  `$uop_code_write`.
- **Open item to verify before stage 5:** check that a Worker's store into a
  folded page kills another instance's programs, not only its own. If it does
  not, F2 is restricted to `$LOCK_MODE == 0` until it does. The §3 gap in
  `docs/uop-tier-design.md` (another instance modifying code *during* a run)
  applies to folded data too, and is documented the same way.
- **Answer (as built, §10): no.** `$uop_code_write` walks only the writing
  instance's range table. Every guest thread is its own instance, Worker or
  cooperative, each with its own arena and ranges. The shared code-page
  bitmap only makes the writer *look*; it never reaches another instance's
  programs.
  - **First build (superseded):** F2 folded only while one instance existed
    (`$UOP_MULTI_INST`, set by `init_thread`). That rule silently made F2
    fold **nothing** on any app that starts a thread at init -- Spelunky
    Classic does, and the thread never even enters a program (§10.7).
  - **As built now:** a shared fold epoch (`$UOP_FOLD_EPOCH`) and a shared
    4096-bit set of folded pages (`$UOP_FOLD_PAGES`, marked at install).
    Every instance's `$invalidate_code_range`, VirtualProtect and page
    release calls `$uop_fold_hit`, which bumps the epoch when the range
    touches a page in the set. A folded program records the epoch it read
    its dwords under (read before lowering) in its assumption block; stamp 4
    drops it at the next entry when the epoch has moved. F2 still requires
    `$LOCK_MODE == 0` (stamp 1): instances then interleave only between
    batches and a program never spans a batch, so the drop is exact.

**Determinism.** Every compile decision depends on entry counts and guest
bytes, never on wall time, so headless runs stay deterministic per arm. They
are not identical across arms (§5.3).

## 5. Measurement plan

### 5.1 Arms: cumulative, leave-one-out, oracle, null

- **One build for all arms.** Every pass is a bit in one flag,
  `--uop-opt=MASK`, inherited by workers. All arms run **one wasm module**
  (one SHA-256), so build variance cannot enter. `MASK=0` must emit
  byte-identical programs to today's tier. The gate is a program-hash
  equality test over the `test-uop-compiler.js` corpus and the Spelunky
  census heads.
- **Cumulative arms.** The arms follow dependency order:
  - S0 = today;
  - S1 = +V1..V4+R1;
  - S2 = +R2+R3;
  - S3 = +F1+F2;
  - S4 = +C1;
  - S5 = +C2;
  - S6 = +S1 (specialisation);
  - S7 = +M1+C3;
  - S8 = +V5;
  - S9 = +E1.
- **Leave-one-out from the full stack.** For each pass P, run full − P.
  There are two variants, and both are reported:
  - **pure LOO:** dependents still run on weaker input, which is the number
    the user asked for;
  - **closure LOO:** P and everything that needs it are off, which shows how
    much P is an enabler.
- **Oracle and null.** D (fold-bench's known-routine arm) runs alone and on
  top of the full stack, which measures overlap. Two control arms give the
  null band.
- **Smoke screen.** Single-pass arms are run only as a smoke screen. Their
  numbers are not verdicts, which is the trap this plan exists to avoid.

### 5.2 Ledger, not uop counts

Fewer uops is not a time proxy:
- toyvm: −18 % µops, run time flat;
- CMP+Jcc: one dispatch less per site, neutral;
- page compile: 30 M lookups less, dead even.

A pass is credited for what it deletes from the work that does cost time:
- dynamic **memory loads and stores** executed by the program;
- **enters + exits**, at ~49 ns per enter on Spelunky;
- **service calls**, meaning `$uop_run` handbacks: x87/SSE/MMX service and
  window misses;
- **charged branches** that remain as runtime ops.

The ledger comes from a **counting run** with `--uop-census` plus the new
per-program engine counters, which are compiled in but off by default. It is
never taken from the timed run. Each arm's ledger delta must be monotone in
the cumulative sequence. A pass that deletes nothing in its stacked position
is not timed further.

### 5.3 Box protocol

- **One disposable ascii.dev box per sweep, created by the main session.**
  Subagent box creation is denied (`reference_ascii_bench_box`).
  - Clone from the public remote; do not upload the tree.
  - rsync only gitignored assets: Spelunky, `test/binaries/dlls` for HD, and
    StarCraft's assets.
  - Delete the box with `X-Ascii-Confirm-Delete` at the end.
- **Fixed work.** `--branch-clock` in every arm, and fixed batch windows:
  - Spelunky Classic 29600:32600 (band 0.2 %) and 21000:29000 (band 3.9 %),
    `--d3d9-gps=null`, route from fold-bench `scripts/fold-sweep.sh`;
  - Spelunky HD 213550:237550 (band 1.5 %);
  - Heroes II 1000:1800 (band 0.7 %);
  - StarCraft fast route in-mission.
- **Rounds.** Five alternating rounds, arm order rotated per round. The
  statistic is median user CPU over the window (`--cpu-window`). The null
  band is |ctl − null| on the same box.
- **Exactness per arm.** API call count, batches and presents must be
  identical to control. Frames must be md5-identical within the box, from a
  separate frames pass with the software executor, as fold-bench did. A
  mismatch voids the arm. Frames are not compared across machines.
- **Decision rule.** A pass ships default-on only if:
  - its closure-LOO from the full stack is outside the null band on at least
    one workload;
  - no workload regresses outside its band, and Heroes II is the control.

### 5.4 Native disassembly (CLAUDE.md requirement)

For every stage that adds or changes engine ops (VPROF, the guard chain, V1's
RMW arms, V2's x87 compare-branch, V5's SSE arms, KCALL, E1's local-slot
variants), and for `$uop_fast` after each stage:

- Capture `tools/wasm-native.js --engine=v8` and `--engine=sm` on:
  - the laptop (arm64);
  - the box (x86_64, `OBJDUMP=/usr/bin/objdump`).
- Compare against the same capture of the control module, using the same
  function indices from the named wasm.
- Check:
  - `$pc` and `$budget` stay in registers, with zero stack references in the
    loop (§8 of the tier doc);
  - no new spills;
  - per-op instruction counts for the new arms;
  - no `call` added to `$uop_fast`. Two calling arms were enough to make Ion
    spill `$pc` in toyvm E1.
- Record module hashes, engine versions and tiers. Fold-bench noted d8 15.4
  and 16.0 against node's V8 13.6. That is a version mismatch, and it must be
  reported explicitly, not silently mixed.
- Disassembly shows structure. Time attribution comes from `--cpu-prof`
  buckets.

## 6. Staged implementation plan

Every stage lands behind its `--uop-opt` bits, default off. Each has unit
tests in `test/test-uop-opt.js`, a generalisation of `test-fold-arms.js`: a
differential against threaded code, plus a per-budget exactness sweep.

| Stage | Content | Reuse | Exit criteria |
|---|---|---|---|
| **0 Hygiene** | Fix verdict-map aliasing. Add the `--uop-opt` mask and the per-program ledger counters (census-only). | — | Spelunky repeat compiles 68 % → < 15 %; `MASK=0` program hashes identical; ledger printed by `tools/uop-census.js` |
| **1 Vocabulary + R1** | V1 (LOCK_MODE 0), V2 (`sahf`, fused `fnstsw/sahf/jcc`), V3 (`fs:` base constant per instance), V4 (`rep ret`), R1 | **A verbatim:** `rep ret` decode; RET-without-candidate exit as GOTO to the deopt stub with the bd4c09da0 clock fix | Declines in the Spelunky census: `ret`/`xchg`/`lock`/`sahf`/`fs:` rows → ~0; API/frames identical; box numbers recorded, not gated |
| **2 Contexts (R2) + R3** | Records keyed `(address, context)`; peeling re-expressed as a context; inline clone budget; stack-slot facts (promote `$uc_sp_block`'s analysis); seam elision decided at compile time (entry guard on `dao_status/pending_armed`) | **B's** runtime seam step stays as the fallback path | `_CopyRecord` and `_FinalizeRecord` compile as one program each, callees cloned; enters per x86 insn ↓ ≥ 30 % vs S1; per-budget exactness on all cases |
| **3 Lattice F1 + RO fold F2** | Forward dataflow over contexts, with an element per reg/slot of ⊥, const k, `entry(x)+k`, ⊤; F2 on any lattice-constant address | **C's** `$uc_ro_addr` section walk and range-registration rule; the fold table grows from 4 globals to a scratch array, ranges coalesced | Folded loads per program on the Spelunky helpers match the hand trace in §2.2 (5 in `_CopyRecord` per field); unmap/protect kill tests |
| **4 Branch fold C1 + re-formation** | Resolve Jcc / jump-table index; prune; re-form (≤ 3 rounds); segment charges | **D's** branch-count tables, as the oracle for `C(s)` | Kind ladders folded; per-budget exactness; compile µs per head within 2× of S0 |
| **5 Unroll C2** | Full unroll of trip ≤ 8 with body ≤ 64 insns; each iteration a context | — | `_CopyRecord(RValue)` residue = §2.2's list; Move(16)/Move(4) fixed copies |
| **6 Specialisation S1** | Wish list, VPROF, compound program, guard chain, megamorphic marking, invalidation | `--count-census` as the cross-check for VPROF sketches | ≥ 90 % of `_CopyRecord`/`_FinalizeRecord` entries take a variant; guard-failure share reported |
| **— Sweep 1** | Box: cumulative S0..S6, LOO, D oracle, null | fold-bench `scripts/` harness | §8 predictions P-1..P-6 confirmed or refuted |
| **7 Memory M1 + C3** | STLF / redundant loads by value number; `sdisj`-style window-disjointness guard; dead flags/snapshots over the folded program | — | Ledger loads ↓; frames identical |
| **8 SSE native V5** | Native arms for the hot scalar forms (`movss` rm/mr, `cvtss2sd`, `cvtps2pd`, `cvtsi2ss`, `comisd` → branch, add/sub/mul sd) over the XMM file in memory, service path as fallback (like x87 91–107) | uop-sse's SSER/SSEM as the fallback | Spelunky HD service calls ↓ ≥ 80 %; bit-exact against 06c on the uop-sse equivalence tests |
| **9 Residency E1** | Only if stage-8 disassembly shows vreg load/store dominating `$uop_fast`; a fixed build-time set of local-slot op variants (toyvm's corpus-union idea), full-width only (no narrow store into a 32-bit-read slot) | toyvm `allRP` model | Native: fewer memory ops per register uop with no spill; box: outside band, or drop it |
| **10 Known-routine integration** | KCALL op and summaries (§7) | D as the first client | Full stack + D ≥ max(full stack, D) |
| **— Sweep 2** | Full cumulative + LOO across all four workloads | | Default-on decision per pass |

## 7. Boundary with the known-routine (FLIRT-style) framework

`docs/design/known-routine-framework.md` is being written by another agent
and is not on main yet, so this section proposes the interface rather than
quoting it.

**Division of labour.**
- **The known-routine framework:** routines identified by signature, whose
  behaviour is fixed by a library's contract and whose cost is dominated by
  data-dependent work. Examples: `System.Move` of unknown size, `_LStrCmp`,
  memcpy/memset/strlen, CRT math, FastMM.
  - Each gets a native WAT body with a declared clock charge function, as D
    has.
  - The pipeline cannot beat a native body on data-dependent loops.
- **The pipeline:** everything else, *and* library routines whose cost is
  interpreting constant arguments. The RTTI walkers are the overlap case.
  With the typeinfo constant, the pipeline derives D's residue generically
  (§2.2), and it does so for any Delphi version or Game Maker build, not only
  the signature-matched one. D needed a callee-bytes check because metrojd
  links a different Move under the same CopyRecord.

**The interface the pipeline needs, so that the two compose instead of
overlapping.** Fold-bench measured an overlap: D −16.2 %, D + A+B+C −17.2 %.
Part of the reason is that D's helper addresses are `$uc_unsup` to the tier,
so every program ends at them. The proposal:

1. **A claimed routine is an op, not an exit.** A call to a claimed entry
   lowers to `KCALL id` with these properties:
   - it is a service op, so the handback costs nothing on the fast path;
   - it charges the routine's declared clock function;
   - its summary is declared: registers read and clobbered, flags written,
     memory read and written (by argument), whether it may free, call out or
     fault.

   The region continues after it. That removes the region break D causes
   today.
2. **Pure summaries feed the lattice.** A known routine marked pure on
   read-only input (`strlen` of a read-only string, a CRC table lookup) may
   be folded by F1/F2 to a constant at compile time.
3. **Precedence at a call site.** When both could apply:
   - if C1/C2 can fold the routine's control flow with the context's
     constants, so that the inlined residue has no loop and no more than 16
     uops, the pipeline inlines it;
   - otherwise the claimed routine's KCALL is used.

   This is decided per call site, at compile time. Both outcomes are
   measurable, as arm "pipeline" against "D" against "both" (§5.1).
4. **Clock contract.** Both sides use §4.1's rule. A KCALL that cannot pay its
   charge falls back to the guest body's first instruction.

## 8. Risks and testable predictions

### 8.1 Predictions, including which earlier verdicts flip

The workloads are Spelunky Classic (SC1), Spelunky HD (SHD), Heroes II (H2)
and StarCraft (SC). Each prediction is checked by the §5 sweep. A miss
refutes the stated mechanism.

| # | Prediction | Earlier verdict | Flips? |
|---|---|---|---|
| P-1 | R1 (fold-bench A) is +0.4 % alone, but closure-LOO of R1 from the full stack loses **≥ 2/3** of the full stack's SC1 gain | A neutral | **Yes**: A is a prerequisite, not a lever |
| P-2 | RO folding: fold-bench C made 2,261 static folds and measured ≈ 0 (A+B+C − A+B = +1.1 %). With F1, folds on SC1's hot heads grow **≥ 10×**, and pure-LOO of F2 from the full stack costs **≥ 4 points** on SC1 | C neutral | **Yes** |
| P-3 | Seam elision (B) keeps its −3 % in the stack (it is independent). R2's cloning makes most seams compile-time-absent, so pure-LOO(R3) shrinks to **≤ 1.5 %** | B positive | No (shrinks) |
| P-4 | Entry cost. toyvm priced the round trip at ~1 %. In the main emulator `th_uop_enter` is 2.4 % of SC1 samples (87.8 M enters). After R2, enters per x86 insn fall **≥ 30 %** vs S1, and `th_uop_enter + uop_run` self time falls by **≥ 1.5 points** | uop entry "~1 %" | **Partly**: entry is a lever for call-chain code, through inlining, not chaining |
| P-5 | Full stack without D is **−10..−14 %** on SC1 29600:32600 (D alone −16.2 %). Full stack + D is −17..−19 %. Pure-LOO of D from (full + D) is **< 6 points**: the pipeline makes most of D redundant | D −16 %, A+B+C −2.4 % | **Yes** for A+B+C as a family |
| P-6 | Specialisation S1 is worth −1..−3 % on SC1 in the stack and ~0 alone. Its gain comes only from helper heads entered by threaded code; heads inlined into caller programs get their constants from contexts | (new) | — |
| P-7 | Load forwarding (M1) cuts executed loads by ≥ 15 % on SC1 programs, but its time effect alone stays inside the band (toyvm: loads −28..−42 %, time flat). In the stack its pure-LOO is ≤ 1.5 %, and any gain comes from facts it feeds F1, visible as fewer folds when M1 is off | toyvm load forwarding flat | **No** (stays small) |
| P-8 | CMP+Jcc fusion (threaded) and next-dispatch stay neutral or negative. They delete dispatches, not memory traffic, entries, service calls or charged work. This design does not resurrect them | neutral / negative | **No** |
| P-9 | Page compile stays dead even. The pipeline acts inside programs, not on lookups | dead even | **No** |
| P-10 | SSE: V5 native arms on top of `--uop-sse` give a further **−3..−6 %** on SHD gameplay. `uop_sse_svcs` falls ≥ 80 % | uop-sse −4.6 % (coverage only) | **Extends** |
| P-11 | Residency in locals (E1) at the end of the stack is −1..−3 % on SC1 and SHD, and has no effect on narrow-register code if full-width only | toyvm slots "not the lever" | **No** (small, as toyvm said) |
| P-12 | Heroes II stays inside its 0.7 % band in every arm, because it has no Delphi RTTI and no SSE. A regression above the band means compile cost, so check `uc` compile µs and repeat compiles | fold-bench: all arms in band | — (control) |
| P-13 | StarCraft gains −2..−5 % from S2 (R2+R3) and nothing measurable from S3..S6. Its untaken entries are call/ret chains (Storm), not constant interpretation | (new) | — |

### 8.2 Risks

1. **Compile cost.** Spelunky already compiles 5,308 times in the window, 68 %
   of them repeats. Every pass multiplies that. Stage 0's aliasing fix is a
   hard prerequisite. Compile µs per head is a gate in stages 4–6.
2. **Program size and region caps.** Cloning and unrolling grow programs.
   Decline 24 (program too big), `UC_MAX_LOOP`, `UC_MAX_STUBS` 2048 and
   `UOP_RANGES_MAX` will bind before the lattice does. Coalesced ranges and
   the re-formation budget address the last two.
3. **Arena churn.** Compound programs are bigger, so there are more
   `uop_flush` calls. `flushes: 32` in the Spelunky window today. Watch it in
   the ledger.
4. **The fixed engine's native shape.** Every new op is an arm in
   `$uop_fast`. One call in the wrong arm makes Ion spill `$pc` for the whole
   loop (toyvm E1, `callSafe`). That is why the disassembly check runs on
   every stage, not at the end.
   Measured on V8 (2026-11-27, `scratch/runs/20261127-uop-tax`): the merged
   opt arms with calls in them (SAHFI, RETX's `$pending_pop`, EXITR's
   `$uop_ret_chain`, nine SSE-native arms on 06c helpers) moved the loop's
   next-pc out of the register the dispatch reads. That added one `mov` to
   every dispatch (13 → 14 insns on arm64, 8 → 9 on x86-64), costing
   +1.4–2.9 % host instructions on 14 of 22 apps with every opt off. Those arms
   are now service ops that `$uop_run` runs through `$uop_cold_op`, and EXITR
   asks `$uop_run` (io kind 3) to make the chain call. **No arm of
   `$uop_fast` may contain a `call`**: put the body in `$uop_cold_op` and
   route the op to `$svc`.
5. **Cross-instance invalidation of folded data** (§4.3, open item). If a
   Worker store does not kill another instance's program, F2 must stay
   `$LOCK_MODE == 0` only.
6. **Clock divergence that looks like a semantic bug.** A frame diff between
   arms is a clock question first (`project_x87_fusion_mcm`,
   `region_jit_payoff`). Use the per-budget exactness test and the API-count
   identity before chasing semantics.
7. **The pipeline is tuned to one app.** Delphi RTTI is Spelunky Classic's
   third. SHD, StarCraft and Heroes II are in every sweep to catch that. The
   decision rule requires that no workload regress.
8. **V1 under Worker threads.** Plain read-modify-write is exact only while
   `$LOCK_MODE == 0`. The compile-time stamp plus the enter-op check is the
   guard. A program with lock ops must never run when the mode has changed.

## 9. Evidence index

In `scratch/runs/20261125-optimizer-pipeline-design/`:

- `static/rtti-helpers.asm`, `static/rtti-helper-cases.asm`,
  `static/lstr-move.asm`, `static/copyrecord-callsites.asm`: disassembly of
  the Delphi helpers, their call sites, `_LStrAsg`, `_LStrClr` and
  `System.Move`. Made with `tools/disasm_fn.js` on
  `test/binaries/candidates/spelunky-classic/extracted/Spelunky.exe`, whose
  SHA-256 is in `static/spelunky-exe.sha256`.
- `static/typeinfo-bytes.txt`, `static/sections.txt`: the RValue/RToken
  TypeInfo records, the string TypeInfo, Move's jump table and the section
  map (`tools/dump_va.js`, `tools/pe-sections.js`).
- `scripts/arg-profile.js` and `arg-profile.txt`: argument concentration
  from fold-bench's passive count census.
- `predictions.json`: §8's predictions in machine-readable form, for the
  sweep to score.

The numbers cited from other runs are the fold-bench summary
(`20261125-fold-arms-bench/box/slim/summary.txt`), the Spelunky uop census,
attribution and cpuprofile buckets
(`20261125-spelunky-classic-gameplay-profile/headless/run-b`, `run-c`), and
the SSE census and A/B (`20261125-uop-sse/census`, `remote/`).

## 10. As built: branch `uop-opt` (2026-11-25)

Stages 0–4 landed first, then S1 and the cross-instance F2 (§10.7), behind `--uop-opt=MASK` (browser
`?uop-opt=MASK`), default 0 until 2026-11-30 and `0x26ffdb7` since (§10.15), inherited by every Worker and cooperative
instance through `set_uop_opt`. Stages 5–8 and the stage-1/4 parts listed
under "Cut" were not built. No threaded handler was added: everything lives
in `src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat`, plus two kill
hooks (`$guest_page_clear_range` in 03, VirtualProtect in 09a0b) and the
fold-epoch hook in `$invalidate_code_range` (04). Run evidence:
`scratch/runs/20261125-uop-opt/`.

### 10.1 Bits

| Bit | Pass | What it does as built |
|---|---|---|
| `0x001` | stage 0 decline table | Fixes the verdict-map aliasing: a declined head is recorded in a direct-mapped table keyed by the full address (`$uop_decl_slot`), so a colliding head no longer re-compiles a decline. Cleared by `mark_dead` / `flush_all`. |
| `0x002` | R1 + V4 | `rep ret` decodes as `ret`. A RET with no candidate target exits the program as a charged GOTO to the deopt stub. **Branch clock only** (`$uc_retx_on`, header stamp 8): see §10.3. |
| `0x004` | R3 seam elision | A runtime decision, not the compile-time entry guard of §6: the seam ops (79/80/87) are skipped in `$uop_fast` when `dao_status \| pending_armed` is 0. |
| `0x008` | V1 | `LOCK` ALU/INC/DEC/NOT/NEG and memory `XCHG` lower as the plain RMW while `$LOCK_MODE` is 0. A guard leaves any address ≥ `0x80000000` (the shared heap, whose CAS the host serialises) to threaded code before it reads. Stamp 1 drops the program if `LOCK_MODE` changes. |
| `0x010` | V2 (`sahf` only) | `sahf` compiles as the SSER service op (op 108, calling threaded handler 212), so it no longer declines the region. It is still a handback, not a native op. |
| `0x020` | V3 | `fs:` integer forms fold `fs_base` into the displacement, recorded at header +40. Stamp 2 drops the program when the instance's `fs_base` differs. No ESP-based operand, LEA or string op. |
| `0x040` | F1 | Forward constant lattice over the region (`$uc_lat_xfer`): ⊥ / const / ⊤ per register, joined at merge points. A MOV into part of a known register merges; a byte MOV into an unknown register makes its low byte alone known (mask bit 8+r), enough for a byte compare. |
| `0x080` | F2 | A load from a lattice-constant address in a non-writable image section folds to its value. Adjacent folded dwords are coalesced into SMC ranges (`$uc_fold_ranges` → `$uop_add_range`, which also code-marks the page). Stamp 4 re-checks the shared fold epoch (§4.3). A page that ever took a guest store is recorded in `$UOP_FOLD_WRITTEN` (64 entries, process-wide) and is never folded again. |
| `0x100` | C1 | A Jcc whose flags the lattice resolves becomes an unconditional edge, and the dead arm is pruned. The clock is charged per pruned segment, so the batch stop is unchanged. 8-, 16- and 32-bit producers (operands shifted to the top, PF from the shifted-back byte). Needs `0x040`. |
| `0x200` | S1 | Value variants (§10.7). The compiler names up to two *wish* registers: live-in registers the program loads through (`$uc_s1_wish`). The generic program samples them on entry (Misra-Gries, 64-entry windows) in its assumption block. A dominant value that points into a read-only image section gets a variant compiled with that register seeded into F1 at block 0. The seed is kept only if every back edge into block 0 brings the same value (a fixed point in `$uc_lat_run`). `$th_uop_enter` walks the variants (at most 3, `$uop_s1_pick`) and runs the first whose register holds its value, otherwise the generic program; statistics stay on the generic program. Four windows with no usable value, or a 4th wish, mark the head megamorphic and profiling stops. Needs `0x040`; useful with `0x080`/`0x100`. |
| `0x400` | C2 | Iteration copies (§10.8). F1 is a fixed-point pass per table. When the loop redefines a seeded register, up to `--uop-c2` copies (default 4, copies × loop insns ≤ 1200) are emitted, each with its own F1 table and flag flow. Copy *i* is entered only from copy *i−1*, with the facts its back edges agree on, and the last copy's back edges enter the steady copy. C1 in a copy never decides on flags its head inherited. A failed or oversize attempt compiles again without C2. |
| `0x800` | R2 | Per-call-site contexts (§10.8). Records are keyed (address, context): a call opens a callee context (depth 4, 48 per program, no recursion), and the context's RET has its one return address. Producers, temps and flag recipes are named by pid (`$uc_pid`), so every clone owns its flags. The contexts are kept only when some callee is reached in two of them (`$uc_r2_shared`); otherwise the program is scanned again without. No stack-slot facts. `--aggressive-stack` is off in a program with contexts. |
| `0x1000` | M1 | Redundant loads (§10.8). Within a straight-line run, a load whose {base, index, scale, disp, width, extension} a full register already holds becomes a MOV from that register. |
| `0x2000` | — | Unused. C3 was built on `0x20000`/`0x40000` instead (§10.10). |
| `0x4000` | V2b | `sahf` is inline op 111 SAHFI (`$th_sahf`'s body in `$uop_fast`), and a Jcc straight after it (B/AE, E/NE, BE/A, S/NS, P/NP) tests EAX's bits with ANDI + BNEZ/BEQZ. OF-reading conditions stay on BCC. |
| `0x8000` | A1 | The main instance's uop arena is `$UOP_ARENA_BIG` (3 MB, code area 0x2CE000, 8192 ranges, start bitmap size/128) instead of `$UOP_ARENA` (1 MB). Workers keep their 256 KB slots, and the per-program cap stays the 1 MB arena's. Flipping the bit swaps arenas (`$uop_arena_pick`), which starts an empty generation. §10.9. |
| `0x10000` | V2c | x87 compare + `fnstsw ax` + `sahf` fuse into op 143 XSWSAHF: it writes `fpu_sw` and AX and makes SAHF's exact flag record (OF kept). Needs `0x010`, and on main since d1c84808 also `0x80000` (FNSTSW is native op 107 only under X87N; without it V2c finds nothing to fuse). §10.10. |
| `0x20000` | C3r | A derived flag record (SUB/AND [+ANDI] + REC) becomes one op: 144 RECSUB, 145 RECADD or 146 RECAND, exit stubs included. §10.10. |
| `0x40000` | C3e | A Jcc block-end merge record goes only on the edge whose successor does not first run a full flag producer, and the branch is inverted when only the taken edge needs it. §10.10. |
| `0x80000` | X87N | Exact native x87 arms in `$uop_fast` (91–101, 105, 107), call-free, declining to `$svc` before any write. §10.11. |
| `0x100000` | X87CB | x87 compare → FNSTSW AX → SAHF → Jcc as one compare-branch. Needs `0x80000`, `0x10010`, `0x4000`. §10.11. |
| `0x200000` | CC | CALL chaining: EXITC / ICHK / EXITI service ops in `$uop_run`. Built as `0x80000` on `opt/call-chain`. **Never without `0x400000`** (StarCraft +30%). §10.12. |
| `0x400000` | CT | Call-target heads (push r/m32, jmp r/m32 edges, short RET traces). Needs `0x200000`. Built as `0x100000`. §10.12. |
| `0x800000` | KCALL | Reserved, not built. §10.12. |
| `0x4000000` | A | `$uc_form_loop`'s address sort is a bottom-up merge sort (`$uc_sort_ms`, scratch `$UC_SORT_TMP`) instead of the insertion sort. Keys are unique, so the order and every program are byte-identical; only compile work changes. §10.16. |
| `0x8000000` | B | `$uc_post_b`, a zero-upper lattice per straight-line run over the lowered items: `xor r,r` → MOVI 0; LDX8U/LDX16U t + MERGE8L/16L r,r,t → a direct zero-extending load into r when r's upper bits are known zero; ANDI t,r,0xFF/0xFFFF + MERGE r,r,t → nothing. t must have no other use. §10.16. |
| `0x10000000` | C | `$uc_post_c`: CHK x; (temp-only ALU / flag records)…; JMP/BNEZ/BEQZ/BLTU/BEQ → the records, then one CB op (07d 115–119) that goes to x when the budget is spent. Exact on both clocks. §10.16. |
| `0x20000000` | D | `$uc_post_d`: adjacent LDX8U/LDX16U d,m + LDX32/LDX16U/LDX8U e,[b+d<<s+k] → op 114 LUT, both window checks before either write, falling back to the plain pair on a miss. Runs after B. §10.16. |

Assumption block. It sits after the program's window slots, flagged by header nwin's top bit (`$uop_stamp_at`); it was at header +36 first, which `--uop-census` already owns, and the census's exit counters made every program look stale -- 123K flushes in a 23500-batch census run, not a real limit.
- **Stamp bits:** 1 = `LOCK_MODE` 0, 2 = `fs_base` (+4), 4 = fold epoch (+8), 8 = branch clock.
- **Not assumptions:** 16 = S1 profile and 32 = S1 variant, which use a 48-byte block (+12 wish or guard register, +16 value, +36 variant chain).

The stamp bits are checked by `$uop_hdr_bad` in `$th_uop_enter`, and only when the block exists. A failure counts
`stampfail`, flushes, and continues in threaded code.

### 10.2 Not built yet, and why

- **R2 contexts / inlining.** Built afterwards, without stack-slot facts (§10.8). At the time of this list it was not built. The first build's ledger
  (folds 0) was read as "F2 needs R2", but the cause was the one-instance
  rule (§10.7). Once F2 crossed instances, the helper-head variant of S1
  delivered the per-call-site constant R2 was meant to provide for
  `_CopyRecord`: its callers pass one of two TypeInfo pointers in ECX, so a
  variant at the helper head is the call-site context. R2 is still needed
  for what a head variant cannot reach: stack-slot facts, a constant that
  differs per call site but is not a register at the helper's head, and
  callee code that is not its own program head.
- **C2 unroll.** Built afterwards (§10.8). At the time of this list it was the next blocker on this route.
  `_CopyRecord`'s field loop (head 0x406773) and `_InitializeRecord`'s
  loop (0x406448/0x406418) get variants whose seed F1 correctly drops: the
  back edge advances the seeded register (EDI += 8) or redefines it
  (`xor edx,edx; mov dl,[esi+1]`). Keeping the first iteration's facts
  needs a peeled or unrolled iteration (§10.7).
- **C1 re-formation rounds, M1 (store→load forwarding, redundant loads),
  C3 (dead flags and snapshots).** Not built in this pass. M1's redundant-load half was built later; store→load forwarding, C3 and re-formation were not (§10.8).
- **The fused `fnstsw/sahf/jcc` → f64 compare-branch.** Only the `sahf`
  decline was removed. `0x4000` later made `sahf` inline and the Jcc read AH (§10.8); there is still no f64 compare-branch. The WAT microbench (`docs/design/wat-representation-bench.md`)
  measures the fusion at 2–3× everywhere, so it is the next V2 step.
- **V5 SSE native ops.** These overlap the landed `--uop-sse` / `--sse-fast`
  arms (796e017da). The microbench says the representation matters more
  than the op list: `$xmm_addr` calls are the worst form measured, inline
  const-offset `v128.load` is 9×, and ss/sd lane-0 loads are 5×. V5 should
  be built on that, as its own change.
- **E1, KCALL:** out of scope (stages 9–10).

### 10.3 Exactness, as measured

- **The branch clock is the exactness clock.** Under `--branch-clock` the
  tier off (`--no-uop`), mask 0 and every arm give identical API histograms,
  present lines and end frames.
- **The block clock is not tier-exact on main.** Its cuts follow threaded
  decode history, so any change in what compiles moves the batch stop.
  - metrojd_gm7, 70000 batches: `--no-uop` 1148493 API calls, mask 0
    1133243, main's own `--uop-icall` 1130214.
  - heroes2_demo, 2400 batches: `--no-uop` 1348459, mask 0 1077776.
  - So block-clock runs of a coverage-changing arm (`0x008`, `0x010`) differ
    from mask 0 exactly as main's widenings do: same presents count, a
    different amount of work drawn in the window. That is not a pass bug.
  - It is why §5.3 already fixes `--branch-clock` for every timed arm.
- **The RET exit made the block clock worse than that.** A mid-block deopt
  at a RET creates a threaded block head that tier-off code never makes, and
  four suite cases changed their batch stop under the block clock. R1 is
  therefore gated on the branch clock (stamp 8 drops such a program if the
  clock changes). A block-clock-exact R1 would need dynamic-target budget
  stubs.
- **Unit level:** `test/test-uop-opt.js` runs every arm over the
  `test-uop-compiler.js` corpus under both clocks. Each 37-block batch stop,
  register, flag and byte must match threaded code. That covers clock
  charging at budget cuts, C1's segment charges, and the flags each cut
  materialises. On top of that, seven invalidation checks:
  - `.data` is not folded;
  - VirtualProtect kills;
  - page release kills;
  - a guest store kills, and the page is never refolded;
  - a `LOCK_MODE` flip drops the program;
  - an `fs_base` change drops it;
  - a second instance drops it.
- **Mask 0 is main:** `test/test-uop-opt-identity.js` hashes the program
  arena over the whole corpus. Unset equals `set_uop_opt(0)`, and both equal
  control builds of 5ac21c5f8 and of main 28b658ece, which has D.

### 10.4 Notes for the sweep

- **R1 can lower coverage.** test-uop-compiler's trace-callee case: 256
  enters over 360 blocks, against 2736 over 10204. The ledger's enters and
  charged blocks show it per app.
- **A once-folded page stays code-marked.** A store to it exits every
  program entry that reaches it. F2 only folds non-writable sections, so
  this needs a VirtualProtect'd section.
- **`sahf` is a service op,** so `service-calls` rises with `0x010`. Fusing it
  is §10.2's next step.
- The `service-calls` counter runs at mask 0 too: it is the tier's own
  handback count.
- **F2 folds nothing on Spelunky Classic** (`folds=0` at `0x1ff`). The
  constant addresses §2.2 counts on are TypeInfo pointers *passed in* to
  `_CopyRecord` / `_FinalizeRecord`. Those become lattice constants only
  inside an inlined context (R2) or a specialised variant (S1), and both
  were cut. On their own, F1 and F2 are the plumbing for those passes. C1
  does fold on its own lattice: 706 Jcc sites at `0x140`.
- **R3 is the biggest single ledger delta on Spelunky Classic.** It skips
  309M seam ops and halves service calls, from 620.7M to 311.5M. The seam
  ops were handbacks.
- **Microbench guidance taken:** clock charged at exits and back edges only
  (C1 charges per segment at the exit), and LOCK as plain RMW (8–9× over
  CAS). Not yet taken: inline `$gl32`/`$g2w` fast paths in program ops, and
  dead-flag elimination (C3, cut).

### 10.5 App exactness matrix (`tools/uop-opt-exact.js`)

Each cell compares the run with mask-0 control on the same clock and the
same D setting. The comparison covers the whole API histogram
(`--trace-api-counts`), the present/GPS lines with wall-clock fields
stripped, and the end-frame PNG's SHA-256. Every run is serial, under 3
minutes, and headless GL held awake by `caffeinate -d -i`.

Routes:
- `spel`: Spelunky Classic, title room, 23500 batches.
- `spelhd`: Spelunky Classic HD rope route, 181000.
- `metro`: metrojd_gm7, Delphi 6-7 by `tools/delphi-detect.js`, first room,
  run and jump, 70000.
- `h2`: Heroes II demo, scenario and scroll, 2400.
- `sc`: StarCraft shareware, `--no-threads`, Terran base, 3500.

| Arms | Clock | D | spel | spelhd | metro | h2 | sc |
|---|---|---|---|---|---|---|---|
| each bit alone (0x1 … 0x80), 0x140, 0x1ff | branch | absent (pre-rebase) | identical | identical | identical | identical | identical |
| each bit alone, 0x140, 0x1ff | branch | `--no-delphi-fold` | 0x1ff identical | 0x1ff identical | identical | identical | identical |
| 0x1ff | branch | on (default) | identical | identical | identical | identical | identical |
| 0x1ff | block | off | differs (timing) | differs (timing) | differs (timing) | identical | identical |

Notes on the table:
- **Branch clock:** the control hashes are equal across D off, D on and the
  pre-D build:
  - spel 2245487 calls, frame 6a4436d8;
  - spelhd 2333089, 78cf8e1d;
  - metro 1213199, c8cbac72;
  - h2 1520029, 55aaf300;
  - sc 353869, c821b6c5.
  `--no-uop` gives the same on metro and h2.
- **Block clock, metro:** single bits `0x008` and `0x010` differ (§10.3).
  The other bits are identical.
- **Mid-route frames are compared too.** Under the branch clock the guest is further along at a
  given batch, and the Spelunky Classic end frame is a black fade. So the
  driver also captures `B:png` frames mid-route and compares their hashes:
  - spel at 15000/19000/21000/22500 (title, intro);
  - spelhd at 100000/140000/170000;
  - metro at 61000/63000/66000/69000.

  All of them are identical at `0x1ff` vs 0, with D off and with D on
  (`exact/frames-d-off`, `exact/frames-d-on`).
- **Two runs were rejected as invalid, not counted as divergences.** The
  laptop display slept in the middle of a sweep, so `--headless-gl` reported
  zero displays. The driver now holds the display awake and fails such a run
  as "GL unusable".

### 10.6 Ledger on Spelunky Classic (branch clock, D off, 23500 batches)

| Mask | enters | charged blocks | service calls | seams skipped | ret-exits | jcc-folded | lock | sahf | fs | decl-hits | folds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 97.65M | 1704.9M | 620.7M | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x001 | 100.55M | 1700.1M | 616.7M | 0 | 0 | 0 | 0 | 0 | 0 | 248 | 0 |
| 0x002 | 91.57M | 1727.6M | 638.3M | 0 | 6858 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x004 | 97.65M | 1704.9M | 311.5M | 309.1M | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x008 | 101.73M | 1744.7M | 652.5M | 0 | 0 | 0 | 3652 | 0 | 0 | 0 | 0 |
| 0x010 | 98.25M | 1711.1M | 632.3M | 0 | 0 | 0 | 0 | 470 | 0 | 0 | 0 |
| 0x020 | 100.53M | 1708.4M | 624.7M | 0 | 0 | 0 | 0 | 0 | 1848 | 0 | 0 |
| 0x040 | = 0 | = 0 | = 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x080 | = 0 | = 0 | = 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x140 | 100.41M | 1698.9M | 615.7M | 0 | 0 | 706 | 0 | 0 | 0 | 0 | 0 |
| 0x1ff | 99.91M | 1744.8M | 334.8M | 325.0M | 7592 | 1114 | 4518 | 464 | 1964 | 326 | 0 |
| 0 + D on | 84.50M | 1647.7M | 584.0M | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x1ff + D on | 84.15M | 1657.1M | 289.8M | 302.6M | 3764 | 744 | 1405 | 506 | 1432 | 193 | 0 |

How to read it:
- **Charged blocks are the tier's coverage, not work.** More blocks inside
  programs means more x86 executed by the tier.
- **Enters go up when coverage widens.** Newly accepted regions add their
  own enters.
- **R1 (`0x002`) cuts enters by 6 %.** Programs that used to stop at a RET
  now continue through it.
- **R3 (`0x004`) cuts service calls by 50 %.** It is the one pass the ledger
  says is worth timing alone.
- **F1/F2 alone do nothing on this route** (§10.4).
- **With D on, R3 still removes 294M service calls.** D removes the helper
  bodies; it does not remove the seams.
- **Wall time on the laptop is not a measurement.** The box sweep times these
  arms.

### 10.7 Why F2 folded nothing, and S1 on `_CopyRecord` (2026-11-25, second pass)

Route: Spelunky Classic, branch clock, `--no-delphi-fold`, 23500 batches. Evidence is in `scratch/runs/20261125-uop-opt/r2/`.

**The diagnosis: the one-instance rule.** The first build's ledger showed folds = 0 at `0x1ff`. That was read as "F2 needs R2's contexts". It was not the cause:
- Spelunky starts a second guest thread at init (tid 1, which never enters a program).
- `init_thread` set `$UOP_MULTI_INST`, and from then on `$uc_fold_ok` refused every fold, process-wide.

With the cross-instance epoch (§4.3), F2 alone folds 1656 load sites over 750 dwords (`0x80`), with 2 stamp drops on the route.

**A census artefact found on the way.** The first assumption stamp lived at header +36, and `--uop-census` uses +36/+40 for its exit counters. The census therefore turned every program "stale": 123441 flushes in a 23500-batch census run. With the block moved, the same census flushes 35 times, which is arena-full, as on main. Runs without `--uop-census` (every exactness run) were never affected.

**S1 at the helper head instead of R2 at the call site.** `_CopyRecord` (0x40674c) is reached from 22 call sites, and every one loads ECX from a TypeInfo slot in `.text`. A variant guarded on ECX is therefore the call-site context for this helper.

Census, `0x3ff`, D off:

| head | variant | folded loads | Jccs decided |
|---|---|---|---|
| 0x40674c `_CopyRecord` | ecx=0x5436f4 (RValue) | 22 | 16 |
| 0x40674c `_CopyRecord` | ecx=0x543710 | 22 | 16 |
| 0x406534 `_FinalizeArray` | edx=0x5436f4 / 0x4010d0 | 14 / 12 | 14 / 14 |
| 0x406773 `_CopyRecord` field loop | edi=0x543704 | 0 | 0 (seed dropped: EDI += 8 on the back edge) |
| 0x406448 / 0x406418 init-record loops | edx=… | 0 | 0 (seed dropped: EDX redefined in the loop) |

- **`_CopyRecord`:** the TypeInfo loads (size, field count, field PPTypeInfo, the field's kind byte) fold. The `jle` on the field count and the whole `cmp cl,0x0a..0x11` kind ladder are decided: 16 Jccs.
- **`_FinalizeArray`:** its ladder is decided only since F1 learned the low byte of an otherwise unknown register (`mov al,[esi]` with EAX's upper bytes unknown).
- **The field loop:** not folded. That needs a peeled or unrolled iteration (C2, §10.2).

Ledger, D off, branch clock (identical frames, API counts and presents to mask 0; §10.5):

| Mask | enters | charged blocks | service calls | loads folded (sites) | fold dwords | jcc folded | variants | variant hits | megamorphic |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 97.65M | 1704.9M | 620.7M | 0 | 0 | 0 | 0 | 0 | 0 |
| 0x80 | 99.96M | 1699.7M | 618.5M | 1656 | 750 | 0 | 0 | 0 | 0 |
| 0x240 | 96.43M | 1700.6M | 618.8M | 0 | 0 | 0 | 424 | 6.28M | 2533 |
| 0x3ff | 99.98M | 1736.8M | 333.2M | 9156 | 3283 | 4146 | 649 | 6.25M | 2716 |

How to read it:
- **No column times anything.** Folded loads and decided Jccs are static compile counts, and variant hits are dynamic entries (6.3% of all entries at 0x3ff).
- **Enters per charged block** are 0.0573 at mask 0 and 0.0576 at 0x3ff. No guest instruction-retired counter exists, so "enters per instruction" cannot be stated directly.
- **Variant compiles recur after every arena-full flush** (51 flushes on this route), which is why there are 649 variants over 67 distinct (head, register, value) keys.

### 10.8 Third pass: enter split, C2, R2, M1, SAHFI, RETX, re-guard, x87 (2026-11-26)

Evidence: `scratch/runs/20261125-uop-opt/` (`r2-retx/gp2/`, `r2-retx/gp2-lazy/`, `final/`, `rglazy/`, `native-enter-f685e78e0/`, `native-fpu/`).

**Mask 0 is free.** S1's variant pick and the assumption-stamp check left `$th_uop_enter` for `$th_uop_enter_opt`, reached only when header +8 is negative (a program with an assumption block or variants). Native code against main 28b658ece, arm64:
- V8, `$th_uop_enter` not inlined: 298 → 308 instructions.
- SpiderMonkey Ion: 360 → 378.
- V8 with `$uop_run` inlined into it: 1542 → 1771 instructions, but stack references fall from 450 to 239.

**C2 (`0x400`), iteration copies.** On Spelunky (D off) the loops that S1 could not hold now fold: `_CopyRecord`'s field loop 0x406773 goes from 0 to 14 folded loads, and the `_InitializeRecord` loops 0x406448 / 0x406418 from 0 to 4 each (`0x7ff`). Unit tests cover the copy bound (copies × loop instructions ≤ 1200) and the fallback compile without C2.

**R2 (`0x800`), per-call-site contexts.** The recipe for a flag producer was named by address, so two clones of one callee shared it. Producers, temps and recipes are now named by pid (`$uc_pid`, bfe5f8579). The exact matrix found the bug; the unit test now has a two-context case.

**RETX / EXITR and RET chaining (part of `0x800`).** A RET whose address no call in the program named used to end the program at the RET.
- Op 112 RETX reads the address, pops it, and goes on to an exit stub that materializes the flags.
- Op 113 EXITR leaves as the RET's transfer, charging one block as `$branch_end` would.
- With budget left, `$uop_ret_chain` looks up a program at the return address and runs it in the same `$uop_run` loop. It applies the enter op's guards (debug tier, code16, yield, census, pending seam, breakpoint, SBH addresses), the stamp and S1 pick, and the window epoch.
- Any recorder that `$th_ret` feeds (thread-return slot, null transfer, call stack, callback feed) sends the RET to threaded code instead.

**Bug found on the way: a map way after a flush.** After `uop_flush` (generation bump, bump allocator back to the arena base), `uop_map_get(X)` can return a live program whose header names another head Y, because X's way survived the flush. The enter op checks the header's eip and so never ran it. The first chaining build did not check, and Spelunky crashed at batch 3022 with a wild EIP. `$uop_ret_chain` now repeats the check. `test-uop-opt` has a flush-reuse case, and removing the check fails it.

A latent cost remains: `$uop_try` refuses to compile X while such a way exists. Not fixed.

**M1 (`0x1000`), redundant loads.** Within a straight-line run, a load that a full register already holds becomes a MOV. Spelunky: 214 sites (D on), 216 (D off). Store→load forwarding is not built.

**C3 (`0x2000`).** Not built. Flag records are already materialized only at exits (`$uc_liveness`, `$uc_rec_skip`). What is left is the per-exit snapshot, and no profile so far puts it on the hot path.

**SAHFI (`0x4000`).** `sahf` is op 111, `$th_sahf`'s body inline. A following B/AE, E/NE, BE/A, S/NS or P/NP Jcc tests EAX bits directly (ANDI + BNEZ/BEQZ): 587 sites on Spelunky D off, 539 D on.

The full f64 compare-branch (FCOM + FNSTSW + SAHF + Jcc as one op) is still not built. In compiled code the compare is already native f64 (op 98/99/105) and the branch already reads AH. What is left is the dispatch of ops 107/111 and `$build_eflags`/`$load_eflags`. The pre-D profile's threaded `th_sahf` (18.5M × 12.5 ns) bounds that at well under 1% of wasm time.

**Direct f64 for x87 memory operands (06, `--no-fpu-direct` to turn off).** Measured on the pre-D Spelunky profile (`scratch/runs/20261125-spelunky-classic-gameplay-profile/headless/run-c/top.txt`): threaded x87 cost about 12% of wasm self time, including `th_fpu_mem_ro` 2.27 s, `fpu_exec_mem` 1.67 s, and `fpu_push`/`pop`/`set`/`arith` about 2.95 s.
- `$fpu_exec_mem` now writes ST(0), the C bits, the pop and the push inline for D8/DC m32/m64 and FLD m64 / FLD m32 / FILD m32. It keeps the original order and every `$fpu_set_exc`.
- The knob keeps the old path for the box A/B.
- `test-x87-island-predecode` compares a `--no-fpu-direct` arm on every field.
- Native code (`native-fpu/CAPTURE.txt`): V8 had already inlined most of the helpers into `$fpu_exec_mem` (2691 instructions). The rewrite grows it to 3840. Ion: 580 → 731. So whether this is a win is a box question.

**Lazy re-guard (`--uop-reguard-lazy`, off by default).** A re-guard widens to the 64 KB block only when the slot is walking:
- its window is one page in the same block; or
- the missed page touches either end of the window.

Otherwise it proves one page. Counts, all with identical API counts and frames to the wide arm:

| Route (branch clock) | re-guards wide → lazy | pages proved wide → lazy |
|---|---|---|
| Castle GM7 200K batches (main d0f236a7b + this change) | 13.49M → 14.50M | 183.1M → 19.5M |
| Spelunky Classic gameplay [29600, 31400), `0x7fff`, D on | 187.8M → 193.7M | 3.00G → 115.5M |
| Diablo shareware 25K batches (main + this change) | 1.21M → 1.38M | 18.0M → 3.23M |
| Moorhuhn 3 60K batches (main + this change) | 1.70M → 1.80M | 27.2M → 2.56M |

On Spelunky every re-guard proved 16.0 pages under the wide rule. Diablo and Moorhuhn 3 are where the wide rule won wall time. Lazy costs them 14% and 6% more re-guards for 82% and 91% fewer pages proved, so the default stays wide until the box times them. (A first Diablo pair bounded by wall time instead of batches is not comparable and is not used.)

**R2's effect on the Spelunky gameplay window** [29600, 31400), branch clock:
- `th_uop_enter` and `th_pop_run_ret` are threaded handler counts in the window.
- Coverage is uop blocks / (uop blocks + threaded blocks).
- ret-chain is cumulative from batch 0.

| Arm | ops | th_uop_enter | th_pop_run_ret | coverage | ret-chain |
|---|---|---|---|---|---|
| D on `0x7ff` | 61.95M | 8.23M | 1.05M | 74.4% | 0 |
| D on `0x7fff` | 52.69M | 6.36M | 2.08M | 79.9% | 61.0M |
| D on `0x7fff` + lazy | 47.48M | 7.19M | 2.01M | 81.0% | — |
| D off `0x7ff` | 91.84M | 11.67M | 2.13M | 70.3% | 0 |
| D off `0x7fff` | 79.84M | 9.42M | 3.04M | 75.5% | 51.5M |

`th_uop_enter` falls by 23% (D on) and 19% (D off). `th_pop_run_ret` rises (1.05M → 2.08M with D on). This is not explained yet. The per-block diff of threaded hits between the two arms shows programs ending at different places, not one new hot block.

Exact matrix, branch clock, spel/spelhd/metro/h2/sc (`final/`). Every arm's API counts and frame are identical to the arm-0 control:
- arms 0, `0x7ff`, `0xfff` and `0x7fff` on a1f726227, D on and D off;
- `--uop-reguard-lazy` arms 0 and `0x7fff` (spel, h2, sc);
- arms 0 and `0x7fff` on the final 6d34dd458, which adds direct f64 (`final/head.log`).

The arm-0 frames and API counts are also equal across all builds, and with `--no-uop`. `test-uop-opt-identity` against main 28b658ece passes (arena 2d5f694d7ec61b34).

### 10.9 Fourth pass: R2's compile blow-up, A1, and the box leave-one-out (2026-11-27)

Evidence: `scratch/runs/20261126-uop-opt-r2/` (`counts1.tsv` … `counts3.tsv`, `box/{ra,rb,rai,rbi,raj}/`, `native-arm64/`, `native-x64/`).

**The blow-up was flush thrash, not R2.** Spelunky Classic's hot working set is about 1050 installed heads of about 7.5 KB each. The 1 MB main arena holds about 120 programs per generation, so every arena-full flush recompiles the hot set. Even `0x77ff` has 56% repeat compiles (census). RETX and ret chaining reach more code per second and so raise the flush rate. The call-site contexts are not the cause: `--uop-r2-window=0:0` compiles more, not less.

All rows below: Spelunky Classic, 32700 batches, branch clock. Every row has 3413254 API calls and end frame `6a4436d8e792d22f`. *Threaded ops* is the threaded-handler histogram from batch 21000.

| Arm | compiled | flushes | ret-chain | th_uop_enter | th_pop_run_ret | threaded ops |
|---|---|---|---|---|---|---|
| `0x7ff` | 3702 | 20 | 0 | 64.5M | 11.3M | 524M |
| `0x77ff` | 3349 | 18 | 0 | 69.2M | 11.4M | 541M |
| `0x7fff` | 5167 | 30 | 60.5M | 51.3M | 15.0M | 449M |
| `0xffff` (A1) | 1175 | **0** | 65.7M | 51.6M | 13.5M | **334M** |
| `0xf7ff` | 1082 | 0 | 0 | 64.1M | 12.0M | 443M |
| `0xffff`, R2 window 0:0 | 1192 | 0 | 65.3M | 44.0M | 13.5M | 317M |

**A1 (`0x8000`)** is the fix (§10.1). It is a 3 MB `$UOP_ARENA_BIG`, placed in the gap below `GUEST_FIXED_POOL_B`, so no other region moves. The 1 MB layout is unchanged, which keeps mask 0 byte-identical (`test-uop-opt-identity`). `test-uop-opt` has an A1 case: switch arenas, place programs in the big one, switch back.

**Box timing** (two ascii.dev boxes, x86-64, one lane each). Each arm is fixed work, measured as whole-run `/usr/bin/time` user CPU, with arms interleaved and rotated. Both boxes were noisy this time, with per-arm spreads of 10–40% against about 3% on earlier boxes. So only large effects resolve. The tables give the median and, in brackets, min-of-n, both against the reference arm.

Spelunky Classic (box A, null band 3.3% median / 2.3% min):

| Arm | n | vs null n1 | vs reference |
|---|---|---|---|
| `0x7ff` | 6 | −9.4% (−3.1%) | |
| `0x7fff` | 6 | −14.2% (−5.0%) | |
| `0x77ff` (−R2) | 6 | | vs `0x7fff` +4.5% (+3.2%) |
| `0x7fff` + lazy | 6 | | vs `0x7fff` +0.1% (−2.9%) |
| `0xffff` | 6 | −15.2% (−7.3%) | vs `0x7fff` on the same build −1.9% (−3.0%) |
| `0xf7ff` (−R2) | 6 | | vs `0xffff` +3.5% (+2.9%) |
| `0x87ff` (−M1, −SAHFI) | 6 | | vs `0xffff` +3.5% (+3.2%) |
| `0xffff` + lazy | 6 | −18.2% (−11.7%) | vs `0xffff` −3.5% (−4.7%) |
| `0xffff` `--no-fpu-direct` | 6 | | vs `0xffff` +2.5% (−1.0%) |

StarCraft (box B, null band 5.3% / 8.1%): no arm is outside the band against null. `0xffff` is +0.7% (+4.6%), and `0xffff` against `0x7fff` on the same build is −4.8% (−2.6%). Lazy re-guard costs +5.6% (+7.7%) against `0xffff`, as in the earlier sweep (+3.9%). `--no-fpu-direct` is +3.1% (+4.2%).

Per-bit leave-one-out on `0xffff` (Spelunky, box A, n=4, band 4.1%; StarCraft partial): only R1 (`0x002`) resolves. Removing it costs +9.4% (+11.8%) on Spelunky. Every other single bit is inside the band on both workloads. The second, tighter Spelunky pass (`raj`) was cut short at n=1–2 when the boxes were released, so it is not used.

**Exactness.** Every box run of every arm has the same end frame per workload: Spelunky `6a4436d8e792d22f` across 86 + 64 runs, StarCraft `81ef8c8536c09d9f` across all runs. Each also has the same API and batch count, and the null builds (main bc5f3b2fb) agree. All runs use `--branch-clock`. `test-uop-opt` passes on 24 arms × 2 clocks, including `0x8000` and `0xffff`. `test-uop-opt-identity` gives mask unset = mask 0.

**Native code**, tested a87cf7e23 against main bc5f3b2fb. Mask arms share one module.
- **Dispatch head.** The `$uop_fast` head has the same shape in both engines and on both architectures: the interrupt-flag test, the op load, the bounds check against 0x72 (was 0x6f), and a jump table. Every arm jumps straight back to it.
- **V8 x86-64 `$uop_fast`.** It grows from 4077 to 5121 instructions, and its stack references from 143 to 287. The added spills are in the long arms: back-edge pieces with a stack slot go from 18 to 25. Short arms (≤16 instructions) with a stack slot fall from 11 to 4.
- **SpiderMonkey x86-64 `$uop_fast`.** 4043 → 3695 instructions.
- **`$th_uop_enter`.** V8 x86-64 1454 → 1559 instructions, and stack references fall from 303 to 240. arm64 V8 1542 → 1771.
- **New and grown functions.** `$uop_ret_chain` is new: 313 V8 / 101 Ion instructions on x86-64. `$fpu_exec_mem` V8 x86-64 grows 2417 → 3473 (direct f64, §10.8).
- **Engines.** Node 24 (V8 13.6), with jsvu V8 16.0 and SpiderMonkey C162 on the box. Ion C155 and V8 15.4 on arm64.

**Recommended default: `0xffff`** (every built bit plus A1). Direct f64 stays on, and lazy re-guard stays off: it wins on Spelunky and loses on StarCraft, so it is an app-policy candidate rather than a default. R2 (`0x800`) pays on Spelunky in both builds (+3.5–4.5% when removed). R1 is the one bit the leave-one-out resolves. The remaining bits are not shown to cost anything; none is shown to pay on its own at this noise. A quieter box should repeat the leave-one-out before any is dropped.

### 10.10 Fifth pass: V2c and C3, flags (branch `opt/uop-flags`, 2026-11-27)

Evidence: `scratch/runs/20261127-uop-flags/` (`box/{fa,fb,fb2x}/`, `exact-a/`, `exact-b/`, `census/`, `native-arm64/`, `native-x64/`). Base: `dfde581b4` (uop-opt `a0e5e0314` merged with `opt/uop-sse`). Tested: `d235007cb` (code) and `59303d7d0` (one more test, `uop-opt-exact --no-gl`). Three new bits. `set_uop_opt` now takes `0x7FFFF`. The new engine ops are 143–146.

| Bit | Pass | What it does as built |
|---|---|---|
| `0x10000` | V2c | `FNSTSW AX` straight after an x87 compare, followed by `SAHF`, becomes one op: 143 XSWSAHF (`$uc_x87_insn` notes the FNSTSW item; the SAHF lowering truncates it and emits 143). The op writes `fpu_sw` with TOP and stores AX. It then writes SAHF's raw flag record: `flag_op` 9, CF/PF/AF/SF packed into `flag_a`, ZF/SF into `flag_res`, `eflags_extra` masked, and OF kept by reading `$get_of` first. The compare stays the native x87 op. Later readers (Jcc, SETcc, ADC/SBB, side exits, a following PUSHFD/LAHF in threaded code) see the threaded state exactly. Needs `0x010`. |
| `0x20000` | C3 (fused records) | A flag record whose value is derived (SUB [+ANDI] + REC 28, or AND/ANDI + REC) becomes one op: 144 RECSUB a b shift mask, 145 RECADD r b shift mask, or 146 RECAND x y shift. This applies to every `$uc_rec` site, exit stubs included. |
| `0x40000` | C3 (edge placement) | At a Jcc block end that records for a merge successor (the `rae` materialisation, §10.6 census site 11), the record goes only on the edge into the successor whose first instruction does not start with a full flag producer (`$uc_c3_dead_in`). A full producer is a kind-4 producer, or a kind-1 one that is not ADC/SBB, with no exit or memory access before it. If only the taken edge needs the record, the branch is inverted to the fallthrough and the taken edge records, then GOTOs. If neither edge needs it, no record is made. The other edge's entry state is never observed, so flow and charging do not change. |

`0x2000` stays unused: C3 took bits above `0xffff` so that `0xffff` stays the previous default.

**Why these two.** The §10.6 census on Spelunky Classic found 643M REC (op 28) and 522M SUB in 11.36G ops. 534M of the RECs are Jcc block-end merge materialisations (Delphi `LStrCmp`, which returns in FLAGS into a `pop; ret` merge). FNSTSW/SAHFI ran only 48,572 times there, so V2c is a correctness-complete fusion that matters to x87-compare-heavy code, not to Spelunky.

**Not built:** tail duplication of a merge block such as `LStrCmp`'s `0x405de2`, which would remove the remaining merge records; dead-flag elimination inside a block (the producer writes stay).

**Exactness.**
- **Unit tests.** `test-uop-compiler.js` has 13 new cases:
  - `opt-v2c-*` × 7 compare forms (fcomp/fcom m32, fcom/fucomp st1, fucompp, fcompp, ftst). Each runs sixteen FNSTSW/SAHF/Jcc groups (all 16 conditions; the OF ones read the OF an ADD left), then SETcc/ADC/SBB/AX. The operands cycle 0, −0, ±1, ±inf, ±qNaN, a denormal and 2, which covers equal, ordered and unordered both ways.
  - `opt-v2c-pushf-lahf`: PUSHFD/LAHF after the fused pair, which are side exits.
  - `opt-v2c-nofuse`: no fusion when TEST AH sits between the FNSTSW and the SAHF.
  - `opt-c3-*` × 4: merges fed by 32/16/8-bit cmp, test imm8 and add.

  Every case runs under both clocks with 37-block batch cuts, and the ledger must move. The V2c cases are `dynamicEntry` because their block-clock hot stops differ with `0x10` alone, the same as `opt-c1-fold`.
- **Other unit suites.** `test-uop-opt.js` passes 31 arms × 2 clocks, 7 of them new (`0x10010 0x1ffff 0x20000 0x40000 0x60000 0x6ffff 0x7ffff`). Its `0x4000` FNSTSW/SAHF/Jcc case also runs under V2c (30 fusions). `test-uop-opt-identity` passes: mask unset = mask 0 = the control build `dfde581b4`.
- **Apps (`tools/uop-opt-exact.js --no-gl`, box, `--uop-sse --uop-sse-native`).** Under the branch clock, every arm (`0xffff 0x1ffff 0x6ffff 0x7ffff`) is identical to mask 0 in API histogram, presents and end frame:
  - spel 2245487 calls;
  - spelhd 2332941;
  - sc 353869;
  - h2 1520029.

  Under the block clock, `0xffff` already differs from mask 0 (§10.3), and V2c is identical to `0xffff` on all four apps. C3 differs from `0xffff` under the block clock, as any coverage-changing pass does (§10.3). Its smaller programs change what compiles: sc installs 11116 → 8920 with more instructions covered, and spelhd 1427 → 1417.
- **Timing runs.** All 156 box timing runs use the branch clock and agree per workload on end frame, API count and batches.

**Ledger** (compile-time sites, rep 0 of the timing runs):

| | v2c-fused | c3-edge-recs | c3-fused-recs | uops at 0xffff → 0x7ffff |
|---|---|---|---|---|
| spel | 256 | 1818 | 65726 | 350268 → 324090 (−7.5%) |
| spelhd | 20 | 1689 | 76861 | 369084 → 330127 (−10.6%) |
| sc | 0 | 2726 | 266729 | 1417224 → 1383522 (−2.4%, with 15% more insns compiled) |
| h2 | 0 | — | — | 25866 → 23338 (−9.8%) |

**Dynamic ops, Spelunky Classic, 32700 batches, branch clock** (throwaway census build on the box, `census/ophist.tsv`):

| mask | ops dispatched | REC 28 | REC in stubs | SUB | 143 | 144 | 145 | 146 |
|---|---|---|---|---|---|---|---|---|
| `0xffff` | 15.518G | 857.6M | 81.1M | 665.3M | 0 | 0 | 0 | 0 |
| `0x1ffff` | 15.505G | 857.6M | 81.1M | 665.3M | 13.0M | 0 | 0 | 0 |
| `0x7ffff` | 14.803G (−4.6%) | 271.4M | 60.8M | 100.6M | 13.0M | 401.6M | 44.5M | 13.3M |

**Box timing.** There were two boatbox x86-64 EPYC boxes, one lane each. Each run is fixed work, measured as whole-run `/usr/bin/time` user CPU, with arms interleaved and rotated, n=6. The arms:
- n1/n2: the control build `dfde581b4` at `0xffff`;
- c: the tested build at `0xffff`;
- v: `0x1ffff`;
- c3: `0x6ffff`;
- all: `0x7ffff`.

Every arm runs with `--uop-sse --uop-sse-native`. The table gives the median and, in brackets, min-of-n.

| Workload | null band | c vs n1 | v vs c | c3 vs c | all vs c |
|---|---|---|---|---|---|
| spel (32700 b) | 1.62% (0.91%) | +1.66% (+0.78%) | 0.00% (−0.68%) | −1.47% (−0.97%) | **−1.73% (−1.41%)** |
| spelhd (237550 b) | 0.19% (0.21%) | −0.60% (−0.23%) | −0.41% (−0.30%) | +0.13% (+0.22%) | −0.07% (−0.31%) |
| h2 (1800 b, ~6 s) | 2.06% (2.58%) | +4.75% (+0.99%) | −0.38% (+1.57%) | −2.42% (−1.18%) | −3.63% (−0.59%) |
| sc (7000 b), box B, n=12 pooled for n1/n2/c/all | 1.24% (1.29%) | −2.28% (−1.23%) | −1.51% (+9.82%), n=6 | +2.17% (+8.31%), n=6 | −5.94% (+2.59%) |

- **Spelunky Classic:** `0x7ffff` is the one result at the edge of the band, and min-of-n is outside it. This agrees with the 4.6% fewer dispatched ops.
- **spelhd:** flat. Its time is in SSE-native and the audio mixer, not in flag records.
- **h2:** too short and too noisy to resolve.
- **StarCraft:** unresolved. Box B's per-arm spread was 20–39% in both passes, though the null medians agree. The `all` median is lower but its min is higher.
- **V2c:** no workload resolves it, as expected from 13M fused ops in 15.5G.

**Native code.** Tested `d235007cb` against control `dfde581b4`. Indices come from each build's `build/watx-facts.json` (`$uop_fast` #1565, `$uop_run` #1564, `$th_uop_enter` #1596, `$th_uop_enter_opt` #1598). Piece counts are from `scripts/arm-pieces.js`.
- **Dispatch head.** The `$uop_fast` head is the same shape in all four captures: the interrupt-byte test, the op load, `cmp 0x93` (was 0x8f), and a jump table (V8 `adr`/`ldrsw`/`br` on arm64 and `jmp *(%r10,%rbx,8)` on x86-64; Ion a literal-pool table). The back edges go from 126 to 130.
- **`$uop_fast` size.**

  | | V8 arm64 | Ion arm64 | V8 x86-64 | Ion x86-64 |
  |---|---|---|---|---|
  | instructions | 4918 → 5056 | 4741 → 4889 | 5554 → 6052 | 4545 → 4850 |
  | back-edge pieces with a stack slot | 28 → 29 | | 41 → 42 | |
  | stack refs | | | 291 → 305 | |

  Ion keeps `$pc` in a stack slot in every arm, in both builds.
- **The new arms.**
  - **RECSUB/RECADD:** 24 V8 arm64 instructions, 17–18 V8 x86-64, with no stack reference.
  - **XSWSAHF:** the one spilling arm. It calls `$get_of`, which no engine inlines, and spills around the call: V8 arm64 62 instructions / 10 stack refs, V8 x86-64 52 / 14, Ion arm64 63 / 4, Ion x86-64 53 / 10. It runs 13M times per Spelunky run, so it was left as is. Inlining OF for the common `flag_op` values is the fix if an x87-compare-heavy app needs it.
- **Other functions.** `$uop_run`, `$th_uop_enter` and `$th_uop_enter_opt` are unchanged in size in all four captures.
- **Engines.**
  - arm64: SpiderMonkey C155 and V8 15.4.49 shells, node 24.21.
  - x86-64 box: jsvu SpiderMonkey C162 and V8 16.0.133, node 24.22 (V8 13.6).

**Recommended mask: `0x7ffff`.**
- Both passes are exact under the branch clock on four apps and in the unit suites, and mask 0 is byte-identical.
- C3 removes 4.6% of dispatched ops on Spelunky Classic and is the one resolved gain (−1.7%).
- V2c costs nothing measurable and fixes a real handback for x87-compare code.
- Like `0xffff` itself, it is not block-clock-exact against mask 0, so the timed default stays `--branch-clock`.

### 10.11 Sixth pass: native exact x87 and compare-branch fusion (branch `opt/x87-native`, 2026-11-27)

Evidence: `scratch/runs/20261127-x87-native/` (`census/`, `bench1/`, `bench2/`, `exact/`, `native/`, `suites/`, `t-*.txt`). Base: `439493fc3` (main `6f4de1c54` merged with `opt/uop-flags`). Two new bits. `set_uop_opt` now takes `0x1FFFFF`.

| Bit | Pass | What it does as built |
|---|---|---|
| `0x80000` | X87N | `$uc_x87_native_op` routes the hot x87 forms to 07d's native ops again (91–101, 105, 107). These are FLD/FST(P) m32/m64, FILD m32/m64, FIST(P) m32 and FISTP m64, D8/DC memory arithmetic and compares, D8/DC/DE register arithmetic, FCOM/FUCOM(P)/FCOMPP/FUCOMPP, FLDCW/FNSTCW and FNSTSW AX. The arms are rewritten so they leave exactly 06's state, described below. They were turned off in `d1c84808` because they did not. |
| `0x100000` | X87CB | Needs `0x10010` and `0x4000`. The chain native compare → 143 XSWSAHF → 58 CHK → 9 ANDI t,EAX,m → 21/22 BNEZ/BEQZ t (a Jcc on B..NP straight after `FNSTSW AX; SAHF`) runs in one dispatch. 07e marks the compare's code word with bit 25 when the five ops lie in order; `$uc_cb_hoist_rec` first moves SAHF's own flag record in front of the compare. 07d's `$xar` re-checks the four ops as they lie in the program and runs their bodies in order, with every write (AX, SW, the SAHF record, the scratch), CHK's exit and the branch's one-block charge. Any other sequence runs unfused. |

**What "exact" means here.** Each native write does what `$fpu_set` does: it stores the f64, clears the exact-integer shadow bit, sets the tag, and re-derives the 80-bit image from the f64. That image is the mantissa in the MMX file plus sign/exponent and the valid bit. FILD m64 stores the raw shadow and derives the image from the integer, as `$fpu_raw_set` does. Compares run on the images, as `$phys80_compare` does. FIST(P) ports `$phys80_fist` (RC, C1, and PE with ES when unmasked).

The arms decline to `$svc` before any write in every case where 06 would do something else:
- a full push slot or an empty pop/operand (IE|SF);
- a live FILD m64 shadow, or an image that is not valid;
- a compare operand that is NaN, infinite, denormal or non-canonical;
- a zero divisor in the ZE forms;
- FMUL under PC24 (`$fpu_mul`);
- an invalid FIST, or PE while `--fpu-trace` is on;
- a window miss.

m80 loads/stores, FLD ST(i)/FXCH/FCHS/FABS, the DC /2-3 compare aliases and transcendentals stay service ops. 143's `$get_of` is written out as `ux-of`, so the new arms and 143 are call-free.

**Census** (gameplay windows, branch clock, `--uop-opt=0x7ffff --uop-sse --uop-sse-native`, throwaway census build):
- StarCraft, Heroes II and Caesar III run **no** x87 in their gameplay windows.
- **Spelunky Classic** (window 21000..32600), uop tier: 36.4M x87 ops through the service path.
  - By form: f64 memory 39%, FNSTSW 13.6%, compares 13.6%, FILD 9.7%, f32 7.8%, control 7.6%, m80 3.6%.
  - It has 4.94M compare→FNSTSW AX→SAHF chains. Threaded code runs another 32.6M x87 ops.
- **spel30** (window 29600..47000) has fewer x87 ops per batch (28.9M in the uop tier over a longer window). That is consistent with the window being mostly GM8's pacing busy-wait at `0x49a64c`, so it is not a gameplay window to time x87 on.
- **Quake 2 demo:** 0.63M uop-tier and 1.0M threaded x87 ops, mostly f32/FILD/FSTP and TEST AH compares, with no SAHF.

**Exactness.**
- **Case state.** `test-uop-compiler.js` now compares CW, the shadow tags and a hash of the FPU file, image metadata and MMX file, besides TOP/SW/tags.
- **New cases.**
  - `x87n-cmp-*` (7 compare forms over the 13-value 0/−0/±1/±inf/±NaN/denormal cycle, TEST AH C0/C2/C3 masks with both JZ and JNZ, then FNSTSW m16 and FSTP m80);
  - `x87n-stack-edges`;
  - `x87cb-*` (5 forms × 16 Jcc, flags read after).
- **Existing cases.** `x87n-mem/-reg/-faults/-cw/-raw-mixed` now run native under `0x80000`.
- **Masks.** Every case passes under 0, `0x80000`, `0x90010`, `0x194010`, `0xFFFFF` and `0x1FFFFF`.
- **Mutations.** Mutating the image exponent fails `x87n-mem/-reg/-cmp`. Inverting the fused branch fails `x87cb-*`.
- **Identity.** `test-uop-opt-identity` passes with the `439493fc3` control build: mask 0 is byte-identical.
- **Suites.** `test-x87-*`/`test-sse-*` give the same failures as main: three sqrt tests that need data, and four SSE negative tests.
- **Timing runs.** Every box timing run of each workload ends on the same PNG as its control.

**Timing** (fast-near-3tb-1, odd E-cores 17/19/21/23, fixed batches under `--branch-clock`, whole-run user CPU, n=6, interleaved and rotated). Each figure is the median of per-round ratios against ctl (`0x7ffff`, same binary).

| | null | base binary @0x7ffff | X87N `0xfffff` | X87CB `0x1fffff` |
|---|---|---|---|---|
| spel 32700 b (bench1) | −0.12% [−0.55, +0.38] | | **−4.84%** [−5.37, −4.47] | |
| spel (bench2) | +0.01% [−1.01, +2.05] | −0.19% | **−3.34%** [−4.66, −0.88] | −2.90% [−7.94, −2.25] |
| q2 9200 b | +0.15% | | +0.70% (noise) | |
| h2 1800 b | +0.17% (range −7.6..+1.1) | +1.91% | +0.30% | −0.30% |

- X87N is the resolved win.
- X87CB is not distinguishable from X87N, which is unsurprising for about 3 dispatches × 5M chains in a 15G-op run.
- The x87 arms add about 1400 V8 instructions to `$uop_fast`. The base binary against this binary at the same mask (the code-size tax on an app with no x87) does not resolve on spel or h2.

**Native code** (arm64, V8 d8 15.4.49 TurboFan and SpiderMonkey C155 Ion; `$uop_fast` index 1597 from each build's `watx-facts.json`). Base `439493fc3` → `2cd9f4c37`:
- **V8:** 4347 → 5746 instructions, `[sp` references 245 → 240, calls 47 → 46.
- **Ion:** 3902 → 5572 instructions, `[sp` references 2 → 7, calls 21 → 20.

No new calls; the one removed is 143's `$get_of`. Captures are in `native/`. x86-64 was not captured.

**App exactness** (`tools/uop-opt-exact.js --apps=spel,h2,sc --arms=0,0x7ffff,0xfffff,0x1fffff --clocks=branch --no-gl --extra="--uop-sse --uop-sse-native"`, wasm `d200ab91…`): every arm is identical to mask 0 on all three apps, with the same API histogram, batches, presents and end PNG. Evidence is in `exact/`.

**X87CB does not fire in Spelunky.** In that run spel reports `x87cb-sites=0` under `0x1fffff`, alongside `v2c-fused=211`. Its X87CB timing column is therefore X87N plus noise. The unit cases do mark fused sites (`optX87cb > 0`). The app's compare→FNSTSW→SAHF→Jcc chains fail one of the compile-time adjacency checks; which one has not been established.
*Found on `opt/tier-stack` (2026-11-29):* all 871 `fnstsw ax; sahf` in Spelunky.exe are `fstsw ax` (`9B DF E0`), Delphi's form. The FWAIT emits no op, but the FNSTSW starts one byte after the address the compare remembered (`$uc_cb_eip`), so the hand-off never happened. An FWAIT straight after the remembered compare now moves `$uc_cb_eip` past itself (`$uc_insn` kind 7). The program's ops are unchanged, so the fusion stays exact. The new `x87cb-fcomp-m32-fwait` and `x87cb-fcompp-fwait` cases fuse (70 and 80 sites) and are exact. Spelunky's route now fuses 206 sites (run `20261129-tier-stack`).

*Native cost of the stack (laptop arm64, run `20261129-tier-stack/native`):* `$uop_fast` is still call-free once all three branches are merged. The V8 dispatch block is still 13 instructions and the SpiderMonkey one is still 10, the same as main. The 151-entry table makes the V8 code grow from 11136 to 16992 bytes, and the SpiderMonkey code from 13912 to 21240 bytes. The x87 arms were left inside `$uop_fast`, because they cost the other arms nothing: 129 of main's 143 V8 arm paths are instruction-for-instruction the same.

**Recommended:** `0xfffff` (X87N on, on top of `0x7ffff`). X87CB stays opt-in: it is exact, but it never marks a site in Spelunky, and the measurements show no gain over X87N. The coordinator's `$uop_fast` size restructuring (fix/uop-fast-tax) should take this pass's arms as call-free but not small. If the restructure moves big arms out of the loop, the x87 arms belong there as a block.
### 10.12 Call chaining: CALL edges, call-target heads, KCALL (2026-11-27)

Branch `opt/call-chain`. Three bits, all default off. **Renumbered on `opt/tier-stack` (§10.13):** the branch built and measured them as `0x80000` / `0x100000` (KCALL reserved `0x200000`), which collide with §10.11's X87N / X87CB; every mask in this section is written in the new numbering (`0x200000` / `0x400000`, KCALL `0x800000`; the branch's `0x8ffff` / `0x18ffff` are `0x20ffff` / `0x60ffff` here). Mask 0 builds and runs byte-identically: `test-uop-opt-identity` passes against the control module. Evidence is in `scratch/runs/20261127-call-chain/`.

| Bit | Piece | What it does as built |
|---|---|---|
| `0x200000` | CALL chaining | A call the region does not follow becomes the region's edge rather than a cut. An E8 the nocall ladder or R2 would cut becomes class 4, which ends in 148 EXITC. Any other FF /2 that is not through ESP, not under `--aggressive-stack`, and not an import slot holding an API thunk becomes class 3, which ends in 149 ICHK then 150 EXITI. The push is the ordinary in-program store, and the transfer charges one block, exactly as EXITR does for a RET. If blocks remain, `$uop_call_chain` continues into the program compiled at the callee, using the same liveness and EIP test as `$uop_ret_chain`. The per-site cache (EXITC 1 entry, EXITI 2 entries, newest first) is only a hint: a kill, flush, code write or poor retirement clears the program's gen word, and a miss asks the map again. ICHK refuses NULL, API/COM thunks, native wndprocs and unmapped targets to threaded code before the push. Recursion is safe because class 4 is always an edge, even to the region's own head. |
| `0x400000` | call-target heads | No-backedge function entries become heads. Push-led heads are no longer unsupported: FF /6 `push r/m32` (not through ESP) lowers as kind 21 with a pre-ESP load. FF /4 `jmp r/m32` outside a switch table is class 5: ICHK + EXITI with nx=0, so no push and no seam, and it follows `jmp [IAT]` thunks into whatever program is at the target (or exits cleanly to the thunk). A trace that holds a RET or a class 3–5 call gets a trace floor of 3 instead of `trace_min` (`$uc_trace_floor`), so short leaf functions compile. Needs `0x200000` for the edges. |
| `0x800000` | KCALL | Reserved, **not built** (see below). |

**Service ops** (`$uop_run` only; none in `$uop_fast`, which stays call-free). 147 XTAG is the census exit tag. 148 EXITC is `eip p`. 149 ICHK is `v x`. 150 EXITI is `v nx e0 p0 e1 p1`. `$uop_fast` hands them to `$uop_run` like any other service op.

**`$uop_poor_check` needed no change.** Blocks run inside a chained-into program are charged to the program that was entered from threaded code, and a chained-into program never counts an enter. So a short head whose value comes only from chaining is never judged on a few charged blocks per enter.

#### Census (branch clock, `--uop-census`, which disables chaining)

Workloads are the box's fixed-work routes: Spelunky Classic 32700 batches, StarCraft mission 7000, Heroes II 1800, Heroes III, and Spelunky HD 237550. The table shows exits per run in millions. Spelunky's pacing wait (`--uop-xrange=0x49a5c0:0x49a710`, the idle spin at 0x49a64c) is counted separately and excluded from the class columns. An in-range exit is counted *instead of* its class.

| Workload | `0` | `0xffff` | `0x20ffff` | `0x60ffff` |
|---|---|---|---|---|
| Spelunky Classic | 117.5 (+11.7 wait) | 216.6 (+33.5 wait) | 118.3 (+1.9 wait) | 253.9 (+33.7 wait) |
| StarCraft | 14.5 | 18.2 | 20.1 | 18.3 |
| Heroes II | 1.78 | 1.91 | 2.36 | 2.75 |
| Spelunky HD | 65.0 | 58.0 | 62.2 | 62.4 |

How the exits by guest opcode move on Spelunky Classic:

- **`0xffff`.** at-push 31.5, at-FF/4 29.9, unsup 26.7, at-FF/2 17.7, dfold 14.0.
- **`0x20ffff`.** at-FF/2 falls to 0.4 and at-push to 4.3. The calls become exitc 23.5 (12.6 with a program at the target) and exiti 15.6 (15.3).
- **`0x60ffff`.** at-push falls to 0.01 and at-FF/4 to 0.6, and dfold falls 14.0 → 1.1. Exits rise to exitc 98.5 (41.0 with a program) and exiti 28.3 (27.2). These are now chaining opportunities: under timing they are chains, not returns to threaded code.

There are 2462 EXITC and 1356 EXITI sites on Spelunky under `0x60ffff`. The FF/2 sites are close to monomorphic in practice. Across a whole StarCraft timing run, the per-site cache took 212 fills for 1.12M hits. Its 5.0M misses are a target with no program, not a site with too many targets. ICHK refused 0.69M on Spelunky and 4.3M on Heroes III; those refusals are API calls through a register. Full tables: `census/census-table.txt` and `census/census2-table.txt`, made by `census/xcls-table.js`.

#### Exactness

Every comparison below ran under `--branch-clock`. All A/B pairs are identical.

- **Box timing lane.** Every arm of every workload produced the same API count, batch count and end-frame SHA:

  | Workload | API calls | Batches | End-frame SHA |
  |---|---|---|---|
  | Spelunky Classic | 3440064 | 32700 | `6a4436d8e792d22f` |
  | StarCraft | 1612304 | 7000 | `81ef8c8536c09d9f` |
  | Heroes II | 1187408 | 1800 | `0149f985b3195806` |
  | Spelunky HD | 2515923 | 237550 | `28aa1728c441e8b2` |

  This holds across all 6 × 4 runs per workload.
- **Census lane.** Mask 0 (Z) gives the same end frames as every other census arm, which makes mask 0 the reference.
- **`exact/exact.js`** compares the full API histogram, batches and PNG MD5 for masks 0, `0xffff`, `0x200000`, `0x20ffff`, `0x600000` and `0x60ffff`. Both apps were identical in every mask:

  | App | Batches | API calls | Histogram | PNG |
  |---|---|---|---|---|
  | Metrojd (GM7) | 30000 | 248378 | `bbd279df` | `d693cedc` |
  | Inno Setup (a Delphi program whose fold does not fire) | 3000 | 182 | — | `3aba39f0` |

- **Unit tests.**
  - `test-uop-opt` passes on 28 arms × 2 clocks with 31 invalidation checks. These cover recursion, polymorphic FF/2 sites, SMC on a cached target, a budget cut mid-chain and fold decline.
  - `test-uop-compiler` passes under masks 0, `0x200000`, `0x600000` and `0x60ffff`.
  - `test-delphi-fold` and `test-dispatch-macro` pass.

#### Timing (box fast-near-3tb-1, x86-64, Node at ~/wa-bench/node)

Method:
- Fixed work, measured as whole-run `/usr/bin/time` user CPU (the primary metric).
- One lane on each of E-cores 25 and 27, pinned with `taskset`.
- Arms interleaved round-major, rotated, and reversed on odd rounds; n = 6 per arm.
- f1 and f2 are two copies of the `0xffff` reference. Control is mean(f1, f2) of the same round, and the null band is f2/f1.
- The module is `3b2dd23b`. Results: `box/results.jsonl`, summarized by `timing-summary.js`.

Whole-run user CPU against control, as median [range]:

| Workload | null band f2/f1 | `0x20ffff` (fc) | `0x60ffff` (fch) |
|---|---|---|---|
| Spelunky Classic (32700 b) | −0.04% [−1.58..+0.26] | −2.35% [−2.65..−1.59] | **−3.89% [−4.59..−3.09]** |
| StarCraft mission (7000 b) | +0.26% [−0.23..+2.44] | **+30.71% [+29.09..+51.26]** | −1.64% [−2.35..+17.65]¹ |
| Heroes II (1800 b) | +0.45% [−0.45..+2.38] | +1.01% [−0.37..+2.35] | +0.22% [−1.02..+2.14] |
| Spelunky HD (237550 b) | +0.01% [−0.48..+0.74] | −2.41% [−2.85..−1.33] | −0.00% [−0.66..+1.05] |

¹ The +17.65% is one round, round 2; the other five fch rounds are −2.4% to −1.9%.

The gameplay CPU windows show the same signs but smaller effects. On Spelunky the window (21000–29000 and 29600–32600) gives fch −0.76% and fc −0.43%, so most of the whole-run gain is in boot and level generation. On Spelunky HD the window gives fc −3.65%. On StarCraft it gives fc +19.9%.

**`0x200000` alone regresses StarCraft by 30%.**
- **Program counts.** On the full run, installs fall 13405 → 4638 and compiled instructions 479K → 247K. On a 1500-batch laptop reproduction (`sc-diag/`), installs fall 520 → 278.
- **Where the time goes.** `$uop_fast` self time falls 17.6 s → 12.1 s, while threaded handlers rise (`$th_load32_rop` 0.38 → 1.36 s, `$th_store32_rop` 0.27 → 1.25 s, `$th_jcc_z` → 1.08 s, `$branch_end_at` 0.27 → 1.07 s). The code that is no longer compiled runs threaded instead.
- **Cause.** A call that used to cut the region, so the head was retried or compiled smaller, is now a chaining edge. Its callee is not a loop head, so nothing compiles it.
- **`0x400000` repairs it.** Under `0x60ffff`, StarCraft has 15337 installs and runs −1.6%; on the laptop reproduction batches 300–1500 take 11.0 s against 11.9 s.
- **Rule.** Never enable `0x200000` without `0x400000`.

**Chaining activity, StarCraft full run.**
- **fc:** 0.43M chains with 0.43M site-cache hits, against 3.04M call exits.
- **fch:** 1.12M chains against 6.16M call exits. Of those exits, 5.04M found no program at the target, and 3440 were ICHK refusals.

**Native code**, arm64. `cc/nt-ctl` is 783c9620 (control) and `cc/nt-new` is 3b2dd23b. The captures are in `native/`, taken with `tools/wasm-native.js` as fixed in 74bed0a57. The engines are Node 24.21 / V8 at the turbofan tier and SpiderMonkey at the Ion tier.

| Function | Engine | Control | New | Notes |
|---|---|---|---|---|
| `$uop_fast` | Ion | 3754 insns / 15016 B | 3770 / 15080 B | bl 16 and blr 4 unchanged |
| `$uop_fast` | V8 | 4190 insns | 4198 | bl 38, blr 8 and spills 75/160 unchanged |
| `$uop_run` | Ion | 401 insns | 484 | bl 17 → 21 |
| `$uop_run` | V8 | 2372 insns | 2536 | bl 100 → 107, stack stores 284 → 299 |

The dispatch head of `$uop_fast` is unchanged; the new ops only widen its jump table to the `$uop_run` hand-off. No x86-64 capture was taken for this pass.

**Browser GM steps/s: not measured.** Two headful Threads attempts were made with `spel-browser-run.js` on dev-server `--isolate` :8812.
- **First attempt.** It served no DLLs, because the worktree's `test/binaries/dlls` was empty.
- **Second attempt.** The page stalled in the intro wait for 15 minutes, at laptop load averages of 42–81 (the methodology baseline was 7–11).
- **Evidence:** `browser/`. This needs repeating on a quiet machine before any default change.

**`0x800000` KCALL was not built.** The fold the census points at is Delphi's `$th_delphi_rtti` (op 395, `10-helpers-delphi-fold.wat`). It is a threaded handler that ends in `dispatch-next`/`branch_end`, and it owns its fallback, partial path, `d_charge` and `$gmf_run`. A KCALL service op would first need that handler split into a callable status function, with the exact charge and an effect summary returned. That is a refactor of the fold, not a uop pass.

The census bounds what KCALL could save on Spelunky. Program exits at dfold are 14.0M under `0xffff`, 0.26M under `0x20ffff` and 1.14M under `0x60ffff`. Chaining already removes most of them: the fold's callers now leave through EXITC into the fold's own threaded entry.

**Recommended default.**
- **Keep `0x200000` and `0x400000` off for now.**
- **`0x60ffff` is the candidate** for the next default. It is exact everywhere measured. It is a resolved win on Spelunky Classic (−3.9%) and StarCraft (−1.6%, 5 of 6 rounds), and inside the band on Heroes II and Spelunky HD.
- **Before flipping it,** confirm GM steps/s in a quiet headful Threads browser run.
- **`0x200000` without `0x400000` must never ship.**

### 10.14 spel-compiler: M2 store forwarding and the inline TLB (branch `opt/spel-compiler`, 2026-11-30)

Branch `opt/spel-compiler`, base `08df74b48` (bench/more-apps). Two new bits,
both default off; `set_uop_opt` now takes `0x7FFFFFFF` (`0x800000` stays
KCALL's). Mask 0 is byte-identical to the base (`test-uop-opt-identity`
against the base module). Evidence: `scratch/runs/20261130-spel-compiler/`.

| Bit | Piece | What it does |
|---|---|---|
| `0x1000000` | M2 | Extends M1 (`0x1000`). A 32-bit store of a full register leaves an M1 entry keyed by the bytes it wrote, so a later load of the same bytes is a MOV from that register (killed by the same rules: any aliasing store, a write to base, index or holder). And a block whose every in-region edge comes from one earlier block starts with that block's exit table instead of an empty one (`$uc_m1_carry`: a 16-slot snapshot ring in `$UOP_CSCRATCH`'s free tail; nothing is carried after a call, RET or table jump). |
| `0x2000000` | TLB | `$uop_reguard_wide` records each 64 KB block it proves as `{base\|1, delta, rw, epoch}` in a 16-entry table per arena (windows area `+0x2E00`). On a window miss, `$uop_fast` looks the address up inline; on a hit with the current `$UOP_WIN_EPOCH` it installs `{block, 0x10000, delta}` in the access's window slot and retries the op, without leaving to `$uop_run`. Still call-free; skipped under the write census and for an access that would cross the block. |

**Census** (Spelunky Classic, classic route, branch clock, `0x6ffdb7` vs
`0x36ffdb7`, gameplay window 29600–31000):

- Re-guards: whole run to 29600 **159.8M → 13.9M** (146.0M TLB hits);
  in the window 1.65M → 0.45M (1.20M hits). `$uop_run` service calls
  in the window 3.09M → 1.89M. Identical blocks (79,244,020) and API count.
- M2: M1 sites 260 → 1162, 572 store forwards, 8295 block labels that
  started with a carried table (static counts per compile).

**Items not built, and why** (census numbers from the same route):

- *IAT thunk folding.* A call to an API thunk always exits the program; in the
  gameplay window `call [abs] → api` is 0.00% of block entries and
  `jmp [abs] → api` 0.01% (`tools/call-form-weighted.js`). No ceiling.
- *4-entry PIC.* The existing EXITC/EXITI site cache took 57.8M hits for
  36.5K fills over the whole run; a miss still chains through the map.
  Guest indirect calls are 0.48% of block entries (polymorphic `call ebx`
  0.23%). A wider cache can save at most the 36.5K map lookups.
- *KCALL.* Program exits at the Delphi fold are 0.24M per whole run under
  call chaining (§10.12), and it still needs the fold split into a callable
  status function.
- *PUSHN/POPN.* In the window, push/pop are 27.9% of x86 instructions, 72%
  of pushes and 91% of pops in runs ≥2 (`tools/stack-shape-census.js`), but
  coalescing saves only the ESP adds (≤ ~10M simple ops per 1400 batches, an
  estimated ≤0.5%), and a deopt inside a coalesced run would need the
  pending ESP delta in every stub.
- *Trace inlining / hot leaf functions.* `0x400000`'s trace floor of 3
  already compiles RET-holding leaf traces. In the window there are 0.97M
  call exits, 0.37M of them chained; the 0.61M without a program at the
  callee are declined heads (head-unsupported 71 sites) or code that never
  gets hot. A per-target census comes first.
- *MCOPY16 / LStrAsg.* Delphi LStrAsg runs native 237 / fallback 337 times
  per whole run. MCOPY run counts in the window were not censused; not built.
- *Cross-block dead flags.* Already covered by C3 (`0x40000`, edge-placed
  records): 65K fused records, 1.9K edge records.

**Exactness** (branch clock, `--trace-api-counts` histogram digest, API
count, batches, end-PNG sha). On the spc-bench boat box, the masks were
base@0, branch@0, `0x6ffdb7` (base and branch), `0x1000000`, `0x2000000`, and
XC plus `0x1000000`, `0x2000000` and `0x3000000`. All of them agree on
spelunky_classic, Spelunky Classic HD and castle_gm5. Every timing arm
also agreed on API/batches/PNG on fast-near (spelunky_classic, spelhd,
metrojd_gm7, castle_gm5, red_alert_95_demo, caesar3_demo, h2g, g_h3,
starcraft_shareware) and on the laptop `tools/uop-opt-exact.js` (h2, sc,
sol at all seven masks).

**Timing** (user CPU, paired per-round Δ vs N = branch @ `0x6ffdb7`, median
of n=6 [min..max]; N2 is a second N arm, the null band. Each table comes from one box and
must not be compared across boxes). The two items are the whole stack, so
"alone on XC" is H1000000/H2000000, "cumulative" is M2 then +TLB
(H1000000 → H3000000), and "leave-one-out" from the full stack is H2000000
(full − M2) and H1000000 (full − TLB).

| Box / app | +M2 (H1000000) | +TLB (H2000000) | full (H3000000) | null N2 |
|---|---|---|---|---|
| boat spc-bench, spelunky_classic whole | −0.19% [−5.2..+0.4] | **−7.95%** [−12.8..−6.3] | **−6.49%** [−12.4..−5.1] | −0.05% [−2.2..+0.8] |
| fast-near E18, spelunky_classic whole | +0.27% [−8.7..+1.4] | **−7.68%** [−19.7..−3.2] | −5.10% [−21.3..+11.9] | +1.44% [−14.7..+7.1] |
| boat, spelhd whole | +1.22% [−3.8..+7.5] | −1.61% [−4.1..+6.2] | −1.36% [−4.4..+0.5] | −0.39% [−1.9..+0.6] |
| fast-near P, spelhd whole | +0.23% | +0.30% | −0.48% | +0.18% |
| boat, castle_gm5 whole | −0.52% | −1.69% | −1.63% | −1.08% [−2.1..−0.8] |
| fast-near P, castle_gm5 window | −0.31% | −2.27% [−8.8..−0.5] | **−4.95%** [−8.1..−1.3] | −0.06% [−2.8..+1.5] |
| fast-near P, metrojd_gm7 / red_alert_95 / caesar3 whole | +0.45 / −0.94 / +0.29% | +0.36 / +0.86 / −0.05% | +0.34 / +0.69 / +0.26% | +0.54 / +0.29 / −0.39% |

The Spelunky Classic gameplay window (1400 batches, 1.5–4 s) is too short to
resolve; the whole-run gain is in the loading phase (146M re-guards to the
window turned into TLB hits).
| fast-near E16/20 (load ~30), h2g / g_h3 / starcraft whole | +4.52 / −2.82 / +2.80% | −0.53 / −1.86 / −2.91% | +0.86 / −3.28 / −1.91% | −0.48 / −5.06 / −2.06% |

The fast-near rows for h2g/g_h3/starcraft ran at load ~30/32, and their
null bands (to ±20% per pair) swallow every arm.

**Native shape.** `$uop_fast` stays call-free. On arm64 and on x86-64,
neither engine added a call to `$uop_fast`, and its code size went up by
1.0–1.2%:

| `$uop_fast` capture | control | tested | calls (control → tested) |
|---|---|---|---|
| arm64 Ion | 21240 B | 21440 B | `bl` 2, `blr` 4 → unchanged |
| arm64 TurboFan | 4243 insns | 4291 insns | `bl` 16, `blr` 7 → unchanged |
| x86-64 Ion (SM 140) | 20235 B | 20475 B | 7 → 7 |
| x86-64 TurboFan (V8 13.6) | 21504 B | 21696 B | 23 → 22 |

The fill lives in `$uop_reguard_wide`, off the op loop. That function grew
on every capture: Ion 94 → 137 instructions (arm64) and 281 → 423 B
(x86-64); TurboFan 425 → 800 instructions (arm64) and 1728 → 3584 B
(x86-64). Captures are in `scratch/runs/20261130-spel-compiler/native/`.

**Verdicts.**

- **TLB `0x2000000`: keep (opt-in).** −7.7 to −8.0% whole-run CPU on Spelunky
  Classic, outside the null band on both boxes. On every other app it is
  inside the null band, and it is exact everywhere. It is a candidate for
  the default stack once an n≥6 run on a quiet box confirms it.
- **M2 `0x1000000`: keep off.** It is exact, but no app moved outside the
  null band, alone or stacked. Leave-one-out from the full stack agrees:
  dropping M2 (H2000000) is no worse than the full stack.

### 10.15 The default mask: `0x26ffdb7` (branch `opt/merge-stack`, 2026-11-30)

`opt/merge-stack` stacks tier-stack (`7dcb058f7`), x87-lazy, the TLB/M2
bits, the bench routes and the replay-tool fixes on main, plus four
exactness fixes found while measuring it:

- **RLE_RUN fold off under `--branch-clock`** (Caesar III). The H424 fold
  ran a sprite row in one step at a flat charge with no mid-row stop, while
  the tier charges every executed branch, so the batch stop point depended
  on which code was compiled (mask 0 vs `--no-uop` from batch 787; the A1
  arena swap moved it again at batch 1465). The fold cannot stop mid-row, so
  the branch clock does not emit it. Test: `c3-rle-rows` in
  `test-uop-compiler.js`.
- **H438 AoE span prefix charges its interior Jccs under the branch clock**
  (`test-aoe2-span-prefix.js`).
- **VFS file times from the guest calendar** (`lib/filesystem.js`
  `fileClock`): AoE I's FindFirstFile walk wrote `Date.now()` into
  WIN32_FIND_DATA, so runs diverged at random — the "nondeterminism at the
  defaults" and at `0x6ffdb7` (`test-vfs-file-clock.js`).
- **Spin-park needs an unchanged stack window** (civ2_mge false park) and
  **every DLL initializer gets the guest-clock hook** (gta2_demo DllMain #DE).

**Sweep.** 12 apps, two quiet 4-vCPU boat boxes (each app's arms all on one
box), `--branch-clock`, n=6 interleaved and rotated, one run per CPU,
gameplay-window user CPU paired per round against mask 0 (Z), null arm Z2 =
the same build under a second name. Arms: X `0xffdb7`, XC `0x6ffdb7`, XC4
`0x6ffdb3`, each with and without TLB (T = `|0x2000000`), XCTM = XCT + M2
`0x1000000`, M = main. Median paired Δ % vs mask 0 (XCT/XCTM from the second
round on the tree with the c3 fix; c3 only in that round):

| app | null band | X | XT | XC | **XCT** | XC4 | XC4T | XCTM |
|---|---|---|---|---|---|---|---|---|
| g_h3 | ±3.5 | -7.6 | -8.0 | -9.8 | **-5.5** | -9.0 | -10.4 | -5.9 |
| ra | ±1.3 | -5.3 | -4.9 | -6.0 | **-9.2** | -6.4 | -8.5 | -8.7 |
| total_annihilation_demo | ±2.4 | -1.2 | -2.5 | -1.8 | **-4.0** | -2.6 | -4.0 | -5.1 |
| castle_gm5 | ±1.2 | -5.7 | -4.5 | -5.9 | **-7.4** | -6.4 | -5.7 | -7.9 |
| spelunky_classic | ±1.5 | -18.5 | -19.9 | -20.9 | **-21.2** | -22.2 | -16.8 | -21.1 |
| caesar3_demo | ±0.8 | -2.0 | -3.3 | -8.7 | **-9.9** | -7.7 | -8.3 | -9.5 |
| h2g | ±0.4 | -1.2 | -1.2 | -3.2 | **-2.4** | -2.3 | -2.8 | -3.4 |
| starcraft_shareware | ±0.7 | +0.1 | -2.4 | +1.5 | **-1.9** | +1.6 | -0.6 | -1.5 |
| moorhuhn | ±2.3 | -4.5 | -6.0 | -5.0 | **-5.2** | -3.9 | -4.8 | -6.4 |
| jazz2_demo | ±0.8 | -1.4 | -2.2 | -1.4 | **-2.7** | -2.2 | -2.9 | -1.5 |
| pinball | ±0.9 | -1.3 | -2.1 | -4.7 | **-5.4** | -4.5 | -4.7 | -4.9 |
| simcity2000_demo | ±1.0 | -1.7 | -3.9 | -8.2 | **-10.8** | -6.1 | -9.6 | -10.3 |

XCT is the only stack faster than mask 0 on every app with nothing above
its null band + 0.5% (XC and XC4 sit at +1.5% on StarCraft without the TLB).
XCTM against XCT directly is within ±2% both ways, so M2 stays off.

**Exactness.** Every arm of every app gave the same API count, batches and
end PNG within the sweep; a separate n=1 pass with `--trace-api-counts`
gave one API histogram, count, batch count and end PNG per app across
`--no-uop`, `--uop-opt=0`, the unset default and `--uop-opt=0x26ffdb7`.

**Default.** 07d's `$uop_opt` initializer is `0x26ffdb7`; the main
instance's init already picks A1's big arena from it. `--uop-opt=0` /
`?uop-opt=0` is the tier as it was: `test-uop-opt-identity` checks unset ==
`set_uop_opt(0x26ffdb7)` and mask 0 == the pre-default build (both clocks)
and == main (block clock; on the branch clock main still has the RLE fold).
Evidence: `scratch/runs/20261130-merge-stack/`.

### 10.16 Loop opts: compile work, zero-upper rewrites, fused CHK, LUT (branch `uop-loop-opts`, 2026-12-02)

Four opt-in bits, none on by default (the default stays `0x26ffdb7`; all four on the default is `0x3e6ffdb7`). Nothing keys on an app or an address. Evidence: `scratch/runs/20261202-uop-loop-opts/`.

**A `0x4000000`: compile waste.** The census now has compile-cost records (kind 20, `tools/uop-census.js` prints them) and `runner-experiments` prints `uop ccost:`. On Heroes III boot to batch 1500 (counts, not time) there were 491 compiles of 450 heads, 1432 attempts, 1932 scans, 626,974 decoded instructions, **8,757,379 insertion-sort steps** and 282,279 reach visits. The address sort in `$uc_form_loop` is O(n²), and it runs on every rung of the retry ladder and every R2/C2 rescan; the worst heads took 13 attempts and up to 454K steps per compile. It is replaced by a merge sort that gives the same order. Programs are byte-identical: the test-uop-compiler arena digest matches the origin/main control build at both `0x26ffdb7` and `0x66ffdb7`. Decode is not cached across attempts, because `$uc_decode` has side effects (`uc_st_lock`/`uc_st_fs`) and the records are mutated after it; that cost remains.

**B `0x8000000`: zero-upper rewrites.** Rewritten on the H3 walk: 686 (`uop post: zx-rewrites`). Two items in the design were **not built**, for exactness:
- Sinking dead flag records to the loop exit. A window miss in the next iteration exits to threaded code mid-loop, and that exit observes the previous iteration's flags.
- LICM of invariant loads. In every H3 hot loop, a candidate load shares the loop with a store (for example `STX16 [ebp-2]`) that cannot be proved disjoint.

**C `0x10000000`: CHK folded into the branch it guards.** This is not "charge once per N iterations": the budget is still checked at every iteration's back edge, but by the branch op itself.
- **Why it is exact.** The budget is only spent by branches, so it is the same at the branch as at the CHK. With no budget left, the fused op goes to the CHK's own stub. The ops moved ahead of it write only temps that nothing else names, or flag records, which hold the branch's flags. Both clocks are exact (test cases `opt-c-chk-*`, and both clocks' batch stops).
- **Hits:** H3 walk 718.

**D `0x20000000`: LUT.** On the H3 walk alone it found **0** pairs, because x86 puts `add`/`inc`/`dec` between the index load and the table load, and reordering them would change what a miss exit sees. After B it finds 13. Hits elsewhere: Heroes II 2, StarCraft 1.

**H3 hero walk** (snapshot at 4292, click 400:340 at 4300, window 4305–4375, `--branch-clock`, `--batch-size=200000`). Counts, not time, from `--handler-hist-thread=all`:

| arm | mask | uop blocks | uop visits | visits/block | Δ visits |
|---|---|---|---|---|---|
| control | 0x26ffdb7 | 17,287,675 | 205,373,001 | 11.88 | — |
| A | 0x66ffdb7 | 17,287,675 | 205,373,001 | 11.88 | 0 |
| B | 0xa6ffdb7 | 17,231,448 | 181,869,644 | 10.55 | −11.4% |
| C | 0x126ffdb7 | 17,231,448 | 194,918,372 | 11.31 | −5.1% |
| D | 0x226ffdb7 | 17,287,675 | 205,373,001 | 11.88 | 0 |
| all | 0x3e6ffdb7 | 17,222,016 | 171,762,449 | 9.97 | −16.4% |

- **Spin share.** The clock-wait loop is `exe+0xd2280`, which calls timeGetTime; it is declined head-unsupported, so it runs threaded only. It accounts for 5,129 threaded blocks, 0.03% of the window's blocks and 0 uop visits. So the reductions are the same with or without the spin.
- **Where the uop blocks are.** Of the blocks run in live programs, 86% are in the renderer heads (`0x470000`–`0x472fff`) and 12% in the map loops (`0x40e000`–`0x411fff`).
- **Why B and C shift some blocks to threaded code.** They move about 56K uop blocks to threaded code. Smaller programs change when the arena flushes (from batch 4298 to 4297), so a different set of heads gets compiled afterwards. Guest results do not change.

**Exactness.**
- **H3 walk, all six arms, census-free snapshot.** Each arm restores the same snapshot and its mask is set with `--snapshot-set`. At batch 4379 the arms agree on all of the following:
  - the frame md5;
  - the per-API counts;
  - the crossing digest over all 2,712,956 host-import crossings;
  - every host-part digest.
  The whole-memory hash differs between arms, but it also covers emulator-private compile scratch and arenas.
- **Heroes II, Caesar III and StarCraft** (800 batches, `--branch-clock`, control against all four bits): frame md5, API totals and every part digest except `desktop` match. `desktop` also differs between two control runs.

**`--snapshot-set=EXPORT:VALUE[,…]`** (in `lib/snapshot/run-wiring.js`). After `--snapshot-load`, it calls each setter on every restored instance, then `test_arena_flush` and `uop_flush`. It is outside the run fingerprint, so A/B arms can resume one saved state. Use `set_uop_opt:0,set_uop_opt:MASK` so that every arm, the control included, takes the same `flush_all`.
