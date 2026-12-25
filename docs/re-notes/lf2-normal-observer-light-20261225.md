# LF2 synchronous normal-path collector candidate (2026-12-25)

**An actual opt-in Wasm collector now records the normal invocation's entry,
cutpoints and committed `424083 → 424dfc` return. Qualified combat updates remain
zero.** The missing seam is continuous guard-write and match-epoch coverage,
demonstrated by actual authored x86 execution that sets and clears pause between
two observed sites. That execution produces a paired candidate but cannot become
a qualified update. No display-clock delta is relabelled as simulation updates.

Evidence: `scratch/runs/P1-P2-lf2-normal-observer-light-20261225/` (`D`). The
[ten-site recipe](lf2-completion-light-20261225.md) and
[round-clock prerequisite](lf2-round-clock-semantics-20261225.md) supply the
original-code contract. Their original bytes, retained traces and failures are
unchanged. This is Windows 98 emulator compatibility engineering, not real-user
input capture or security research. No game, Chrome, native desktop fixture,
WARP, full capture, benchmark or external box was started. No guest binary was
patched; the only guest instructions executed here are authored test fixtures.

## Maintained execution path

`src/05d-lf2-normal.wat`, included by `src/main.watx`, owns the collector. The
decoder makes the ten recipe addresses and three helper RET addresses explicit
cutpoints. Internal NOP operands carry the synchronous site markers; ordinary
NOP operands remain zero. These markers read the owning instance's actual GPRs
and resident guest memory before the original instruction. Records live in
instance-local Wasm globals, not a shared guest buffer or a host-fed event model.
No async trace import, page receipt, later register read or synthetic event feed
creates these records.

The maintained direct CALL handler records the committed entry stack and actual
return operand for calls to `41d690`. Entry requires that CALL, receiver
`44e328`, context state 2 and stack return `424dfc`. The actual CALL's source is
`424df7`, recorded as return operand minus the direct CALL instruction's five
bytes. A branch to entry with an apparently valid stack cannot impersonate it.

At the seven middle sites, ESP must equal
`W = alignDown(S - 4, 8) - 0x58c`. At the original epilogue it must equal S,
with the original return still on the stack. The three helper continuations
require committed returns with their original source, kind and stack:

| Continuation | Actual required transfer |
| --- | --- |
| `4210c4` | `41ba68`, RET 4, pre-ESP W−8, post-ESP W |
| `421500` | `41bb16`, plain RET, pre-ESP W−4, post-ESP W |
| `42406f` | `41c1b5`, plain RET, pre-ESP W−4, post-ESP W |

At `423987`, ESI=1/EDI=0 and the original timer must still equal its entry
value. The final record is produced inside the maintained committed-return
hook, after EIP and ESP commit, requiring source `424083`, RET-immediate kind,
pre-ESP S, target `424dfc`, post-ESP S+8, restored EDI `44e328`, and timer
entry+1. A marker at the caller continuation cannot itself create that record.
A JMP, plain RET or alternate paused-return source fails the pairing.

All ten sites sample loading, pause, single-step, menu, screen, ending age and
context state synchronously. An eligibility failure, missing/reordered site,
reentry, stack mismatch, unsupported execution, record overflow or replacement
invalidates the entire retained window. Earlier rows remain diagnostic evidence;
they do not become smaller accepted windows.

## Export and lifetime contract

This is a low-level maintained candidate, not an installed browser/Worker RPC
feature. Nothing arms it by default. A future controller must bind a unique
instance incarnation, configure only while that instance is idle, and associate
records with the exact owning exports object. It must not aggregate anonymous
per-instance counts as the existing logical marker does.

```js
exports.configure_lf2_normal(ownerToken, generation, 1); // returns 1 on arm
// Execute ordinary exports.run(...) slices in the owning instance.
const status = Array.from({length: 11}, (_, k) => exports.lf2_normal_status(k) >>> 0);
const records = Array.from({length: status[5]}, (_, i) =>
  Array.from({length: 12}, (_, k) => exports.lf2_normal_field(i, k) >>> 0));
exports.configure_lf2_normal(ownerToken, generation, 0); // owned disable
```

The host-supplied generation is the observation configuration epoch, **not an
attested original match epoch**. It strictly increases within an instance and
cannot wrap. Wrong-owner or stale controls return zero without erasing or
disabling an active owner's stream. Re-arm while enabled is rejected. Disable
retains records and marks an incomplete invocation, including a committed CALL
whose entry marker has not yet executed. Thread initialization and PE replacement
invalidate through the existing lifetime hook. There is no allocation or retained
host callback to release. Arm/disarm clears decoded cache entries so old markers
cannot silently survive the configuration change.

Status fields are enabled, owner token, generation, guest thread, invocation
serial, record count, invalid bits, open phase, paired candidates, qualified
updates (always zero), and continuous-coverage gap (always one). Every read must
retain the whole status alongside rows. Record fields are site, invocation
serial, ESP, ECX, ESI, EDI, `[ESP]`, timer, exclusion mask, last observed transfer
source, transfer kind, and transfer pre-ESP. Kind 6 is the owning direct CALL;
kinds 1–5 are the existing committed-return kinds. Owner/generation/thread remain
immutable in status throughout that armed stream.

The exclusion mask has bits 1/2/4/8/16/32 for loading/pause/single-step/menu/
screen/ending, and 64 for context state other than 2. Invalid bits are 1 for
unsupported uop coverage, 2 for a nonresident observation read, 4 for record or
serial overflow, 8 for instance/thread replacement, 16 for provenance/order/
stack failure, 32 for guard/timer failure, and 64 for incomplete disable. The
existing Win16 unsupported reason 32 also invalidates a stream; this candidate
only supports the recipe's 32-bit process. This diagnostic bitset is not a general
exception-coverage taxonomy.

Capacity is deliberately ten immutable rows: one complete invocation. A second
invocation invalidates the window as overflow; reads never drain it. That is
sufficient to test this missing synchronous seam, not to admit a busy-rate run.
Only direct resident observation reads are allowed, with bounds checked before
loads. Unsupported stack mappings invalidate instead of entering a memory-fault,
readback, callback or host service path.

## Exact remaining seam and execution tiers

The maintained compiler, uop engine, fold and replay files with foreign WIP were
not edited. `set_count`, global debug guards, instruction stepping, logical-frame
pacing, chaining and tier toggles are not configured by this collector. Marked
blocks resist local whole-block rewriting so their markers execute in the
threaded path. Installed or subsequently compiled uop execution remains enabled;
its existing unsupported-return hook invalidates the collector's coverage. A
missing uop marker therefore cannot silently become an accepted observation.
Tests actually enter hot uop code, the block executor and branch chains while
the observer is armed. No default-tier game or overhead acceptance follows from
those fixtures.

The strongest missing fact is continuous original guard/match-epoch provenance.
An authored x86 fixture writes pause=1 then pause=0 between two markers. The
actual retained output has one paired candidate, no sampled invalid flag, zero
qualified updates, and coverage-gap=1. Thus even a perfect ten-site sequence
cannot establish the recipe's throughout-invocation requirement. Arbitrary
aliasing writes, callback/nonlocal transfers and original match reset coverage
remain unimplemented; declaring coverage in a JSON event would not fix them.
Owning-Worker execution-time bounds and an actual initialized-game positive/
negative route also remain absent. A future implementation needs those concrete
seams before any rate window, followed by actual same-work observer-off/on
measurement. No speed, cost or zero-overhead claim is made here.

The counterexample's authored guest also reads the transient pause value back
into a separate witness dword. The retained actual witness is 1 and final pause
is 0. That witness is explicitly test guest output, never labelled as a collector
record. `counterexample-published.log` retains the collector's actual status and
all ten raw rows alongside those two guest outputs.

## Validation and recovery

The new `test/test-lf2-normal-observer.js` is discovered in UNIT. It runs the
complete maintained Wasm module with a small authored PE and authored x86,
without a game dependency. It checks actual ten-site rows and CALL/helper-RET/
final-RET pairing; wrong receiver/owner, missing CALL, reentry, loading-2 clear/
skip, pause, F2, menu, screen, ending, timer reset/wrap, late registers, alternate
JMP/plain/paused returns, overflow, stale generation, incomplete disable, thread
reuse, PE replacement, sparse stacks, instance isolation, generation wrap and
the transient guard counterexample. It also executes hot uop/block/chaining
controls and asserts debug guard zero and unchanged chaining configuration.

The initial test construction failed before execution because MiniPe requires
an options object; that failure remains in `focused-first.log`. The corrected
first collector passed 21 groups. After adding raw owning-CALL facts and stronger
lifetime/negative controls, the physical module passed 23 groups. The first
physical FULL stopped at the callback census's two changed producer hashes;
its exit1/leakedfalse receipt is retained. A separately claimed review file
reviews only `th_call_rel` and `th_ret`, preserving their architectural and
callback lifetimes. The corrected normal physical locked FULL passed, with
exit0/signalnull/leakedfalse and no resource-floor trigger.

The published-source candidate is SHA256
`8214900f6952797cc98a274d09c93f6dcb9e674d4182447e862abd1dd37b5312`;
the physical shared-WIP candidate is
`b189eb1a4fed42a6b9a074685687a6eb9109e833ce5039a1131bf8916ab9cb52`.
The published candidate passed all 23 collector groups, including the retained
transient-write witness, and the unchanged committed-return suite's 17 groups
(architectural, tier, chain and compiled-stream equivalence). Its first test
scope stopped at disk 5,992,652,800 bytes after a passing prefix; that scope
remains failed, with SIGTERM/leakedfalse and all receiver/target PIDs absent.
A distinct fresh guarded authored test scope supplied the full pass. No earlier
prefix was promoted or old endpoint contacted. The complete 166 compiler inputs
were rechecked against current published main plus the exact owned overlay;
all 17 foreign WIP diffs remain byte-identical to the initial record.

The successful FULL sampled available RAM no lower than 3,458,859,008 bytes and
free disk no lower than 6,023,172,096 bytes. A brief earlier below-floor disk
observation deferred heavy work; no manual disk or session recovery occurred.
Evidence separates the physical shared-WIP build from the published-Git source
view plus only this task's owned WAT overlay. The latter is compiled in memory
through the maintained production `compileClosure` path, without a second tree
or foreign-WIP adoption. Exact inputs, module hashes, focused logs, binary diffs,
review anchors, publication and closure receipts are retained in D.

Recovery uses the published own-path commit plus recorded relevant binary diffs,
not a source-tree snapshot. No game media, frame series or capture bundle was
copied. Historical build/test receipts retain guardian3167903 and its declared
08:35Z expiry. During closeout ROOT announced its verified handoff to
guardian3370277 (expiry 11:12:42.043Z), retiring only its old monitor. This worker
touched neither guardian; final closure distinguishes the historical and current
identities. External box ID, state, expiry and stop receipt are all null. `result.json` is written
last, ownership is released, and this single-task worker stops.
