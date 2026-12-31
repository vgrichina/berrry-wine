# Claw 2145: startup boundary established; actual wait cause unresolved

The retained original does **not** establish that the main guest never began
execution, or that a shadow instance was absent. Its final image shows the
Frozen checkbox unchecked and Step disabled. No unfreeze action or emulator
fix is justified by this evidence.

This is Windows 98 emulator compatibility engineering for the original demo.
Run `P2-claw-current-startup-boundary-20261231T2232` used local retained files
and production JavaScript with mocked transport only. No Wasm module was
instantiated, and no game, browser, API, box lifecycle or stale endpoint was
used. Production source remained unchanged.

## Actual original boundary

ROOT's completed `P1-claw-current-host-20261231T2145/original-bulk-custody`
contains 98 files / 2,782,736 bytes. Every receipt row's size and SHA-256 was
verified before classification. The source original is
`P1-claw-corrected-after-resource-stop-20261231T2145`, command 24684. ROOT's
independent custody and physical closure remain its own evidence; this worker
made no remote checks or cleanup calls.

The actual compiled module is bb0377163d548463016d8f07a5c66a18a4b114618de1885ed62dbb38a7688c29.
The visible launch completed all three downloads. Worker instantiation,
`mss32.dll` mapping and DllMain return EAX=1 were logged. The final image
`evidence/route-08.png` also contains “DLLs ready” and “Starting run
slice=100000”, followed by the waiting-for-program dialog. There was no actual
game window. Its Frozen control is unchecked, Step is disabled and no frozen
badge is visible. The URL has `?debug&candidates`, without `frozen`. The
retained command journal contains no freeze, step or unfreeze command.

All 1,361 Worker-bound samples, from 22:00:08.555 through 22:11:29.714Z, report
zero **completed slice replies**. There are 2,020 passive samples overall.
The parent-page browser journal has no `Runtime.exceptionThrown` event. That
does not certify every Worker execution context: the driver retained selected
events from its page session only.

Two diagnostic meanings matter:

- `browser-driver.cjs` literally returns `shadow:null`. It never measures
  instance presence in that field. Null is a placeholder, not a missing-instance
  observation. The production host retains a browser-side ownership instance
  while the Worker owns guest execution.
- `lib/guest-thread-host.js:WorkerLink.slice` increments `sliceStats.slices`
  **after** `await this._ask(message, 60000)` returns. Zero does not distinguish
  an unposted first slice from a posted slice still awaiting completion. Its
  RPC counters are also copied from the completed reply, so their zeros do
  not exclude an outstanding import.

## Production JavaScript boundary controls

The ignored `startup-boundary-controls.cjs` loads the actual host and
WorkerLink JavaScript. Mocked transport and clocks avoid all guest execution.
Eight assertions cover these boundaries:

| State | Slice posts | Completed replies | Continuation |
|---|---:|---:|---|
| Visible live start, reply held | 1 | 0 | In flight |
| Same start after reply | 1 | 1 | Settled |
| Frozen launch | 0 | 0 | `_frozenStep` held |
| Ordinary unfreeze | 1 | 0 | Released to transport |
| Hidden launch | 0 | 0 | `_pausedStep` held |
| Ordinary visible resume | 1 | 0 | Released to transport |

The other two controls exercise the real `_ask` timeout: a pending command
renews its 60-second timeout while `broker.awaitingHost(slot)` is true; without
that host wait it rejects and removes the pending command. Thus the absence of
a timeout error over nine minutes does not prove that no slice was posted.
The original did not record this broker predicate or pending command identity.
These are boundary controls, not reproduction of the original hang.

All 196 canonical inventory file hashes match the historical successful 1740
inventory. The eight inspected current startup files also match the 2145
inventory byte for byte. Historical 1740 used the older e5c5cf module, so its
success neither accepts bb0377 nor establishes a current native defect. There
is no evidence supporting a change to the startup scheduler or frozen guards.

## Bounded result and next discriminator

The causal boundary is after DLL initialization and before the first recorded
slice reply/usable window. Whether the original held an unposted continuation,
parked for visibility/suspension, or posted a slice awaiting a host import is
**unresolved**. The actual host frozen/paused flags, held continuations, main
suspend state, pending command identities and broker wait were not retained.
The visible unchecked control alone cannot certify every internal host flag.

The ignored `startup-state-candidate.cjs` supplies a bounded read-only sample
for a separately authorized fresh ordinary investigation. It records those
JavaScript scalars, measured instance/memory presence, at most 32 pending
command identities and the existing broker wait predicate. It calls no guest
export, changes no state and installs no wrapper. Eight plain-object controls
pass, including guest-export access rejection and pending-list truncation.
It was not installed into the consumed driver or exercised against any browser.

Relevant future source scope is `host.js` (`_runThreaded`, frozen/visibility
scheduling), `lib/guest-thread-host.js` (`slice`, `_ask`), and
`lib/browser-shell.js` (launch-to-run handoff). These paths were proposed on the
board for investigation; no production edit is requested without the missing
discriminator. A diagnostic caller change belongs in a fresh ignored run and
requires its own fresh authority. The closed original must never be resumed.

Original 24684 remains cancelled 143/SIGTERM at 22:11:29.978Z, with zero actual
finish calls and no normal Quit/gameplay credit. Retired worker 1386875's
22:18:35 resource SIGTERM remains incomplete. Neither failure was retried.
This P2 task has null box ID, state, expiry and stop receipt, and no box creation
or lifecycle calls. ROOT's separately retained box is not assigned to this task.

Evidence, source/input hashes, control results, recovery patches and the final
`result.json` are in the new ignored P2 run. This is a findings-only closeout;
there is no production fix, native regression test, FULL-build claim or fresh
original acceptance.
