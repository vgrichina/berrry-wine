# Snapshot session cardinality preflight — 2026-12-03

One emulator snapshot compatibility fix for finding 4 and the session-preflight
gap in [the container review](snapshot-container-size-bounds-code-review-20261203.md).
Evidence: `scratch/runs/20261203-snapshot-session-cardinality-preflight-fix/`.
Only `lib/snapshot/session.js`, the maintained authored test
`test/test-snapshot-session-preflight.cjs`, three required transient entries in
`tools/snapshot-coverage.json`, and this note change.

## Demonstrated failure and boundary

Before implementation, `reproduce.cjs` saved a tiny authored session with one
mutable Wasm global, one Memory and one host part, then wrote four hash-valid
containers. Duplicate META (conflicting batches 7/99) selected batch 7; duplicate
HOST was accepted. Missing DIGS threw an undefined-data dereference **after**
`beforeMemory`, memory/global restoration and host restoration. Missing HOST
threw after `beforeMemory` and memory/global restoration. The selected memory
byte/global/host values were 91/23/37. Fixtures are approximately 5 KB each.
`before-reproduction.json` records those actual observations, not just source
inspection. After the fix all four refuse with no callbacks and all three
values still zero (`after-reproduction.json`). No game code executes.
The reproduction's second invocation rewrote its fixture paths; retained WASNAP
bytes are the after-run inputs, with a fresh informational META.savedAt. The
before log and source recipe remain, but separate byte copies of the before-run
containers were not retained. The maintained test has no wall-time assertions.

The actual session saver, registry and process-tree callers determine the
required identities; the historical design sketch is not a new wire schema:

| Actual saved chunk | Session preflight |
| --- | --- |
| META, MEMM, GLOB, DIGS | Exactly one of each tag, regardless of chunk ID |
| HOST / registered part ID | Unique ID, exactly the current registered part set; decode and version-check every part before restore |
| DIGS contents | Every registered part has a saved digest entry |
| WRKR / String(descriptor.slot) | Unique numeric positive safe-integer descriptor slots; one matching chunk per descriptor, no unmatched or duplicate chunk IDs |
| TREE / descriptor.tag | Unique descriptor tags; one matching child snapshot per descriptor, no unmatched or duplicate chunk IDs |
| TFIL / descriptor.tag | Optional per child; no unmatched or duplicate chunk IDs |

The Worker backend writes numeric slots and adopts chunks using numeric IDs.
The check rejects aliases such as `01`, instead of accidentally adopting the
same numeric slot through different strings. A `META.workers` local send table
with an empty `workers` array remains valid. Tree file chunks remain optional:
pipe children do not carry private boot files. VFS children in the positive
control carry an actual `encodeFiles` payload.

All these checks run before `beforeMemory`, `snapshotCreate`, memory/global
writes, `snapshotAdopt`, registry restore, and tree restore. Parsed host parts
and DIGS are reused; the complete original chunk list still reaches tree
restoration. Unknown session tags refuse explicitly instead of being silently
discarded. The generic format reader is unchanged: DATA-only containers and
duplicate generic DATA identities still return all chunks, without requiring
session chunks. No new container version, codec, application-size limit or
host-part schema is introduced. Registry's separate lower-level API is unchanged.

## Maintained controls and validation

`node --test test/test-snapshot-session-preflight.cjs` uses production saving
for the minimal session, authored Worker/tree descriptors and payloads, real
Memory/Global objects, fake Worker backend methods, and the real tree restore
with a fake respawn callback. It starts no real Worker or child process. The
31 refusal subcases check the error, zero callback events, unchanged whole
memory, mutable global and host objects, and unchanged `loadedMeta()`.
Other cases cover a valid minimal restore, Workers/tree and optional files,
local sends without Workers, the `restoreAtStart` entry point (refusal followed
by successful load on the same target), generic DATA versus unknown session
tags, and cooperative instances created by `beforeMemory`.

Before implementation, 33 of the 37 subcases failed (the parent test also
fails). After implementation all 37 pass (38 TAP tests including the parent).
The focused checks also pass:

- `node test/test-snapshot-format.js`: existing 616 WEND framing cases,
  41 HOST framing controls, 24 declared-output-length checks, raw/portable
  codec 2 round trips and consumed-input rejection.
- `node test/test-snapshot-codec.js`: codec and registry controls.
- `node --test test/test-snapshot-control-config.cjs`: both controls pass,
  including legacy control fingerprints and restoration on a new transport.

Native zstd is unavailable on Node v20.20.2 here. Native codec execution is
**SKIPPED**, not PASS; the existing unavailable-codec refusal is tested.
Full ordinary locked build and publication status are recorded in the run's
final `result.json` (written only after those operations finish).
The first ordinary build failed at callback-census because the concurrent
`guest-thread-host.js:host-file` producer changed. Its owner added the required
anchored lifetime review; this task preserved the first failure log and queued
a fresh ordinary build after the owner's reported census pass. No foreign
producer or census files were edited here.
Concurrent builds then exposed the required snapshot-coverage entries for this
task's call-local `knownTags`, `byId` and `ids` lookup collections. The queued
second own build was cancelled before it ran (exit 143); the collections were
classified `transient` under the normal source lease. No saved state or
unclassified-holder ratchet changes. The coverage check passes (571 holders,
334 unclassified), and all 37 maintained subcases pass again (`test-final.log`).
The final exact `flock /tmp/wine-build.lock bash tools/build.sh` passes (exit 0,
`build.log`). Its wall-budget warning is informational; the CPU/resource gate
passes. No performance number or improvement is claimed.

## Limits and recovery

This is structural session preflight, not arbitrary JSON/content validation
or atomic rollback. Failures inside restore callbacks, malformed memory/global
payload contents, nested child boot/restoration, missing runtime backends or
unavailable external resources can still occur later. Normal boot baseline
capture remains initialization for restore over boot. Embedded child snapshots
are checked at their own session boundaries; the parent does not recursively
qualify a whole tree before touching its own state.

The positive controls do not qualify any original game, browser, real Worker
or full process-tree restore. No game/browser/capsule restore, replay, timing,
historical module, download, box/key, deployment or worker launch was performed.
H3 remains the next gameplay priority; the missing stdole32 request is not retried.
Box ID/state/expiry/create/delete/stop receipt are all null.

Recovery uses the recorded input Git commits, relevant binary diff, this task's
explicit four-path commit and retained patch, plus the small authored fixtures
and reproduction script. Evidence contains logs and selected unique authored
inputs, not source-tree snapshots. The task keeps evidence below 15 MB, free
disk above 6 GB, preserves foreign shared WIP, and releases its files/processes
after publication and evidence sealing.
