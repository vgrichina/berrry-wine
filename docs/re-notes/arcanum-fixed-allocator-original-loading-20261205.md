# Sparse-arena rewind integration and original Arcanum, 2026-12-05

This task adopts the released, uncommitted `heap_sparse_rewind` correction and
`test/test-heap-descending-rewind.js` as one implementation. The helper hunk is
identical to `minimal-own.patch` retained by the December 4 implementation task;
HEAD did not yet contain it. Unrelated resource-name and NC-message helper WIP
is preserved byte for byte and excluded from publication.

The validated descending free chain proves a contiguous partition from the
allocated end back to the arena base during the existing bounded preflight.
Other orderings retain the general boundary-search proof. Bounds, live-charge
checks, local-bin flush, purge, zeroing and mapping retention are unchanged.
This does not reclaim retired or peer-owned arenas and does not change the
memory profile.

This is Windows 98 WebAssembly emulator compatibility engineering. Original
Arcanum media and ordinary guest controls test the emulated Win32/DirectX
implementation. There are no guest patches, cheats, Wine reference runs,
worker launches, larger-memory workaround or snapshot-identity bypass.

Evidence is in
`scratch/runs/arcanum-fixed-allocator-original-loading-20261205T205838/`.
The original 37 media paths match the October 22 retained SHA-256 manifest,
including EXE SHA-256
`7a08deec1e919ffcf2293df4ca218876e3ea84a93554ae49ddc764423057bad9`.
The locked full build passes. Its canonical module is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`;
compiler facts authenticate helper input
`ed228e91df4f347c3f4aa58d0aa6f1a14e036049b7063e166208ef85c060b754`.
The exact tested module, snapshot twin, source hashes and binary Git diffs
provide recovery without copying the media or source tree.

The finite controller fixture uses the maintained CLI, persistent matching
nonce/ACKs and balanced keyboard, left and right mouse edges. Each ACK retires
at most five total steps; a six-step aggregate is rejected before transport.
The WARP records both endpoints and END, and both WARP and global writers are
closed before ordinary quit. Native exit is zero and both output pipes reach
EOF. This establishes controller operation, not original gameplay.

The fixture's normal save/restore and WARP endpoints match all 512 MiB of
memory and 4,411 mutable globals in one instance. Strict FULL replay passes
on V8 15.7.57 and SpiderMonkey C158, comparing both endpoints; replay timing
is disabled and CPU remains null. All 11 maintained descending/bin/fallback/
peer/live/cycle cases and 14 existing heap regression files pass, including
102,000 exact and 20,000 varied empty-arena reuse pairs. One initial synthetic
arena-slot test used 2 GiB with only one slot: that weighting violation is
retained in `slot-weight-deviation.json`. Its subsequent correct two-slot
recheck passes with native exit zero and no tracked leaks. Original runs use
512 MiB and one slot each.

The first original run fails loading before the requested menu batch 16,100.
After completed ACK 500 it first refuses a one-MiB sparse commit at guest
EIP `0x00575370`. Further refusals include `0x00575960` and final
960,072-byte refusal at `0x005193b6`. The guest exits zero at batch 15,678;
the last completed controller ACK is 15,675 and the next five-step request
receives no reply. Native CLI exit zero and both EOFs are recorded, while
the controller correctly fails the incomplete request. This scope is closed
and never contacted again. Personally reviewed batch-4,000 and batch-12,000
captures are black. No menu or gameplay success follows from the exit status.

Synthetic success does not establish that the original ever hit the quadratic
proof limit or that descending free lists dominate its retained arenas. The
current original still has allocation refusals; this correction alone does
not resolve `ARCANUM-HEAP-20261202`. No live allocator classifier or flushing
getter was used as a passive reader. No current map/private-list census is claimed: the intended exit-map flag
was omitted from the second command vector, which is retained verbatim.
No free-list reconstruction, coalescing, forced release or guest mutation is
inferred from it.

The second and final fresh original run advances to 15,000, captures, sends
ordinary Escape down/up with two guest batches between edges, advances two
more batches and captures again. All captures personally reviewed at 200,
15,000 and after Escape are black. It repeats sparse commit refusals and
reaches no menu, dialogue or responding crash-site gameplay. Ordinary quit
at 15,004 receives a matching ACK, followed by CLI/native exit zero, both
pipe EOFs and no tracked leaks. There is no third original run or stale
endpoint contact. The two original native scopes finish in approximately
173 and 183 wall seconds, within admission 180/runtime 600/wall 780 bounds;
these durations are custody evidence, not performance results.

An isolated blocker entry is retained at
`scratch/perf-suite/arcanum_demo/fixed-allocator-original-loading-20261205.json`.
No gameplay checkpoint, game WARP or canonical capture is admitted. CPU for
both engines is null and there is no speedup claim. Historical qualifications,
recipes, media and rejected/UNKNOWN scopes remain unchanged. No quiet box or
other external box was created: box ID/state/expiry/create/delete/stop receipt
are null. Evidence `result.json` is written last after publication, owned
process/watcher cleanup and ownership release.
