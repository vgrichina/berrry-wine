# Passive launcher signal provenance

The standard launcher records its own SIGTERM/SIGINT metadata in
`launcher-signals.jsonl` beside its existing output. `result.json` includes
`launcherSignalAudit`, including explicit `UNKNOWN` on diagnostic failure.
This does not identify the sender of a signal sent directly to the child.
Previous interrupted runs remain sender `UNKNOWN`.

Provision the optional Linux N-API module explicitly:

```sh
node tools/launcher-signal-audit.cjs --build
node test/test-launcher-signal-provenance.js
```

The JavaScript build driver uses the installed Node headers and `cc`; it
publishes `build/launcher-signal-audit.node` and a source SHA-256 sidecar.
These ignored outputs are recoverable with the command above. Launching never
compiles anything. Missing/stale modules, unsupported platforms, permission
failures, full pipes and write failures produce `UNKNOWN`; they cannot prevent
launch, cancellation, forwarding or escalation. An unwritable log still leaves
the diagnostic status available in the launcher's result.

The native handler uses `SA_SIGINFO` on the launcher process itself. It writes
signal number, `si_code`, actual `si_pid`/`si_uid`, receiver PID and realtime
seconds/nanoseconds to a nonblocking close-on-exec pipe before chaining Node's
existing disposition. Sender fields are unknown unless `si_code` supplies user
sender identity. JS adds the receiver's `/proc/self/stat` start ticks. No
parent-PID inference or command, environment, key or memory capture occurs.

Installation requires existing non-default, non-ignored, non-reset handlers
for both signals and the main Node thread. Existing masks and flags are
preserved. Saved dispositions stay immutable: installation is attempted only
once per process, so a late handler cannot chain into overwritten state.
Disposal disables writes, restores only dispositions still owned by the audit,
waits for active handlers, drains the final records and closes both FDs.
It preserves dispositions installed by others in the meantime. Default Node
termination returns after the launcher's original JS listeners are removed.

Both output paths install after the original cancellation listeners and dispose
before removing them. The forwarding callback, repeated signals, two-second
SIGKILL timer, direct-child checks, stdio, launch arguments, profile, permission
and resource policy remain unchanged. JS drains after forwarding and during
teardown; there is no audit timer or helper process. Ordinary signal coalescing
still applies; a full pipe reports lost records rather than blocking a handler.

Validation: `scratch/runs/worker-signal-audit-tests-20261217T7624/` contains the
helper-first and final focused receipts. The discovered unit test compiles a
temporary module and uses only ordinary controlled Node children to check
sender identity/time, chaining, repeated TERM/INT, default/replaced handlers,
installation/disposal boundaries, FD cleanup, cooperative exit, escalation and
diagnostic failure. No Codex worker, game, emulator or box is launched.
