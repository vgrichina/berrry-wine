# GetVolumeInformation allocated shared outputs — 2026-12-04

Guest Windows compatibility only. Run:
`scratch/runs/20261204-refill-1025-volumeinfo-shared/`.

Equivalent search found `test-volume-native-replay.js` (direct test wrappers,
including split sparse pages), ISO mount tests and SetVolumeLabel tests, but no
public compiled-x86 query with allocated HEAP_SHARED output storage.

The new `test/test-volume-info-shared-output.js` loads the standard small PE,
resolves Kernel32 public exports, and executes real x86 CALLs. One configured
virtual CD drive Q: has label `SHARED_VOL` and serial `0x9a37c2e1`. Forty A/W
queries cross linear/shared string buffers and linear/shared DWORD cells.
Checks cover exact/larger/short/zero character capacities, full 192-byte guarded
allocations, all three scalars (serial, component length 221, flags 0x4000),
CDFS and label terminators, input preservation, serial agreement, partial-output
ordering, BOOL, LastError, complete stack guards, stdcall cleanup, nonvolatile
registers, zero span cursor/overflow, HeapFree/HeapDestroy and guest cleanup.
The W cases exercise the project's Unicode extension; they do not claim native
Win98 W support.

Baseline module SHA-256:
`d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`.
Five linear ANSI controls passed, then the first shared label output threw
`ESHAREDHEAP_LINEAR_ACCESS` in `host.fs_volume_label` through `_guestToWasm`.
The failed scope exited 1 with cleanup passing and no tracked leak.

The exact disjoint repair routes only that host writer's output bytes through
`guest_write8` when the instance is available, preserving its old bootstrap
fallback. Capacity checks, mounted identity, root parsing and WAT stay unchanged.
The pre-repair function matched committed source. With the repair, all 40
queries / 137 public calls pass against the same retained module. Existing
volume replay passes 84 cases plus split-page cases; SetVolumeLabelA passes.
ISO mount test skips on Linux because hdiutil is unavailable.

The first locked build passed. A post-edit build exposed the required host-file
callback-census hash review. An isolated anchored review records the synchronous
writer lifetime; the pre-repair entire host hash equals the preceding reviewed
hash. The final mandatory locked build passed callback census and compilation, then
failed the unrelated active silent-stub inventory gate (230 versus 229). This
failure was posted to the owner; no inventory bypass was made. The emitted
module `ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`
also passes all 40 queries. This is not a full-build acceptance claim. Evidence includes exact relevant Git diffs, the minimal production
patch, owned new-file patches, logs, module, build facts and finite supervisor
receipts. Initial launcher errors happened before any child process and are
retained separately. No game/browser route, Wine reference, workers, deployment
or Boat box was used.

`lib/host-imports.js` contains unrelated foreign edits. The repair, its isolated callback review and dependent
new test remain uncommitted WIP in the shared tree; only this independent note
is published. Recover the repair from `minimal-production.patch` and the test
from `owned-test.patch` in the run folder. No foreign changes were staged.
