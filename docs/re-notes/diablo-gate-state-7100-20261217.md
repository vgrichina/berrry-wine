# Diablo gate state and consumer audit, 7100 (2026-12-17)

Diablo retains its default policy. Complete exact gate equivalence has not been
earned. This investigation concerns Windows 98 emulator compatibility and
performance: guest memory, lazy flags, translated instructions and caller state
are inspected only to understand what the emulator's consumers can observe.

Evidence: `scratch/runs/diablo-gate-state-20261217T7100/`. The retained inputs
are the actual 6976 native observations, not the 7032 analytical flag model.
`retained-input-pins.json` names and hashes all nine boundary/global files and
all nine full-memory gzip files. Source def/use refers to canonical Git
`876c5a4039ac2efc309bd71eb11b43ce90717585`, the source of 6976; current physical
WIP is separately recorded and is not adopted. The source index has 401 pinned
files. No source tree copy, engine edit, recorder edit, policy change, golden
change or new classification is involved.

The earned [6952 recipe](../perf/recipes/diablo_demo/branch-clock-6952/README.md),
[6976 negative](diablo-uopgate-6976-20261217.md), coordinator 7024 artifact audit
and coordinator 7032 flag lead remain separate evidence. Old 6976/6288 process
scopes remain closed. No old endpoint is contacted. ROOT7088 owns the recorder
endpoint drain repair separately; its later publication does not retroactively
change these observations. No fresh gameplay capture or snapshot-importer
qualification is claimed by this direct-consumer investigation.

The three current Tier A tasks remain distinct: gameplay regression comparison,
qualified snapshot/WARP corpus, and per-app gate measurement. 6952 earned the
named town corpus; that does not make the gate exact or supply a timing result.

## Boundary coverage

The prepared, **unexecuted** `recompute.cjs` would compare complete raw memory
streams without a mask and all 7,003 actual cells in each of the three retained instances. It would check every
unequal range and cell against the retained 6976 artifact, and independently
check each decompressed memory SHA against its original observation header.
START is 3100; original MARK and actual END are separately retained at 3280.

The queued scope closed before admission, so independent recomputation did not
run. These are retained 6976 reference counts, **not newly reproduced results**:

| Default versus | Boundary | Unequal bytes | Unequal instance/cell values |
|---|---|---:|---:|
| Null | START / MARK / END | 0 / 0 / 0 | 0 / 0 / 0 |
| Gate | START | 3 | 22 |
| Gate | Original MARK | 1,084,446 | 150 |
| Gate | Actual END | 1,084,446 | 150 |

There are 146 distinct unequal global names across these boundaries, including
the eleven unclassified names below. Classification in the existing snapshot
code is an inventory fact, not an exemption from consumers or equality.
`per-field-consumers.json` and `per-field-consumers.md` provide one row for
**every** unequal name, with its index/type, actual values, actual instances and
boundaries, every source read/write, enclosing function or WATX macro, public
exports and matching canonical host call sites. `source-consumers.json` also
retains the lexical function/call inventory and all eleven region references.
These are def/use inventories; indirect dispatch, macro expansion, host
admissibility and path-sensitive reaching definitions are not proved by a
lexical scan.

## Actual flags and their consumers

7032 derived EFLAGS 0x246 for main's observed logic mode, but did not execute a
Wasm getter. The prepared, **unexecuted** control would add exports for the
existing canonical functions to the retained observation twin. Its planned
identity checks would require only the export section to change:
all other sections and every original export entry must remain byte-identical.
The script would also check each selected function body against the retained
original base module. There is no compiled replacement implementation of a getter.

Original base SHA-256:
`7b44bfee1a637556d41bf16ff22024499370607ba3c8d6c47a805e35a062d8a6`.
The exact retained twin SHA-256 is
`4ede8a3d32cabd5656056ee231090613af12a4c8efb4b876ef20b7e8d44c1037`.
The script checks both identities before creating an `export-proof.json`.
That output does not exist: the runtime phase never began.

For each of nine actual arm/boundary pairs, the control would instantiate all
three actual module instances, restore all 536,870,912 memory bytes and every
mutable cell from that exact boundary, then check all 7,003 cells including
immutable cells. This is a proposed diagnostic input restoration only, not a
qualified gameplay snapshot import or modification to an original arm.
The intended restoration preserves raw words; it introduces no common operands
or synthetic flag mode. The six canonical flag getters, `build_eflags`, the
public EFLAGS getter and all sixteen `eval_cc` conditions would then execute.
Complete raw memory/global before/after checks would test read-only behavior.
Public raw flag, caller and counter getters are also authored in the control.
None of these calls executed here; 7032 therefore still has no executed
boundary-getter confirmation from this task.

Even immediate canonical EFLAGS equality would have a narrower scope than raw
operand equivalence. Actual source consumers of `$flag_a` / `$flag_b` include:

- `03-registers.wat:1591..1653`: mode-dependent getters. In mode 3 their
  canonical arithmetic results ignore the unequal operands; `get_of` still
  reads operand signs before selecting a zero result.
- `03-registers.wat:1749..1776`: `save_caller_regs` writes raw a/b to guest-stack
  frame offsets 24/28; `restore_caller_regs` reads them back. The prepared
  direct-consumer control would call the real save function after the
  read-only checks and record its actual frame. It did not execute.
- `13-exports.wat:724..738`, `lib/com-guest-continuation.js:73..77`: the
  invocation-checked COM callback getter transfers the six raw flag fields to
  the callback frame. The token check is a real precondition; this control
  does not fabricate a callback token or infer a future callback.
- `07j-uop-jit.wat:310..311`, `09c9-winhelp-ui.wat:2138..2139`,
  `09e-win16-api.wat:617..618`: JIT, help and Win16 frames copy raw operands.
  `05-alu.wat:2971..2972` and `10-helpers-gml-eval.wat:721` retain raw state
  locally. The `ux-cf`, `ux-of` and `uop-fast-loop` macros have additional
  mode-dependent reads. All their write sites are in the per-field ledger.
- `13-exports.wat:1649..1650` exposes the actual raw operands directly through
  `get_flag_a` and `get_flag_b`; the CLI's diagnostic callers are named in the
  canonical host-site inventory. Those outputs cannot be called equal merely
  because `get_eflags` agrees.

The outstanding flag proof is therefore precise: which producers last wrote
the operands in the original execution; which subsequent admissible guest,
COM/JIT/help/Win16/caller-save or host paths can read/copy them before another
complete defining write; and whether a raw copy becomes guest-visible storage.
The plausible threaded-logic versus RECAND producer explanation from 7032
remains an explanation candidate, not an executed reaching-definition trace.
Direct controls are not claims about the original next instruction.

## Recorded caller path, actually executed in 6976

`retained-executed-consumers.json` independently audits the already-decoded
actual WARP crossing streams. Each arm has 148,210 events and 48,806 export
calls. Of the named raw flags, EFLAGS, history and residual counter getters,
only `get_dbg_prev_eip` appears: 36 times per arm, always instance 2, batches
3104, 3109, ..., 3279. All 108 complete call/return windows compare exactly.

The recorded stack address is 2,129,657,764 and its return is 7,571,707. Code
range getters return [4,198,400, 4,853,760), history returns 7,571,673, and
image base returns 4,194,304. Both return and history lie outside the code
range. The canonical wait-completion source therefore skips its CALL scan;
the recorded `set_eip` argument remains 7,571,707 in every window. These are
actual executed exports/returns from the original capture, not a new getter
run or an inferred result for an unequal main cell.

There are zero recorded calls to `get_flag_a`, `get_flag_b`, `get_eflags`,
`get_dbg_prev2_eip`, `get_loop_selfloop_blocks`, `get_tree_decl_uop` or
`get_tree_decl_uop_fn` in those streams. Absence of exported calls says
nothing about internal Wasm consumers. In particular, all observed history
getters use the unchanged cooperative cell; this does not discharge main's
unequal history or any future wait/callback path. The stream hashes and all
three arms' exact windows are retained. The first read-only inspection attempt
failed an event-window offset assertion before writing a result; the corrected
static inspection exited 0. No emulator process or endpoint was involved.

## Eleven residual names: ownership, consumers and missing proof

Every row below is main instance 0 at original MARK and actual END. The precise
source lines are canonical-6976 lines. Their cells remain significant.

| Cell | Default / gate | Concrete consumer and producer evidence | Exact remaining obligation |
|---|---|---|---|
| `$op_index_n` | 7 / 2 | `04-cache.wat:$te` reads the length, appends an op pointer and increments it (2627..2633). `decode_block` defines it at 2999; `decode_run` reads it at 6712/6716. Loop matchers, page op-bit publication, cached classification and block installation also read it. | Prove every reachable consumer uses its own newly defined op-list and matching memory before reading this retained length; include cache-hit, fold-decline and direct/export paths. A later reset on one path is insufficient. |
| `$dbg_prev_eip` | 4472451 / 4472463 | Chain/branch/run paths update the block history. `lib/thread-manager.js:_readWaitReturnAddress` (978..1001) and guest-worker `completeWait` (1990..2020) consult it when the stack return lies outside the code range, then scan for CALL and can set guest EIP to the recovered address. Public getters and diagnostics also read it. | Establish actual stack/code-range/fallback conditions and every wait/callback completion path before the next defining dispatch; a diagnostic name does not exclude guest control flow. |
| `$dbg_prev2_eip` | 4472851 / 4472534 | Run/chain history shifts prev into prev2. `05-alu.wat:$th_ret_guard16`, `05c-seg16-ops.wat:$win16_set_sreg`, `06b-core-handlers.wat:$th_zero_entry`, decoder trap reports and public getters read it. | Prove which guarded/error/report paths are admissible before the history advances, and preserve unequal public observations. No inference from main's normal-looking PNG. |
| `$flag_a` | 1 / 0 | Actual raw getter, mode-dependent getters, caller-save stack slot 24, COM/JIT/help/Win16 frames and local save/restore readers listed above. | Complete raw-copy and reaching-producer proof beyond immediate EFLAGS/condition equality. |
| `$flag_b` | 1 / 0 | Actual raw getter, mode-dependent getters, caller-save stack slot 28 and the same raw-frame consumers. | Same lifetime proof, including writes that change mode while preserving or copying part of the old record. |
| `$ea_temp` | 6338021 / 5884592 | `05-alu.wat:$read_addr` (895..899) returns it when the actual thread word is `$SIB_SENTINEL`; FPU/SSE operands also consume it. SIB/EA16 producers define it. Block-exec spill/reload paths and Win16 bridge frame offset 252 copy it. | For each admissible operand/bridge path, prove a dominating matching EA producer or preserved frame; examine the actual thread word and dispatch entry, not just the value's name. Direct reader calls cannot prove original dispatch admissibility. |
| `$loop_selfloop_blocks` | 42 / 45 | `07b-loop-match.wat:$loop_match_block` increments it at 2852..2853. `get_loop_selfloop_blocks` (13-exports:3808..3809) returns the cell. The full actual-cell observer also reads it. | Its unequal output is observable. No reduced-counter comparison or new allowance is authorized. |
| `$tree_decl_uop` | 22 / 25 | Tree fold decline paths increment it (5446..5492); public `get_tree_decl_uop` (13-exports:3946) reads it. | Preserve the unequal counter and all original calls; getter observability is not a liveness exemption. |
| `$tree_decl_uop_fn` | 128 / 470 | The same decline paths record the handler at 5448/5466/5493. `get_tree_decl_uop_fn` (13-exports:3947) returns it. | Preserve the unequal last-decline observation; no proof permits classifying it away. |
| `$tree_decl_eip` | 4247490 / 4247292 | `loop_try_tree_fold` writes it at 5267; `tree_decl_term_bump` (5183/5186) uses it for the trace filter and logs the address. | Establish actual `loop_trace`/filter values and all permissible decline entries before the next write. A disabled trace at a single boundary would not prove every future entry. |
| `$tu_fn` | 128 / 470 | `tree_uop_classify` writes it unconditionally at 4460; `bx_try_split` also writes it at 3489. Six read sites serialize it into descriptors: tree fold, region classification, split emission and block installation. | Prove the reaching classifier/split write for all six descriptor stores, including the two callers of `bx_emit_split`; verify descriptor ownership and eventual executor consumption. Several local call-before-store sequences are visible, but are not a complete caller/indirect-path proof. |

All global cells belong to their actual Wasm instance, while descriptor/arena
bytes may be shared among instances. The ledger records the 135 additional
unequal names individually, including all policy/layout, compiler state,
counters and cached values. For each, the exact missing proof names its actual
read functions/macros and the actual instance/boundary combinations. A global
being per-instance does not prove that memory it addresses is private or dead.

## Unequal memory and private ownership

These are MARK and END unequal-byte counts. START differs only in three
`UOP_PRIVATE_OWNER` bytes. Region bases and sizes are resolved from the retained
compiler facts; no address is guessed from a region name.

| Region | Unequal bytes | Concrete ownership/consumer issue still requiring proof |
|---|---:|---|
| `UOP_HOT` | 2,372 | Hot-table setters/bumps and `xlat_reset` consume it. It remains in the actual GHASH spans; different eviction/hotness histories require exact ownership and later code-selection proof. |
| `PAGE_INDEX_ARENA` | 8,365 | Instance page-index partitions are installed by `init_thread`; actual page/cache lookup and invalidation reach them through instance globals. Prove matching key/epoch/stream semantics for every live entry. |
| `PAGE_DIR_BASE` | 53 | Instance directory roots point into the shared page-index allocation. Physical partition identity alone does not establish equivalent future lookups. |
| `UOP_CSCRATCH` | 108,030 | Compiler scratch references occur throughout the compiler. Every differing live slot needs a write-before-read/compiled-reference proof; the word “scratch” supplies none. |
| `UOP_C2SCRATCH` | 136 | Secondary compiler work buffers have the same per-slot lifetime and escaping-reference obligation. |
| `UOP_ARENA_BIG` | 260,533 | The default/home translation arena is read by arena selection and execution paths; old program bytes need reachability/generation proof before they can be considered superseded. |
| `UOP_PRIVATE_OWNER` | 3 | Actual `{base,size}` descriptor is read by `uop_private_skip` and private planning, and written by resize/release under allocator custody. It changes future guest backing availability and remains hashed. |
| `OP_INDEX_REGION` | 332 | Actual op pointers/descriptor work are consumed with `op_index_n`, `loop_op_at`, classifiers and emitters. Correlate each byte with the owning instance, length and defining decode. |
| `BX_RG_BASE` | 1 | Region fact/descriptor helpers `bx_rg_rec`, `bx_rg_word`, `bx_fact` and `bx_const` read this storage. Show what live descriptor or work slot contains the unequal byte and who overwrites/executes it. |
| `VIRTUAL_BACKING_BASE` | 653,438 | These unequal bytes lie inside the actual gate-owned 12 MiB physical translation span. Check the owner descriptor, per-instance arena pointers and every present guest PTE. No-alias at boundaries alone would not prove future allocator/executor effects absent. |
| `THREAD_CACHE_BASE` | 51,183 | Actual per-thread cache partitions contain differing streams. Prove owner partition, live key/generation, indirect dispatch and invalidation behavior across all three instances. |

Of the 1,084,446 unequal bytes, the original GHASH still includes 655,813:
653,438 in the private arena, 2,372 in UOP_HOT and three owner bytes. The GHASH
span list is retained exactly; this task neither subtracts the private arena
nor changes the hash policy. Actual private ownership, PTE exclusion and
translation liveness are separate obligations. An allocation descriptor alone
cannot prove all three.

## Runtime outcome and publication

The finite queued scope started at 06:10:51 UTC and never admitted ALL3. At
06:26:52 its independent disk guard observed 1,593,094,144 free bytes, below
the unchanged 1,610,612,736-byte continuous floor. Its queue child exited by
SIGTERM; both stdout and stderr reached EOF, and the supervisor reported no
leaks. The launcher and child were independently observed absent. The native
receipt, actual child close and EOF observations are retained. The detached
launcher exit code was not observed and is not synthesized from its source.

Admission remained 4,500 MiB RAM and 2,100,000,000 free bytes, ALL3 custody,
3,500 ms fairness, finite watchdogs and the unchanged continuous floors. No
peer was interrupted. No runtime child, raw recomputation stage, Wasm getter,
caller-save control, PTE census, gameplay snapshot importer or replay began.
There are zero newly created Workers and zero Worker joins. The closed queue
scope is not retried. Prepared controls passed syntax checks only. The
retained 6976 results remain historical, not evidence inherited by this task.

The concrete delivery is the complete per-field consumer/actual-value ledger,
eleven-region ownership obligations, exact original caller windows and the
specific missing proofs above. Immediate flag-getter equality, producer
reaching definitions, raw-copy admissibility, private/PTE ownership and
cache/executor lifetime proofs remain unearned. This is an incomplete proof,
not an equivalence pass or a newly reproduced gameplay regression. No scoped
recipe is earned. Result JSON is written last after publication and delivery.

No PMU, USER+SYS A/B, engine benchmark or quiet box is justified before complete
exactness. Thus the requested three interleaved repetitions and independent null
arm remain unrun, as do V8/SM performance acceptance and an app `uopGate` change.
No game regression is inferred from these residuals. No maintained defect has
yet been demonstrated that justifies speculative implementation.

No box is created: box ID, state, expiry and stop receipt are null. Raw recovery
bases, 6952/6976 original artifacts, foreign WIP, Spel07c/07d/Delphi, laptop
generic levers, Sam06-fpu, ROOT7088 and deployments are preserved.

## Complete per-field catalogue

This appendix preserves the concrete source consumers for all 146 names in the
retained unequal-cell artifact. It is not a classification or liveness waiver.
Every value below is an original raw word sequence **default / gate**, with
`S`, `M`, `E` meaning START, original MARK and actual END; `i0`, `i1`, `i2`
name actual instance rows. Equal cells are absent from this unequal-cell ledger.
All are separate mutable Wasm cells. `$uop_blocks` is i64 (two low/high raw
words); the other 145 are i32 (one raw word). Pointers can still escape into shared
memory. Each named consumer requires its actual caller preconditions and a
dominating complete definition, or must retain its unequal observation. The
JSON ledger retains every read/write line, raw value and host site; the table
lists every distinct direct reader with one canonical source location.
Function-local source order is not a whole-program reaching-definition proof.

| Cell / source index | Actual boundary/instance: default / gate | Distinct readers |
|---|---|---|
| `$bx_hot_age` #1963 | Si0 Si1 Si2 Mi0 Mi1 Mi2 Ei0 Ei1 Ei2: `32768 / 524288` | `$bx_hot_bump` src/07c-block-exec.wat:2380; `export:set_uop_hot_age` src/07c-block-exec.wat:2452; `export:xlat_policy_get` src/07d-uop-engine.wat:6955; `export:xlat_reset` src/07d-uop-engine.wat:7024 |
| `$bx_hot_age_left` #1964 | Si0 Si1 Si2 Mi1 Mi2 Ei1 Ei2: `32768 / 524288`; Mi0 Ei0: `1602 / 93685` | `$bx_hot_bump` src/07c-block-exec.wat:2378 |
| `$uop_arena` #2061 | Si0 Mi0 Ei0: `92921856 / 423624704` | `$uop_decl_slot` src/07d-uop-engine.wat:520; `$uop_icg_slot` src/07d-uop-engine.wat:658; `$uop_census_arena` src/07d-uop-engine.wat:834; `export:uop_census_dump` src/07d-uop-engine.wat:849; `$uop_tlb_slot` src/07d-uop-engine.wat:1024; `$uwc_base` src/07d-uop-engine.wat:1196; `$uop_x87_hist_slot` src/07d-uop-engine.wat:1516; `$uop_sse_mem` src/07d-uop-engine.wat:1618; `defmacro:uop-fast-loop` src/07d-uop-engine.wat:5256; `$uop_map_set` src/07d-uop-engine.wat:5474; `$uop_start_byte` src/07d-uop-engine.wat:5500; `$uop_start_bit` src/07d-uop-engine.wat:5504; `$uop_add_range` src/07d-uop-engine.wat:5678; `$uop_cw_word` src/07d-uop-engine.wat:5739; `$uop_cw_rebuild` src/07d-uop-engine.wat:5791; `$uop_code_write_scan` src/07d-uop-engine.wat:5919; `$uop_drop_ranges` src/07d-uop-engine.wat:5938; `$uop_flush` src/07d-uop-engine.wat:5964; `$uop_flush_all` src/07d-uop-engine.wat:5980; `$uop_drop_ranges_in` src/07d-uop-engine.wat:6044; `$uop_reclaim` src/07d-uop-engine.wat:6122; `$uop_place` src/07d-uop-engine.wat:6182; `$uop_cut_slot` src/07d-uop-engine.wat:6198; `$uop_arena_pick` src/07d-uop-engine.wat:6259; `export:set_uop_arena_mb` src/07d-uop-engine.wat:6381; `$uop_xcls_slot` src/07d-uop-engine.wat:6652; `$uop_arena_addr` src/07d-uop-engine.wat:6828; `export:uop_layout` src/07d-uop-engine.wat:6895; `$uc_encode_write` src/07e-uop-compiler.wat:8208; `export:uop_pcc_arm` src/07j-uop-jit.wat:44; `export:uop_jit_layout` src/07j-uop-jit.wat:60; `export:uop_spec_arm` src/07j-uop-jit.wat:175; `export:uop_jitrt_arm` src/07j-uop-jit.wat:235 |
| `$uop_code_bytes` #2062 | Si0 Mi0 Ei0: `2936832 / 11907072` | `$uop_prog_cap` src/07d-uop-engine.wat:255; `$uop_start_byte` src/07d-uop-engine.wat:5497; `$uop_place` src/07d-uop-engine.wat:6139; `$uop_set_arena` src/07d-uop-engine.wat:6243; `export:uop_layout` src/07d-uop-engine.wat:6891; `export:uop_jit_layout` src/07j-uop-jit.wat:56 |
| `$uop_temps_off` #2063 | Si0 Mi0 Ei0: `2936832 / 11907072` | `export:uop_layout` src/07d-uop-engine.wat:6893; `$uc_encode_write` src/07e-uop-compiler.wat:8208; `export:uop_jit_layout` src/07j-uop-jit.wat:60 |
| `$uop_wins_off` #2064 | Si0 Mi0 Ei0: `2953216 / 11923456` | `$uop_decl_slot` src/07d-uop-engine.wat:520; `$uop_icg_slot` src/07d-uop-engine.wat:658; `$uop_tlb_slot` src/07d-uop-engine.wat:1024; `$uwc_base` src/07d-uop-engine.wat:1196; `$uop_x87_hist_slot` src/07d-uop-engine.wat:1516; `$uop_sse_mem` src/07d-uop-engine.wat:1618; `defmacro:uop-fast-loop` src/07d-uop-engine.wat:5256; `$uop_flush_all` src/07d-uop-engine.wat:5980; `$uop_cut_slot` src/07d-uop-engine.wat:6198; `$uop_xcls_slot` src/07d-uop-engine.wat:6652; `export:uop_layout` src/07d-uop-engine.wat:6895 |
| `$uop_map_off` #2065 | Si0 Mi0 Ei0: `2973696 / 11943936` | `export:uop_census_dump` src/07d-uop-engine.wat:849; `$uop_map_set` src/07d-uop-engine.wat:5474; `$uop_flush_all` src/07d-uop-engine.wat:5974; `$uop_set_arena` src/07d-uop-engine.wat:6244 |
| `$uop_map_bytes` #2066 | Si0 Mi0 Ei0: `32768 / 131072` | `export:uop_census_dump` src/07d-uop-engine.wat:848; `$uop_flush_all` src/07d-uop-engine.wat:5975; `$uop_set_arena` src/07d-uop-engine.wat:6244 |
| `$uop_map_shift` #2067 | Si0 Mi0 Ei0: `22 / 20` | `$uop_map_set` src/07d-uop-engine.wat:5475; `$uop_set_arena` src/07d-uop-engine.wat:6235 |
| `$uop_ranges_off` #2068 | Si0 Mi0 Ei0: `3006464 / 12075008` | `$uop_add_range` src/07d-uop-engine.wat:5678; `$uop_cw_rebuild` src/07d-uop-engine.wat:5791; `$uop_code_write_scan` src/07d-uop-engine.wat:5919; `$uop_drop_ranges` src/07d-uop-engine.wat:5938; `$uop_drop_ranges_in` src/07d-uop-engine.wat:6044; `$uop_set_arena` src/07d-uop-engine.wat:6245; `export:uop_jit_layout` src/07j-uop-jit.wat:57 |
| `$UOP_RANGES_MAX` #2069 | Si0 Mi0 Ei0: `8192 / 32768` | `$uop_add_range` src/07d-uop-engine.wat:5676; `$uop_set_arena` src/07d-uop-engine.wat:6246; `export:uop_jit_layout` src/07j-uop-jit.wat:58 |
| `$uop_cwmap_off` #2073 | Si0 Mi0 Ei0: `3104768 / 12468224` | `$uop_cw_word` src/07d-uop-engine.wat:5739; `$uop_cw_rebuild` src/07d-uop-engine.wat:5787; `$uop_flush` src/07d-uop-engine.wat:5959; `$uop_set_arena` src/07d-uop-engine.wat:6247 |
| `$uop_starts_off` #2075 | Si0 Mi0 Ei0: `3121152 / 12484608` | `$uop_census_arena` src/07d-uop-engine.wat:825; `$uop_start_byte` src/07d-uop-engine.wat:5500; `$uop_flush` src/07d-uop-engine.wat:5964 |
| `$UOP_STARTS_BYTES` #2076 | Si0 Mi0 Ei0: `24576 / 98304` | `$uop_census_arena` src/07d-uop-engine.wat:824; `$uop_flush` src/07d-uop-engine.wat:5965; `$uop_set_arena` src/07d-uop-engine.wat:6240 |
| `$uop_gen` #2120 | Si0 Mi0 Ei0: `13 / 14` | `$uop_s1_pick` src/07d-uop-engine.wat:625; `$uop_live` src/07d-uop-engine.wat:5513; `$uop_install` src/07d-uop-engine.wat:5634; `$uop_flush` src/07d-uop-engine.wat:5956; `export:uop_stats` src/07d-uop-engine.wat:6860; `export:uop_gen` src/07d-uop-engine.wat:7039; `export:uop_install` src/07d-uop-engine.wat:7049; `export:uop_compile` src/07e-uop-compiler.wat:9068; `export:uop_jit_layout` src/07j-uop-jit.wat:59; `$uop_spec_note` src/07j-uop-jit.wat:111; `export:uop_jitrt_stat` src/07j-uop-jit.wat:246; `$uop_jitrt_dispatch` src/07j-uop-jit.wat:298 |
| `$uop_arena_mapped` #2354 | Si0 Mi0 Ei0: `0 / 423624704` | `export:set_uop_arena_mb` src/07d-uop-engine.wat:6346 |
| `$uop_arena_home` #2355 | Si0 Mi0 Ei0: `0 / 92921856` | `export:set_uop_arena_mb` src/07d-uop-engine.wat:6355 |
| `$uop_arena_home_size` #2356 | Si0 Mi0 Ei0: `0 / 3145728` | `export:set_uop_arena_mb` src/07d-uop-engine.wat:6355 |
| `$page_hits` #100 | Mi0 Ei0: `175786057 / 175253655` | `$page_resolve` src/04-cache.wat:1879; `export:get_page_hits` src/13-exports.wat:4266 |
| `$page_misses` #101 | Mi0 Ei0: `11108 / 11457` | `$page_resolve` src/04-cache.wat:1877; `export:get_page_misses` src/13-exports.wat:4267 |
| `$page_fast` #102 | Mi0 Ei0: `165955851 / 165555830` | `$branch_end_at` src/04-cache.wat:2296; `defmacro:jcc-finish` src/05-alu.wat:2015; `export:get_page_fast` src/13-exports.wat:4268 |
| `$page_ft` #105 | Mi0 Ei0: `6492938 / 6410812` | `defmacro:jcc-finish` src/05-alu.wat:1984; `$jcc_end` src/05-alu.wat:2044; `export:get_page_ft` src/13-exports.wat:4269 |
| `$page_ft_missed` #106 | Mi0 Ei0: `35493782 / 35495751` | `defmacro:jcc-finish` src/05-alu.wat:1991; `$jcc_end` src/05-alu.wat:2032; `export:get_page_ft_missed` src/13-exports.wat:4270 |
| `$page_retires` #107 | Mi0 Ei0: `663 / 817` | `$page_retire_at` src/04-cache.wat:740; `export:get_page_retires` src/13-exports.wat:4271 |
| `$op_index_n` #297 | Mi0 Ei0: `7 / 2` | `$page_opbits_publish` src/04-cache.wat:1084; `$te` src/04-cache.wat:2633; `$decode_run` src/07-decoder.wat:6716; `$loop_is_selfloop` src/07b-loop-match.wat:356; `$loop_trace_block` src/07b-loop-match.wat:390; `$loop_try_lut` src/07b-loop-match.wat:478; `$loop_try_emit_xlat_stosb_tail` src/07b-loop-match.wat:951; `$loop_try_lut_bounded` src/07b-loop-match.wat:1069; `$loop_try_lut_blend_bounded` src/07b-loop-match.wat:1349; `$loop_try_avg_wide_indexed` src/07b-loop-match.wat:1610; `$loop_try_avg_cursor` src/07b-loop-match.wat:1765; `$loop_try_copy32_bounded` src/07b-loop-match.wat:1958; `$loop_try_copy` src/07b-loop-match.wat:2107; `$loop_try_aoe_grid_fill` src/07b-loop-match.wat:2901; `$loop_try_tree_fold` src/07b-loop-match.wat:5268; `$bx_rg_classify_block` src/07c-block-exec.wat:1036; `$bx_region_collect` src/07c-block-exec.wat:1589; `$block_exec_try_install` src/07c-block-exec.wat:3802 |
| `$thread_alloc` #490 | Mi0 Ei0: `436457684 / 436477864` | `$page_chunk_alloc` src/04-cache.wat:591; `$thread_arena_exhausted` src/04-cache.wat:2575; `$te` src/04-cache.wat:2639; `$te_raw` src/04-cache.wat:2644; `$dispatch_bad` src/04-cache.wat:2662; `$decode_reserve_headroom` src/07-decoder.wat:2967; `$decode_block` src/07-decoder.wat:2995; `$publish_block` src/07-decoder.wat:6629; `$decode_run` src/07-decoder.wat:6741; `$loop_try_copy` src/07b-loop-match.wat:2280; `$bx_region_finish` src/07c-block-exec.wat:2244; `$block_exec_try_install` src/07c-block-exec.wat:4374; `$run` src/13-exports.wat:922; `export:get_thread_alloc` src/13-exports.wat:1547; `export:test_arena_get` src/13-exports.wat:4923 |
| `$dbg_prev_eip` #507 | Mi0 Ei0: `4472451 / 4472463` | `$chain_end` src/04-cache.wat:2124; `$branch_end_at` src/04-cache.wat:2300; `$dispatch_bad` src/04-cache.wat:2658; `defmacro:jcc-finish` src/05-alu.wat:2016; `$win16_set_sreg` src/05c-seg16-ops.wat:116; `$run` src/13-exports.wat:1127; `export:get_dbg_prev_eip` src/13-exports.wat:1331 |
| `$dbg_prev2_eip` #508 | Mi0 Ei0: `4472851 / 4472534` | `$th_ret_guard16` src/05-alu.wat:1622; `$win16_set_sreg` src/05c-seg16-ops.wat:129; `$th_zero_entry` src/06b-core-handlers.wat:1750; `$decode_block` src/07-decoder.wat:3094; `$run` src/13-exports.wat:1025; `export:get_dbg_prev2_eip` src/13-exports.wat:1335 |
| `$flag_a` #573 | Mi0 Ei0: `1 / 0` | `$get_sf` src/03-registers.wat:1593; `$get_af` src/03-registers.wat:1606; `$get_cf` src/03-registers.wat:1624; `$get_of` src/03-registers.wat:1635; `$get_pf` src/03-registers.wat:1649; `$save_caller_regs` src/03-registers.wat:1756; `$th_lock_rmw` src/05-alu.wat:2971; `defmacro:ux-cf` src/07d-uop-engine.wat:2286; `defmacro:ux-of` src/07d-uop-engine.wat:2491; `defmacro:uop-fast-loop` src/07d-uop-engine.wat:4966; `$uop_jitrt_enter` src/07j-uop-jit.wat:310; `$help_macro_frame_save` src/09c9-winhelp-ui.wat:2138; `$win16_bridge_frame_begin` src/09e-win16-api.wat:617; `$ge_run` src/10-helpers-gml-eval.wat:721; `export:com_callback_get_flags` src/13-exports.wat:727; `export:get_flag_a` src/13-exports.wat:1649 |
| `$flag_b` #574 | Mi0 Ei0: `1 / 0` | `$get_af` src/03-registers.wat:1606; `$get_cf` src/03-registers.wat:1620; `$get_of` src/03-registers.wat:1636; `$save_caller_regs` src/03-registers.wat:1757; `$th_lock_rmw` src/05-alu.wat:2972; `defmacro:ux-cf` src/07d-uop-engine.wat:2282; `defmacro:ux-of` src/07d-uop-engine.wat:2492; `defmacro:uop-fast-loop` src/07d-uop-engine.wat:4977; `$uop_jitrt_enter` src/07j-uop-jit.wat:311; `$help_macro_frame_save` src/09c9-winhelp-ui.wat:2139; `$win16_bridge_frame_begin` src/09e-win16-api.wat:618; `$ge_run` src/10-helpers-gml-eval.wat:721; `export:com_callback_get_flags` src/13-exports.wat:728; `export:get_flag_b` src/13-exports.wat:1650 |
| `$ip` #578 | Mi0 Ei0: `436207856 / 436208732` | `$page_chunk_put_if_safe` src/04-cache.wat:607; `$branch_end_diag` src/04-cache.wat:2160; `$sync_depth_enter` src/04-cache.wat:2495; `$dispatch_bad` src/04-cache.wat:2657; `defmacro:dispatch-next` src/04-cache.wat:2715; `defmacro:read-thread-word` src/04-cache.wat:2815; `$th_call_rel` src/05-alu.wat:1178; `$th_call_ind` src/05-alu.wat:1203; `$th_ret` src/05-alu.wat:1629; `$th_ret_imm` src/05-alu.wat:1658; `$th_push_run_call` src/05-alu.wat:1843; `$th_pop_run_ret` src/05-alu.wat:1870; `$th_jmp` src/05-alu.wat:1909; `defmacro:jcc-finish` src/05-alu.wat:2020; `$th_call_r` src/06b-core-handlers.wat:176; `$th_jmp_r` src/06b-core-handlers.wat:196; `$th_jmp_ind` src/06b-core-handlers.wat:240; `$th_compute_ea_sib` src/06b-core-handlers.wat:302; `$th_call_ind_ro` src/06b-core-handlers.wat:1307; `$th_jmp_ind_ro` src/06b-core-handlers.wat:1331; `$th_jmp_ind_sib_eax4_abs` src/06b-core-handlers.wat:1352; `$th_jmp_tbl` src/06b-core-handlers.wat:1382; `$th_rle_run` src/06b-core-handlers.wat:1506; `$th_implode_cmp_run` src/06b-core-handlers.wat:1658; `$th_copy_run` src/07b-loop-match.wat:2371; `$th_aoe_grid_fill` src/07b-loop-match.wat:2982; `$th_aoe_span_prefix` src/07b-loop-match.wat:3126; `$th_colorkey8_run` src/07b-loop-match.wat:3345; `$th_lut_run` src/07b-loop-match.wat:3527; `$th_block_exec` src/07c-block-exec.wat:4490; `$th_block_exec_leaf` src/07c-block-exec.wat:5712; `$th_block_exec_leaf_fb` src/07c-block-exec.wat:6553; `$uop_sse_mem` src/07d-uop-engine.wat:1616; `$win16_bridge_frame_begin` src/09e-win16-api.wat:599; `$seh_fault_sync` src/11-seh.wat:441; `$null_transfer_record` src/13-exports.wat:321; `$com_callback_get_ip` src/13-exports.wat:743 |
| `$ea_temp` #734 | Mi0 Ei0: `6338021 / 5884592` | `$read_addr` src/05-alu.wat:898; `$th_fpu_mem` src/06-fpu.wat:1779; `$th_compute_ea_sib` src/06b-core-handlers.wat:317; `$th_block_exec` src/07c-block-exec.wat:5405; `$th_block_exec_leaf_fb` src/07c-block-exec.wat:7289; `$uop_sse_mem` src/07d-uop-engine.wat:1617; `$win16_bridge_frame_begin` src/09e-win16-api.wat:645 |
| `$cache_stores` #1440 | Mi0 Ei0: `6756 / 6931` | `$code_note_decode` src/04-cache.wat:124; `export:get_cache_stores` src/13-exports.wat:1549 |
| `$cache_invals` #1444 | Mi0 Ei0: `39011 / 38632` | `$invalidate_code_range` src/04-cache.wat:786; `export:get_cache_invals` src/13-exports.wat:1551 |
| `$cache_inval_hits` #1445 | Mi0 Ei0: `663 / 817` | `$page_retire_at` src/04-cache.wat:741; `$invalidate_code_range` src/04-cache.wat:859; `$dfold_code_write` src/10-helpers-delphi-fold.wat:711; `$gmf_ofl` src/10-helpers-delphi-fold.wat:2007; `$qs_code_write` src/10-helpers-qsort-fold.wat:227; `export:get_cache_inval_hits` src/13-exports.wat:1552 |
| `$cache_inval_page` #1446 | Mi0 Ei0: `4214784 / 4530176` | `export:get_cache_inval_page` src/13-exports.wat:1553 |
| `$chain_epoch` #1448 | Mi0 Ei0: `189 / 345` | `$chain_bump` src/04-cache.wat:390; `$chain_patch` src/04-cache.wat:1996; `$chain_hot_ok` src/04-cache.wat:2028; `$chain_end` src/04-cache.wat:2081; `export:get_chain_epoch` src/13-exports.wat:3996 |
| `$chain_bumps` #1453 | Mi0 Ei0: `717 / 873` | `$chain_bump` src/04-cache.wat:382; `export:get_chain_bumps` src/13-exports.wat:3995 |
| `$bx_hot_skips` #1467 | Mi0 Ei0: `137360805 / 137479026` | `export:get_uop_nobump_skips` src/04-cache.wat:366; `$branch_end_at` src/04-cache.wat:2279; `defmacro:jcc-finish` src/05-alu.wat:2010 |
| `$page_chunk_free_8k` #1479 | Mi0 Ei0: `436262980 / 436305092` | `$page_chunk_put` src/04-cache.wat:547; `$page_chunk_alloc` src/04-cache.wat:567 |
| `$page_chunk_free_12k` #1480 | Mi0 Ei0: `0 / 436376320` | `$page_chunk_put` src/04-cache.wat:552; `$page_chunk_alloc` src/04-cache.wat:572 |
| `$page_chunk_grows` #1482 | Mi0 Ei0: `53 / 55` | `$page_publish` src/04-cache.wat:1782; `export:get_page_chunk_grows` src/13-exports.wat:4263 |
| `$page_chunk_reuses` #1483 | Mi0 Ei0: `50 / 51` | `$page_chunk_alloc` src/04-cache.wat:583; `export:get_page_chunk_reuses` src/13-exports.wat:4264 |
| `$d_pc` #1640 | Mi0 Ei0: `4222811 / 4532811` | `$thread_arena_exhausted` src/04-cache.wat:2577; `$decode_static_store_touches_code` src/07-decoder.wat:136; `$try_emit_rle_run` src/07-decoder.wat:547; `$try_emit_implode_cmp_run` src/07-decoder.wat:749; `$d_fetch8` src/07-decoder.wat:1025; `$d_fetch16` src/07-decoder.wat:1030; `$d_fetch32` src/07-decoder.wat:1035; `$branch_target` src/07-decoder.wat:1053; `$decode_modrm` src/07-decoder.wat:1176; `$emit_mov_r8_r8` src/07-decoder.wat:1443; `$try_emit_ptrvar_fetch8` src/07-decoder.wat:1464; `$try_emit_test_jcc` src/07-decoder.wat:1547; `$try_emit_fnstsw_test_ah_jcc` src/07-decoder.wat:1592; `$try_emit_alu_m32_i_jcc` src/07-decoder.wat:1635; `$try_emit_abs_run` src/07-decoder.wat:1702; `$try_emit_store32_span` src/07-decoder.wat:1853; `$try_emit_stack_run` src/07-decoder.wat:1979; `$try_emit_base_run` src/07-decoder.wat:2032; `$try_emit_copy_sib` src/07-decoder.wat:2113; `$emit_load32` src/07-decoder.wat:2149; `$emit_lea_sib` src/07-decoder.wat:2334; `$try_emit_unary_alu_m32` src/07-decoder.wat:2588; `$try_emit_locked` src/07-decoder.wat:2605; `$decode_block` src/07-decoder.wat:6579; `$bx_rg_classify_block` src/07c-block-exec.wat:1513 |
| `$d_pub_off` #1641 | Mi0 Ei0: `2016 / 13152` | `$publish_block` src/07-decoder.wat:6635; `$decode_run` src/07-decoder.wat:6768 |
| `$d_pub_end` #1642 | Mi0 Ei0: `2096 / 13168` | `$decode_run` src/07-decoder.wat:6734 |
| `$d_block_end` #1643 | Mi0 Ei0: `436457764 / 436477880` | `$publish_block` src/07-decoder.wat:6629; `$decode_run` src/07-decoder.wat:6710 |
| `$mr_val` #1678 | Mi0 Ei0: `0 / 4` | `$try_emit_test_jcc` src/07-decoder.wat:1544; `$decode_block` src/07-decoder.wat:6529 |
| `$loop_selfloop_blocks` #1699 | Mi0 Ei0: `42 / 45` | `$loop_match_block` src/07b-loop-match.wat:2853; `export:get_loop_selfloop_blocks` src/13-exports.wat:3809 |
| `$tree_decl_uop` #1744 | Mi0 Ei0: `22 / 25` | `$loop_try_tree_fold` src/07b-loop-match.wat:5492; `export:get_tree_decl_uop` src/13-exports.wat:3946 |
| `$tree_decl_uop_fn` #1745 | Mi0 Ei0: `128 / 470` | `export:get_tree_decl_uop_fn` src/13-exports.wat:3947 |
| `$tree_decl_eip` #1748 | Mi0 Ei0: `4247490 / 4247292` | `$tree_decl_term_bump` src/07b-loop-match.wat:5186 |
| `$tu_fn` #1845 | Mi0 Ei0: `128 / 470` | `$loop_try_tree_fold` src/07b-loop-match.wat:5537; `$bx_rg_classify_block` src/07c-block-exec.wat:1353; `$bx_emit_split` src/07c-block-exec.wat:3739; `$block_exec_try_install` src/07c-block-exec.wat:4041 |
| `$bx_hot_evicts` #1959 | Mi0 Ei0: `4736 / 4731` | `$bx_hot_bump` src/07c-block-exec.wat:2420; `export:uop_census_dump` src/07d-uop-engine.wat:844 |
| `$bx_walk_hot_probes` #1973 | Mi0 Ei0: `87720 / 89020` | `$desk_hot_bump` src/04-cache.wat:2226; `$branch_end_at` src/04-cache.wat:2283; `$bx_hot_bump` src/07c-block-exec.wat:2435; `export:uop_census_dump` src/07d-uop-engine.wat:845; `export:get_block_exec_walk_probes` src/13-exports.wat:4183 |
| `$uop_cw_skipped` #2078 | Mi0 Ei0: `38995 / 38616` | `$uop_code_write` src/07d-uop-engine.wat:5806; `export:uop_stats` src/07d-uop-engine.wat:6864 |
| `$uop_reguards` #2085 | Mi0 Ei0: `2099297 / 2101172` | `$uop_reguard` src/07d-uop-engine.wat:939; `export:uop_tlb_stat` src/07d-uop-engine.wat:1032; `export:uop_stats` src/07d-uop-engine.wat:6853 |
| `$uop_opt_seams` #2103 | Mi0 Ei0: `4260556 / 4303035` | `export:uop_opt_stat` src/07d-uop-engine.wat:650; `defmacro:uop-fast-loop` src/07d-uop-engine.wat:5290; `$uop_jitrt_enter` src/07j-uop-jit.wat:339 |
| `$uop_opt_svc` #2104 | Mi0 Ei0: `19834419 / 19848262` | `export:uop_opt_stat` src/07d-uop-engine.wat:651; `$uop_run` src/07d-uop-engine.wat:1858; `$uop_cold_op` src/07d-uop-engine.wat:5438; `$uop_jitrt_enter` src/07j-uop-jit.wat:342 |
| `$uop_opt_declhits` #2105 | Mi0 Ei0: `8 / 9` | `export:uop_opt_stat` src/07d-uop-engine.wat:652; `$uop_try` src/07d-uop-engine.wat:5597 |
| `$uop_nranges` #2121 | Mi0 Ei0: `301 / 838` | `$guest_page_clear_range_admitted` src/03-registers.wat:183; `$invalidate_code_range` src/04-cache.wat:844; `$uop_add_range` src/07d-uop-engine.wat:5683; `$uop_cw_rebuild` src/07d-uop-engine.wat:5790; `$uop_code_write` src/07d-uop-engine.wat:5818; `$uop_code_write_scan` src/07d-uop-engine.wat:5920; `$uop_drop_ranges` src/07d-uop-engine.wat:5939; `$uop_flush` src/07d-uop-engine.wat:5954; `$uop_drop_ranges_in` src/07d-uop-engine.wat:6045; `$handle_VirtualProtect_dll_locked` src/09a0b-handlers-base-late.wat:3160 |
| `$uop_alloc` #2122 | Mi0 Ei0: `338784 / 1031456` | `$uop_flush` src/07d-uop-engine.wat:5953; `$uop_place` src/07d-uop-engine.wat:6137 |
| `$uop_installs` #2123 | Mi0 Ei0: `335 / 466` | `$uop_install` src/07d-uop-engine.wat:5668; `export:uop_stats` src/07d-uop-engine.wat:6854 |
| `$uop_kills` #2124 | Mi0 Ei0: `31 / 40` | `$invalidate_code_range` src/04-cache.wat:863; `$uop_kill` src/07d-uop-engine.wat:5708; `export:uop_stats` src/07d-uop-engine.wat:6855 |
| `$uop_enters` #2125 | Mi0 Ei0: `24382226 / 24421226` | `$th_uop_enter` src/07d-uop-engine.wat:6447; `$th_uop_enter_opt` src/07d-uop-engine.wat:6737; `export:uop_stats` src/07d-uop-engine.wat:6856 |
| `$uop_blocks` #2127 | Mi0 Ei0: `177460169,0 / 177923380,0` | `$th_uop_enter` src/07d-uop-engine.wat:6449; `$th_uop_enter_opt` src/07d-uop-engine.wat:6739; `export:uop_stats` src/07d-uop-engine.wat:6857 |
| `$uop_head_exits` #2128 | Mi0 Ei0: `41715 / 41771` | `$th_uop_enter` src/07d-uop-engine.wat:6500; `$th_uop_enter_opt` src/07d-uop-engine.wat:6792; `export:uop_stats` src/07d-uop-engine.wat:6858 |
| `$uop_retired_poor` #2129 | Mi0 Ei0: `31 / 40` | `$uop_poor_check` src/07d-uop-engine.wat:6820; `export:uop_stats` src/07d-uop-engine.wat:6859 |
| `$uop_win_kept` #2130 | Mi0 Ei0: `24381715 / 24420696` | `$th_uop_enter` src/07d-uop-engine.wat:6439; `$th_uop_enter_opt` src/07d-uop-engine.wat:6729; `export:uop_stats` src/07d-uop-engine.wat:6861 |
| `$uop_win_reset` #2131 | Mi0 Ei0: `511 / 530` | `$th_uop_enter` src/07d-uop-engine.wat:6441; `$th_uop_enter_opt` src/07d-uop-engine.wat:6731; `export:uop_stats` src/07d-uop-engine.wat:6862 |
| `$uop_tlb_fills` #2136 | Mi0 Ei0: `2091080 / 2092955` | `export:uop_tlb_stat` src/07d-uop-engine.wat:1030; `$uop_reguard_wide` src/07d-uop-engine.wat:1068 |
| `$uop_tlb_hits` #2137 | Mi0 Ei0: `33966 / 36752` | `export:uop_tlb_stat` src/07d-uop-engine.wat:1031; `defmacro:uop-fast-loop` src/07d-uop-engine.wat:5269 |
| `$uop_rg_pages` #2140 | Mi0 Ei0: `33572318 / 33602318` | `$uop_reguard_wide` src/07d-uop-engine.wat:1073; `export:uop_stats` src/07d-uop-engine.wat:6868 |
| `$uop_bulk_slow_n` #2147 | Mi0 Ei0: `1056382 / 1057147` | `export:uop_bulk_stats` src/07d-uop-engine.wat:1397; `$uop_bulk_slow` src/07d-uop-engine.wat:1423 |
| `$uop_io_budget` #2156 | Mi0 Ei0: `61860 / 61334` | `$uop_run` src/07d-uop-engine.wat:1829 |
| `$uop_io_ga` #2157 | Mi0 Ei0: `5373844 / 8217852` | `$uop_run` src/07d-uop-engine.wat:1861 |
| `$uop_io_w` #2158 | Mi0 Ei0: `93005168 / 424259488` | `$uop_run` src/07d-uop-engine.wat:1861 |
| `$uop_top` #2340 | Mi0 Ei0: `338784 / 1031456` | `$uop_place` src/07d-uop-engine.wat:6180; `export:uop_stats` src/07d-uop-engine.wat:6885; `export:uop_jit_layout` src/07j-uop-jit.wat:63 |
| `$uop_place_ext` #2341 | Mi0 Ei0: `1136 / 10496` | `$uop_place` src/07d-uop-engine.wat:6179; `$uc_compile_locked` src/07e-uop-compiler.wat:8712 |
| `$uop_place_next` #2342 | Mi0 Ei0: `338784 / 1031456` | `$uop_place` src/07d-uop-engine.wat:6181; `$uc_compile_locked` src/07e-uop-compiler.wat:8780 |
| `$uop_cut_notes` #2351 | Mi0 Ei0: `266 / 427` | `$uop_cut_note` src/07d-uop-engine.wat:6206; `export:uop_cut_notes` src/07d-uop-engine.wat:6211 |
| `$uop_ret_chains` #2357 | Mi0 Ei0: `3414201 / 3434496` | `$uop_ret_chain` src/07d-uop-engine.wat:6553; `$uc_opt_stat` src/07e-uop-compiler.wat:3758 |
| `$uop_call_chains` #2358 | Mi0 Ei0: `1397916 / 1397822` | `$uop_call_chain` src/07d-uop-engine.wat:6629; `export:uop_call_stat` src/07d-uop-engine.wat:6675 |
| `$uop_pic_hits` #2359 | Mi0 Ei0: `1397876 / 1397762` | `$uop_call_chain` src/07d-uop-engine.wat:6603; `export:uop_call_stat` src/07d-uop-engine.wat:6676 |
| `$uop_pic_fills` #2360 | Mi0 Ei0: `40 / 60` | `$uop_call_chain` src/07d-uop-engine.wat:6619; `export:uop_call_stat` src/07d-uop-engine.wat:6677 |
| `$uop_pic_miss` #2361 | Mi0 Ei0: `25145 / 24261` | `$uop_call_chain` src/07d-uop-engine.wat:6609; `export:uop_call_stat` src/07d-uop-engine.wat:6678 |
| `$uop_call_exits` #2363 | Mi0 Ei0: `1423061 / 1422083` | `$uop_call_chain` src/07d-uop-engine.wat:6577; `export:uop_call_stat` src/07d-uop-engine.wat:6680 |
| `$uc_wb` #2391 | Mi0 Ei0: `93260544 / 424655936` | `$uc_encode_write` src/07e-uop-compiler.wat:8209; `$uc_compile_locked` src/07e-uop-compiler.wat:8738 |
| `$uc_ninsn` #2404 | Mi0 Ei0: `1 / 372` | `$uc_ret_targets` src/07e-uop-compiler.wat:2318; `$uc_jt_prev` src/07e-uop-compiler.wat:2341; `$uc_form_loop` src/07e-uop-compiler.wat:2702; `$uc_form_trace` src/07e-uop-compiler.wat:2847; `$uc_trace_floor` src/07e-uop-compiler.wat:2874; `$uc_xclass` src/07e-uop-compiler.wat:6542; `$uc_attempt1` src/07e-uop-compiler.wat:8292; `$uc_why_icall` src/07e-uop-compiler.wat:8463; `$uc_census_unsup` src/07e-uop-compiler.wat:8557 |
| `$uc_nloop` #2405 | Mi0 Ei0: `15 / 160` | `$uop_try` src/07d-uop-engine.wat:5608; `$uc_exit_work` src/07e-uop-compiler.wat:2902; `$uc_build_blocks` src/07e-uop-compiler.wat:2962; `$uc_liveness` src/07e-uop-compiler.wat:3182; `$uc_lat_run` src/07e-uop-compiler.wat:4176; `$uc_c2_chain` src/07e-uop-compiler.wat:4209; `$uc_match_palette_span32` src/07e-uop-compiler.wat:6964; `$uc_sp_analyze` src/07e-uop-compiler.wat:7790; `$uc_lower` src/07e-uop-compiler.wat:7886; `$uc_s1_wish` src/07e-uop-compiler.wat:8583; `$uc_compile_locked` src/07e-uop-compiler.wat:8813; `$uc_census_shape` src/07e-uop-compiler.wat:8850 |
| `$uc_nblk` #2406 | Mi0 Ei0: `7 / 20` | `$uc_block_ends` src/07e-uop-compiler.wat:3052; `$uc_flow` src/07e-uop-compiler.wat:3233; `$uc_lat_pass` src/07e-uop-compiler.wat:4152; `$uc_mark_palette_edges` src/07e-uop-compiler.wat:7108; `$uc_emit_program` src/07e-uop-compiler.wat:7149; `$uc_sp_analyze` src/07e-uop-compiler.wat:7799 |
| `$uc_head` #2407 | Mi0 Ei0: `4463841 / 4536352` | `$uc_xclass` src/07e-uop-compiler.wat:6524; `$uc_lab` src/07e-uop-compiler.wat:7397; `$uc_census_shape` src/07e-uop-compiler.wat:8868 |
| `$uc_mr_reg` #2408 | Mi0 Ei0: `0 / 1` | `$uc_decode1` src/07e-uop-compiler.wat:1577 |
| `$uc_imm_v` #2409 | Mi0 Ei0: `64 / 4` | `$uc_decode1` src/07e-uop-compiler.wat:1412 |
| `$uc_sm` #2410 | Mi0 Ei0: `4463803 / 4532802` | `$uc_step` src/07e-uop-compiler.wat:1971; `$uc_state_store` src/07e-uop-compiler.wat:1992; `$uc_flow` src/07e-uop-compiler.wat:3335; `$uc_check` src/07e-uop-compiler.wat:6607; `$uc_emit_program` src/07e-uop-compiler.wat:7379 |
| `$uc_smd` #2411 | Mi0 Ei0: `0 / 1` | `$uc_step` src/07e-uop-compiler.wat:1983; `$uc_state_store` src/07e-uop-compiler.wat:1993; `$uc_flow` src/07e-uop-compiler.wat:3336; `$uc_check` src/07e-uop-compiler.wat:6607; `$uc_emit_program` src/07e-uop-compiler.wat:7379 |
| `$uc_sc` #2412 | Mi0 Ei0: `4463803 / 4532802` | `$uc_state_store` src/07e-uop-compiler.wat:1994; `$uc_flow` src/07e-uop-compiler.wat:3337; `$uc_check` src/07e-uop-compiler.wat:6607; `$uc_emit_program` src/07e-uop-compiler.wat:7380 |
| `$uc_scd` #2413 | Mi0 Ei0: `0 / 1` | `$uc_step` src/07e-uop-compiler.wat:1984; `$uc_state_store` src/07e-uop-compiler.wat:1995; `$uc_flow` src/07e-uop-compiler.wat:3338; `$uc_check` src/07e-uop-compiler.wat:6607; `$uc_emit_program` src/07e-uop-compiler.wat:7380 |
| `$uc_nitems` #2414 | Mi0 Ei0: `2272 / 22528` | `$uc_emit` src/07e-uop-compiler.wat:3475; `$uc_esp_step` src/07e-uop-compiler.wat:3493; `$uc_insn` src/07e-uop-compiler.wat:4731; `$uc_x87_insn` src/07e-uop-compiler.wat:5465; `$uc_cb_hoist_rec` src/07e-uop-compiler.wat:6115; `$uc_cond` src/07e-uop-compiler.wat:6156; `$uc_stub_reads` src/07e-uop-compiler.wat:7988; `$uc_chk_fuse` src/07e-uop-compiler.wat:8022; `$uc_encode_prepare` src/07e-uop-compiler.wat:8141; `$uc_encode_write` src/07e-uop-compiler.wat:8212 |
| `$uc_nops` #2415 | Mi0 Ei0: `62 / 622` | `$uc_emit` src/07e-uop-compiler.wat:3477; `$uc_insn` src/07e-uop-compiler.wat:4737; `$uc_chk_fuse` src/07e-uop-compiler.wat:8122; `$uc_compile_locked` src/07e-uop-compiler.wat:8808 |
| `$uc_last_at` #2416 | Mi0 Ei0: `2288 / 22632` | `$uc_esp_step` src/07e-uop-compiler.wat:3495 |
| `$uc_n_ppf` #2417 | Mi0 Ei0: `0 / 28` | `$uc_esp_step` src/07e-uop-compiler.wat:3510; `$uc_compile_locked` src/07e-uop-compiler.wat:8790 |
| `$uc_t_ppf` #2418 | Mi0 Ei0: `3645 / 5627` | `$uc_opt_stat` src/07e-uop-compiler.wat:3772; `$uc_compile_locked` src/07e-uop-compiler.wat:8790 |
| `$uc_nscr` #2419 | Mi0 Ei0: `2 / 49` | `$uc_scratch` src/07e-uop-compiler.wat:3535 |
| `$uc_nstubs` #2420 | Mi0 Ei0: `13 / 112` | `$uc_stub_get` src/07e-uop-compiler.wat:6481; `$uc_flush_stubs` src/07e-uop-compiler.wat:6559 |
| `$uc_nwin` #2421 | Mi0 Ei0: `5 / 14` | `$uc_win` src/07e-uop-compiler.wat:3551; `$uc_encode_prepare` src/07e-uop-compiler.wat:8138; `$uc_attempt` src/07e-uop-compiler.wat:8272; `$uc_compile_locked` src/07e-uop-compiler.wat:8738 |
| `$uc_enc_n` #2425 | Mi0 Ei0: `240 / 2536` | `$uc_encode_words` src/07e-uop-compiler.wat:8189; `$uc_encode_write` src/07e-uop-compiler.wat:8207 |
| `$uc_nconst` #2426 | Mi0 Ei0: `1 / 14` | `$uc_encode_prepare` src/07e-uop-compiler.wat:8170; `$uc_encode_words` src/07e-uop-compiler.wat:8189; `$uc_encode_write` src/07e-uop-compiler.wat:8257 |
| `$uc_x_eip` #2428 | Mi0 Ei0: `4463803 / 4532804` | `$uc_insn` src/07e-uop-compiler.wat:4730; `$uc_cond` src/07e-uop-compiler.wat:6149; `$uc_xstub` src/07e-uop-compiler.wat:6500 |
| `$uc_x_m` #2430 | Mi0 Ei0: `2 / 4532802` | `$uc_insn` src/07e-uop-compiler.wat:5264; `$uc_xstub` src/07e-uop-compiler.wat:6501 |
| `$uc_x_c` #2432 | Mi0 Ei0: `2 / 4532802` | `$uc_insn` src/07e-uop-compiler.wat:5265; `$uc_xstub` src/07e-uop-compiler.wat:6501 |
| `$uc_compiled` #2434 | Mi0 Ei0: `335 / 466` | `$uc_compile_locked` src/07e-uop-compiler.wat:8781; `export:uop_cstat` src/07e-uop-compiler.wat:8876 |
| `$uc_declined` #2435 | Mi0 Ei0: `104 / 121` | `$uc_decline` src/07e-uop-compiler.wat:8479; `export:uop_cstat` src/07e-uop-compiler.wat:8877 |
| `$uc_last_why` #2436 | Mi0 Ei0: `3 / 4` | `$uop_try` src/07d-uop-engine.wat:5605; `$uc_census_unsup` src/07e-uop-compiler.wat:8563 |
| `$uc_insns` #2437 | Mi0 Ei0: `17831 / 28464` | `$uc_compile_locked` src/07e-uop-compiler.wat:8807; `export:uop_cstat` src/07e-uop-compiler.wat:8878 |
| `$uc_uops` #2438 | Mi0 Ei0: `68481 / 109136` | `$uc_compile_locked` src/07e-uop-compiler.wat:8808; `export:uop_cstat` src/07e-uop-compiler.wat:8879 |
| `$uc_words` #2440 | Mi0 Ei0: `281655 / 448224` | `$uc_compile_locked` src/07e-uop-compiler.wat:8809; `export:uop_cstat` src/07e-uop-compiler.wat:8881 |
| `$uc_n_icretry` #2449 | Mi0 Ei0: `8 / 11` | `$uc_compile_locked` src/07e-uop-compiler.wat:8671; `export:uop_cstat` src/07e-uop-compiler.wat:8908 |
| `$uc_r2_seq` #2469 | Mi0 Ei0: `65 / 77` | `$uc_r2_window` src/07e-uop-compiler.wat:2183 |
| `$uc_r2_last` #2472 | Mi0 Ei0: `4548905 / 4546660` | `export:uop_r2_last_head` src/07e-uop-compiler.wat:2189 |
| `$uc_ntraces` #2478 | Mi0 Ei0: `182 / 269` | `$uc_compile_locked` src/07e-uop-compiler.wat:8806; `export:uop_cstat` src/07e-uop-compiler.wat:8882 |
| `$uc_is_trace` #2479 | Mi0 Ei0: `0 / 1` | `$uop_try` src/07d-uop-engine.wat:5608; `$uc_exit_work` src/07e-uop-compiler.wat:2897; `$uc_emit_callx` src/07e-uop-compiler.wat:6667; `$uc_ret_work` src/07e-uop-compiler.wat:6695; `$uc_lower_head` src/07e-uop-compiler.wat:8411; `$uc_compile_locked` src/07e-uop-compiler.wat:8806 |
| `$uc_r2_head` #2498 | Mi0 Ei0: `4463837 / 4536352` | `$uc_r2_open` src/07e-uop-compiler.wat:2162; `$uc_r2_window` src/07e-uop-compiler.wat:2186 |
| `$uc_t_r2` #2499 | Mi0 Ei0: `127 / 166` | `$uc_opt_stat` src/07e-uop-compiler.wat:3749; `$uc_compile_locked` src/07e-uop-compiler.wat:8804 |
| `$uc_t_r2p` #2500 | Mi0 Ei0: `20 / 29` | `$uc_opt_stat` src/07e-uop-compiler.wat:3750; `$uc_compile_locked` src/07e-uop-compiler.wat:8805 |
| `$uc_lat_v` #2516 | Mi0 Ei0: `4986540 / 4986528` | `$uc_lat_val` src/07e-uop-compiler.wat:3896; `$uc_lat_valw` src/07e-uop-compiler.wat:3933; `$uc_lat_xfer` src/07e-uop-compiler.wat:4033; `$uc_c1_eval` src/07e-uop-compiler.wat:4309; `$uc_fold_try` src/07e-uop-compiler.wat:4363; `$uc_load` src/07e-uop-compiler.wat:4592 |
| `$uc_cur_R` #2520 | Mi0 Ei0: `0 / 91285504` | `$uc_fold_try` src/07e-uop-compiler.wat:4344 |
| `$uc_t_retd` #2525 | Mi0 Ei0: `271 / 349` | `$uc_opt_stat` src/07e-uop-compiler.wat:3756; `$uc_compile_locked` src/07e-uop-compiler.wat:8794 |
| `$uc_t_callc` #2527 | Mi0 Ei0: `187 / 250` | `$uc_call_stat` src/07e-uop-compiler.wat:3732; `$uc_compile_locked` src/07e-uop-compiler.wat:8795 |
| `$uc_t_retx` #2534 | Mi0 Ei0: `271 / 349` | `$uc_opt_stat` src/07e-uop-compiler.wat:3740; `$uc_compile_locked` src/07e-uop-compiler.wat:8793 |
| `$uc_m1_n` #2540 | Mi0 Ei0: `0 / 2` | `$uc_m1_carry` src/07e-uop-compiler.wat:4460; `$uc_m1_find` src/07e-uop-compiler.wat:4487; `$uc_m1_after` src/07e-uop-compiler.wat:4581 |
| `$uc_n_m1` #2543 | Mi0 Ei0: `0 / 4` | `$uc_load` src/07e-uop-compiler.wat:4602; `$uc_compile_locked` src/07e-uop-compiler.wat:8789 |
| `$uc_t_m1` #2544 | Mi0 Ei0: `112 / 202` | `$uc_opt_stat` src/07e-uop-compiler.wat:3754; `$uc_compile_locked` src/07e-uop-compiler.wat:8789 |
| `$uc_t_c3e` #2570 | Mi0 Ei0: `156 / 240` | `$uc_opt_stat` src/07e-uop-compiler.wat:3763; `$uc_compile_locked` src/07e-uop-compiler.wat:8786 |
| `$uc_n_c3r` #2571 | Mi0 Ei0: `0 / 132` | `$uc_c3r_on` src/07e-uop-compiler.wat:6022; `$uc_compile_locked` src/07e-uop-compiler.wat:8787 |
| `$uc_t_c3r` #2572 | Mi0 Ei0: `13320 / 20459` | `$uc_opt_stat` src/07e-uop-compiler.wat:3764; `$uc_compile_locked` src/07e-uop-compiler.wat:8787 |
| `$uc_n_chkf` #2576 | Mi0 Ei0: `2985 / 4538` | `$uc_chk_fuse` src/07e-uop-compiler.wat:8121; `export:uop_opt2_stat` src/07e-uop-compiler.wat:9001 |
| `$uc_n_chkrec` #2578 | Mi0 Ei0: `837 / 1305` | `$uc_chk_fuse` src/07e-uop-compiler.wat:8098; `export:uop_opt2_stat` src/07e-uop-compiler.wat:8999 |
| `$uc_n_chkh` #2579 | Mi0 Ei0: `290 / 471` | `$uc_chk_fuse` src/07e-uop-compiler.wat:8083; `export:uop_opt2_stat` src/07e-uop-compiler.wat:9000 |
| `$uc_f_compiles` #2581 | Mi0 Ei0: `439 / 587` | `$uop_compile` src/07e-uop-compiler.wat:8506; `export:uop_cstat` src/07e-uop-compiler.wat:8902 |
| `$uc_f_scans` #2582 | Mi0 Ei0: `1657 / 2537` | `$uc_attempt1` src/07e-uop-compiler.wat:8291; `export:uop_cstat` src/07e-uop-compiler.wat:8903 |
| `$uc_f_insns` #2583 | Mi0 Ei0: `680470 / 1138945` | `$uc_attempt1` src/07e-uop-compiler.wat:8292; `export:uop_cstat` src/07e-uop-compiler.wat:8904 |
| `$uc_f_fails` #2584 | Mi0 Ei0: `1322 / 2071` | `$uc_attempt1` src/07e-uop-compiler.wat:8295; `export:uop_cstat` src/07e-uop-compiler.wat:8905 |
| `$uc_ladder_n` #2587 | Mi0 Ei0: `114 / 183` | `$uc_lower_head` src/07e-uop-compiler.wat:8412; `export:uop_cstat` src/07e-uop-compiler.wat:8892 |
| `$uc_ladder_ok0` #2588 | Mi0 Ei0: `62 / 114` | `$uc_ladder_end` src/07e-uop-compiler.wat:8338; `export:uop_cstat` src/07e-uop-compiler.wat:8893 |
| `$uc_ladder_ok3` #2591 | Mi0 Ei0: `47 / 60` | `$uc_ladder_end` src/07e-uop-compiler.wat:8341; `export:uop_cstat` src/07e-uop-compiler.wat:8896 |
