# Nonfaulting heap-header reader prerequisite

Worker `arcanum0404`, 2026-12-07. Evidence:
`scratch/runs/arcanum-nonfaulting-heap-header-reader-20261207T0404/`.
This is Windows 98 emulator allocator compatibility/performance engineering.
No original game is run. CPU and FPS are null.

The maintained prerequisite is in `src/03-registers.wat`:
`heap_header_span_quiescent` and `heap_header_read_quiescent`. It does **not**
integrate the [unqualified fixed-64 experiment](arcanum-bounded-allocator-validation-fix-20261207T0360.md),
replace exact boundary validation, change the 262144 budget, or change the
production memory declaration. The historical 6260 versus 323600 counts remain
work counts, not a speed measurement or an Arcanum qualification.

## Contract and refusal

These are private WAT functions, without production exports or callers. The
caller must establish an interval excluding **all** relevant mapping/backing,
allocator, loader, lifecycle and guest/host writers, and retain it through use
of the result. `quiescent = 1` asserts that external precondition; it does not
acquire a lock or establish exclusion. Unknown or partial exclusion must pass
zero. Every value other than exactly one refuses before any memory load.
There is deliberately no runtime path that invents that assertion today.

The span function returns a WASM address or zero, distinct from NULL_SENTINEL.
It accepts word-aligned lengths 4, 8 and 16 only. It rejects low/null guest
addresses, wrapped ends, spans outside private guest space, DIB and shared-heap
addresses, and spans crossing the resident direct heap windows' boundaries.
The direct windows are the declared GUEST_BASE and GUEST_HEAP_BASE regions;
the emulator-private band between them is excluded. Their backing is resident
by construction, without a sparse PTE commit requirement.

For sparse addresses it atomically reads each intersected PTE, requires
PRESENT and a conservative readable protection, and bounds the **entire**
backing page to the primary sparse pool or actual extension memory. Missing,
guarded, noaccess, execute-only, invalid-protection and corrupt backing entries
refuse. Every crossed page must have contiguous backing; no endpoint-only
shortcut is used. A real 8-aligned size-header/next-word pair cannot straddle a
4 KiB page, but the span helper also checks 4-aligned cross-page pairs and
16-byte spans so that this invariant is not an implicit translation assumption.

The reader checks aligned, ordered arena bounds, a complete minimum 16-byte
extent, the address within those bounds, reserved size bits, minimum size and
size versus remaining arena bytes. GLOBAL_LIVE is retained as data. It
retranslates the pair and compares with the supplied expected WASM address
**before** reading either word. It returns the raw size and following word in
an i64, with zero meaning refusal (a valid size is nonzero). The following word
is data, never followed as a link. The function proves the header's bytes are
readable; it does not prove that the entire block payload is committed.

Arena bounds must come from an authoritative view in the same interval. Their
arithmetic is checked here, their registry membership is not. Plausible aligned
interior data can therefore be read; it is **not** accepted as an allocation
boundary. The fixture explicitly demonstrates this distinction. Exact arena
traversal must still establish membership before a compactor uses such data.

The expected-address comparison refuses a changed or removed translation.
It does not detect ABA, equal republication, a merge retaining old bytes, or
arena-record recycling. Neither a translated address nor these read bytes are
a capability that may survive the quiescent interval.

## Reachable paths and integer semantics

The span function contains no calls, stores, global writes, locks or waits.
The reader's only call is to that span function. Both use bounded integer
arithmetic, immutable region globals, `memory.size`, PTE atomic loads and two
header atomic loads. There is no reachable `g2w`, `g2w_slow`, miss/pager path,
lazy DIB handling, allocation, import, indirect call or guest callback. A
maintained test seals this exact call/write boundary; native imports also throw
if invoked. No existing lock is broadened across a host import.

The shipped module imports **memory32**, 8192..32768 shared pages; it has no
memory64 address mode. Guest and backing addresses and PTEs are unsigned i32.
The byte bound widens `memory.size` to i64 **before** shifting by 16, and
backing bounds use i64 addition. The result i64 is a packed pair of i32 words,
not a memory64 pointer. The native fixture uses the existing 32768-page maximum
to exercise backing ending at 0x80000000 and a header at the upper edge. It
does not enlarge production memory or claim support for a memory64 module.

## Integration blocker

The [mutation audit](arcanum-bounded-allocator-validation-fix-20261207T0360.md#actual-mutation-boundaries-that-a-correction-must-cover)
still applies. PTE publish/clear/protect and mapping commit/release/rollback/
decommit/republication must participate, together with heap alloc/split/free/
shrink/coalescing, arena release/rewind/recycle, Global claims, render retirement,
thread handoffs and loader/init lifecycle. The read must remain valid through
bin validation, flushing, sorting and merging, including all early exits and
trap/abandoned-worker cleanup.

LOCK_VIRTUAL_MAP alone is insufficient: it does not exclude allocator header
writers or every lifecycle publisher. PTE PRESENT, arena-tuple equality and a
local epoch are insufficient. An all-writer exclusion/upgrade/lifecycle
mechanism has not been implemented. Production integration must fail closed
until that mechanism establishes the caller precondition; this task leaves
the production compactor untouched and does not authorize an original run.

## Maintained verification and recovery

`test/test-heap-header-nonfaulting.js` compiles the full maintained tree with
test-only exports and then exposes every actual mutable WASM global for
independent comparison, including compiler-added globals. Two real instances
share memory; the peer runs on a native Node worker thread. Mapping mutations
use actual commit/decommit/republication and PTE publication/clear functions.
Acknowledged peer operations establish a quiescent authored fixture interval;
this is not a production synchronization implementation. Read success and
refusal checks compare the complete memory image, all globals in both
instances and a separate live-payload sentinel, with no scratch dependency.

The first native fixture failed before its first read assertion because Node's
Hash.update rejects a single 2 GiB input. Its module, pins, source patch, logs
and nonzero receipts are retained unchanged in fixture-v1. The ordinary
authored correction hashes bounded noncopying chunks in a NEW fixture directory.
No automatic-review rejection or closed endpoint was retried.

Final fixture-v3 (512 MiB) and fixture-v4 (2 GiB) each pass 25 preservation
groups, covering all 4411 mutable globals in **each** instance. Both test the
same final module, SHA-256
`448960dc5c0bdeeb4216a676a3b0c060bda035ce019ceda61ac84f2202557c31`.
Fixture-v2 also passed, before a final private-arena upper-bound check was
added; it is not substituted for the final tests. Fixture-v3 conservatively
reserved two slots although it used the default 512 MiB: an inherited
controller label incorrectly said 2 GiB, disclosed on the board. Fixture-v4
explicitly uses `--large-memory` and two slots. Each scope has a finite
900-second admission queue and a detached controller plus independent native
supervision deadline. No scope preempted another worker. Normal peer quit,
native/outer exit zero, both stream EOFs, gzip finish/verification/fsync and
slot release are recorded for the passing scopes. The initial failing scope's
nonzero receipt and its clean stream/slot closure remain unchanged.

Both locked builds pass, including the final build after maintained test
changes. The 153 final compiler-input hashes match postflight; an offline
recompile reproduces the final synthetic module exactly. No performance
measurement or original-game gate follows from these correctness results.

Final fixture/build/publication receipts and exact tested input hashes are
retained with the run. Recovery uses the recorded Git baseline plus relevant
binary diff and owned-new-file patches, never a source-tree snapshot. Use a
fresh directory, absolute Node24, two weighted flock slots, a finite 900-second
admission queue and native supervision for any authorized rerun. Recover the
exact tested synthetic module from its retained bytes/pins before choosing a
different build; never overwrite foreign shared WIP to reconstruct it.

No input, serialized CLI query, PNG, snapshot, original media, WARP, profile,
benchmark, Boat box, Wine, Python, worker agent or public deployment is involved.
All LF20320 rejected actions **and parts**, frozen producer paths, peer source
and historical failures remain unchanged. The per-app entry is
`scratch/perf-suite/arcanum_demo/nonfaulting-heap-header-reader-20261207T0404.json`;
CPU/FPS and box ID/state/expiry/create/delete/stop receipt are null.
`result.json` is written last after closure and publication evidence.
