# Arcanum terminal pressure-compaction refusal branch, 2026-12-05

The terminal 960,072-byte surface-storage request refuses because its bounded
exact-boundary validation exhausts the shared 262,144 header-visit budget
**inside bin validation, before flushing bins or scanning the ordinary list**.
This obeys the production pressure-recovery policy. It is not evidence that a
free header has the wrong size, that a list is corrupt, or that complete valid
coalescing could not produce a fit. No allocator defect or policy change is
justified by this result.

Evidence: `scratch/runs/arcanum-pressure-compaction-refusal-branch-20261205T234319/`.
`analysis.json` contains the exact terminal record and call chain;
`original1-compactions.jsonl.gz` retains all 370 compactions. This investigation
starts from [the released backing history](arcanum-released-surface-allocation-history-20261205.md),
without repeating its COM lifetime/reuse suites or released-slot tracing.
All guest inspection is Windows98 emulator compatibility engineering.

## Exact production return chain

The one current original reproduces slot33's allocation at WASM payload
`0x022799bc`, deletion, terminal API275195's 800x600 OFFSCREENPLAIN|SYSTEMMEMORY
request, the 960,072-byte OOM and HRESULT `0x8876017c`. The sole compaction
record at guest EIP `0x005193b6` belongs to actual cooperative instance0:

| Observation | Value |
|---|---|
| Initial/shared budget | 262,144 header visits |
| Current bin | 0, expected extent size16 |
| Completed bin-node validations | 297 |
| Header visits consumed by those validations | 252,806 |
| Node whose validation exhausts the budget | 298th, guest header `0x010ac6b0`, payload `0x010ac6b4` |
| Visits left when that validation starts | 9,338 |
| Visits consumed by that partial validation | 9,338 |
| Pending arena-walk cursor at exhaustion | guest `0x0108eb78` |
| Remaining work / compactor return | 0 / -1 |
| Bin flush / ordinary-list nodes visited | false / 0 |

The actual return chain is:

1. `src/09a0b-handlers-base-late.wat:1333`: in
   `$heap_validate_exact_block_work`, the nonzero `limited` path finds
   `$heap_compact_work == 0` and returns0 before another header read.
2. At line1565, `$heap_compact_bins_valid` compares that zero with bin0's
   expected16 and returns0. This comparison is propagation of an incomplete
   proof, not an observed size mismatch in the target header.
3. At line1600, `$heap_compact_free_list_bounded` returns-1 because bin
   validation returned0. Line1602's `$heap_bins_flush` is never reached;
   radix sorting, coalescing and the ordinary-list validation are not reached.

The node cap is not the refusal: 298 is below65,536. The recorded chain is
observer reasons12 →31 →40, with no preceding malformed/unmapped/interior
reason. This validates only the visited prefix; the target and remainder do
not acquire a validity proof merely because the budget was exhausted.
The private `$heap_compact_work` change is production behavior. The functions
on this branch do not change list links, headers, arena ownership or live
payloads. `$heap_arena_find` may update the existing private
`$heap_arena_hint` lookup cache; that is production behavior, not an ownership
change or an observer write. The allocator's existing
`$retried` guard permits one pressure attempt and only retries serving after a
nonnegative result large enough for the request; -1 therefore correctly
propagates allocation failure.

The retained history still proves that the old surface backing is divided by
its live480,008-byte occupant and that its local free runs cannot fit. The
ability of the **whole heap** after complete valid coalescing remains unknown.
Neither aggregate free totals nor this bounded refusal answers that question.

## Narrow observer and authored production proof

`tools/heap-compaction-observer.cjs` is an opt-in compiler overlay, absent from
the shipping module. It labels the existing validator/bin/compactor exits and
reports bounded host-side counters. It adds no mutable WAT globals, allocator
setters, guest writes, bin flushes, extra validation walks or altered predicates.
An observation precedes the original return/branch; the original decision and
return value remain intact. Synchronous host events bind the two actual
cooperative instances. The original sink only appends JSON to the run folder.
No native guest Worker support is claimed.

Validator failure values are `[payload, walkCursor, lastRaw, lastNext,
arenaRecord, workRemaining]`; `lastRaw` and `lastNext` can describe the previous
visit when the budget check fires before the next read. Bin failure values are
`[index, current, tail, lastValidated, count, workRemaining]`. Other counters
have named fields in the record. A wrapper label alone is insufficient to
identify the originating refusal; use the complete chain.

`test/test-heap-compaction-observer.cjs` compiles the full production source,
with and without this overlay, at fixed512MiB. Its800 ordinary small allocations
and a live guard form a real production bin chain; a second instance owns a
separate live guard. No original media or retained run data is used by this
maintained test. Independent JS walks from the actual arena base calculate each
node's exact header rank. The sum is323,600 visits. Assertions prove:

- Budget262144 exhausts on node454 after453 completed validations, with310
  visits left at its start, through the same12→31→40 preflush chain.
- After an explicit existing public getter flush, the same budget exhausts
  through ordinary-list validation (12→42).
- Budget323599 refuses on the final node; exactly323600 succeeds and coalesces
  the800 extents to a19,196-byte usable free block. This larger authored-fixture
  budget is a test control, not a production policy change or original rerun.
- An undersized header, a tagged free node, an interior fake boundary and a
  forged bin tail each take their own validation refusal branch.
- All refusal cases in this fixture preserve the entire512MiB memory image
  and all private mutable globals except the production work counter. The
  actual bin-budget case performs no flush. Live/peer guards remain intact.
- Baseline and observed allocation/compaction results, entire512MiB memory
  and every private mutable global match at all10 checkpoints, including the
  work counter. There are no added mutable observer globals to exclude.

`focused-final.log`, `focused-proof.json` and the native receipt retain this
proof. The locked full build also passes (`build.log`). No broad reuse or
released-slot suite is repeated. Earlier original pressure compactions succeed
within the same production budget; this observer does not force all pressure
recovery to refuse.

## Provenance and scope closure

`preflight.json` verifies all37 retained media hashes and exact raw compiler
inputs from the retained allocation-history run. `verification.json` proves
actual Node24 argv equality except the new owned preload path. The original
flags and fixed512MiB setting are unchanged. The diagnostic module is compiled
in memory; its SHA256/raw inputs are in `original1-observed-module.json`.
No game/module copy, WARP or new snapshot is made.

A228-file runtime JS/JSON dependency closure is pinned before the corrected
fixture and original transport, including the live MIDI helper and the four
VM-loaded compiler stages. Unrelated mutable tests are excluded. Both requires
and direct JS/JSON reads check their hashes; unlisted actual sources refuse.
`verification.json` checks every actual load and all pins/media/raw inputs
after closure; offline omitted/changed MIDI-helper controls refuse. Service
Workers verify dependencies but return from the preload before compilation or
instrumentation. Only the main host constructs instrumented emulator instances.

The first CLI fixture fails before guest execution because the initial literal
require walk omits those four dynamically read compiler stages. Its pending
ping remains UNKNOWN; native exit1/both EOFs/no leaks close that scope. There is
no contact with its stale scope. The corrected preload first compiles offline
without creating a guest instance or control transport, then a fresh fixture
schedules and ACKs balanced numeric13 and mouse edges and quits normally at
batch5 (native0/both EOFs). No guest input-consumption claim is made for that
surface-only fixture. The original runs only after those gates pass.

The sole original uses two global weighted slots, admission180s, native600s,
signal auditing and sampled /home free space above1.5GB. It reaches actual
ExitProcess(0) at batch15686; the guest CLI child exits0 with both EOFs. The
controller and its native supervisor report exit1 because the pending final
request closes without an ACK, not because of a signal, deadline or leak. That
request from ACK15685 remains UNKNOWN. There is no resend, stale quit
or second original. The observer closes complete with370 records/two instances.
Final receipts and `closure-audit.json` record process/watchers absent and owned
slot closure. No remote box was created: box ID/state/expiry/create/delete/stop
receipt are null. No Wine reference or performance claim is made.

Only this new note, the observer and its focused test are published. The
Arcanum index receives an uncommitted append because its predecessor prefix is
foreign work; its bytes are preserved. Foreign source ownership is unchanged.
`final.txt` precedes `result.json`, written last after publication and closure.
