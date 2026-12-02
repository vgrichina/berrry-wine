# Repeated premature SIGTERM: established boundary and remaining cause limit

Evidence: `scratch/runs/20261202-runtime-unexpected-sigterm/`.
No maintained lifecycle defect was established, so this investigation changes
documentation only. It does not reinterpret any interrupted game as successful.
No game, WASM module, Boat box, old endpoint or historical PID was exercised.

The D2 wilderness-consequence supervisor **received SIGTERM from an unknown
sender**. Its native receipt starts at 17:44:27.848Z, records the signal at
17:47:48.740Z, and finishes at 17:47:49.173Z on December 2. That is 201.325
seconds against a 1,380-second outer runtime allowance. The deadline was
18:07:27.831Z, still 1,179.091 seconds away when TERM arrived. The supervisor
then explicitly signalled its four tracked children; the slot wrapper exited
143, and cleanup recorded no leaks. The caller's tool session also returned
143. The missing controller/game finalizers do not establish guest behavior.

The integrated disk monitor retained 802 samples, minimum **1,547,595,776**
bytes, against a **1,530,000,000** guard. Both trigger and sampling failure are
null. Its terminal reason is `supervisor SIGTERM`, not `disk low space`.
The receipt therefore does not support blaming that guard or the native
deadline. Sampling does not establish free space between samples.

## Lifetime and signal paths actually inspected

- `tools/native-supervise.cjs` installs TERM/INT/HUP handlers. Only receipt
  reason `supervisor SIGTERM` selects its incoming-TERM path. A deadline,
  disk trigger, sampling failure, normal-exit sweep and child-only termination
  have distinct paths. The supervisor's own signal routine targets pinned
  descendants, excluding itself. Node's handler receives a signal name; this
  implementation retains no sender PID, UID or upstream cancellation cause.
- D2's retained `launch.cjs` calls `supervise()` in the tool-launched Node
  process. It wraps `emu-slots.cjs`, its shell, `controller.cjs`, and the CLI
  child. The slot wrapper forwards a signal it receives to its direct shell;
  it does not signal its parent. The controller's error/finally branches target
  its CLI child. `test/control-session.js` rejects pending replies after close;
  it does not send TERM to the supervisor. The retained observer only records
  reads, module source compilation and WASM compilation.
- `scratch/usage-watch/start-worker.cjs` has no runtime-expiry timer. Its
  cancellation handler forwards TERM/INT to its own worker child and records
  `launcher cancelled by ...`, escalating after two seconds. Its gzip stream
  failure branch also terminates that direct child. D2 used the uncompressed
  branch; its wrapper result is exit 0 without `launcherError`. The worker
  continued issuing read-only inspection calls after the native interruption.
  This supplies no evidence that the worker launcher was cancelled.
- `ops/work-watchdog.js` queues nudges and runs bounded helper commands. Its
  only `process.kill` is a signal-0 lock liveness check; its own TERM/INT
  handlers stop its loop. Its helper timeouts apply to those helpers, not an
  enumerated game/controller process. No inspected watchdog source identifies
  the sender of D2's TERM.

The retained D2 rollout records tool session **81036**, launched at
17:44:27.718Z with a 1,000-ms yield. Polls at 17:44:57 and 17:45:22 returned
still running. A retained 17:45:52 process listing shows the supervisor as a
direct child of the worker Codex process, beneath the maintained worker
launcher; the native slot/controller/game subtree is below the supervisor.
Polling at 17:49:46 returned exit 143. No retained tool call explicitly
cancels this scope before the TERM event. A yield interval is not a recorded
runtime timeout. The available history contains no upstream session-cancellation
receipt or sender-aware signal evidence, so it cannot identify tool eviction,
an external signal sender, or a particular parent-lifetime failure.

Earlier notes were also read: `docs/re-notes/native-early-cancellation-20261202.md`,
Caesar's first-assignment and small-well-route notes, and Cave's gunsmith-route
note. Caesar's first two native receipts show supervisor TERM at 238.385 and
80.749 seconds. The small-well and Cave native receipts instead have no
supervisor termination reason; their notes separately report unknown outer
143. Cave additionally documents its own child disk-guard shutdown. Those
different process boundaries must not be collapsed into one common cause.

## Synthetic checks and their limits

`node test/test-worker-cancel-lifetime.cjs` passed all ten normal/cooperative/
stubborn cases across uncompressed and gzip output. It invokes the actual
maintained launcher with a tiny JS executable seam, never a Codex worker.
Cancellation is failure even if the child handles TERM and exits 0; stubborn
children close after escalation. Actual close and both output EOFs were
retained, the independent sentinel survived, and final survivors were empty.

The same test passed the five existing native-supervisor groups, including
deadline escalation, escaped descendants and process-group reuse protection.
Its launcher-death control killed only its owned launcher: native cleanup
recorded `sweep after exit`, child SIGKILL and no survivors. Its supervisor-death
control confirmed the available `pdeathsig` level kills the direct child with
SIGKILL; no catchable TERM receipt is produced. These distinguish parent death
from an incoming supervisor TERM, without identifying the historical sender.

`node test/test-native-supervise-disk.js` also passed. Its authored external
TERM produces supervisor TERM/status 143 with no disk trigger; child-only exit
143 and disk-trigger/failure controls remain distinct. All these controlled
senders are test processes created and owned by the tests.

A separate actual `exec_command` invocation yielded after 1,000 ms and ran
the maintained launcher plus supervisor around a planned 220-second JS timer,
with a 245-second native deadline. **It did not test a 220-second tool lifetime.**
At 17:58:29.464Z its integrated guard observed shared free disk of
**1,497,546,752** bytes, below the 1.5-billion-byte floor, and stopped its child
after 10.057 seconds. The receipt explicitly says `disk low space`; trigger
is non-null, cleanup has no leaks, launcher completion and tool status are 1.
This known disk event does not explain D2's different historical signature.
The task wrote approximately 70 KB at that point and ran no build/module copy;
the concurrent shared-space breach was reported on the board. It cannot be
claimed that the shared floor held throughout this task.

A later optional parent observer refused because that synthetic scope had
already ended. It sent no signal and made no endpoint request; no continuous
parent-lifetime observation was obtained. No failed scope was resumed.

The existing earlier 145-second idle-tool test passed, but neither it nor the
present controls recreate D2's exact tool lifetime/load. The missing decisive
evidence remains a cancellation record tied to that invocation or a live
sender-aware signal record in a separately authorized fresh scope. Increasing
deadlines, ignoring TERM, changing process groups or weakening parent-death
cleanup would be speculative changes on this evidence.

Only this note is committed. No production code or tracked test changed, so
no full build was required. New evidence is capped at 500,000 bytes; the exact
Git base, relevant existing diff, source identities and existing module
path/hash are retained without copying the module. All owned synthetic
processes and the publication board watcher are joined before finalization.
`result.json` is written last. Box ID/state/expiry/create/delete/stop receipt
are all null. Ownership is released and this single task stops.
