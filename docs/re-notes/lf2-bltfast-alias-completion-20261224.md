# LF2 BltFast alias repair: FULL passed, focused matrix disk-stopped

The BltFast distinct-base/unequal-pitch alias gap is repaired in recoverable,
uncommitted WIP. The normal physical locked FULL build passed. The first
focused public-COM test was terminated by the unchanged 6,000,000,000-byte
disk guard before emitting any completed matrix verdict. **Acceptance remains
incomplete; no source or test repair is published by this findings commit.**

Evidence: `scratch/runs/P0-P2-lf2-bltfast-alias-completion-20261224/`.
Fresh ROOT ACTIVE registration identified worker 1347823/start191094937 and
launcher 1347813/start191094927 at 04:01:50Z. The assignment deadline was
05:01:50.453Z. ROOT guardian 1336118/start191031876, ROOTTTY21963, expires
06:51:19.661Z; its identity and deadline coverage were verified and it was
left untouched. Authored x86 public COM calls implement the Windows 98 guest
graphics API for emulator compatibility; they never capture real-user input.
No workers, original games, capture/replay, benchmarks, Windows reference
runs, Wine runs, deployments or external boxes were started.

## Implementation and independent coverage added

BltFast now selects the existing immutable-source scalar helper when backing
extents intersect and the backing bases or pitches differ, including transfers
without keys and transfers with a single source key. The overlap calculation
uses the existing i64 extent comparison. Equal-base/equal-pitch translations
retain the existing ordered paths. The helper receives BltFast's already-bounded
source/destination dimensions, zero effects and no clipper; existing flag,
wait, origin/bounds, compressed-source and attached-clipper handling precedes
the new routing condition. The helper's existing allocation failure returns
before pixel writes. This is inspection plus a successful build, not a passed
runtime correctness claim.

`test/test-directdraw-mirror-range-sampling.js` now also contains an independent
BltFast oracle that constructs every expected byte from an immutable copy of
the complete caller-owned backing allocation. Its intended production matrix
contains 2,112 cases: four pixel widths (8/16/24/32bpp), eight layouts, six key
modes and eleven requests. Layouts cover offsets in both directions, equal
and unequal pitches, shared bases with unequal pitches, byte-misaligned
offsets, an ordered same-view control and a disjoint control. Key modes cover
none, simple/range source, simple/range destination and both keys. Requests
cover full and translated copies, source/destination tails, empty/outside/
negative origins, attached clipper refusal and invalid flags; WAIT and
DONOTWAIT bits alternate.

The existing allocator overlay is extended to the same BltFast calls. Its
intended 720 BltFast failure cases require one complete-source allocation
request, local E_OUTOFMEMORY, unchanged whole backing and immutable input,
followed by the same successful call with the fault disarmed. Ordered and
disjoint controls must succeed while the allocator is armed without reaching
the snapshot site. These counts describe authored coverage, **not completed
results**. Existing Blt coverage and all three literal mirror fixtures and
their expectations remain unchanged.

HRESULT choices and permissive tail/origin behavior are local emulator
contracts. No measured Windows parity, HRESULT priority or allocation-failure
equivalence is claimed.

## Actual checks and stop

Syntax and discovery in the normal unit tier passed. FULL ran with Node
24.18.1, NODE_OPTIONS unset, the physical build lock and heavy-runtime lease,
04:04:47.576Z–04:05:16.014Z, exiting 0 with `leaked:false`. The retained module
is 2,954,799 bytes, SHA-256
`3a913373f9532b954a1d8c1a8eeaf14f20f0417095a5a29c077f030111ce6177`.
The isolated source fragment SHA-256 is
`6a269db56b8aa243c6969ac65f8cac4c3aac0c6de8c4f89ce14fc77286549e0a`.
Foreign shared-tree WIP remained present and was not adopted.

The first focused matrix started 04:05:16.025Z. At **04:05:25.260Z**, the
supervisor sampled **5,987,684,352 free bytes** and sent SIGTERM. The scope
closed at 04:05:25.277Z with `leaked:false`; the outer attempt joined with
exit 1. Its matrix log contains no completed verdict or assertion failure.
Production Blt/BltFast completion and allocation-overlay completion are all
UNKNOWN in this attempt. Earlier production results belong to the separate
[prior attempt](lf2-mirror-completion-resumed-20261224.md).

The remaining eleven focused jobs were not started: literal horizontal,
vertical and keyed mirror fixtures; source-key range, keyed overlap,
created-surface keys, rectangle bounds, excluded range-copy sampling,
system-memory tail/compat and the existing extracted BltFast overlap check.
There was no retry, resource polling for readmission, floor/budget change or
manual disk recovery. Disk-growth causality is unproved. No source commit is
permitted until all required checks pass in a fresh authorized attempt.

## Exact preservation and recovery

Entry HEAD: `4b559907957b3ddef7ac420178accde6b823c219`.
Entry combined source SHA-256:
`928de04a7ea8b885c025f76bd4d6959fd9b0fb60b210d1b99b6eea58d6b9a0e7`.
Entry mirror test SHA-256:
`f1832421af6c10dec54c9aa7934975ba187fbd7a3b98f5a34d6173881443ef41`.
Excluded range-copy test remains exactly
`74ef8c9087c977aabcd981f48767fbea5e44023c7968c2672bb8d7b39b1431e0`.

From that HEAD, `candidate.patch` recovers the tested sampler-free source.
`sampler-excluded.patch` reapplies the exact excluded scalar WIP to that
candidate; the resulting shared source is
`a2d675acf7b8bd5cfdabd32f0a5fab59e5405c8a9e53a23fa730d979c3aead37`.
`combined-after.patch` independently recovers that combined shared source
directly from entry HEAD. `new-test-candidate.patch` recovers the new fixture
from an empty file, SHA-256
`823b8c90cabd34841b843ab5e7814db8b7b429604d6130fc5fab7eb813c51e3e`.
The run's `patch-text.cjs` applies these textual patch hunks in memory; each
recovery was compared byte-for-byte before closeout. Entry patches also remain
available. Temporary source files used to derive the scalar delta were removed;
no source-tree snapshot is retained.

The exact excluded scalar delta and all sixteen foreign tracked hashes and
their complete binary diff were verified unchanged. Held work was preserved.
No stash, reset, adoption or source commit was used. The shared source retains
the new alias repair plus the exact excluded sampler, and the expanded fixture
remains uncommitted. Runtime cleanup verified 59 recorded PIDs absent, two
process groups empty and all five physical leases free. The empty owned
disk-backed TMP directory was removed. Publication and watcher joins, final
preservation checks and the evidence manifest are recorded in the run;
`result.json` is written last. Box ID/state/expiry/stop receipt are all null.
