# Resident public Heap API transactions

Worker arcanum1212, 2026-12-07. Run:
`scratch/runs/arcanum-resident-heap-api-composite-transactions-20261207T1212/`.
Windows 98 emulator compatibility engineering, following
[Local transactions](arcanum-resident-local-api-writer-integration-20261207T1180.md)
and [Global reallocation](arcanum-resident-global-reallocation-transaction-20261207T1056.md).
Original Arcanum loading remains **UNRESOLVED**. Production binding and
compactor admission remain **OFF**. No original, heavy capture or benchmark
runs. CPU/FPS and all temporary-box fields are null.

Actual wrapper inspection confirms that the former HeapAlloc reserved and
committed Toolhelp metadata before outer zeroing, HeapFree removed its record
before an inner bound free could refuse and returned success anyway, and
HeapReAlloc independently orchestrated reservation, allocation, copy, zero and
free. HeapSize's checked header did not prove public heap ownership or hold a
complete stable reader. Previously bound calls now use a dedicated public Heap
transaction. Shared/system routing still precedes that branch. Never-bound
handler bodies retain their bytes and behavior.

One balanced writer interval and one nonblocking Toolhelp lock cover all
metadata proof, allocator planning, free/move/copy/zero and publication. Queries
hold a checked reader through the exact ownership/size read and balanced leave.
The allocator's complete proof still visits all arenas, successors, headers,
bins, exact tails, ordinary links, aliases and live charges. New metadata
preflight carries its cumulative visits into that same aggregate262144 ceiling;
the old entry supplies zero. The resident allocation planner separately retains
its unchanged262144 ceiling and registry remains bounded to1024 rows. No partial
proof, larger budget, reset or fallback is introduced.

Public ownership requires an exact registered private descriptor or the process
heap token, plus exactly one Toolhelp record naming that handle and exact live
untagged allocation. The whole directory is resident and checked, including
late buckets, exact live metadata allocations, requested sizes, hash placement,
termination, duplicate objects and metadata/object/descriptor aliases. A Local
allocation without that record and a tagged Global allocation are not public
Heap ownership. Plausible private-handle magic alone is insufficient.

HeapAlloc plans one contiguous extent containing its public extent, a separate
24-byte metadata extent and, when needed, a separate4104-byte bucket extent.
After the sole allocator commitment it carves exact headers, zeros requested
bytes and publishes the record with no fallible work remaining. This is a
conservative capacity policy: separate available fragments need not suffice.
Metadata exhaustion cannot leave a committed directory/record or consume the
caller's old block. Free proves both public and record allocations and their
actual arena charges, unlinks the record and nonfailingly publishes both frees.
The bucket allocation remains live, matching existing Toolhelp lifetime.
Reallocation reuses its proved record, either retains the whole fitting extent
or plans a destination before copying requested old bytes, optionally zeroing
the extension, freeing the old extent and relinking the record. No fallible free
or metadata allocation follows a successful destination commitment.

Microsoft's [HeapAlloc](https://learn.microsoft.com/en-us/windows/win32/api/heapapi/nf-heapapi-heapalloc),
[HeapReAlloc](https://learn.microsoft.com/en-us/windows/win32/api/heapapi/nf-heapapi-heaprealloc),
[HeapFree](https://learn.microsoft.com/en-us/windows/win32/api/heapapi/nf-heapapi-heapfree)
and [HeapSize](https://learn.microsoft.com/en-us/windows/win32/api/heapapi/nf-heapapi-heapsize)
document these distinct APIs. Bound allocation accepts flags0/8; realloc
accepts0/8/16/24. IN_PLACE_ONLY permits fitting requests and refuses unsupported
growth unchanged. Realloc preserves the original requested bytes and ZERO_MEMORY
zeros newly requested bytes even when growth fits existing padding. Fitting
zero/shrink requests retain the extent and update the requested size. HeapSize
returns that recorded requested size. NULL free/realloc/size refuse; the legacy
NULL realloc shortcut remains only in the never-bound body. NO_SERIALIZE,
exception flags and other unsupported combinations conservatively refuse.
Success and bound refusal preserve last error, with ordinary API result/stack
changes; HeapSize failure is-1. Bound HeapCreate/Destroy lifecycle calls refuse
before changes. Sparse/large/refill, malformed metadata, budget exhaustion,
reader contention and detached/restored-detached/poisoned/retired identities
refuse without legacy escape.

Explicit private allocation ownership and serial instance execution remain
caller preconditions. Neither tags nor charges authenticate an instance owner.
Writer participation excludes readers, **not peer writers**, structural guest
stores, host/render/thread/snapshot lifecycle mutation or external allocation
transfers. The new metadata lock is not a shared allocator lock. This does not
activate binding, compaction, lifecycle integration or fix original loading.

The focused entry is `test/test-heap-api-composite-transactions.js`, using the
maintained Global fixture's independent delta oracle. Actual handlers execute
in BOTH native instances sharing exactly512MiB, one on an absolute Node24
Worker. Imports throw. Successful operations and refusals compare complete
memory and every mutable global in BOTH instances, including exact Toolhelp
bytes, with only declared result/stack/error changes. Cases include initial and
existing directory capacity, bump/bin/ordinary allocation, private descriptors,
wrong handles, tags and missing records, fitting/NULL/flags, copy/zero, move,
noncurrent arena accounting, double/refused free, late corruption, aliases,
proof exhaustion, nesting, readers and terminal identities. Retained suites are
selected by these actual paths; the prior26-suite baseline is not repeated.

Initial closed failures are preserved: a surplus parenthesis, an incorrect
bound-state name, and a HeapFree route inserted into the following handler.
The first exact free passed on the legacy route; double free exposed the routing
error. A static assertion now checks each actual handler's single route. A later
fixture expected a peer to query a moved private allocation without transferring
its private free-list ownership. Complete accounting correctly refused it; the
new fixture queries the owning instance. The region gate also required
`region.end` for an exclusive bound rather than hand-rolled base+size. No closed
endpoint is contacted or failed scope resumed.

Native scopes use one weighted slot, finite900-second admission and a
case-insensitive latest-H3 board gate, including uppercase timestamp separators.
Actual H3 two-slot admission precedes this worker, without preemption. Normal
peer quit, joined children, BOTH EOFs, gzip finish/decode/fsync and slot release
precede sealing. Home free space stays above1.5GB. Frozen LF20320 sources,
foreign WIP and automatic-review rejected actions AND parts remain unchanged.
No Wine, Python, agent/worker spawning, worktrees, source-tree copies or boxes.

Recovery uses exact recorded Git commits, binary dirty diffs and owned new-file
patches, exact input/module hashes and an in-memory reconstruction check. The
private publication index selects only owned hunks from shared dirty WAT files;
selected-source tests verify that publication independently of foreign WIP.
Final validation counts, locked absolute Node24 build, publication, custody and
recovery receipts are in the run. `result.json` is written last. Per-app entry:
`scratch/perf-suite/arcanum_demo/resident-heap-api-composite-transactions-20261207T1212.json`.

The maintained legacy Heap-handle/shared-heap fixtures remove temporary modules.
Recovery-only deterministic compilation retains their derived modules and exact
recipes in `regression-derived.json`; their runtime module hashes were not
captured. This is separate from the retained actual modules and153-source pins
of the composite, Local, Global and stable-view fixtures. The synthetic
shared-heap PE fixture's hash and owner-sync recipe are in `native-media.json`;
no original Arcanum binary is used or copied.

Final selected-source Heap acceptance passes309 checks,295 exact entire-memory
and both-instance all-global deltas, with4415 globals per instance. Both actual
instances share one fixed512MiB memory; the peer quits and joins normally with
zero pending requests or held inputs. Earlier worktree Heap291/279, maintained
Local376, Global reallocation497, stable-view218, legacy Heap-handle and
shared/system-heap suites pass; worktree full-global fixtures inspect4417 globals.

Selected-source Global334 also passes. The locked absolute Node24 publication
build passes with the final code/test files; all153 inputs and canonical module
SHA-256 `e76c9b0005d8c589a719bcc736d703b184322ce105f2b0591a32fd9489e2fa9a`
match the retained build. Every selected153-source input matches the reviewed
publication index. Five maintained worktree suites and two selected-source
identities pass. Native scopes release their one slot normally, with the latest
H31216/H31240 priority admission receipts preserved. Publication/custody closure
and the exact nine-path Git patch are recorded in the run.
