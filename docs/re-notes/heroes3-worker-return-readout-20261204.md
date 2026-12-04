# Owning Worker selected committed-return readout

This follows [the primitive contract](heroes3-committed-return-events-20261204.md)
published in `69016eb27`. It is emulator compatibility engineering for original
Heroes III, not real input collection. No original-game run, browser route,
benchmark or pacing qualification was performed.

`lib/heroes3-committed-returns.js` is a bounded production JS consumer.
`lib/guest-worker.js` lazily creates it only on an explicit
`heroes3CommittedReturns` / `arm` command. Default startup and ordinary slices
neither load the consumer nor call the diagnostic exports. No budgets, tiers,
chains, yields, guest code or API logging settings change.

## Owning command path

Use the existing main `GuestThreadHost.link` (slot zero), never the page's
shadow instance or a cooperative fallback. At a scheduler-owned idle boundary,
the diagnostic controller can use its existing `WorkerLink._ask` transport:

```js
const link = guestThreadHost.link;
if (!link || link.slot !== 0 || !link.worker || link._stopping || link._stopped)
  throw Error('live main Worker required');
const endpoint = link.endpointIdentity, worker = link.worker;
const reply = await link._ask({t: 'heroes3CommittedReturns',
  endpointIdentity: endpoint, action: 'arm'}); // also 'status' or 'stop'
if (guestThreadHost.link !== link || link.worker !== worker ||
    link.endpointIdentity !== endpoint || link._stopping || link._stopped ||
    reply.observation.endpointIdentity !== endpoint)
  throw Error('observation owner replaced');
const observation = reply.observation;
```

This is a low-level diagnostic command, not a new browser switch or public
WorkerLink method. A controller must own scheduler admission while posting it;
do not post into an in-flight slice to interrupt a local wait. `_ask` assigns
the existing command sequence and the ordinary reply dispatcher resolves it.
Commands pass through `receiveMessage`'s serialized `commandQueue`,
`executeCommand`, and `handleMessage`. Endpoint equality, main slot, retirement,
nested send frames, root send and reservation fences guard the new command.
The seven status exports and at most 160 field exports run synchronously with
no await, import callback or guest execution between them.

After the existing slice execution and any detach callbacks return, immediately
before `sliceDone`, the Worker refreshes the retained snapshot synchronously.
The automatic read does not send a new event message or claim an individual
event timestamp. While active, a later `status` command checks current primitive
status again before returning its observation. Stopped/invalid reports label
their status `frozen-last-read` and read no further fields. Reports have no host timestamps; existing
`sliceDone.ms` remains a slice duration, not guest-event execution time.
`GuestRpc.SLOT.GEN` versions cached input publication, not WASM-instance or
committed-return ownership; this consumer neither uses nor changes that cache.

## Identity, bounds and invalidation

Targets are fixed at `0x474850` and `0x4748f7`. Tokens are
`endpointIdentity * 65536 + armSerial`, with endpoint and serial each bounded
to 1..65535. WorkerLink allocates unique endpoint identities within its host
lifetime. The module retains serials across consumer disposal/reinitialization;
browser lazy loading does not reload an already loaded consumer. Thus an arm
has a unique nonzero u32 token across instance replacement in this host
lifetime, including a replacement WorkerLink. Exhaustion refuses observation;
it never wraps or falls back to a reused token. Separate host lifetimes must
remain separately identified in evidence. These tokens are diagnostic identity,
not an authentication mechanism.

Arm refuses enabled epochs belonging to any consumer and verifies exports
before configuring. An explicit successful arm starts a fresh epoch. Reads
never configure or consume the primitive. `records` is the current retained
window snapshot, not an incremental event delivery list. It contains at most
eight unsigned twenty-word arrays in primitive field order, preserving raw
sequence, thread, source block, target, stack, registers and copied N/D words.
Repeated reads replace this snapshot; consumers comparing reports should use
`(endpointIdentity, incarnation, epoch, sequence)` rather than append snapshots.

Every field read is enclosed by `statusBefore` and `statusAfter`; the closing
status is attempted even when a field export throws. Counts above eight,
inconsistent sequences, changing status, mutated retained prefixes, invalid
record identities, replacement exports, disabled/mismatched epoch, any lost
records or any invalid bits invalidate the entire window and clear all retained
records. That includes uop bit 1, code16 bit 32, stack, reset and exhaustion
invalidations; zero loss alone never establishes coverage. Previously copied
reports must be treated as revoked when a later report invalidates that epoch.
No automatic drain/reconfiguration conceals loss. `validity: valid` describes
only this selected supported-transfer window, not complete game coverage.

Stop first reads the active epoch, then disables only if the current exports
object, epoch, token and enabled flag still identify its own configuration.
Dispose follows the same rule and refuses later arm. A foreign configuration
or replacement instance is never disabled. The report retains the final
pre-disable status and is a frozen stopped observation, not current live
primitive status. Intervening commands conservatively invalidate before they
can execute arbitrary exports, load a PE, reinitialize a thread or adopt a
snapshot. A snapshot-restored diagnostic epoch is not owned by this consumer:
it must be explicitly retired by its controller before a fresh arm. No silent
restoration/re-arm is attempted. Traps invalidate; terminal return stops after
the final synchronous read.

`retireScopedLoaders` bypasses the queue to cancel waiting commands. Its bypass
only invalidates JS state; it does not read or configure exports while another
command owns them. The queued retirement boundary stops the owned epoch after
that command unwinds. Reinitialization disposes before replacing the instance.

`lib/heroes3-walk-observer.js` retains its existing API-handler-boundary meaning
and logging baseline. The new command is an intervening command under that
observer's existing rules; it does not extend an API observation or reinterpret
one as a committed transfer. Neither observer proves execution of the target,
EDI's later increment, a full visual step, display completion or a pacing rate.

## Finite validation

Run under one existing emulator-slot lock:

```sh
flock /tmp/wine-emu-slot-1.lock node test/test-heroes3-worker-committed-returns.cjs
```

The self-contained test uses actual production Worker command code in a Node
VM with inert parentPort/export mocks, then authored MiniPe/x86 against the
production module. No Worker or agent is spawned by this test. It covers
default off, fixed targets, raw identity/ordering, retained-read deduplication,
natural return versus budget stop and target resume, overflow revoking earlier
records, all invalid bits including uop/code16, malformed exports, mandatory
closing status, stop/dispose ownership, unique re-arm/replacement tokens,
reset/load, intervening commands, endpoint/send fencing and retirement queued
behind an unfinished command. The existing primitive and API-boundary observer
suites supply additional production controls. Tests do not depend on scratch.

Evidence: `scratch/runs/20261204-h3-worker-return-readout/`. No box was created;
box ID, state, expiry and stop receipt are null.
