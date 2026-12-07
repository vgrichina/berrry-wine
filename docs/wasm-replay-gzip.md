# Low-disk WARP recording: gzip transport

For **new** recordings, add `--replay-compression=gzip` and choose a new output
path, for example `--replay-record=R.warp.gz`. All existing recording options,
including snapshot/window selection, sync and segmentation, still apply. The
JavaScript recorder API accepts `compression: 'gzip'`. Omission keeps the
ordinary raw writer. This is a transport around unchanged WARP v3 bytes;
there are no import/global remaps, memory reductions or qualification changes.

The writer compresses at most 1 MiB at a time with the same standard gzip
codec used by closed-evidence retention. It writes concatenated gzip members
directly to `R.warp.gz`, `R.warp.gz.s1`, etc. No complete raw initial snapshot
or raw segment is staged on disk. The existing 4 MiB recorder word buffer
remains bounded; compression adds one bounded gzip result and codec state,
with synchronous writes rather than an unbounded async queue. Segmentation is
still based on **decoded** bytes, with the original event boundaries and
linkage. The writer supports at most 10,000 segments and checks a 1.5 GB free
disk floor before each compressed write. Concurrent writers can change free
space after a check; this is not a filesystem reservation. Compression does
not guarantee that any particular capture fits.

Successful `finish()` writes `R.warp.gz.transport.json`: ordered segment sizes
and SHA-256 identities for both compressed and decoded bytes. Keep it with
**every** compressed segment, the exact recording module, and the original
`.globals.jsonl` and recording report sidecars. Missing/partial manifests,
corruption and truncation refuse recovery. Incomplete files are diagnostic
only; use a new recording path after failure. The opt-in writer refuses
existing files instead of replacing captures. Raw `--replay-page-hashes`
diagnostic dumps and legacy v2 recording are deliberately refused with gzip.

## Direct compressed replay in Node, V8 and SpiderMonkey

Node can replay the transport directly without creating decoded files:

```sh
node tools/wasm-replay.js replay --log=/captures/R.warp.gz \
  --log-compression=gzip --engine=node --hash=full \
  --wasm=/captures/EXACT-RECORDING-MODULE.wasm
```

This uses the existing replay core, with the original memory, globals,
imports, exports, fingerprints, SEG sequence and END checks. The reader
verifies compressed SHA-256 before decompression, then exact decoded size
and SHA-256, WARP/WSEG linkage and terminal framing before returning each
segment. Concatenated standard gzip members are accepted; incomplete
transports and mismatched identities fail. The decoded files are never
written, and source files are never changed.

Both compressed and decoded sizes of **every** declared segment must fit
`--gzip-max-segment-bytes=N` (default 134217728, maximum 536870912). The
manifest is capped at 4 MiB and 10,000 rows. File reads and decompression
are bounded by their exact declared sizes; the output limit is enforced by
zlib during decompression. Choose segmentation when recording to fit this
RAM limit. A default 256 MiB recording segment can exceed the direct
reader's default, so set a suitable explicit limit for that capture.

The reader decodes a whole segment synchronously in bounded RAM. This is
not event-streaming decompression: allow for compressed input, zlib buffers,
decoded segments, the initial segment retained by replay, and the guest
memory/instances. The API is
`createGzipReader(file, {maxSegmentBytes}).segment(index)` in
`tools/wasm-replay/gzip-reader.cjs`; indices must be consumed in order,
starting at zero. Create a new reader for every repetition. The reader
writes nothing and consumes no output budget. Callers must still charge
their own persisted receipts/logs to the same output budget used by their
other writers; raw recovery's decoded writes remain fully charged.

V8 and SpiderMonkey also accept `--log-compression=gzip`:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/wasm-replay.js replay \
  --log=/captures/R.warp.gz --log-compression=gzip --engine=d8 --hash=full \
  --wasm=/captures/EXACT-RECORDING-MODULE.wasm
```

Use `--engine=sm` for SpiderMonkey. Shells use their real synchronous
`readline()` API; they do not have Node zlib. A Node transport host first
verifies the entire compressed chain in bounded RAM before launching the
shell, then rechecks each requested segment against the same pinned manifest.
It sends verified bytes over a private anonymous stdin pipe, as bounded
16 KiB hex chunks with segment index, exact length and terminator checks.
No raw capture or encoded capture script is written to disk. The native
reader releases completed segments; allow for guest memory, codec workspace,
one compressed plus one decoded host segment, a decoded shell segment and
transient GC copies. The segment cap is a per-buffer bound, not a process RSS
limit. Source changes fail authentication on the replay read.

Native gzip success requires normal child exit, both output EOFs, all declared
segments consumed and a complete transfer protocol. The transport has a
900-second child deadline and 1 MiB limits on each output stream. Use the
normal native supervisor and weighted emulator slots to bound the complete
command, including preflight. Preflight checks bytes/framing; unchanged replay
core checks event semantics. JavaScriptCore and wasm2c still require explicit
recovery; no raw gzip support is claimed for them.

For native gzip, `procUserMs`/`procSysMs` use wait4 around the transport host
and its waited native shell, including preflight, decode, transfer, compilation,
restore, tier-up and verification. Results label
`cpuScope: transport-host-and-native-shell`. Uncompressed native callers retain
their existing shell process scope. Comparing these scopes does not establish
an optimization: equivalent accounted work and quiet-host repeated samples
remain required. Neither replay timing nor the diagnostic CPU counters here
qualifies a shared-host run as a performance benchmark.

CLI success checks crossings and
the final FULL memory hash; both-endpoint memory/global qualification still
needs the existing observer and independent capture expectations. Neither
the transport reader nor CLI success establishes game-window duration,
perf-suite readiness or a CPU measurement on a quiet host.

`node test/test-wasm-replay-gzip-reader.cjs` uses authored synthetic captures
to check direct CLI replay, both full-memory/every-global endpoints, nested
crossings, input and END-only writes, multiple members/segments, bounded
size refusals, SHA failures, truncation and strict END handling. It creates
no raw expanded files and reads no retained runs.

`node test/test-wasm-replay-native-gzip.cjs --native` requires both installed
native shells and covers compressed replay, all memory/global endpoints,
nested imports, 288 input bytes, END-only mutation, preflight refusals and
normal/failing child closure. Without `--native`, only generated offline and
transport-failure cases run. `--out=NEW_DIRECTORY` retains small fixtures.
Tests read no retained runs. Acquire an emulator slot before native tests.

## Explicit file recovery for other consumers

Consumers without the pipe transport need explicit recovery. Copy the compressed chain and manifest to
a machine/filesystem with room for its decoded size plus the free-space floor
and replay working space. Run the following from the repository root, using
a destination directory that **does not exist** (its parent must exist):

```sh
node tools/wasm-replay/gzip-transport.cjs recover \
  --log=/captures/R.warp.gz --out=/roomy/new-recovery/R.warp
node tools/wasm-replay.js replay --log=/roomy/new-recovery/R.warp \
  --wasm=/captures/EXACT-RECORDING-MODULE.wasm --engine=d8 --hash=full
node tools/wasm-replay.js replay --log=/roomy/new-recovery/R.warp \
  --wasm=/captures/EXACT-RECORDING-MODULE.wasm --engine=sm --hash=full
```

Recovery streams with bounded buffers, checks both identities and sizes for
each segment, WARP/WSEG fingerprints, SEG sequence and terminal END. It removes
its newly created destination directory on failure. It never deletes or edits
the compressed source. Only a successful `complete: true` receipt establishes
byte recovery; normal strict replay must then succeed on each engine. Continue
to use the original boundary sidecar and the existing both-endpoint observer
for full-memory/every-instance/every-global qualification. Recovery does not
qualify a capture, generate endpoint expectations or bypass ABI checks. In
particular the historical `heap_oom_trace` two-parameter versus four-parameter
change and 4411 versus 4412 globals remain incompatible.

Recovery creates only the decoded segment chain. It does not copy or rename
the recording report or `.globals.jsonl` sidecar; keep their original paths
when configuring the endpoint observer, or copy them explicitly if moving the
recovered capture. The ordinary `replay` CLI checks crossings and the recorded
full-memory hash; its successful exit alone does not establish both endpoint
global checks. Keep the recovered directory until every replay/observer child
has exited, then remove only that temporary directory. Retain the compressed
chain, manifest, exact module and original sidecars for later recovery.

`node test/test-wasm-replay-gzip.cjs` generates small temporary synthetic logs,
proves byte equality with the default writer, recovers segment chains, and
uses the existing full-memory/global endpoint observer and ordinary replay CLI
on installed V8 and SpiderMonkey shells. It covers both endpoints, all mutable
global types, two initial instances and a third created during the window,
segments before every event, corrupt/truncated/missing data and foreign linkage.
It reads no retained runs and removes its generated files on exit. This is
correctness/tooling support, with no CPU or game compatibility claim.

The test uses `WARP_D8` and `WARP_SM`, with the same jsvu defaults as replay.
It prints `UNSUPPORTED absent engine` and skips a missing shell, so exit zero
alone does not prove both-engine coverage. Require the endpoint and ordinary
CLI `PASS` lines for **both** `d8` and `sm`, and both engine versions in the
final JSON receipt. Set `TMPDIR` to an existing task-owned disk directory to
keep the test's generated files and the CLI's temporary shell/compiler files
within one staging scope; successful completion removes those temporary files.
