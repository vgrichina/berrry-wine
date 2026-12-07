# Resident small-block bin allocation and free participation

Worker arcanum0624, 2026-12-07. Run:
`scratch/runs/arcanum-small-block-bin-writer-participation-20261207T0624/`.
Windows 98 emulator allocator compatibility engineering toward Arcanum loading,
following [0588](arcanum-allocator-header-writer-participation-20261207T0588.md)
and [0508](arcanum-coherent-mapping-writer-participation-20261207T0508.md).
Arcanum loading and gameplay remain unresolved. CPU/FPS are null.

The participating production `guest_alloc` / checked `guest_free` path now
accepts resident small-block bins. Allocation chooses the smallest fitting
nonempty class before the ordinary list, removes its head, preserves the tail
or clears both words on the last pop, and splits from the high end when the
remainder is at least16 bytes. A binned split inserts its remainder in the
exact smaller bin. A short remainder consumes the entire block. Reused
payloads are completely zeroed. Small frees prepend to their class, preserving
an existing tail or setting both words for an empty bin. Larger ordinary
frees and ordinary-list splitting retain their previous behavior. Live-byte
charges and statistics publish within the same writer interval.

Every request plans the complete bin and ordinary-list structure before any
destructive write. Each bin requires paired nonzero head/tail, exact class
size, exact authoritative arena/header membership of every node, NULL
termination and exact final-node identity. Different bins cannot alias because
their required header sizes differ. Ordinary nodes are checked against their
matching bin to reject cross-chain aliases, including an alias after the first
fit. Cycles, malformed later nodes/tails, duplicate frees, unsupported direct
spans and exhausted work refuse with zero, before any header, link, root,
cursor, charge, zeroing or statistic mutation. Authoritative membership walks
and cross-chain comparisons share one aggregate262144 visit budget. There is
no prefix cache, changed compactor validator, owner guessing, identity reset,
observer upgrade, paging, import, callback, wait or lock acquisition in apply.

The bounded flush boundary is a successful production allocation whose final
block exceeds the bin ceiling. Every bin is smaller than that block; its
validated exact tail is linked to the ordinary root after ordinary removal or
splitting, and its root/tail pair is cleared. Ascending class order matches
legacy flush prepend order. This happens only after complete request planning:
OOM, malformed later tails, admission failure or unsupported requests never
flush a prefix. A request without an existing fit or resident bump capacity
refuses unchanged instead of entering pressure recovery. Small allocations and
frees do not flush. The original legacy flush and its public census/get-free-
list, heap validation, Global, render/thread and compactor callers remain
unintegrated; they must not be used to assert a participating stable view.
This change does not claim their transactions have become safe. Never-bound
legacy bodies are unchanged.

Production compactor stable-view admission and production control binding stay
OFF. Global mark/claim, shrink/realloc, arena registration/refill/tail/release/
recycle, sparse/large allocation, low fixed/Win16 reservation, host mapped
views, DLL initialization, render/thread handoff and attached snapshot/worker
lifecycle remain unresolved. Poisoned/detached/retired instances fail closed;
ordinary nested writers balance only their own depth. Admission excludes
participating readers, not peer writers or guest structural stores. Allocation
ownership, instance-private lists and single-executor requirements still apply.
No global structural-store safety or attached snapshot restore claim is made.

The maintained fixture calls actual production exports in two native instances
sharing exactly512MiB, one on a native Node24 worker, with throwing imports.
It checks every mutable global in both instances and the complete memory image.
Successful head pop, last pop, short remainder, split/re-bin, small insertion,
multi-bin flush ordering, and ordinary operations with populated bins use
independent expected complete
memory/global deltas. Malformed heads/tails/classes, interior pointers, later
bad bins/ordinary nodes, aliases, cycles, duplicate free, contention, nested
ownership, detach/restore, traps and poison are covered. Mixed allocations and
cross-instance frees exercise two instance-owned arenas and preserve all live
payloads and exact charges. Existing primitive23, reader25, mapping20groups/
48observations and focused legacy suites remain required.

No original is launched: production binding remains disabled, so another
unbound boot cannot validate this slice. No query/input/PNG, snapshot, WARP,
profile, benchmark, Boat box, Wine, Python, agent spawning or worktree is used.
All frozen/rejected actions and parts, historical failures and foreign WIP
remain untouched. The board watcher began after initial edits; this limitation
is retained. Native runs use detached owned controllers, one weighted slot,
a finite900-second admission queue, native supervision and independent finite
watchdogs. Normal peer quit, both EOFs, gzip finish/decode/fsync, child joins,
inputs up, empty queues and slot release are required before sealing.

Git is the source archive. Recovery uses the recorded Git base plus binary
source diffs and owned-file patches, exact compiler/runtime input hashes and
retained tested modules. Reconstruct in memory and compare hashes; never
replace this shared checkout or copy source trees. The unique per-app entry is
`scratch/perf-suite/arcanum_demo/small-block-bin-writer-participation-20261207T0624.json`.
Box ID/state/expiry/create/delete/stop receipt are null. Final verification and
publication receipts belong in the run; `result.json` is written last.

The final worktree fixture passes105 checks and300 deterministic mixed
production operations, including17 address reuses, with all4417 mutable globals
in each instance. All17 maintained suites pass, retaining primitive23,
reader25 and mapping20groups/48observations. Locked absolute Node24 build-v3
passes; its153 source input hashes exactly match both worktree allocator
fixtures. The seven owned helper hunks are staged separately from all foreign
helper changes; everything outside the owned allocator span is byte-identical
to the initial retained source. Staged-source results and publication are
sealed in the run.

One preliminary offline identity assertion compared the compiler's build hash
to the module hash. That author error is retained unchanged in
`offline-build-check-v1.json`. The fresh `offline-build-identity-v3/` check uses
`facts.artifact.sha256` and passes all153 input/module identity comparisons.
No runtime or endpoint was involved in that correction.

The staged source closure independently passes the same105 checks and300
mixed operations/17 reuses, comparing all4415 mutable globals per instance.
All three allocator scopes close normally with peers joined and no pending
requests. This checks the production change without foreign source WIP.
