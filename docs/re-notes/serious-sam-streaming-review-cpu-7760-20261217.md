# Serious Sam exact streaming review, CPU7760

This is Windows 98 emulator CPU/performance engineering. Evidence is in
`scratch/runs/serious-sam-streaming-review-cpu-20261217T7760/`.
The existing7176/7236 sole-function1094 candidate remains unchanged and
unadopted. No candidate setup is repeated, no old endpoint or box is contacted,
and no old performance sample is reused. CPU7752 and CPU7704 remain closed.

Commit `682c88593` adds an explicit review option to the released exact store:
`decoder: 'memory', decoderMemoryBytes: 200 * 1048576`. It uses the installed
Node zstd dictionary API, with one bounded JS dictionary buffer, its native
copy, a128MiB maximum decoder window and bounded stream buffers. Each decode
has a finite deadline and joins the actual Node streams, including failures.
Its receipt identifies Node stream closure; it does not invent a subprocess or
pipe EOF. Omitted options retain the CLI path and all existing formats.

The consumer's reservation excludes the raw disk base only for this explicit
mode. For the actual dense production object that triggered7752, the base
reservation falls from7,745,536 bytes to zero; its consumer check consequently
needs65,536 rather than7,811,072 additional bytes. No dictionary pipe, RAM-backed
temporary file, sparse representation, normalized JSON, mask or omitted field
is used. Permanent bases and old object bytes remain unchanged.

**This is a review improvement.** Ingestion still materializes its bounded raw
donor for CLI compression and its independent CLI recovery proof. That real
temporary, full retention, subsequent recovery and production resource floors
remain mandatory for any future complete batch. These review results do not
prove complete60 fit.

After Spel's actual closure and the coordinator's handoff, the fresh corpus
scope independently compares every original byte and SHA for all378 completed
objects and all43 permanent bases. Every object reopens cold, with no decoded
cache. Node24.22.1/zstd1.5.7 is compared with the independently launched installed
zstd1.5.5 CLI. All843 original recipe, payload, base/group and store files are
rehashed unchanged. A selected dense production object additionally restores
to an exclusive new file, fsyncs, hashes and byte-compares before retirement.
The few exact immutable aliases needed for that new recovery custody are
charged to the scope and removed afterwards; no original is rewritten.

`corpus-v2/corpus.json.gz` retains the full per-object receipts and immutable
pins. Observed decoder-process RSS starts at59,838,464 bytes and peaks at
188,915,712; sampled maximum external/ArrayBuffer usage is43,178,918/40,876,454
bytes. The largest explicit decoder provision is150,757,376 bytes. The corpus
subscope reaches7,774,208 allocated bytes; the enclosing scope observes
7,929,856 bytes. These include the independent CLI reference's real disk base;
the memory review path writes no base. They are actual retained-corpus
measurements, not projections to future60 or CPU performance numbers.

The first corpus scope closes1 after23.4 seconds because this author's selected
new-path caller requests output outside the reopened old store's recovery
scope. The custody guard correctly refuses it. Its source, failure and actual
close/both EOFs/no-leak/lock receipts remain preserved. A separate corrected
scope reruns all378 objects from the beginning and passes; no partial result
fills its completion. The first bare-filename discovery check is also retained;
the corrected `test/test-evidence-exact-store.js` catalog path is discovered UNIT.

The maintained focused test passes legacy and memory recovery, native gzip,
literal unusual JSON, wrong bases, corruption, validly repinned truncation,
partial-output cleanup, memory/allocated-cap/disk-floor refusals, held-sink
deadline, consumer failure and actual producer interruption. The required
Node24 `flock /tmp/wine-build.lock bash tools/build.sh` passes. Its wall-budget
warning remains literal in the log; the actual build-budget gate passes.
All maintained-file and physical WAT input pins stay unchanged during the
build. These correctness scopes close0/both EOFs/no leaks and independently
reacquire all three released locks. Their finite allowance is12MiB including
the unchanged4MiB reserve, plus512KiB source, with fresh joint peer/RAM guards.

The first metadata-only batch caller rejects its own incorrectly equal
store/scope roots before reaching any allocation guard; that caller error is
retained separately. The corrected fresh preflight at22:39:21Z executes the
released allocation guard: the44MiB cap/4MiB reserve store check passes, but
the unchanged **production entry floor of2,100,000,000 bytes refuses** actual
free space1,890,709,504 bytes, a209,290,496-byte deficit. The production
continuous floor remains1,610,612,736 bytes. Generic store floors and closed7704
admission do not replace these production requirements. The44MiB cap is still
not asserted sufficient for complete60.

Disposition: **tested exact enabler published; fresh CPU batch not admitted**.
No new measured native/instructions/null/regression or raw state/API/GPS/PNG/
block gate runs, no second CPU lever is introduced, and no perf-suite result
or CPU adoption is made. Box ID/state/expiry/stop receipt are all null.
Git identities, relevant binary diffs, own helper patches, failures and recovery
receipts stay in the run. Documentation publication, Telegram delivery and
ownership release precede `result.json`, written last.
