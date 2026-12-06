# Bounded WARP gzip capture and recovery

Implemented toward T-797f7d86. `OutputBudget` reserves cumulative output bytes
before writes. A nonnegative safe integer supplies a local finite limit;
passing the same `OutputBudget` object shares the limit across sequential
capture, recovery and caller-owned writers **in one Node process**. There is
no persisted budget, IPC protocol or cross-process guarantee. Separate numeric
options construct separate budgets, so they do not establish a combined limit.
Omitting the option preserves existing behavior and the WARP/gzip file format.

```js
const fs = require('node:fs');
const Recorder = require('../../tools/wasm-replay/record.js');
const { OutputBudget, recover } = require('../../tools/wasm-replay/gzip-transport.cjs');

const outputBudget = new OutputBudget(64 * 1024 * 1024);
const recorder = Recorder.create({
  ...existingRecorderOptions,
  compression: 'gzip', file: capturePath, outputBudget,
});
// Use recorder.instantiate/mark normally, with the original complete input
// coverage. Finish capture before starting recovery with the same object.
// ... caller's ordinary recording work ...
recorder.finish();
const receipt = await recover(capturePath, newDirectoryReplayPath, {
  outputBudget, receipt: true,
});
// Optional caller metadata: reserve the EXACT serialized bytes before writing.
const bytes = Buffer.from(JSON.stringify(callerEndpointMetadata) + '\n');
outputBudget.reserve(bytes.length);
fs.writeFileSync(endpointPath, bytes, { flag: 'wx' });
console.log({ reserved: outputBudget.used, remaining: outputBudget.remaining });
```

The require paths above are relative to this note's directory; use paths
appropriate to the actual caller. Direct transport use is
`new GzipTransport(file, {outputBudget})`. Recorder's `outputBudget` is a
JavaScript API option; no new `test/run.js` CLI option is claimed. A raw recorder
with this option rejects before opening its output rather than ignoring it.

Capture charges every compressed member (including gzip framing) and the
serialized `.transport.json` manifest. Recovery charges each decoded chunk
before giving it to the output stream. `receipt:true` additionally writes and
charges `OUTPUT.recovery.json` inside the new recovery directory. The returned
JavaScript receipt itself does not write bytes. The separate recovery CLI is:

```sh
node tools/wasm-replay/gzip-transport.cjs recover \
  --log=R.warp.gz --out=NEW_DIRECTORY/R.warp \
  --output-budget-bytes=67108864 --receipt
```

Its budget includes decoded files, the optional saved receipt, and success JSON
on stdout. The stdout write happens after recovery: a budget refusal at that
point emits no success bytes, exits nonzero, and leaves the completed decoded
chain. Stderr diagnostics are outside this scope. A separate recovery CLI
process cannot share the recorder's in-memory budget; use the one-process API
for a combined capture/recovery cap.

Reservations never refund, including partial writes, syscall errors, fsync
errors and removal of failed recovery output. Sync short writes retry the
already reserved remainder without charging it twice. Recovery may reserve
buffered chunks that never reach disk after an error; this is conservative.
An over-budget reservation fails with code `WARP_OUTPUT_BUDGET` before writing
that buffer; previously written buffers can remain. This is a byte ceiling,
not an all-or-nothing transaction or a memory cap. A failed manifest attempt
can leave an empty/incomplete manifest, which recovery rejects. Failed recovery
removes only its newly created directory without restoring budget capacity.

The existing 1.5 GB free-disk guard remains separate. These options do not bound
logs, PNGs, snapshots, endpoint/global sidecars, arbitrary caller writes or
unrelated child processes. Those writers must explicitly reserve through the
same object (or have their own independently enforced limits). No task-wide or
multi-process storage ceiling is asserted by a recorder-only option.

Validation uses small generated modules and temporary disk fixtures only:

- 18 budget checks: highly compressible and incompressible actual Wasm
  recordings; multiple segments and gzip members; exact limits; one-byte-short
  member, manifest, decoded-chunk and metadata refusals; zero/partial/error
  writes; shared capture/recovery accounting; CLI stdout accounting.
- Decoded WARP byte equality with default raw recordings and strict FULL
  replay, including independent full export/import coverage, complete nested
  host inputs and an END-only write.
- Existing gzip suite: 24 checks, V8 15.7.57 and SpiderMonkey C158 strict FULL
  replay, both full-memory endpoints and every global across multiple instances,
  corruption negatives and ordinary replay CLI acceptance.
- Export-range suite: 11 checks; recorder construction/cleanup suite passes.
- `flock /tmp/wine-build.lock bash tools/build.sh` passes.

Evidence: `scratch/runs/replay-gzip-output-budget-20261207T0112/`.
Foreign recorder startup/cleanup, scanner, qualifier and test hunks were
preserved. Historical failures, rejected actions and AND parts were untouched.
No games, native profiles, benchmark boxes or heavy captures ran. This is
tooling compatibility engineering, not a measured optimization: CPU/FPS null;
box ID/state/expiry/stop receipt null.
