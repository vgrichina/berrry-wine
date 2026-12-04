# Heroes III host committed-return admission prerequisite

This is emulator compatibility engineering for original Heroes III. Guest
addresses and records describe only the emulated game. The
[Worker readout](heroes3-worker-return-readout-20261204.md) and
[primitive contract](heroes3-committed-return-events-20261204.md) remain unchanged.
The canonical game note is [heroes3-demo.md](heroes3-demo.md); its foreign WIP
was read only. No original-game, browser, emulator or WASM execution occurred.

## Result: retain the prerequisite

No public committed-return wrapper was added. A safe scheduler-owned admission
cannot be implemented narrowly in `lib/guest-thread-host.js` with `host.js`
read only. In particular, `_pending.size === 0` is an observation of transport
state, not ownership of the next scheduler continuation.

The actual admission mechanisms are:

- `WineAssembly._scheduleStep` in `host.js` retains MAIN continuations through
  `_d3dimPublicationArmBoundary`. The existing publication preparation methods
  install this hold, wait for a completed host step, then release the original
  continuation with its delay after validating its owner. This is a
  publication-specific internal seam, not a generic diagnostic lease that
  `GuestThreadHost` can acquire or validate.
- `ThreadManager.holdWriterObservationBoundary()` holds free-run thread
  redispatch. It does not hold MAIN or establish that a host step has finished.
- `GuestThreadHost.attachWriterObservationAtBoundary()` explicitly requires
  its caller to hold MAIN and free-run continuations already. It polls for
  outstanding work and installs a render writer epoch; it does not acquire
  MAIN admission. Reusing it for this command would require both the missing
  outer hold and unrelated writer observation/polling behavior.
- `WorkerLink._ask()` posts while other requests are pending. Its serialized
  Worker queue does not provide pre-post busy refusal. The Worker command's
  root-send, nested-frame, reservation, endpoint and retirement fences remain
  necessary, but are checked after posting.
- The existing `observeHeroes3Walk` and `armQuake2Writer` methods capture and
  validate identities but do not acquire a MAIN scheduler hold. Their earlier
  observation contracts were preserved.

The finite test demonstrates the difference using the actual `WineAssembly`,
`ThreadManager`, `GuestThreadHost` and `WorkerLink` classes: while the free-run
hold is live, an ordinary queued MAIN continuation starts a slice despite the
link initially having zero pending commands. The production MAIN publication
hold retains that continuation instead. No parallel idle boolean, caller
assertion or guessed timing can substitute for this ownership.

## Exact prerequisite for a later implementation

Authorize a narrowly scoped change to the actual MAIN scheduler owner in
`host.js`, currently foreign WIP and explicitly read only for this task, to
make an existing completed-step continuation hold usable by this diagnostic.
The scheduler must own acquisition and release through the command reply,
including owner replacement and errors. A queued or in-progress host step is
not admitted merely because its link currently has no outstanding request.
Do not borrow a live publication observation's hold or install a second idle
flag. This prerequisite does not authorize an implementation or game route.

Only after that seam exists, add public `WorkerLink`/`GuestThreadHost`
arm/status/stop delegation for `heroes3CommittedReturns`. Before posting, refuse
missing/non-main/cooperative owners, in-flight work, pending sends/reservations
and retired or replaced endpoints. Capture the host link, Worker and endpoint
before awaiting and validate them and the reply observation's endpoint/slot
afterward. Stop must address only that admitted owner, never a successor.
Preserve the consumer's raw bounded snapshot, default-off behavior and
whole-epoch revocation; no polling/draining, rearm, logging, tier, budget or
timing changes. Add the requested public-wrapper success/refusal/race/error
matrix at that time. Those future-wrapper checks remain **UNTESTED** here.

## Finite validation and limits

`node test/test-heroes3-host-idle-prerequisite.cjs` runs ten groups using inert
Worker transport and JS export mocks. It evaluates the full production Worker
command queue and production host classes without spawning Workers. It covers
ordinary default-off slices, low-level arm/status/stop, raw twenty-word records,
retained-read replacement, overflow revocation, foreign stop ownership,
in-flight posting, Worker send/retirement refusal after posting, the two real
scheduler mechanisms, and unchanged earlier API-observer missing-owner,
replacement, foreign-reply, retirement and error fences. Its private transport
helper is test-only evidence of the prerequisite, not a new integration API.

All ten groups passed, as did the related browser observer opt-in (seven
groups), independent Worker lifecycle and GPS owner diagnostic Node suites.
The full `flock /tmp/wine-build.lock bash tools/build.sh` passed. No primitive
or Worker/WASM execution suite was run because this task forbids WASM execution.

Evidence: `scratch/runs/20261204-h3-host-committed-return-command/`.
Original execution, pacing, target-executed and full gameplay coverage remain
**UNKNOWN**. No box was created; box ID, state, expiry and stop receipt are null.
