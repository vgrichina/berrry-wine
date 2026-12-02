# Closed native-evidence streaming retention — 2026-12-02

**The original Pharaoh 30-trial cohort remains incomplete: zero new trials,
no box allocated.** The authorized fallback is implemented and tested in the
existing `tools/wasm-replay-profile.cjs` collector. Evidence is in
`scratch/runs/20261202-census-streamed-cohort/`.

## Admission

Initial actual available space was 1,636,450,304 bytes, only 76,450,304 bytes
above the 1,560,000,000-byte runtime guard. The newly authorized 100,000,000-byte
retention allowance is a maximum, not a reservation or evidence that the full
cohort fits. Reserving that allowance plus safety requires more space than was
available. A smaller whole-cohort bound is not established by the prior
single-profile measurements in [the bounded-launch report](census-bounded-launch-20261202.md):
V8 compression was incomplete and cross-process reuse was unmeasured. This is
not a claim that the cohort cannot fit under 100 MB or in available disk.

No remote command, key access, old endpoint contact, engine/game run, new
recording or Heroes III work occurred. No rejected action was retried.
The supported Boat command timeout remains 1–600 seconds; this work did not
exercise remote launch. The Boat skill and original SM/native-observer notes
were read before deciding against allocation.

## Maintained improvement

`packClosedEvidence(config)` and CLI `retain CONFIG.json` accept an explicit
list of **closed** files with logical paths, actual source paths, byte counts
and SHA-256 identities. The caller must wait for collection and postprocessing
to close and enumerate every required artifact. The helper does not choose
exclusions, delete originals, qualify native ranges or declare a cohort complete.
Both original FULL observers, END/count gates, engine custody and native
PID/index/address/module binding remain unchanged.

Files are read in 256-KiB chunks, hashed and gzip-compressed serially. Exact
identical chunks are stored once across all files/trials. Every logical file
keeps its complete ordered chunk list, size and original hash, including empty
files and unique sample/metadata files. This is exact byte deduplication: it
does not normalize native addresses/PIDs or assume that separate ASLR runs
produce identical chunks. Actual cross-trial native-range savings remain
unmeasured.

The planning pass counts compressed bytes without retaining compressed or raw
part files. The emission pass rereads unique source chunks, checks their hashes
and streams their compressed bytes to one task-owned temporary archive.
Buffers contain one raw/compressed chunk at a time, plus bounded manifest and
reference metadata (8-MiB manifest, 100,000 chunk references, 10,000 files).
There is no raw duplicate extraction or subprocess compressor. The packer
checks the exact planned archive size against the explicit cap (maximum
100,000,000 bytes), reserves that size plus 4 KiB above the disk guard, and
rechecks actual free space before writes and publication. The default guard is
1.56 GB and cannot be configured below the 1.5-GB hard floor. A finite deadline
covers planning, emission and verification.

Before publication, `verifyRetainedEvidence` reads the whole archive, verifies
each compressed and raw object, reconstructs **every file into its digest**,
and checks every file size/hash. A non-overwriting hard link publishes the
verified archive on the same filesystem; the temporary name is removed on
success or failure. Source files are never removed. Truncated, corrupt,
changed, over-cap or low-space inputs fail without publishing a partial.
For a later download, use CLI `verify-retained CONFIG.json` with the remote
verified `expectedBytes` and `expectedSha256`, then compare the entire returned
manifest with the independently enumerated required artifacts before STOP.
An archive verification alone does not establish that enumeration is complete.
No remote transfer integration or evidence-before-STOP lifecycle was exercised
in this task.

Example pack configuration (identities must be actual values, not placeholders):

```json
{
  "files": [
    {"path":"sm-sampled-1/start.jitdump", "file":"/bench/results/sm-sampled-1/start.jitdump", "bytes":12582912, "sha256":"ACTUAL_SHA256"}
  ],
  "output":"/bench/closed.wce",
  "maxBytes":100000000,
  "guardBytes":1560000000,
  "timeoutMs":120000
}
```

This abbreviated example is not a cohort manifest. Verification config is
`{"file":"/local/closed.wce","expectedBytes":ACTUAL_SIZE,"expectedSha256":"ACTUAL_SHA256"}`.

## Format and recovery

Git archives the implementation and test. Version 1 archives start with the
8 ASCII bytes `WARPCE01`, a little-endian uint32 JSON length, and that many
UTF-8 manifest bytes. The manifest contains `version`, `chunkBytes`, `files`
and ordered `objects`. Starting at offset `12 + JSON length`, each object is
an independent gzip stream of `gzipBytes` bytes. Its compressed hash is
`gzipSha256`; its original size/hash are `bytes`/`sha256`. Accumulate these
lengths to recover each object's offset. For a selected logical file, read and
gunzip the objects named by its ordered `chunks` into a caller-selected safe
output path; verify its final `bytes` and `sha256`. Do not interpret logical
paths as extraction destinations. The authored test implements independent
full recovery directly from this format, without calling the maintained
verifier and without raw extraction.

## Validation and limits

Authored closed-file controls pass: repeated endpoints, cross-file chunk reuse,
unique samples/metadata, empty files, independent complete recovery, destination
collision, wrong source hash/size, mutation between planning/emission, symlink
and nonregular refusal, cap, deadline, initial/mid-write disk guard, wrong
archive identity, truncation, corruption, trailing data and partial cleanup.
The old collector fails the new test because the retention API is absent.
The five-file **authored fixture**, not a game cohort, represents 1,014,469 raw
bytes as 481,181 unique raw bytes and a 273,807-byte verified archive.
These are storage-test results, not CPU measurements or an original-cohort bound.

Existing profile/boundary/ACK, native observer and postprocessor suites pass.
`flock /tmp/wine-build.lock bash tools/build.sh` passes under the owned finite
180-second disk guard; minimum sampled free space was 1,593,749,504 bytes.
The build's wall-time warning reflects the shared host; no performance result
is inferred. No optimization, modified replay, observer weakening, sample
subset qualification or CPU ranking is claimed.

Next cohort admission still requires a whole 30-trial bound covered by actual
free bytes, logs and safety, followed by five original trials per mode per
engine with exact actual native identities and BOTH FULL state. This helper
provides a tested retention mechanism; it does not supply those missing trials.

Box ID/state/create/expiry/watchdog/STOP receipt/delete are all **null**.
No box was created or stopped. No worker, deployment or automatic-review
rejection occurred. Source Git/diffs, authored-test logs, original Pharaoh
pin checks, build receipts and final manifests are retained; `result.json`
is written last. Ownership is released after explicit own-path publication.
