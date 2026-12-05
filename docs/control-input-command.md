# Awaited guest input commands

`tools/control-input-command.cjs` composes an existing
`test/control-session.js` session's `send()` API. It adds envelope validation and
a serial, fail-closed sequence for guest input, steps and CLI PNG captures. It
does not create a transport, spawn a guest, retry commands or supervise a process.
Input is confined to the emulated Windows 98 guest.

```js
const { createInputCommandClient } = require('./tools/control-input-command.cjs');
// session is an already supervised startControlSession() session.
const commands = createInputCommandClient(session, { timeoutMs: 5000, signal });
await commands.input({ cmd: 'dblclick:315:310' });
await commands.step(20);
await commands.capture('/absolute/path/after.png');
```

Use the same client for dependent actions. Every operation returns an awaited
promise. Calls are serialized even if submitted together; any validation error,
send rejection (including `ok:false` through the session API), cancellation or
deadline permanently rejects this client's queued and future operations. Do not
catch a failure and send follow-up actions directly through the underlying
session. The client cannot retract commands already sent outside its sequence.
The caller still owns stopping and joining the supervised process on failure.

`validateInputCommand(value)` accepts a plain object with exactly one own data
property, `cmd`, holding a nonempty string without newline or NUL. It snapshots
the exact string, without coercion or trimming. Extra fields, getters, custom
prototypes, arrays and `{action:'input', spec:...}` are refused before writing.
No malformed envelope is translated. This validates the envelope, not the entire
scheduled-input grammar: `test/run.js` remains authoritative for raw actions and
arguments. Unknown actions are rejected by its ACK. Raw commands have no batch
prefix, as in `tools/ctl.js`.

`step(n)` requires a positive safe integer and sends `{action:'step', n}`;
`capture(file)` requires a nonempty string without newline or NUL and sends
`{cmd:'png:'+file}` unchanged. The session assigns IDs and owns ACK framing.
Only use a session whose `send()` rejects failed ACKs, as the maintained API does.
`timeoutMs` is required, positive and finite, measured from each dispatch through
its ACK; queue time is excluded. It never extends on progress. An optional
AbortSignal prevents dispatch when already aborted and rejects in-flight work.
Timeout/cancellation means in-flight completion is UNKNOWN; late ACKs cannot
reopen this client. There is no replay. Keep the existing session ACK deadline
and finite process supervision as well.

In frozen mode, input success means **queued**, not consumed. Only a later
successful step can advance guest execution; a PNG alone proves no gameplay
progress. The closed `solitaire-progress-20261205T1022` scope refused the malformed
envelope while already submitted step/capture completed. That scope is preserved
and was not retried for this change.

Run `node test/test-control-input-command.cjs`. Fake transports reproduce that
causal old failure and verify the new boundary, exact dispatch, malformed input
before writes, rejection ordering, cancellation, deadline, late ACK and no replay.
A fake child exercises the existing session API. No game or retained run is
needed. Also run `node test/test-control-session.js` and the locked full build.
Evidence: `control-input-command-20261205T1030`.
