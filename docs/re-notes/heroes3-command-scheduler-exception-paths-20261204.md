# H3 completed-MAIN command exception review

No concrete reachable exceptional-control-flow defect was established. Source
and tracked tests are unchanged. This reviews original-game emulator pacing
instrumentation, not real-system input collection. No WASM/emulator/browser/game,
download, box or worker was run; original execution and pacing remain UNKNOWN.

`host.js` `heroes3CommittedReturns` captures the live owner before awaiting the
ordinary `_scheduleStep` seam. That seam retains the original function and
requested delay before resolving admission. A boundary timeout leaves an already
queued step intact. A subsequent busy/foreign-hold refusal releases the captured
continuation through the ordinary scheduler, with its normal delay clamp.
`holdWriterObservationBoundary` either refuses before installation or returns an
idempotent release. Release checks each original thread/link before dispatch;
`_runWorkerThread` is async, so a slice failure rejects its promise rather than
throwing synchronously through the release loop. MAIN cleanup clears only the
identical boundary and restores work only to its captured live owner.

`GuestThreadHost` and `WorkerLink` repeat admission checks synchronously before
`_ask`; there is no intervening await allowing a browser task to replace the
owner between these guards and posting. `_ask` registers the reply/timer before
posting. Its try block includes both `worker.postMessage` and the subsequent
`RPC.bumpMail`, so “could not post” is conservative error wording, **not proof
that no post occurred**. Either exception deletes the pending request, clears
its timer, marks writer ambiguity and rejects. Outer cleanup releases its own
holds but retains the attempted arm/failed stop owner and suppresses MAIN
continuation. A late reply cannot restore it or contact a successor. This is
the intended uncertain-command behavior, including synchronous post failure.

The production Worker is a native browser/Node Worker, without a post wrapper
that runs user callbacks synchronously. The H3 payload consists of primitive
command fields and an optional shared writer-handoff descriptor. After successful
posting, `bumpMail` builds typed views over slot 0 and performs `Atomics.add`.
Production guest memory is fixed-size shared memory large enough for that block;
shared buffers cannot detach. No permitted intervening browser task, shrinking
memory, out-of-range slot or callback getter was found on this call path. An
undersized fake memory, monkey-patched mail function, synchronous reply/reentry,
or forced cancelled callback would not establish a production defect. General
allocation/engine failure is not excluded by this source review.

The existing **51-group** matrix already covers the proposed busy/conflicting
admission, ordinary continuation/delay restoration, pending-send/snapshot fences,
boundary/reply timeout, owner replacement, retirement/late reply, failed stop,
and synchronous post failure cases. It does **not** explicitly exercise native
structured cloning/mail increments or `_transportFailed` itself in each wait;
its retirement tests cover the shared cleanup core. The matrix was read, not
rerun or rewritten. Three additional run-owned finite controls reuse its actual
production-class setup: native-cloned arm/status/stop payloads increment real
mail and retain the identical continuation/19 ms delay; transport failure during
MAIN wait and reply wait clears only owned holds and never revives late work.
All three pass, with pending asks, listeners and fixture timers retired.

Evidence: `scratch/runs/20261204-h3-command-scheduler-exception-paths/` contains
the finite fixture/log, exact relevant Git/binary diff and source manifest,
recovery checks and final metadata. No code change required a build. Published
`d162075d6` remains test/dependency-note only; the four-path integration described
in [the implementation note](heroes3-main-boundary-command-implementation-20261204.md)
remains dependent shared-tree WIP, including its protected foreign host preimage.
This review neither adopts nor publishes those hunks.
