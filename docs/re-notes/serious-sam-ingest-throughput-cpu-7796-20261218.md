# Serious Sam ingestion throughput, CPU7796 (2026-12-18, closed unadopted)

Windows 98 emulator compatibility and performance engineering. Evidence:
`scratch/runs/serious-sam-ingest-throughput-cpu-20261218T7796/`.
The single fresh full-corpus attempt failed after 37 durable objects. No full378
throughput proof, implementation adoption, code commit or conditional build follows.
CPU7784's old 69/293 partial stores and failures remain retained and unqualified.

## Authenticated source and bounded change

Before editing the released helper/test WIP, CPU7796 authenticated both exact
source pins and `unadopted-code.patch.gz` against `c84bde1c1` using CPU7784's
`source-recovery.json`. Neither owned source path occurs in Spel's frozen
628-file manifest. Source preparation touched no pinned dependency, parked
Host/authority WIP or shared build output. There were no workers or worktrees.

The retained 293 receipts record 81.58 seconds in compression and 46.72 seconds
in recorded decompression operations; overlapping stream durations are not a
total CPU attribution. One metadata-only walk visits 1,432 entries and 385
directories. Those originals require at least 7,222 separate 64 KiB cold
recovery writes across CLI and Node. Source inspection finds repeated whole-scope
allocation walks in both Store.writer and the run-level physical write guard.
Dictionary recovery was measured separately and was not cached or removed.

The bounded opt-in `writeBatchBytes` accepts multiples of 64 KiB through 1 MiB.
It combines small output chunks and checks whole physical allocation and the
real disk floor at actual file open/write/writev, after queueing. It never grants
an allocation lease while buffering. It preserves codec input, identity meters,
independent dictionary recovery, new-source proof, deadlines, actual joins and
quarantine. Eight batch lengths are reserved for queues and in-flight writes.
Large accepted upstream chunks pass through without another copy or an unbounded
split queue; existing meters still bound them. Omission retains legacy bytes.

## Focused proof and runtime disposition

After coordinator's concrete 01:18:59 handoff and independent verification of
Spel's actual closure, both EOFs, all four scanner joins, progress close and PID
absence, the focused phase passed on Node 24.22.1 / zstd 1.5.7. The existing
unit test is discovered in the unit tier. New controls cover actual short writes
with a cap change before retry, corked writev, empty/remainder/large chunks,
peer growth, disk floor, identity failure and memory admission. Existing sink
abort, delayed close, deadline and quarantine controls remain active. Published
`682c88593` default manifests, recipes and payloads compare byte exact for raw,
gzip and dictionary cases.

A fixed-work control uses identical 1,048,593 opaque bytes and 256 metadata files:
whole-scope Store checks fall from 17 to 3, with 9,467 versus 1,839 lstat calls
and identical physical allocation and recovered bytes. Shared-box wall/CPU
figures are diagnostic only. This proves the guard-work mechanism, not complete
corpus throughput or a final CPU gain.

The ONE new attempt began from START with a fresh store, all378 objects/43 bases,
independent fresh source streams, separate cold CLI and Node every-byte/SHA
recovery, unchanged 300-second deadline and original physical payload ceilings.
The pre-admitted whole ceiling was 128 MiB including every old CPU7784 retained
allocation. The complete storage derivation and 743.55 MiB RAM derivation
(including the extra 8 MiB batch queues within a 768 MiB provision) are retained.
Actual pre-write guards freshly walk both old and new roots. All three emulator
slots, entry/continuous RAM floors and the real 1.5 GB disk floor were enforced.

At 01:21:07.638 the child exited 1, after 37 durable proofs. Object
`e3bc61286ade6172395c22eb5664cead2db088b4d922f3e2be94a4d50af8ebfb`
had exactly the census's 1,298,891 encoded bytes, but 1,306,624 physical bytes
against a 1,302,528-byte ceiling. `filefrag` reports nine extents. Extent metadata
is the supported explanation for the extra 4,096 allocated bytes; this is not
the previously proved Node double-finalization extra9B. The census's rounded
encoded length was insufficient as a physical per-object ceiling. The guard
correctly refused qualification; the whole cap and floor were not exceeded.
No bound was raised, no data/decoder/comparison/diagnostic was omitted and no
retry, partial-store resume, deadline extension or conditional build occurred.

The durable prefix records 8.55 seconds of run-level whole-union walk wall time
and 8.04 seconds of main-thread walk CPU, versus 0.59 seconds of Store check
wall time; it contains no dictionary-backed objects yet. These overlapping
prefix diagnostics cannot establish a full-corpus cause distribution. Throughput
remains unproved despite the focused reduction in guard work.

Both phase receipts have actual closure/EOF, no leaked processes, every tracked
PID absent and all three outer lock reacquisitions successful. All843 historical
pins were independently checked against the sealed original inventory again
and remain unchanged. CPU7784 terminal custody contains the same 1,432 entries
and 29,704,192 allocated bytes; the early failure did not earn the planned final
full-inventory before/after comparison. No old partial result is promoted.

The helper and test remain UNCOMMITTED UNADOPTED WIP, including the authenticated
CPU7784 changes and this one bounded change. Exact final source pins and a
binary Git patch against `c84bde1c1` are retained in `source-recovery.json` and
`unadopted-code.patch.gz`; helper patches and actual failure objects remain.
Only this dated disposition and its index are published. No game, box, fresh60,
candidate1094 adoption, cleanup or final performance claim occurs. Box ID,
state, expiry and stop receipt are null.
