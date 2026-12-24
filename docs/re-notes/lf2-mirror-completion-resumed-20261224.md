# LF2 mirror/alias completion: production matrix passed; fault matrix disk-stopped

The sampler-free DirectDraw mirror/alias draft passed the normal physical locked
FULL build and all **2,496 production oracle cases** in the new public-COM test.
The unchanged 6,000,000,000-byte disk guard then terminated that same test before
the allocation-failure overlay completed. The repair remains **unaccepted,
uncommitted WIP**. This publication contains findings only.

Evidence: `scratch/runs/P0-P2-lf2-mirror-completion-resumed-20261224/`.
Assignment started at 03:52:42Z with a 04:52:42Z deadline on 2026-12-24.
ROOT guardian 1336118/start191031876, ROOTTTY21963 and its 06:51:19Z expiry
were verified. No worker, original game, capture/replay, benchmark, Windows
reference run, Wine run or external box was started. Authored x86 COM calls
serve Windows 98 emulator compatibility, never real-user capture.

## Completed review and checks

The draft reflects the sampled source offset within the original rectangle
after nearest-neighbor scaling and before source bounds/key predicates.
Destination clipping and clip-list holes retain that anchor. Distinct backing
bases or unequal pitches with intersecting backing extents route Blt through
an immutable source snapshot, using i64 extent/size arithmetic. Equal-base,
equal-pitch, unmirrored translations retain ordered traversal. Reflected copies
bypass the software-cursor restore/save heuristics.

Syntax and discovery of `test/test-directdraw-mirror-range-sampling.js` in the
unit tier passed. The existing three literal mirror fixtures and their expected
pixels were preserved exactly; their earlier published-control failures were
not rerun. No source or test edits were made beyond temporarily isolating the
already-authored sampler-free draft for the build/test.

FULL ran with Node 24.18.1, NODE_OPTIONS unset, the physical build lock and
heavy-runtime lease, from 03:54:48Z to 03:55:15Z. It exited 0 with no tracked
leak. The retained 2,954,775-byte module SHA-256 is
`4b427347a8684a2fd44d202d389565e0eb6d6156dab668bfe8fca0cfc86170d6`.
Its source fragment SHA-256 is
`50473f2acc74434ee173c923ab39d51aca6c5b664d9f652e5160bb6eae56564e`.
Foreign shared-tree WIP remained present and was not adopted or published.

The first focused scope started at 03:55:15.920Z. Its log reports:

- 1,632 regular cases across 8/16/24/32bpp; no reflection, horizontal,
  vertical and combined reflection; created and caller-owned surfaces;
  stretching, clipping, key ranges and self-aliasing.
- 864 distinct-surface alias cases covering offsets in both directions,
  equal/unequal pitches, a shared base with unequal pitches and byte-misaligned
  offsets. The immutable oracle checks the entire backing allocation.
- 13,254 public COM calls, with the fixture's ABI, guard, input immutability
  and cleanup assertions completing for this production phase.

These are completed production-phase results, not a successful exit of the
whole test. At **03:55:27.033Z**, the supervisor sampled **5,998,739,456 free
bytes**, sent SIGTERM and closed the scope at 03:55:27.068Z with `leaked:false`.
No assertion failure was reported. Disk-growth causality is unproved. The
allocation-overlay compilation/runtime completion is unknown; no failed-
allocation or disarmed-overlay positive matrix result was emitted.

The other eleven focused jobs were never started: the three literal mirror
checks, source-key ranges, keyed overlap, created-surface keys, rectangle
boundaries, inherited range-copy sampling, system-memory tail/compat checks,
and BltFast overlap. There was no retry, admission polling, floor/budget change
or manual disk recovery after this resource stop.

## Remaining implementation/acceptance boundary

The non-shipping compiler overlay replaces the actual snapshot allocator call,
can return NULL or delegate to the production allocator, and requires one
complete-source allocation request, unchanged bytes/inputs on failure, and a
successful independent pixel oracle on the same calls with the fault disarmed.
All 864 failure cases and 864 positive controls remain unproved here.

The draft's HRESULT choices are local emulator behavior: malformed/missing
DDBLTFX uses `0x80070057`, unsupported effects use `0x80004001`, and a refused
snapshot allocation uses `0x8007000e`. The last path must finish before pixel
writes. This assignment did not measure Windows HRESULT priorities,
allocation-failure behavior or sampling equivalence, and infers none from Wine.

Review also leaves a specific follow-up: BltFast passes zero effects to the
scalar helper, but its routing condition currently selects that helper only
for extended keys. Distinct-base/unequal-pitch aliases without extended keys
still use its older paths. Their correctness was not demonstrated by this
assignment; resolve that coverage/implementation gap in a fresh authorized
completion attempt. No runtime verdict is inferred from inspection alone.

## Exact restoration and recovery

Initial HEAD was `6c170ed8f28761f7993e33fdb45992f5ab07c722`.
`mirror-alias.patch` recovers the tested sampler-free draft from that HEAD.
`combined-before.patch` recovers the exact shared source with the unaccepted
scalar sampler restored; its SHA-256 is
`928de04a7ea8b885c025f76bd4d6959fd9b0fb60b210d1b99b6eea58d6b9a0e7`.
Both patches were applied in memory and verified. `new-test-before.patch`
recovers the unchanged fixture, SHA-256
`f1832421af6c10dec54c9aa7934975ba187fbd7a3b98f5a34d6173881443ef41`.
The inherited `test/test-directdraw-range-copy-sampling.js` remains exactly
`74ef8c9087c977aabcd981f48767fbea5e44023c7968c2672bb8d7b39b1431e0`.
The predecessor run retains `before-inherited-sampler.patch` for independent
recovery of the original sampler.

All sixteen foreign tracked diffs and the combined source diff were verified
byte-identical to entry. Held work was preserved. No stash, reset, worktree,
foreign adoption or sampler optimization acceptance was used. Source and the
new fixture remain recoverable uncommitted WIP. Runtime/build joins, process
absence, lease checks and owned temporary cleanup are recorded in the run.
ROOT's guardian is untouched. Box ID/state/expiry/stop receipt are all null.
No gameplay, CPU gain or performance claim is made. `result.json` is written
last after findings publication and cleanup verification.
