# LF2 DirectDraw mirror contract: build admission blocked

The mirror repair and new test are **untested, uncommitted WIP**. Two normal
FULL-build admissions were refused before a child started: free disk was
5,980,971,008 bytes at 02:35:33Z and 5,927,239,680 bytes at 02:36:30Z,
below the unchanged 6,000,000,000-byte floor. No build, fixed-module pixel
result, successful repair or performance improvement is claimed. No manual
recovery, original game, capture/replay, benchmark box or worker was started.

Evidence: `scratch/runs/P2-lf2-directdraw-mirror-contract-20261224/`.
ROOT dispatched this task at 02:29:39Z after the predecessor released;
the deadline was 03:59:39Z. Guardian 1233915's actual start token and
expiry covering the whole assignment were verified. This is Windows 98
emulator compatibility work through authored x86 COM calls, with no
real-user input capture or Wine reference run.

## Published-source control

At task HEAD `b4070e6b02d030cb371c1be9a8d1706176d00276`, all **165**
published WAT input Git identities match the authenticated canonical module
SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Its bytes were hashed again. Three fresh, sequential, leased and supervised
fixtures used that exact module and tracked JS/JSON imports loaded from the
pinned Git revision. Horizontal, vertical and keyed-mirror/clip tests each
returned exit 1, reproducing the current published failures. These expected
control failures are not successful fixed-module tests.

Read-only source inspection confirms no published mirror branch in `Blt`.
The preceding retained keyed/clip test's complete 20-pixel actual array was
independently compared against a literal unmirrored result and matches it.
The December 4 passing module was shared foreign WIP, with no authenticated
published predecessor. These facts establish neither a historical regression
nor that LF2 itself has called either mirror flag.

## Contract and authored WIP

Microsoft's [Blt](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-blt)
contract selects `dwDDFX` through `DDBLT_DDFX`, allows stretching and uses
exclusive rectangle endpoints. [DDBLTFX](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddbltfx)
defines reflection across the source's horizontal and vertical axes.
[SetClipList](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawclipper-setcliplist)
applies the attached clip list to Blt destinations. No native Windows
rounding or failure-path reference result was obtained.

The authored source changes admit the two mirror bits, read the sixth
stdcall argument only with DDBLT_DDFX, and reject missing/incorrect-size
DDBLTFX or unsupported effect bits before writes/fences. Mirrored copies
use the existing scalar range-key sampler. They reflect sampled source
offsets within the original rectangle after nearest-neighbor scaling,
before source bounds and source-key tests; the destination range predicate
continues to test the destination's pre-write pixel. Destination clipping
and clip holes preserve the original anchor. Mirrored overlapping backing
ranges take an immutable source snapshot, including distinct caller-backed
views. BltFast passes zero effects. Ordinary unmirrored selection is retained.
These are implementation intentions requiring compilation and execution.

New `test/test-directdraw-mirror-range-sampling.js` is independent of the
predecessor's unaccepted test. It builds an immutable reflected source grid,
then samples it with direct BigInt ratios. Its authored matrix has 51 vectors
across four axis combinations, four formats and caller-backed/created
surfaces: 1,632 planned pixel cases, plus validation cases. It includes
range keys, clip holes, enlargement/reduction, clipped/invalid source cells,
single pixels and self aliases, with complete destination/padding checks,
source immutability, allocation guards, input ownership, thunk identity,
stdcall and nonvolatile-register checks and cleanup. It is discovered in
**unit**, and JavaScript syntax checking passed. It has **not executed**;
distinct offset/pitch alias coverage and allocation-failure coverage remain
unproved. The existing three literal pixel tests are unchanged.

The final fragment balance check passed. An initial parenthesis error and
one introduced while expanding alias detection were caught and corrected
by that static check. No compiled-module correctness follows from it.
Pinned Node was 24.18.1 with NODE_OPTIONS unset for the control fixtures
and refused FULL admissions. The fixed focused suite and required normal
physical locked FULL were not run.

## Recovery and publication boundary

The inherited sampler source SHA-256 was
`b9052bf54e88e786af76ee468f5e1738ec35247e07359d63daa4eb1687f977d0`.
`inherited-sampler.patch` matches its predecessor's exact patch;
`inherited-test.patch` and the original untracked test's hash are retained.
The mirror transform was applied independently to published and inherited
source in memory. The physical source was temporarily isolated to mirror
changes alone for the refused build admissions, then the inherited sampler
was restored together with the mirror WIP. No stash, reset, worktree,
source-tree snapshot or foreign-file edit was used.

Recover from the recorded initial Git HEAD plus `inherited-sampler.patch`;
`patch-text.cjs` applies it in memory and verifies its original SHA-256.
`mirror-edit.cjs` adds only authored mirror edits to either source version.
`mirror.patch` is the proposed mirror-only Git diff; `combined.patch` is
the final shared-tree diff; `new-test.patch` retains the new fixture.
`restoration.json` records exact resulting hashes and verifies the inherited
untracked test and all foreign diffs are unchanged. Only this findings note
is eligible for publication; source and new test remain uncommitted.

Continue only under a fresh authorized task with resource admission: compile
and run the fixed functional matrix and adjacent key/overlap/system-memory
suite, add the missing alias/failure cases, then pass the normal physical
locked FULL before an explicit mirror-only code commit. Preserve and restore
the sampler WIP around isolated publication; do not silently include it.
All three owned control scopes completed with no leaked tracked process;
leases were released. No box was created: ID, state, expiry and stop receipt
are null. Final closure and publication are in the last-written `result.json`.
