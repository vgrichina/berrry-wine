# Resident GlobalReAlloc composite transaction

Worker arcanum1056, 2026-12-07. Run:
`scratch/runs/arcanum-resident-global-reallocation-transaction-20261207T1056/`.
Windows 98 emulator allocator compatibility engineering, following
[0952](arcanum-resident-global-allocation-writer-integration-20261207T0952.md),
[0912](arcanum-direct-shrink-realloc-writer-integration-20261207T0912.md) and
[0668](arcanum-heap-validation-stable-view-integration-20261207T0668.md).
Production binding and compactor admission remain OFF. Original loading is
unresolved; an unbound original boot cannot qualify this transaction. CPU and
FPS are null. No original is launched.

The actual previously bound GlobalReAlloc handler now holds one balanced,
synchronous writer interval across complete resident proof, claim, resident
allocation, payload copy, old-block free publication, live charges and remark.
The never-bound handler body retains its bytes and behavior. The conservative
bound refusal remains for unsupported cases and previously bound detached,
restored-detached, poisoned or retired identities; none can fall back to legacy.

Complete validation retains its aggregate262144 visit ceiling. It covers every
published arena and header, including successors after the target, complete
bins, exact tails and NULL termination, the complete ordinary list, aliases
and exact live charges. The allocation planner independently retains its
262144 ceiling. At most1024 already-proved registry rows locate the old charge;
that record need not be the current bump arena. No partial proof, budget
increase, counter reset, prefix cache or relaxed membership validator is used.

The allocation planner's existing plan/apply body has a private optional claim
at its last precommit boundary. Existing direct callers pass zero and retain
their operation. Global growth supplies the exact proved tagged header and
size. Both proofs and all allocation capacity/span checks finish before that
CAS. A failed plan or CAS leaves the tag and allocator unchanged. After the
successful claim there is no fallible operation: resident allocation applies
its saved plan, direct memory operations copy the entire old usable payload,
optional zeroing covers the requested extension, the old block joins the
resulting private bin/list, its actual arena charge decreases, and the new
header receives GLOBAL_LIVE. There is no claim-then-fallible-resize sequence,
fallible free, paging, callback, import, lock, wait or pressure recovery.

Fixed direct handles support flags0 and GMEM_ZEROINIT64. Fitting requests,
including size0, retain the whole block and payload, matching existing handler
behavior. GMEM_MODIFY, GMEM_MOVEABLE and other unsupported combinations refuse
unchanged. NULL is an invalid GlobalReAlloc handle rather than an allocation
shortcut. Sparse/large/refill, malformed late metadata, incomplete accounting,
proof exhaustion, readers and nested reader/writer callers refuse before claim.
Successful results preserve last error; conservative bound refusals retain
error6 and ordinary return-register/stack-cleanup behavior.

Explicit private allocation ownership and serial instance execution remain
caller preconditions. A header, tag or live charge does not identify an owner.
The writer protocol excludes readers, not peer writers or direct structural
guest/lifecycle stores. Unobservable peer-private free blocks fail complete
local accounting. GlobalLock's raw pointer carries no durable lease. This is
not production activation or a shared allocator lock, nor integration of
host/render/thread/attached-snapshot, arena lifecycle or sparse/large paths.

The focused native entry is `test/test-heap-global-reallocation-transaction.js`.
It extends the retained Global fixture through a shared optional case runner;
the original Global entry retains334 checks, with its obsolete blanket bound
realloc refusal narrowed to actual unsupported GMEM_MODIFY cases. Tests execute
the production handler and helpers, two actual native instances sharing exactly
512MiB, one on an absolute Node24 Worker, with throwing imports. Independently
predicted complete-memory digests and every mutable global in BOTH instances
check successful deltas and unchanged allocator refusals, allowing only the
declared API return/stack/error changes. Cases cover fitting/zero sizes,
copy/zeroing, bump, bin split/whole consumption, ordinary split/unlink/flush,
same-address reuse, noncurrent arena charges, failed precommit CAS, unsupported
flags/ownership/capacity, malformed complete views, proof exhaustion, actual
peer reader contention, nesting, detached identities and poison.

Native controllers are detached and independently supervised with a finite
900-second one-slot admission queue. H31040's priority two-slot route was
already released before this worker's admission; no preemption is used.
Normal peer quit, child joins, both EOFs, gzip finish/decode/fsync and slot
release precede sealing. Inputs are up and queues empty. Home free space stays
above1.5GB. Frozen LF20320 producers, UT input, RF0948 rejected actions AND parts,
foreign WIP and historical failures remain untouched. No Wine, Python,
spawned agents, worktrees, heavy captures, profiles, benchmarks or Boat boxes.

Recovery uses recorded Git commits, binary dirty diffs and owned new-file
patches, exact input hashes and retained native modules. Reconstruct in memory
and verify hashes without overwriting shared WIP or copying source trees.
The unique perf entry is
`scratch/perf-suite/arcanum_demo/resident-global-reallocation-transaction-20261207T1056.json`.
Box ID/state/expiry/create/delete/stop receipt are null. Final test counts,
locked absolute Node24 build, selected-source verification, publication and
closure receipts are in the run. `result.json` is written last.

The focused worktree fixture passes497 checks, including296 independently
predicted complete-memory/both-global deltas and182 complete unchanged cases,
observing4417 mutable globals per instance. The original Global entry retains
334 checks. Native claim/free races retain their narrow single-winner proof;
they do not establish peer-writer exclusion for general allocation ownership.

Selected-source testing supplies Git-index source buffers through both ordinary
reads and read-only file descriptors in memory. This also covers the sealed
render loader's private compiler graph. Actual fresh Node child qualification
proves inherited source selection for legacy DLL subprocesses that omit
execArgv. All153 source hashes match that selected closure; a retained canonical
selected module supplies the legacy PTE case. No source tree is copied. An
offline build-pin collector initially redeclared CommonJS's `module` identifier
and failed before writing anything. That script/failure remains unchanged;
the corrected task-local collector verifies all153 actual build inputs and
the retained module hash without changing source or retrying any endpoint.

Final validation passes all26 suite identities on BOTH the actual worktree and
the selected-source module closure. Each focused composite run passes497
checks:296 exact complete-memory/both-global deltas and182 unchanged cases.
The selected fixture observes4415 mutable globals per instance; the worktree
fixture observes4417. Retained suites pass334 Global,199 resize,218 validation,
211 production direct plus300 mixed operations and17 address reuses,23 writer,
25 reader and20 mapping groups/48 observations, with all legacy handle suites.
The locked absolute Node24 build passes. Both native controllers close normally,
join their children and release their one weighted slot before publication.

The initial Git-plus-patch recovery archive reconstructs all482 recorded files
byte for byte. During the run another worker changes three unrelated performance
tools: `tools/perf-compressed-endpoint-consumer.cjs`,
`tools/perf-compressed-projection.cjs` and `tools/perf-production-runner.cjs`.
Their current and recorded hashes are reported separately and their edits are
preserved. The other479 recorded files remain byte-identical. An additional
read-only literal-import check covers89 native fixture/compiler modules and
confirms those three tools are outside that static closure. All153 WAT inputs
and actual emitted module source identities retain their pinned hashes. The
initial recovery manifest and historical collector failure remain unchanged.
