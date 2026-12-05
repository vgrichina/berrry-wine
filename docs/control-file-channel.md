# Complete control ACK files

`test/control-session.js` owns newline framing for `test/run.js --control-stdin`.
Its optional `responseDirectory` publishes each matching, complete ACK envelope
as `<id>.json` through `tools/control-file-channel.cjs`. The directory must exist.
Callers retain command scheduling and process supervision. This option does not
change command execution or interpret a queued ACK as guest input consumption.

The file channel reuses `tools/atomic-json-channel.cjs`: serialize, write all bytes
to an exclusive same-directory pending file, fsync/close, link without replacement,
unlink pending, fsync directory. The final filename is the commit point. Duplicate
IDs fail instead of overwriting. Publication errors permanently close the control
session; a failure after linking is ambiguous and never permits command replay.

Use `publishResponse(directory, envelope)` when a controller already owns stdout
framing. Publish only after receiving the entire newline-terminated `[ctl]` JSON
message. Use `createResponseClient(directory, {timeoutMs, signal, scopeError})` for
file consumers and `await client.wait(id)` to receive the envelope. IDs are safe
strings, preserving zero padding. `timeoutMs` is required and finite;
`scopeError()` returns an error when the supervised process scope closes.

Only ENOENT on the exact final name means pending. Pending filenames are ignored.
Malformed complete JSON, ID/schema mismatches, other filesystem errors, `ok:false`,
cancellation, scope closure and an absolute ACK deadline permanently close that
client. A late or repaired file does not reopen it. Waiting never republishes a
command. The default polling interval is 20 ms; progress never extends the deadline.
Cancellation/closure/deadline are checked before and after each read.

The historical Thief2 run `thief2-progress-20261205T0934` used a local controller
that wrote final response names directly and a local `act.cjs` that parsed upon
existence. ACK118 raised `Unexpected end of JSON input` and later held valid JSON
for keyup83 queued at batch22331. That is consistent with the publication race;
it does not establish that the guest consumed the release. Its scope remains
closed. Historical/live run harnesses are preserved; future controllers should
use the maintained boundary above rather than copy the existence-then-parse loop.

Validation: `node test/test-control-file-channel.cjs` reproduces the former failure
with a handshake-controlled partial writer, then exercises the maintained session
against a fake child with split stdout and delayed short file writes. Negative
controls cover malformed complete data, IDs/schema, duplicate publication, guest
failure, timeout with late ACK, cancellation and scope closure. The test uses only
owned disk temporary directories, no emulator, game, retained-run inputs or box.
Also run `node test/test-atomic-json-channel.cjs` and
`node test/test-control-session.js`. Evidence: `control-ack-20261205T1022`.
