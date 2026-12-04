# Heroes III completed MAIN command integration

This is guest-game emulator compatibility and pacing instrumentation. No real
input collection, game, browser, emulator, WASM execution, download, benchmark,
remote box or agent worker was used. Target execution and original pacing remain
**UNKNOWN**. A committed transfer record does not establish target execution.

## Delivery and dependency

Implemented and tested in the shared tree, **not published as functional source**.
`host.js` contained foreign WIP on admission (32 additions, 11 deletions). An
explicit-path commit cannot isolate those hunks. The complete integration stays
uncommitted together in these four paths:

- `host.js`: separate completed MAIN hold, public command and publication conflict guards.
- `lib/guest-thread-host.js`: owning delegation, pre-post guards, finite timeout,
  and conservative send receipts.
- `tools/snapshot-coverage.json`: derived send-receipt classification.
- `tools/callback-ownership-reviews/~~~~~~~heroes3-main-command-20261204.json`:
  exact hash review of the two changed producers, without broader ownership claims.

Only this note and `test/test-heroes3-main-boundary-command.cjs` are committed.
The maintained test intentionally requires the complete integration; a clean
checkout without the retained source patch has no public command. Do not treat
the test/note commit or the clean lower-host path alone as a delivered feature.

Evidence: `scratch/runs/20261204-h3-main-boundary-command-implementation/`.
`own-integration.patch` is the minimal reversible four-path patch relative to
the protected host preimage and clean lower-host/coverage baselines. Its reverse
check and byte reconstruction are recorded. `foreign-before.patch` retains the
foreign host edits, `tested-production.patch` plus `tested-source.json` identifies
the full tested relevant source, and `owned-new-files.patch` retains the test and
note. Recovery uses the recorded Git commit and patches; no source tree snapshot
or game binary is required. Do not reapply a patch to an already patched tree.

## Public command

On the existing live Worker-driven `WineAssembly` owner:

```js
const arm = await wine.armHeroes3CommittedReturns({timeoutMs: 1000});
const status = await wine.statusHeroes3CommittedReturns({timeoutMs: 1000});
const stopped = await wine.stopHeroes3CommittedReturns({timeoutMs: 1000});
// Equivalent dispatcher: wine.heroes3CommittedReturns('arm' | 'status' | 'stop', options)
```

Each explicit command waits for the ordinary `_scheduleStep` completed-step
seam, retaining its exact next continuation and requested delay, then acquires
the existing free-run hold. A queued MAIN continuation still finishes its
ordinary step; pending-map emptiness never substitutes for scheduler admission.
No polling, drain, guest entry, clock/input/budget/tier change or fallback is
introduced. The existing publication hold is separate and conflicting admission
is refused in both directions. Frozen, hidden-paused, stopped, cooperative and
missing main owners refuse this narrow command.

Before posting, the controller refuses pending requests, readiness, host writes,
spawns, thread work, sends, reservations and foreign holds. Send receipts retain
root/frame/reservation ownership even after transport completion; adoption
rebuilds them from saved Worker send state without a snapshot format change.
The lower `GuestThreadHost` and `WorkerLink` delegates require the live completed
MAIN lease and bounded timeout; callers use the outer owner, not a guessed idle
assertion. Main and participant identities, including host/process, instance and
exports, memory/buffer/module, thread records, slot, link, Worker and endpoint,
are captured and checked across awaits. Status/stop also match the originally
admitted arm owner before posting. Neither can address a successor.

The consumer's raw bounded observation is returned unchanged: records remain a
retained snapshot of at most eight twenty-word arrays. Overflow, reset or Worker
instance replacement revokes the window honestly. Stop retains the consumer's
frozen final status and relies on its exact epoch/token/export checks to avoid
disabling foreign state. No returned-target execution claim is added.

Boundary and reply waits are independently bounded to 1..5000 ms each. This
diagnostic does not inherit `_ask`'s ordinary host-wait timeout extension.
Cleanup clears only its own holds. Successful replies restore the original
continuation and delay only to the same live owner. Pre-post refusal releases
its captured continuation; retirement/replacement or an unsuccessful posted
command does not schedule more work on the uncertain endpoint. An attempted arm
and failed stop retain the admitted owner as uncertain; there is no automatic
retry, rearm or cleanup stop. Late replies cannot reacquire or release a hold.

## Finite validation

`node test/test-heroes3-main-boundary-command.cjs`: **51 groups PASS** using actual
`WineAssembly`, `ThreadManager`, `GuestThreadHost`, `WorkerLink`, production Worker
command queue and consumer, with inert transports, controlled timers/ports and
JS exports. Tests never fabricate a MAIN admission lease or call its `enter`
method. They complete an ordinary queued step through the real scheduler.
Controls include default off; arm/status/stop; raw records; busy/conflicting
admission; actual root/reservation receipts and snapshot adoption; boundary/reply
timeouts; reset, retirement and owner replacement; late replies; stop/post
failure; MAIN delay preservation; free-run original arguments and exact owner;
foreign hold preservation; and independent publication admission.

The protected preimage passes default off and fails at the absent public
command, as expected. Six complete existing Node suites pass: host idle
prerequisite, browser observer opt-in, independent Worker lifecycle, GPS owner
diagnostics, renderer Worker repaint boundary and host rAF presentation.
The existing committed-return Worker/readout suite's nine JS groups pass with
its production WASM group explicitly skipped. The host Worker lifecycle suite's
in-process sections pass with its native Worker startup group explicitly
skipped. A run-owned preload forbids WASM compilation/instantiation and real
Worker construction. The initial attempt at the full lifecycle suite therefore
stopped at that guard; it did not launch a Worker or run the excluded group.

The full `flock /tmp/wine-build.lock bash tools/build.sh` passes. Its initial
failure identified the new send-state holder's missing snapshot classification;
the corrected derivation/classification and final build pass are retained.
Compilation executed no guest WASM. All controlled resources and pending asks
are retired; disk remained above 6 GB. Box ID/state/expiry/stop receipt are null.
