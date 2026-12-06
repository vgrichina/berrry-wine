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

## Verified recovery and replay on V8 and SpiderMonkey

Shells do not decode gzip directly. Copy the compressed chain and manifest to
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
