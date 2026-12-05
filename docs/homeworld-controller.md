# Homeworld bounded controller

`tools/homeworld-controller.cjs` exports `openHomeworldController`. This is
ordinary guest gameplay input inside Wine Assembly's Windows 98 emulator.
The caller supplies `prepare`, `admit`, read-only `verify`, a fresh `directory`,
and a synchronous resource `guard(bytes)` that throws on refusal. The controller
always passes an explicit nonnegative byte count, including zero at boundaries
that allocate nothing, so strict admission guards need no default argument.
Preparation finishes before admission. Session creation is immediately followed
by synchronous attachment, with input disabled until verification finishes.
The helper uses the production control-session parser and input-command client.

```js
const { openHomeworldController } = require('./tools/homeworld-controller.cjs');
const controller = await openHomeworldController({
  prepare, admit, verify, guard, directory,
  args: ['test/run.js', '--app=homeworld_demo', '--control-stdin', '--frozen',
    '--quiet-api', '--no-build', '--max-seconds=1800'],
  timeoutMs: 60000, lifetimeMs: 1800000, killGraceMs: 5000,
  terminal: receipt => writeReservedClosure(receipt),
});
try {
  await controller.command('advance', { action: 'step', n: 100 });
  await controller.command('press', { cmd: 'keydown:65' });
  await controller.command('release', { cmd: 'keyup:65' });
  await controller.finish();
} catch (error) {
  await controller.abort(error);
  throw error;
}
```

The caller owns app preparation and launch arguments, slot custody, and outer
`tools/native-supervise.cjs` supervision for the full process tree. No historical
run, scratch helper, manifest or fixed hash is imported. Optional `sessionOptions`
passes ordinary spawn settings; bounded parser options and response directory
are enforced by the controller. Optional `create` is a synchronous session factory
with the `startControlSession` contract; `onOpened(session)` tolerates repeated
notifications for the same session and fails the scope for a different session.

`wire/` contains production wire replies. `queue/commands.jsonl` accepts LF-framed
`{"id":"unique-id","cmd":{"cmd":"keydown:65"}}` or CLI action envelopes.
Successful queue replies are atomically published as `queue/reply-ID.json`.
The in-process `command(id, cmd)` uses the same bounded queue and awaits that
publication. IDs must match `[A-Za-z0-9_-]{1,80}` and are unique for the lifetime.
Reserve `controller_quit` for `finish()`. Prefer one command producer per scope;
the total byte/command allowance includes both producers. No command file is read
before verification succeeds. Do not write launch inputs in `verify`.

Defaults are 256 commands, 262144 queue bytes, 4096 bytes per queue frame/stdout
line, 524288 total logged output bytes and a 16384-byte diagnostic tail.
All limits and deadlines are configurable positive integers up to 2147483647.
`timeoutMs` bounds each ACK, `lifetimeMs` bounds the attached session, and
`killGraceMs` bounds graceful termination before SIGKILL. Use realistic game
deadlines and an outer supervisor deadline that includes cleanup.

Failures are sticky: no retries, later commands, or late ACK success publication.
An in-flight timed out command remains UNKNOWN. `finish()` requests explicit
quit only on a healthy queue, then awaits actual close; failed quit still cleans
up. `abort()` sends no input. Close, stdout EOF and stderr EOF are observed
independently, and the terminal callback receives those observations even when
quit fails. Queue EOF requires both stream end events; close alone never proves
EOF, and missing EOF at close fails the scope. Child errors are handled before
setup hooks run. The absolute ACK deadline is checked again after the synchronous
resource guard returns, before acknowledging or dispatching another command.
The terminal callback must be finite and use reserved closure storage.
Process teardown does not establish guest keyup delivery. Successful gameplay
also requires separate guest/game evidence.

Run `node tools/homeworld-controller.test.cjs` for bounded queue tests and finite
actual Node-child tests. These instantiate no game or emulator and read no
retained run artifacts. The EOF regressions hide one stream's end notification
from the controller while independently observing the real child's close and
both pipe ends. Deadline tests use a controlled clock that crosses the deadline
inside the synchronous guard. The setup regression throws from that guard and
injects a child error while teardown is pending. Every actual test child must
close, reach both EOFs, and fail an independent PID existence check before the
test succeeds; its temporary directory is removed during cleanup.

Also run `node test/test-control-session.js` and
`node test/test-control-input-command.cjs` to check the underlying session and
input behavior, followed by `flock /tmp/wine-build.lock bash tools/build.sh`.

The [1644 recovery note](re-notes/homeworld-visible-harvest-20261205T1644.md)
records the strict byte-count guard failure, retained game identities and the
ordinary-save route. The failed run established no visible gameplay.
