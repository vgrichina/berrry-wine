# Classic / Cave managed session cancellation: bounded unresolved diagnosis

No cause or supported caller correction was demonstrated. Keep the two original
game scopes closed. This investigation ran only finite authored Node children;
no game, browser, emulator, replay, worker, or remote box was launched.

Evidence: `scratch/runs/P2-classic-cave-managed-session-20261223/`.
Initial main after strict pull: `678424064`. Codex package version: `0.172.0`;
actual diagnostic parent executable and identity are in each `*-ready.json`.
Node: `/home/user/.nvm/versions/node/v24.18.1/bin/node`.
No tracked runtime code changed and no new FULL/build claim is made.

## Historical attribution remains limited

Cave's retained call `call_257359ab19684bc2971c913876c57086` starts at
00:34:08.616Z. It awaits empty `write_stdin` polls of sessions 55520 then
93558, requesting 1000 ms each. At 00:34:18.688Z both responses still contain
live session IDs. The independently retained SA_SIGINFO record then observes
TERM at 00:34:18.691959642 from actual Codex parent 3600098 to receiver
3628492. The live ancestry capture independently establishes that parent role.
This establishes sender and ordering, not the internal reason for termination.
The original resource/disk/deadline guards did not trigger.

Classic normal2's immediate sender 3619060 is established as its parent, but
its historical role and upstream initiator remain UNKNOWN. A retained launch
uses GNU `timeout`; argv alone does not establish that historical PID's role
or prove expiry. Neither original scope was contacted or relaunched here.
The separately rejected `/tmp/cave-current-board-read.txt` removal remains
stopped; that file was not touched.

## Finite host controls

All six ready children used the existing `tools/launcher-signal-audit.cjs`
and source-hash-checked `build/launcher-signal-audit.node`. Signal handlers
honored TERM/INT immediately, cleared timers, disposed the audit, fsynced a
terminal receipt, and exited 143/130 respectively. No signal was ignored.
Each child also enforced a 6000000000-byte `/home` free-space floor at 250 ms.

| Case | Supported path | Observed result |
| --- | --- | --- |
| sequential-a / sequential-b | Two pipe sessions; exact sequential empty polls requesting 1000 ms, across completed code-mode cells | Both finite 35 s completions, exit 0; audit READY/disposed, zero signals; heartbeats after the first cell boundary |
| cancel-control | Pipe session, `write_stdin` with `chars: "\u0003"` | SIGINT from actual Codex parent 3646993; child and tool exit 130 |
| timeout-control | `timeout --signal=TERM --kill-after=2s 2s` around the finite child | SIGTERM from actual timeout parent 3651677 at about 1.97 s; child exit 143, tool exit 124 |
| mixed-pipe / mixed-tty | Pipe owner plus PTY companion; sequential empty polls through a yielded code-mode cell and `functions.wait` joins; planned finite 165 s | Both stopped on their own disk floor at 59.370/58.210 s, exit 1, zero signals. The longer comparison is incomplete |

All six managed session handles were joined and all six child PIDs were
absent at closeout. The mixed disk stop is a distinct, authored guard result;
it does not explain either original cancellation. A later disk observation
was 6154940416 bytes free; it is not the minimum at the earlier guard sample.
No further child was started after that stop. Two initial invocations failed
before audit readiness because of a recipe-relative require typo; this was
corrected from four parent traversals to three before the six audited cases.

## Version-matched source findings

The retained official `rust-v0.172.0` sources are indexed with URLs and hashes
in `source-manifest.json`. Package metadata confirms the version, but does
not attest the installed binary's exact source commit.

- [`write_stdin_inner`](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/unified_exec/process_manager.rs)
  clamps empty polls to at least 5000 ms, collects output, and returns a
  session ID while alive. That accounts for the two five-second waits; it
  does not explain the TERM afterward. Network denial and process failures
  remain legitimate termination paths; they were not bypassed or retried.
- [The exec handler](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs)
  distinguishes resumable exec from completion-only execution.
  [Completion-only mode](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/unified_exec/oneshot.rs)
  explicitly terminates on timeout/cancellation. The selected Cave launch
  used `yield_time_ms` and returned a supported resumable session handle.
- The process manager can terminate retained sessions during explicit cleanup,
  network failure, or capacity pruning. No such decision receipt was captured
  for the historical Cave TERM. Capacity stress was deliberately not tested.
- [Code-mode dispatch](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/tools/code_mode/delegate.rs)
  passes cancellation to nested invocations;
  [wait](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/tools/code_mode/wait_handler.rs)
  distinguishes normal waiting from explicit cell termination. Normal completed
  and yielded cell boundaries survived in the authored controls.

There is no demonstrated requirement to keep the launch cell open, change
TTY mode, increase a yield/deadline, or replace supported session polling.
None is proposed as a correction. The missing evidence is the actual
termination decision inside Codex for the historical sender and instant.
This task cannot infer that decision from a real parent signal alone.

## Retained recipe and recovery

`child.cjs` is the small authored input, with per-case ready identity,
250 ms heartbeats, incoming SA_SIGINFO records and terminal receipt.
`diagnostic-calls.json` retains the exact supported calls and returned handles;
`controls.json` summarizes inspected child evidence. `selected-cave-calls.json`
and `selected-cave-launches.json` retain only relevant calls from the expressly
identified Cave rollout. Historical signal/ancestry inputs remain by reference
in the two original run directories and `P2-cave-wrapper-lineage-20261223/`.

To understand the reproduction, the launch shape was
`Node24 child.cjs LABEL 35000`, `exec_command` with `yield_time_ms:250`, then
two awaited empty polls in one `functions.exec` cell with
`yield_time_ms:1000`, then later polls of the returned IDs until an actual
exit. The mixed case used `tty:true` only for the companion, 165000 ms child
deadlines and one normal yielded code cell. Existing sessions/directories are
closed evidence, never recovery endpoints. Any future experiment requires a
fresh namespace and current resource/ownership admission; these notes grant
no original-game admission.

`result.json` is written last after explicit notes-only publication and evidence
validation. Box ID/state/expiry/stop receipt are all null. No deployment,
held-file/laptop edits, manual recovery, or worker spawning occurred.
