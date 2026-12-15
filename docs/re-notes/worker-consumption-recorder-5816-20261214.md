# Per-isolate consumption recorder (5816, 2026-12-14)

5804 stopped before any original launch: its exit-only `wx` consumption file
used the OS PID, shared by Node Workers and their parent. The negative Worker
claimed that file first; parent exit encountered `EEXIST`. Its separate Git
view also used a PID-only overwriting output. 5804 is closed and unchanged;
5764 remains UNKNOWN. This change qualifies an authored Node startup gate,
not an original game, PE, browser, or Windows behavior.

`tools/worker-consumption-recorder.cjs` is an explicit caller API:

```js
const {createScope, reserveRecorder} = require('../../tools/worker-consumption-recorder.cjs');
// Existing canonical directory; main thread creates exactly once. Pass the
// returned token explicitly to Workers (for example via environment data).
const processToken = createScope({directory, scope: 'fresh-authored-scope'});
const recorder = reserveRecorder({directory, scope: 'fresh-authored-scope', processToken});
// Only after reservation succeeds may the caller begin the recorded work.
recorder.record({path: sourcePath, bytes: sourceBytes.length, sha256: digest, role: 'source'});
recorder.finish(0, 'consumption-complete');
```

The immutable scope descriptor binds a random process token to the actual
Linux process PID/start and explicit scope. Each isolate reserves an exclusive
claim and ledger using that identity, actual `worker_threads.threadId`, and a
UUID incarnation retained across helper loads in that isolate. A later
process, reused PID, mismatched scope/token, or duplicate same-isolate claim
cannot claim old evidence. Files are never deleted or recovered. Reservation
failure preserves earlier bytes/inodes, including partial reservations.

The recorder accepts at most 4096 bounded path/hash/byte-count/role rows. It
rejects arbitrary graphs and duplicate role/path rows. `fail(error)` preserves
the first bounded failure; later validation failures cannot replace it.
`finish` writes and syncs once through the reserved descriptor, then closes
and makes the ledger read-only. This is an ownership convention with hash
verification, not protection against a malicious filesystem owner. Missing,
partial or modified ledgers do not qualify. The helper installs no global
filesystem, loader, Worker or exit interception. Linux `/proc` is required.

Forced `Worker.terminate()` does **not** run the Worker's process exit hook.
The caller therefore finalizes service-isolate *loading consumption* after
the canonical service module finishes loading, before termination. Its
terminal phase is `consumption-complete`, code 0; this does not assert Worker
exit 0. The independent observer records the three service Worker exits as
1 and their terminate joins. Negative Workers finalize on exit 1 and retain
the original missing/length-mismatch error. The parent finalizes after all
five exits/joins and checks all six ledger hashes before returning exit 0.
Callers recording later loads must choose their own later explicit finalize
boundary; this fixture's loading boundary is not a general runtime recorder.

`node test/test-worker-consumption-recorder-5816.cjs` authors a fresh fixture
without reading retained evidence. Its exact stack is the canonical 5784
startup observer, pinned `executed-pins.cjs`, checked shared-inventory
`git-view.cjs`, and maintained CLI Worker observer. Git bytes come from the
recorded local HEAD; foreign physical WIP is excluded from that service view.
All preload hashes remain checked. The ordinary service has one authority
and two clients; both missing inherited inventory and truncated inventory
reject before entry. One parent Git batch and zero Worker Git batches are
required. All actual exits and terminate joins, source pins, separate ledger
inodes, and independent ledger/claim hashes are verified before parent exit,
then checked again by the outer caller after actual process wait/both EOF.

The same fixture also runs an isolated authored copy of the old exit-only
PID recorder, proving a negative Worker owns the common path before parent
`EEXIST`. A separate exact one-hunk reversion of the maintained recorder's
filename identity to PID-only reproduces actual Worker `EEXIST` against the
parent's reservation. The synchronous desktop constructor then reports
`ETIMEDOUT`; the actual Worker cause is retained in the observer trace. No
timeout is raised and no canonical preload is removed. Additional controls
reject wrong scopes, duplicate identities, stale process tokens and actual
different-process identities, modified ledgers and missing terminals. Original
claim/ledger bytes and inodes and the FIRST failure are checked.

Evidence: `scratch/runs/worker-consumption-recorder-20261214T5816/`.
`authored-v4/test-summary.json` is the final authored gate and controls.
Earlier authored failures are retained: v1 asserted the synchronous failure's
stderr contained the later Worker cause instead of checking its trace; v2
exposed empty ledgers from forced termination; v3 established the explicit
loading-finalization boundary, followed by v4's source-pin and lifecycle
controls. These are separate fresh authored scopes, with finite native
supervision, actual process waits and both stream EOFs. No closed 5804 script
or ledger was edited or rerun. No original runtime, emulator slot, remote
box, deployment, agent, or subworker was used. CI, performance, normal game
acceptance and Windows parity are unverified.

Focused checks cover shared-inventory startup, owned-command output
collisions/late failure/join, gzip integrity, native-supervise
reservation/base/custody/lifetime/sender/disk and checked PE caller policies.
The required Node 24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
and publication outcome are recorded separately in this run's final result.
