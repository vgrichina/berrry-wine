# Heroes III MIDI host-service timing markers, 2026-12-03

The existing opt-in `GuestRpc` timing ring now records `service-enter`,
`service-return` and `service-error` around the actual synchronous
`midi_stream_service` function invocation. `WorkerLink` supplies its host ring
through the production `serveRpc` caller. This is emulator compatibility and
performance diagnostics; no game, browser, emulator, capsule or replay ran.
No FPS, guest progress, MIDI audibility or performance claim follows from the
authored controls. Evidence is in
`scratch/runs/20261203-heroes3-midi-host-service-timing-markers/`.

The [walk clock diagnosis](heroes3-walk-clock-dependency-diagnosis-20261203.md)
identifies host service versus Worker waiting as separate missing boundaries.
This change supplies the synchronous host-service boundary. It retains the
[published lifecycle correction](heroes3-midi-rpc-dedupe-lifecycle-review-20261203.md)
without changing MIDI scheduling, timestamp handling, rectangle caching,
callbacks, service budget or RPC result/error behavior. `test/run.js` is untouched.

## Record contract

Enable timing before constructing links with
`GuestRpc.configureTiming({enabled:true,capacity:256})`, or use the existing
`WorkerLink` `typedTiming:{capacity:256}` option. `typedTiming:false` overrides
global configuration. `link.timingSnapshot()` returns the existing host and
Worker rings, function names, endpoint identity and link slot.

| Field | Meaning for service records |
| --- | --- |
| `kind` | Actual function entry, synchronous return, or synchronous throw. A return does not prove a guest callback ran. |
| `id` | Host ring entry sequence, generated locally; terminal records copy it. Pair within that same host ring/endpoint. Zero on a terminal record means its entry could not be recorded. |
| `detail` | Function ID in the snapshot's `names` table. |
| `slot` / `a` | Actual RPC control-block slot accepted by `serveRpc`, including a slot explicitly supplied in the incoming message. This does not certify ownership of that supplied slot. |
| `endpointIdentity` | Actual receiving WorkerLink identity, supplied by its caller rather than copied from `msg.timingEndpoint`. Stored as f64 to preserve safe integers. |
| `reportedWaitId` / `b` | Incoming production `timingId`, retained only if a positive signed-ring-range integer; otherwise null/zero. This is reported metadata. |
| `waitCorrelation` | Always `uncorrelated`. Matching reported IDs do not authenticate a Worker wait join. |
| `atMs` | Existing `performance.timeOrigin+performance.now` timestamp. Entry-to-terminal elapsed time brackets the synchronous function, including diagnostic overhead; it is not CPU time. |

The marker is inside the broker's invocation path after resolving an actual
function. Missing functions, refused/already-completed RPCs and other imports
do not manufacture service markers. Host entry/terminal records nest correctly
because each invocation captures its own entry sequence, slot, endpoint and
reported ID in local variables. There is no mutable current-service token.
`service-error` precedes the existing response/error observer handling, and
the original exception is rethrown to that handling. A hypothetical Promise
return would mark synchronous JS return, not settlement; production MIDI service
is synchronous. No Promise wrapping or additional messages are introduced.

## Remaining correlation seam

The current Worker generates `timingId` in `waitForResponse`, records
`wait-enter`/`wait-post`, then posts it. WorkerLink receives that message from
its physical transport and supplies its own endpoint identity. However,
`serveRpc` admits the request using the slot's `STATUS_REQ`, function and args;
it has no immutable active-request sequence bound to that control-block
publication. The echoed `timingEndpoint` and message ID cannot establish that
the slot request belongs to that particular wait. Distinct endpoints can also
reuse the same wait ID. This implementation deliberately makes no authenticated
wait/service join from those fields. It does not upgrade the existing generic
`message-receive` records' metadata into a verified join.

The narrow missing seam is an active request token bound to the owning
endpoint/slot and shared request publication, checked at broker admission.
That transport change is outside this diagnostic. Until then, host service
intervals can be inspected independently, but subtracting them from a claimed
matched Worker wait as an authenticated queue-delay decomposition is unsupported.

## Bounds, disabled behavior and validation

The recorder stays single-writer, with the existing capacity of 1..4096,
overwritten count, recording error count, unavailable slots and sequence
exhaustion behavior. The spare words of each existing 64-byte record hold the
endpoint; the buffer layout/size and older kind indices remain compatible.
`record` now returns its successfully published sequence or zero. Service entry
uses that sequence as its invocation ID. Overwritten/missing/zero-ID pairs are
incomplete; their absence never proves no service. Consumers must inspect loss
counters and require both boundaries in the same ring before using an interval.

Disabled links allocate no timing ring or per-request timing context, read no
timing clocks and add no transport messages or metadata. Direct broker callers
that supply no timing context keep their previous behavior. The diagnostic
does not enable itself for other callers.

`node test/test-midi-host-service-timing.cjs` exercises the production Worker
import factory, actual WorkerLink message handler and actual broker using
authored scalar services and shared register storage. It covers success and
void/result preservation, throws and original error identity, disabled clock
and allocation traps, distinct requests/endpoints/slots, forged/missing/repeated
metadata remaining uncorrelated, nested/reentrant services, ring overflow,
lost entry, recording failure and sequence exhaustion. It reads no run artifacts.
The existing maintained MIDI lifecycle and error-observer tests, import-throw
test, and the isolated `ringTests` export of the maintained typed-timing test
provide focused regression coverage. The browser portion is not invoked.

Exact check commands, ordinary build outcome, source identities, Git patches
and publication receipts are retained in the evidence directory. The first
ordinary build stopped at the callback-ownership hash gate for the changed
WorkerLink file. A feature-owned, hash-anchored lifetime review records that
the new synchronous timing context adds no callback or continuation authority;
the shared census is unchanged. The failed build log is retained, and the full
ordinary build is rerun after this required review. The missing
snapshot local-holder classifications then stopped the second build; that
source owner supplied the transient classifications before the final ordinary
build. Both failure logs are retained. The missing
`stdole32.tlb` and existing laptop request are unchanged; there was no fixture
recovery or prelaunch retry. No box was created: box ID/state/expiry/create/
delete/stop receipt are all null.
