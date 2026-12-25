# UT348 bounded memory collector — qualified offline, original UNRUN

A usable run-local collector and fresh-route integration are supplied in
`scratch/runs/P1-P2-ut-memory-collector-20261225/`. No production code, guard,
floor or resource policy changed. This implements the next diagnostic action
in [the memory-cause report](ut-memory-cause-20261225.md), published as
`99c179dd94db0c881a42d1f14e7ab94890c31ab3`. It does not explain the old
Turbine host-memory low point or establish an emulator allocation defect.
The earlier original remains failed and permanently closed.

CLAUDE, the relevant workflow/memory/lifecycle guidance, TODOS' existing UT
row, and the cause report were read. TODOS still leaves player hit/frag,
sustained grounded combat, normal completion and busy performance unproved.
This task is Win98 emulator compatibility diagnostics. No game, native game
fixture, Chrome, HTTP server/client, Wasm, build, asset/media hash or copy,
benchmark, endpoint contact, or additional agent was started. No box was
created: box ID/state/expiry/stop receipt are all null.

## Supplied implementation

| File in the owned run | Purpose |
| --- | --- |
| `collector-core.cjs` | Bounded Linux proc parsing, current identity census, memory samples, retention and streaming writer |
| `memory-collector.cjs` | Finite worker operation/lifetime watchdog, exclusive output, bounded admission and actual Worker join |
| `route-integration.cjs` | Awaited prelaunch baseline, periodic samples, explicit adopted roots, pending guard trigger and stop |
| `browser-observer.cjs` | Optional existing-session CDP heap observation and source-inspected page expression |
| `browser-recorder.cjs` | Bounded durable browser observation log in the existing browser owner's process |
| `future-route-hooks.cjs` | Callable native/browser hooks matching the inspected current caller interfaces |
| `test-memory-collector.js` | Ignored, dependency-local qualification; no tracked test reads scratch |
| `HANDOFF.md` | Exact new-caller insertion points, finite defaults, recovery and attribution limits |

The native collector records full timestamped host meminfo, PID/start/parent
identities and parent start tokens, executable **basename only**, per-process
`smaps_rollup` fields including RSS, PSS, private/shared clean/dirty,
anonymous, swap and available PSS decomposition. Unitless meminfo values
remain counts; unsafe 64-bit virtual byte totals retain an exact decimal
`bytesExact`. It never reads command arguments, environment or memory contents.
Permission failures, absent fields/files, vanished PIDs, PID reuse and
identity/parent races have explicit status. Raced measurements are discarded.

Every streamed full sample carries coverage and missing-role labels.
Baseline/current, host minimum, aggregate sampled RSS/PSS peaks, individual
process RSS/PSS peaks and first/latest observed floor-crossing rows survive
later lower samples. Scalar RSS can double-count shared pages. PSS apportions
sharing; neither the totals nor role subtotals establish unique physical bytes.
Overlapping roles are not additive partitions. Previously owned identities
remain distinguishable from current-root/descendant membership. Sampling is
non-atomic and cannot observe every intervening lifetime or transient peak.

The pending guard-trigger hook preserves the caller's exact timestamp/value
without delaying its existing stop. Its following process sample may occur
after the guard crossing or after processes vanish. This is separate from
the collector's own below-floor meminfo row; no exact co-timing is claimed.
The existing guard always acts immediately. Browser getters are never called
from this failure path.

The optional adapter uses the maintained
`tools/browser-startup-lifecycle.cjs` `send(method, params, sessionId)`
interface and already-attached page/Worker sessions. It creates no connection,
discovers no endpoint and performs no attach/reconnect. It records public
`Runtime.getHeapUsage` values, same-context JS Memory/buffer identities and
logical capacity, with weak references only. In directly exposed real Wasm
instances it reads six verified cursor/endpoint exports and
`gdi_dib_arena_stat(0..3)`. These are non-atomic pressure indicators, not live
guest allocated bytes. Worker buffer/allocator state, cross-realm shared
backing-store identities and CDP-target-to-OS-PID mapping remain unavailable.
The expression does not guess private calls or traverse free lists.

## Qualification and handoff

The final qualification in `qualification-final/qualification.json` passes
**24 groups**. It covers meaningful parser/permission/missing-field cases,
root overlap, pre/during-read PID reuse, reparent/vanish races, complete peak
retention, floor equality/crossing/recrossing, exact guard-value retention,
bounded writer short writes/zero progress/caps, one-operation backpressure,
periodic skipping, worker operation/lifetime deadlines, failure closure,
actual stop/join and both callable native/browser integrations.

Actual Linux observations use only the tiny owned Node qualification process
itself and its Worker threads. Its `/proc` PSS and all 55 host meminfo fields
were readable. Browser responses, guest counters, permission failures and
PID races use explicitly synthetic fixtures. No actual Chrome protocol,
worker allocation census, 90-minute capacity or observer overhead is qualified.

The first qualification failed on this host's valid large `VmallocTotal`:
conversion exceeded JS safe integer bytes. Its log and output are retained
unchanged in `qualification-1/`; the parser correction preserves exact decimal
bytes. Later completed qualification runs are retained separately. All final
authored JS files and the serialized browser expression are syntax-checked.
`source-contract.json` records exact inspected source hashes and selected
getter definitions; the source-interface assertions pass. No FULL build is
needed for ignored run-local JS plus a documentation-only commit.

For a separately authorized **new** route, use `future-route-hooks.cjs` and
follow `HANDOFF.md`: complete baseline before launch; supply current registered
coordinator/worker/outer identities; add the newly adopted Chrome identity;
retain periodic and guard-trigger samples; optionally record browser data at
ordinary healthy serialized checkpoints; stop/join writers alongside existing
native/client/Chrome/queue/stream joins. Configure finite storage and duration
within the caller's unchanged resource envelope before admission. Cap/deadline/
write/adapter failure cancels through the existing owner and permanently closes
that collector. There is no resume, closed-endpoint retry or guard weakening.

`owned-new-files.patch`, `report.patch`, source/diff records, qualification logs,
syntax results and the final hash inventory preserve recovery without copying
runtime/media/build assets. `result.json` is sealed last. Diagnostic preparation
is complete; original gameplay, old allocation cause, normal game joins and
performance remain **UNRUN / unknown** for this task.
