# Page publisher integration: acceptance unmet, production unchanged

Worker `arcanum0484`, 2026-12-07. Run:
`scratch/runs/arcanum-page-publisher-writer-integration-20261207T0484/`.
This is Windows 98 emulator allocator/mapping compatibility engineering.
**No production writer integration was completed. Arcanum is not fixed.**
No original game ran; CPU/FPS are null. Production stable-view and batched
compactor admission remain disabled. Exact allocation membership, the 262144
budget, memory declarations and app memory settings are unchanged.

The maintained hx protocol from `2bd0091a9599453f0af207f20f86af898635058e`
remains unchanged. The new, intentionally failing acceptance test
`test/test-heap-page-publisher-exclusion.js` is **uncommitted WIP**, not a
passing regression or a shipped integration. The production source was not
edited. Existing foreign source/input WIP, frozen producers, LF20320 rejected
actions **and parts**, and historical failures were left untouched.

## Actual maintained publisher result

The new test compiles the full maintained source with function-only exports,
then exposes all mutable globals using the existing read-only binary export
adapter. No fixture wrapper acquires participation for a publisher. Two real
instances share one fixed 512 MiB memory; one executes on a native Node24
worker. Host imports throw if invoked. No game, CLI endpoint, serialized
query/input, PNG, snapshot, WARP, profile or performance run is involved.

The first native scope exits **1**, with five failing acceptance groups:

| Actual maintained operation | Observed while peer owns exclusion |
| --- | --- |
| `guest_page_publish_range` | Returns 1 and replaces backing; full-memory hash changes |
| `guest_page_protect_range` | Returns prior protection 4 and changes protection; full-memory hash changes |
| `guest_page_clear_range` | Returns void and removes the PTE; full-memory hash changes |
| Native peer publication during a held reader interval | Returns 1 and publishes; required refusal fails |
| Publication after caller trap and terminal poison | Returns 1 and publishes; required refusal fails |

All 4416 mutable globals in each instance remain unchanged in the five
publisher observations. That does not repair the changed shared memory.
Complete memory hashes, exact PTE observations, return values and independent
global comparisons are in `acceptance-v1/acceptance.json`. The fixture reports
failures and still normally quits and joins its peer before exiting nonzero.
This is a demonstrated missing integration, not an unexpected new production
regression: the preceding protocol explicitly had no production participants.

Four groups pass: ordinary legacy publish/protect/clear return contracts;
unaligned/wrapping/empty publish and missing-page protection preservation;
an externally established outer writer count remaining balanced around an
actual publisher; and fresh-reader refusal of replaced/removed backing.
The outer-writer check does **not** show that the publisher acquires its own
participation. The native race holds exclusivity before sending the peer
request, so its exclusion failure does not depend on which executor wins a
simultaneous initial CAS. There is no assertion of an observed load/store
instruction overlap.

## Concrete caller contract blocking a leaf-only change

`guest_page_clear_range` has a void contract. Adding a normal refusal would
silently allow its callers to continue. Adding a trap would fail the leaf
closed but strand callers' prior mutations and locks; it is not coherent
refusal propagation. The other publishers already have failure values, but
not every caller consumes them, nor calls them before its first mutation.
Specific unresolved edges are:

* `virtual_map_decommit_zero` zeroes backing before clear. A leaf refusal
  cannot undo that zeroing. The transition needs admission before backing
  mutation, checked range/record revalidation, and balanced map-lock release.
* `virtual_map_commit_locked` writes its speculative record and zeroes backing
  before publication. Its failure path does not roll those bytes back;
  hole/extension claims and the coalescing branch also precede publication.
* `virtual_map_republish_locked` drops publication results; commit returns the
  guest address after this void helper. Partial multi-page republication must
  not be reported as a successful commit.
* `virtual_map_rollback_since_locked` drops both release-one and publication
  results. Refusing release-one alone can leave its remove loop without
  progress; refusing republication can orphan pre-existing mappings.
* `virtual_map_release_locked` forgets reservations before release-one;
  release-one expects clear to complete before backing/table reuse. Clear
  refusal needs a contract spanning those changes, not merely a new drop.
* `quartz_vxd_ring_alloc/free` use clear for cleanup/release, and allocation
  can have published some aliases before a later publication fails.
* `finish_dll_unload_locked` invalidates code before clear and subsequently
  translates/zeroes image bytes and clears lifecycle records. This requires
  its own loader/lifecycle boundary; holding hx through `g2w` is not safe.
* `guest_section_commit` discards protect's result after backing commits.
  A late protection refusal must not report the section commit successful.

`virtual_map_protect` and the direct-image `VirtualProtect` branch consume
their leaf failure values, but that alone does not establish a stable whole
mapping transition. Their earlier translation, output-address and lock paths
still need review. The only direct PTE mutators in the owned
`03-registers.wat` boundary are the three named publishers; other backing,
loader initialization and lifecycle publishers remain outside this task's
completed implementation, which is empty.

These are precise unresolved callers, not evidence that broader mapping
integration is impossible or categorically unavailable for ownership. A safe
implementation needs additional narrowly owned caller hunks and tests before
any source change is committed. This task did not make those changes. In
particular, it did not wrap whole allocator/mapping functions in hx across
imports, callbacks, `g2w` slow paths, paging or waits, invent an upgrade, or
reset ownership to obtain a passing test.

Before a future integration, distinguish a never-bound legacy instance from
an explicitly bound, detached, retired or restored one. Bound contention and
poison must refuse before mutation. Detach must not accidentally enable a
legacy fallback, and snapshot/worker death must not reset shared ownership or
recycle identities. This lifecycle rule is unresolved here, not implemented
by checking only `hx_control != 0`.

## Verification, recovery and closure

The locked `flock /tmp/wine-build.lock bash tools/build.sh` passes. It verifies
the unchanged production tree; it does not turn the failing acceptance into
a passing integration. The original maintained primitive and nonfaulting
reader tests run separately, without changing their protocol or assertions.
Their individual native/outer closure receipts and exact tested modules are
retained with this run. Their passing results cannot substitute for the red
publisher acceptance.

Recovery uses Git plus `relevant-dirty-before.patch`, the final relevant diff,
the owned-new-file patch, compiler-input hashes and retained synthetic modules.
`recovery-verification.json` records exact offline recompilation, without
instantiating another emulator. Coordinate recovery in shared main; do not
overwrite foreign WIP. To author a future execution use absolute Node24,
a NEW fixture/controller directory, finite weighted admission and native
supervision. Never reconnect a closed scope.

The detached task-owned outer controller survives foreground return. It uses
a finite 900-second queue and one weighted slot for the single shared 512 MiB
memory, sequential bounded native children, independent outer supervision and
a /home free-space guard above 1.5 GB. Each peer is joined. Both output EOFs,
gzip finish/decode/fsync, native and outer termination and slot release are
recorded before finalization. No inputs are held. No worker/agent is spawned;
the native fixture worker is the required second WASM executor.

The per-app entry is
`scratch/perf-suite/arcanum_demo/page-publisher-writer-integration-20261207T0484.json`.
CPU/FPS, snapshot and box ID/state/expiry/create/delete/stop receipt are null.
No Boat box was created, no peer was cleaned up and no automatic-review
rejection was retried. `result.json` is written last. Production source remains
unchanged and the red acceptance file remains explicitly uncommitted WIP.
