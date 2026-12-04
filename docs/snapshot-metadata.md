# Inspect checkpoint metadata without reading memory payloads

```sh
node tools/snapshot-metadata.js /path/to/checkpoint.wasnap
```

The JSON result contains `metadata` (the complete META object, including saved
base-module identity, execution configuration, batch and host schema) and an
explicit `verification` scope. This is checkpoint inspection only: it does not
compare those prerequisites with a proposed run, and performs no restore
validation. Actual restore must still perform all existing container,
fingerprint, schema and host-state checks.

The reader checks version-1 framing, safe lengths/offsets for every chunk,
exact trailer/end framing, exactly one META, its SHA-256, JSON, and the trailer
hash against the **declared** chunk digests. Other chunk payloads, including
MEMM, are skipped by position: they are **NOT verified**, read or decompressed.
A damaged skipped payload can pass this inspection. The trailer check does not
establish that those declared digests match their skipped payloads.

Only raw META (codec 0, as emitted by session saves) is supported. Compressed
META produces an explicit unsupported-codec error; use the full reader for it.
META is limited to 1 MiB, each chunk ID to 64 KiB, and the file to 100,000
chunks. IDs are skipped without allocating their contents; fixed headers and
META bound allocations. All lengths must be safe JavaScript integers. Reads
handle partial results and reject premature EOF. The descriptor closes on
success and failure. Inspect immutable regular files; this is not a file lock
or an authenticity guarantee against concurrent writers.

The shared implementation was extracted from `tools/perf-gate-job.cjs`'s
`snapshotMeta(file)`, which still returns just META to its existing callers.
That former internal reader returned at the first META and did not check later
framing, duplicates or trailer/end. Both entry points now use the bounded scan.
No restore verification was removed. `node tools/snapshot-part.js FILE META`
retains its default full chunk decoding and digest checks.

Finite authored small/sparse tests (no game files):

```sh
node --test test/test-snapshot-metadata.js
```

They compare META with the full reader, instrument reads across a sparse
memory payload larger than 4 GiB with META afterward, check truncation and
malformed framing, and prove that skipped corruption remains outside scope.
