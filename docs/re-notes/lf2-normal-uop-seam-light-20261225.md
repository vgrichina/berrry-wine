# LF2 normal uop completion seam, published-source audit — 2026-12-25

**There is no complete published helper/cutpoint interface that supplies LF2
synchronous completion events across ordinary uop execution.** The concrete
smallest bridge is to make the named observation instructions **and their
producing CALL/RET instructions** explicit compiler exits, execute those
transfers through the existing committed threaded handlers, and invalidate old
uop programs when the owned observation policy changes. Decoder block splits
alone do not do this. The unconditional unsupported notification at `uop_run`
also needs a narrowly justified LF2 policy change; deleting it is insufficient.

This is a proposed integration boundary, **not an implemented or validated
patch**. Qualified updates remain **0**, coverage gap **1**. It addresses delivery
of bounded synchronous facts, not complete consuming-read, call, callback or
original-match-epoch qualification. No production source, compiler, decoder or
engine was edited, compiled or executed here. This is guest Windows 98
compatibility observation engineering, not real-user capture, security research
or CPU performance research.

## Source and module authority

Audited published Git `2df401a468639ffe6561a037be60cbd81bc38825` on `main`.
All source references and line numbers below refer to those Git bytes, **not
the physical modified source visible at the same paths**. Recover them with
`git show 2df401a468639ffe6561a037be60cbd81bc38825:<path>`.

| Identity | What this audit actually establishes |
| --- | --- |
| Published module `1e3c0a09a4404b0fa0189e5197db9c1b63dea8fa279286c36b4c3bd9431c2b48` | Retained Disciples `published-candidate.wasm` hashes to this value. Every one of its 167 recorded compiler input hashes equals current published Git. Its existing FULL/authored-x86 evidence belongs to the [Disciples collector report](disciples2-normal-observer-light-20261225.md), not this task. |
| Uncommitted LF2 candidate `e12cc98a52e3cd4571deb916fc499ce0fe41377c908c259af6d0b611b5e75d5d` | Retained `final-candidate.wasm` hashes to this value. Its final compile receipt differs from published Git in exactly `src/05d-lf2-normal.wat`; the other 166 inputs agree. The [consumer report](lf2-consumer-events-light-20261225.md) retains 31 authored groups and **no final physical FULL pass**. Neither source nor tests are adopted here. |
| Physical shared tree | Held engine/compiler/fold/helper/DirectX source and LF2 WIP remain byte-identical to this task's initial hashes and relevant binary diff. No physical build artifact is substituted for either module above. |

The earlier LF2 `8214900f…` module in the [first collector report](lf2-normal-observer-light-20261225.md)
predates published Disciples integration. The consumer run's earlier
`published-compile.json` describes `4b5520ad…`, **not** final `e12cc98a…`;
this audit uses its `final-compile.json`. Historical passing prefixes and failed
FULL scopes retain their original meaning. Closed CPU7992/CopyRecord,
sampler8040 and foreign fold/compiler proposals supply no implementation or
acceptance premise here.

Evidence: ignored `scratch/runs/P1-P2-lf2-normal-uop-seam-light-20261225/` (`D`).
`source-checks.json` pins Git blobs/SHA-256, exact function start lines, module
hashes, input comparison and physical preservation. Git remains the source
archive; D contains a relevant uncommitted binary diff, not source snapshots.

## What published execution actually does

The [decoder](../../src/07-decoder.wat), `$fuse_stop` at 1408 and
`$decode_block` at 2978, recognizes `$lf2_normal_at` and `$dc_at`. At a marked
block start it emits threaded handler 0 with the site address, poisons that
block's op index, then may emit uop enter handler 470. `$th_nop` in
[05-alu](../../src/05-alu.wat):797 calls the two synchronous cut hooks for a
nonzero operand. Interior marked addresses terminate the preceding block with
handler 45. Poisoning protects these blocks from whole-block rewriting;
`fuse_stop` protects instruction boundaries from local fusion. These are
distinct protections.

The [uop compiler](../../src/07e-uop-compiler.wat) decodes **guest instructions**
itself (`$uc_decode`, 810), rather than lowering the decoder's threaded NOP
stream. `$uc_form_loop` at 2500 has no LF2 or Disciples cut predicate. Its
special case at 2556 makes only `logical_frame_addr` unsupported: a head there
declines and another program reaching it exits to threaded code. Thus a marker
before handler 470 can run on initial threaded entry yet be omitted when a
different uop program traverses the same instruction internally. Ret/call
chaining can also enter a program without executing the destination's threaded
prefix (`$uop_ret_chain`, 6575; `$uop_call_chain`, 6627).

The [engine](../../src/07d-uop-engine.wat):1819, `$uop_run`, calls
`$committed_return_unsupported(1)` **on every actual invocation**, before its
first fast dispatch. This is broader than encountering an actual RET. In
05-alu:1504 it invalidates armed LF2, Disciples and committed-return collectors.
Consequently, a marker-preserving edit alone cannot produce a supported LF2
uop epoch. The current invalidation is intentional coverage loss reporting,
not evidence that the game or ordinary uop tier is broken.

### Logical-frame and helper interfaces are useful precedents, not a certificate

Published [logical-frame support](../../src/09a8-handlers-directx.wat):5150–5255
already keeps ordinary tiers/chaining enabled around **one** forced threaded
entry. It counts steps entered, optionally paces/yields, and uses a resume
address to avoid duplicate counts after a pacing park. It does not record
CALL provenance, final committed RET source/kind, invocation stack or match
epoch. Repointing it at `424dfc` cannot distinguish the normal, paused and menu
returns; repointing it at `424083` observes before the return commits.
Pacing configuration is not an LF2 completion-event API.

`$uop_cut_note`/`$uop_cut_probe` (engine:6214/6217) register and recognize
straight-line exit landings for decoder splitting. Their 256-slot,
direct-mapped table prevents repeated overlap retirements; a stale record can
cost a free split. It supplies neither a synchronous callback nor a compiler
instruction exclusion or committed transfer payload. Hash collisions and
replacement are acceptable for that cache aid, not for an observation boundary
set. No exported counter or decoder cut certificate repairs that difference.

The uop pending services are also narrower than the needed contract:

| Published service/path | Actual boundary and missing information |
| --- | --- |
| 79 PPUSH; 05-alu `$pending_push` at 667 | Runs after in-program return-address store and ESP decrement; operands are target, return operand and live post-push ESP. Its consumers are DAO/pending proof, not LF2/DC. It has no explicit original CALL instruction address or CALL class. `ret−5` is valid only for the selected E8, not arbitrary indirect CALLs. |
| 80 PPOP; `$pending_pop` at 766 | Candidate RET lowering at `$uc_emit_ret`:6797 emits it **before** ESP release. Operands are candidate target and pre-ESP. It supplies neither RET instruction address nor plain/immediate/fused kind, committed post-ESP or EIP. A helper callback here cannot be called a post-commit return event. |
| 112 RETX → 113 EXITR | 112 reads the popped target, has cleanup plus deopt/success stubs, and advances ESP on success. Its record lacks original RET address/kind. 113 materializes an exit transfer/charge and can chain; target alone cannot recover the missing source. The pre-pop and post-pop boundaries must remain distinct. |
| 148 EXITC / 150 EXITI | Push is already done; EXITI additionally runs its pending seam before charging/chaining. Neither publishes LF2 committed CALL provenance. Changing only 79 misses this distinction and indirect/class-3 edges. |
| 151 DFOLD | Can execute a helper and its RET inside the tier. It is not a generic synchronous callback or evidence of the original LF2 return source. No foreign fold is adopted. |

`$uc_seams` (compiler:7995) under opt2 bit 2 tests DAO/pending activation only.
The fast-loop opt bit 4 skips 79/80/87 when its existing observers are absent;
LF2/DC activation is absent from both decisions. `$uop_observer_armed`
(engine:426) flushes only when opt2 bit 2 is set. Merely calling that helper,
or routing LF2 through pending callbacks, does not repair eligibility, event
payload, event ordering and cached-program lifetime together.

## Exact existing committed bridge

The original instruction contract remains the [completion analysis](lf2-completion-light-20261225.md).
Let S be ESP immediately after the parent CALL and
`W = alignDown(S−4,8)−0x58c`. The following transfer facts must be delivered
from the **actual producing instruction**, not inferred from a destination:

| Producing instruction | Target | Required commit boundary |
| --- | --- | --- |
| `424df7: CALL 41d690` (E8, next=`424dfc`) | `41d690` | `[S]=424dfc` written, ESP=S; pre-push ESP=S+4. Existing LF2 hook records post-push live ESP/receiver and source=`ret−5`. Entry additionally requires ECX=`44e328`, context state 2 and owning stack/thread. |
| `41ba68: RET 4` | `4210c4` | kind 2, pre-ESP=W−8, post-ESP=W. |
| `41bb16: RET` | `421500` | kind 1, pre-ESP=W−4, post-ESP=W. |
| `41c1b5: RET` | `42406f` | kind 1, pre-ESP=W−4, post-ESP=W. |
| `424083: RET 4` | `424dfc` | kind 2, pre-ESP=S, post-ESP=S+8; restored EDI=`44e328`, original timer entry+1 and preceding invocation phases must agree. |

`$th_call_rel` (05-alu:1184) records LF2 after `$gs32` writes the return
operand and ESP changes, before `$branch_end`; it then sets target EIP.
`$th_ret` (1645) and `$th_ret_imm` (1674) save source EIP/pre-ESP, obtain the
actual target, commit EIP **and** ESP, then call `$committed_return_record`
before `$branch_end`. That dispatcher calls LF2 directly at 1514. The final
`424dfc` row is produced there; `$lf2_normal_cut(424dfc)` cannot create it.
These are real synchronous committed hooks already published.

Source EIP is the threaded block's EIP, not an instruction cursor reconstructed
after a uop exit. Required RET addresses are already cutpoints in published
`$lf2_normal_at` (05d:201); entering a separate block there is what gives the
threaded handler the exact source. The three helper RET cut markers themselves
produce no rows (`$lf2_normal_site`:254). A pre-RET marker never substitutes
for the later committed hook.

Published `lf2_normal_at` names `41d690`, `420327`, `4208c1`, `4210a1`,
`4210c4`, `421500`, `423987`, `42406f`, `424083`, `424dfc`, `41ba68`,
`41bb16`, `41c1b5`. The first ten are observation sites; the last three
preserve producing helper RET boundaries. The additional `424df7` CALL cut is
necessary for the proposed bridge even though it produces no site row itself.

There is a further ordinary decoder path: `$th_push_run_call` (05-alu:1860)
has pending/call-stack hooks but **no LF2 CALL hook**. `$try_emit_stack_run`
(decoder:1898) may absorb an E8 after pushes, subject to `fuse_stop` at the
terminator. Published LF2's predicate does not name `424df7`. Therefore
preserving a destination entry marker alone does not establish that the
producing CALL took `$th_call_rel`. This is a source coverage possibility,
not a claim that a particular unrun original invocation used that fusion.
Similarly fused POP-run/RET uses committed kind 3, not the recipe's kind 1/2;
the named RET cuts prevent that conflation.

## Smallest proposed source change and its limits

A bounded **exit-before-observed-instruction** bridge can reuse those committed
handlers without adding a general call-capable arm to the uop fast loop. Its
minimum coherent change has all of these parts; none is implemented here:

1. Define an owned instruction-boundary predicate containing existing LF2
   sites plus the **producing CALL source `424df7`**. Keep event-producing sites
   distinct from boundary-only sites. Consult it in decoder `fuse_stop`, keep
   marked/boundary blocks from whole-block rewrites, and in compiler
   `$uc_form_loop` force those instruction records unsupported before successor
   exploration/call-context lowering. Required helper/final RET sources must
   also remain in that predicate. Every compiler retry/rung must apply the
   same rule; target-only exclusion still permits an optimized CALL/RET to
   commit without invoking its threaded hook.
   Decoder early-return recognizers (stack packet, ftol, dfold before the
   marker) must also be unable to consume an owned boundary before its
   threaded handler. This is a precedence requirement at `decode_block`, not
   adoption or reopening of any helper/fold experiment.
2. Generalize the existing logical-marker exception in `$uc_form_trace`
   (2832) to these forced threaded boundaries. Audit `$uc_block_ends` (3072)
   against the same boundaries on the historical block clock. Use existing
   kind-0 deopt/EXIT stubs (`$uc_inline_stub`, 6553; `$uc_flush_stubs`, 6606),
   with incoming flags materialized and open forwarded stack slots spilled.
   Exit **before** the source instruction writes/pops anything. At a head
   decline, threaded fallback executes it once; at another head's exit,
   ordinary resolution enters the source block. `th_call_rel`/`th_ret*` then
   commit and publish the fact. Their original branch/budget stop follows
   that publication. No new synthetic block charge or resumed duplicate is
   justified by a marker.
3. On a successful owned arm/disarm/policy transition, at an idle execution
   boundary, invalidate both decoded entries/chains **and all installed uop
   programs/verdicts** for that instance. Published `configure_lf2_normal`
   calls only `$clear_cache`; `clear_cache` (04-cache:218) calls
   `$page_dir_reset`/`chain_bump` but leaves uop programs installed.
   `$uop_flush_all` (engine:5979) already resets program generation/start
   bits, maps/verdicts and cut records; use that full invalidation semantics,
   not a window-epoch bump or the opt2-conditional arm helper. Chain hints/S1
   picks must fail their normal liveness checks. A policy tied to a new
   generation must never accept code compiled under the old boundary set.
4. Only after those compiler/cache invariants exist may reason 1 from
   `$uop_run → committed_return_unsupported` be narrowed for **this LF2
   bounded-delivery policy**. Keep unsupported/lifetime rejection for every
   unproved route and keep DC/other committed-return consumers' behavior.
   This can be a collector-specific decision in 05-alu:1504; an engine-wide
   deletion falsely certifies other observers and old programs. Do not clear
   a previously accumulated invalid bit or set qualified counts. Lack of a
   known-marker loss is not complete read/call/epoch coverage.

This bridge leaves uop execution, optimization options and ordinary chaining
available for the intervening instructions; only named semantic boundaries
exit. It neither turns off a tier nor assumes uop CALL/RET services already
have committed provenance. It may change compiled-region extent and observer
cost; neither cost nor clock equivalence was measured or accepted here.

If the requirement is instead to keep these very CALL/RET instructions **inside**
uop programs, a new committed-transfer service/payload is necessary at actual
lowering, not just at a block landing. CALL emitters at 6669 and 7268 must
carry original instruction address/class plus actual target/return/pre/post
stack after the successful push. Candidate RET lowering at 6747 must retain
source/kind/pre-ESP and publish **after** ESP and target EIP commit and **before**
any CHK budget exit; PPOP currently precedes that commit. RETX/EXITR and
CALL-edge variants need equivalent payload/order, including C2 versus C3 when
cleanup is zero. No later `113 EXITR` target or ambient `$eip` can reconstruct
it. Service eligibility, seam skipping, stack forwarding, flag barriers and
generated/histogram engine shapes all need explicit coverage. That is a larger
change than the bounded threaded bridge and remains unimplemented.

## Live identity and remaining gaps

Every delivered event belongs to the owning exports instance/incarnation,
nonzero owner token, strictly increasing configuration generation and original
guest thread. Read it synchronously while that instance is idle; scalar polling
from another Worker cannot supply a missing atomic snapshot. Bind each event
to the open invocation serial, its S/W, selected call depth/parent ID and a
fresh committed transfer. A later arrival at the same address must not reuse
stale last-transfer fields. Rejected foreign/stale controls must leave the
active owner's stream intact. Overflow/incomplete disable/thread or image
replacement invalidate the whole window. The configuration generation still
does **not** attest the game's initialized roster/mode/match epoch.
Likewise `$UOP_WIN_EPOCH` (engine header +28) validates cached memory mappings
and write-window code-page assumptions. It is neither the collector policy
generation nor an original-game match epoch; bumping it does not retire a
compiled program that lacks observation boundaries.

The uncommitted consumer extension would additionally need its exact six
selected CALL source sites (`41f769`, `42109c`, `42144a`, `421119`, `4213d2`,
`42147a`), all seven selected return sites listed in its report, the seven
gates' load/compare/destination cuts and eleven reset cuts in a versioned
boundary set. It cannot inherit that support from published 05d. Extending
only the old thirteen-cut predicate does not cover that extension.

Read provenance remains open: a resident pre-instruction memory sample is
not the value of the actual subsequent read under concurrent writes; register
compare sites need the live loaded register, especially EDX. Direct/indirect/API
CALL and callback closure remains open: published `th_call_ind` and
`th_call_ind_ro` do not feed LF2, and Disciples' hooks do not become LF2 hooks.
Reset aliases, early input/loading/ending decisions, nonlocal transfers and
original match lifetime remain open. Named reset pre-store exclusions do not
attest committed stores or an alias-complete epoch. Complete synchronous
consuming-decision provenance can replace universal write-history observation
as explained in the [decision analysis](lf2-guard-decision-light-20261225.md);
neither this audit nor the WIP extension supplies it.

For Disciples, the same compiler omission and unconditional uop invalidation
are established, but LF2's boundary set and qualification policy cannot be
reused as its renderer/output certificate. Its manager indirect CALL,
successful HRESULT and committed manager continuation obligations remain its
own published contract.

## LIGHT validation and closure

`node D/inspect.cjs` passes 41 source/emission-shape assertions and compares
both retained module hashes and all recorded inputs, without compiling or
instantiating either module. `node D/boundary-controls.cjs` evaluates the five
explicit stack/transfer tuples above and rejects destination-only,
pre-instruction, JMP/plain/paused/menu return, stale identity/receipt and stack
mismatch substitutions. These are **offline predicate controls**, not executed
x86 fixtures, runtime event counts, integrated-tier proof or gameplay evidence.
Initial inspector attempts exposed a mistaken macro name and a function-name
prefix match; corrected exact-delimiter/macro parsing passes. Their failures
remain disclosed in D.

Future implementation would need actual emitted-program checks and authored
runtime equivalence across precompiled/recompiled/default uop paths, chains,
budget stops, forwarding and negative transfers, followed by its required FULL.
Those checks were **not run** in this task. Original positive/negative normal
play and same-work observer-off/on cost also remain unqualified. No code,
FULL, game, timing, overhead, cap, FPS or release acceptance follows.

Only this report is committed. Evidence, validation and closure receipts precede
`D/result.json`, written last. No emulator/game/Chrome/native fixture/WARP/
capture/benchmark or external box was started. Box ID/state/expiry/stop receipt
are all null. ROOT guardian `3370277/start201240116`, expiry
`11:12:42.043Z`, and the ops watchdog are untouched. The owned board watcher
is joined, ownership is released, and this single-task worker stops.
