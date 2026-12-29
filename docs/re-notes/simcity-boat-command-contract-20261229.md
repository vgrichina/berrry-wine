# SimCity: remote command transport, 29 December 2026

SimCity's [desktop caller validation](simcity-desktop-startup-fix-20261229.md)
passed its native desktop fixtures, but the original attempt ended before guest
launch when its remote command reached Boat's default 30-second timeout. The
caller sent `timeoutMs`; the documented request field is `timeoutSeconds`.
That failed scope stays closed. Save and reload remain unproved on the current
module.

The shared prospective caller helper now supports one native detached command
submission followed by separate short status calls. Its persisted handle binds
the assigned box, returned process identity, actual start receipt, and fixed
runtime and whole deadlines. Cancellation records a failed disposition before
sending the stop request. A stopped command cannot become a pass even if the
child subsequently exits zero. Unknown submission or status cannot authorize a
second game-input or finish submission.

The helper and same-author evidence are retained in
`scratch/runs/P2-simcity-boat-command-contract-20261229/`:

- `boat-command.cjs`, SHA-256
  `2c6493cb988e65038b450c8f4ed5c00dbfa4aa4cd568afbc19910d7581f439ed`;
- `test-command.cjs` and `unit-result.json`: eleven control groups pass;
- `split-v2-handle.json` and `split-v2-terminal.json`: an actual detached
  35-second Node timer exits zero, with its output recovered by a separate
  local process;
- `split-v2-timeout.json`: `timeoutSeconds: 1` produces a failed timeout;
- `split-v2-exit-seven.json`: exit code 7 remains failed;
- `split-v2-cancel-terminal.json`: an explicit stop of the owned command
  produces exit 143 / SIGTERM and remains failed;
- `all-probe-processes-absent.json`: neither probe namespace has a remaining
  process;
- `probe-result.json`, `artifact-manifest.json`, `README.md`, and final
  `result.json`: exact evidence inventory, usage, limitations, and recovery
  references.

The first local controller itself ended with SIGTERM around 30 seconds. Its
remote jobs were not restarted. Read-only recovery shows that both original
35-second commands exited zero: synchronous command `cmd_tx5lazjdldy9` in
`first-history-full.json`, and detached process 65868 in
`first-background-recovered.json`. The synchronous command's output was not
recovered. The later split probe uses a distinct namespace and avoids keeping
one local tool session open for the command's lifetime.

Only finite inert Node probes ran, on ROOT-owned `bx_ef963ecm`; no game, browser,
guest state, emulator source, module, resource gate, or budget changed. The box's
existing expiry was not extended. This is a P2 transport repair needed by P1
SimCity, also available to the Cave, LF2, and Heroes III caller authors.

Each caller still needs its own actual integration tests, durable handle and
cancellation records, independent finite watchdog, real outer terminal and
authenticated protocol-pipe composition, fresh source binding, and distinct
ROOT runtime handoff. Potentially long ordinary read, key, review, and finish
operations need the same short-call treatment as whole launch. Transport exit
zero does not establish guest progress, normal native/desktop joins, complete
raw censuses, or awaited actual `client.finish`.

Boat's primary documentation describes
[background commands](https://docs.boat.dev/long-running-tasks/background-commands),
[the command request fields](https://docs.boat.dev/api/reference/agent/execute-sandbox-command),
and [status by returned process identity](https://docs.boat.dev/api/reference/agent/get-command-status).
