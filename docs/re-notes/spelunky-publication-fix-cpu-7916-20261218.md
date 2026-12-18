# Spelunky publication prerequisites — CPU7916, 2026-12-18

Run: `scratch/runs/spelunky-publication-fix-cpu-20261218T7916`.
This is emulator capture engineering toward exact Delphi/GML folds and return
chaining on Classic and HD. Guest input, memory and binary observations concern
the emulator only. No genuine game, native replay, benchmark box or worker was
started. The inherited four-file DFOLD work remains byte-identical and unadopted.

## Change and actual controls

`tools/exact-publication.cjs` measures the complete gzip-member stream in a
bounded first pass, before destination creation. It admits the encoded bytes,
receipt/directory overhead and filesystem rounding, then compresses and writes
bounded chunks with fresh admission. It never writes a raw staging file. Exact
plain and encoded counts/SHA-256, fsync and verified recovery accompany the
artifact. Literal whitespace, unknown JSON fields and Unicode survive unchanged.
Recovery checks bounds and retained size before reading.

The new run's literal adapter applies this to endpoint work and scanner/CLI
reports. Its launcher/driver use the real maintained native-supervise path and
actual recorder, with two real scanner Workers. Large independent events stream
into separately admitted sidecars; every atomic frame is at most4096 bytes.
The existing32KiB event bound,64KiB metadata journal,16MiB plain and512KiB
encoded artifact bounds remain finite. Aggregate active stream future is charged
before opening another artifact. No report fields are selected or discarded.

Error serialization retains a reference graph of **all own descriptors**,
including non-enumerable and symbol keys, descriptor flags, native stack text,
undefined, bigint, special numbers, nested values, cycles and accessor function
metadata. Getters are not used to obtain arbitrary metadata. Function source
descriptors describe accessors; they do not recreate executable closures. The
first graph is captured once; later failures retain that same graph. In-process
cleanup also rethrows the exact original object.

Actual full launcher → driver → recorder controls:

| Control | Complete report JSON | Independent allocated bytes | Result |
|---|---:|---:|---|
| Authored large |1,901,729 B|40,960 B|Authentication, recorder and validation passed|
| Authored irreducible |263,873 B|143,360 B|Authentication, recorder and validation passed|
| Finite endpoint refusal |263,911 B|184,320 B|Expected failure; full report and first cause retained|
| Assertion metadata/cascades |263,873 B|196,608 B|Expected failure; full report and first cause retained|

The first two use `control-v3-*`; the corrected failure controls use
`control-v4-*`. Each independently completed the actual child await, both EOFs,
two scanner joins, observed PID/start absence and independent terminal publication.
Successful source and independent report paths compare every supplied JSON byte.
The metadata case preserves its first AssertionError through subsequent report,
scanner, source-exit, native game-receipt and wrapper-publication failures. The
inner failed native receipt remains unknown; the outer receipt is independent.

The endpoint failure control measures137,099 encoded bytes before opening the
destination and retains the actual census and shortfall in non-enumerable Error
metadata. This does **not** establish the historical game's missing shortfall.
Both success and failure controls use full authored reports with unknown fields.
The independent path exceeds the old single-event size without increasing it.

Eleven discoverable unit controls pass, including irreducible input, exact Unicode
and whitespace, pre-open whole/encoded refusal, exclusive writes, descriptor
graphs, incomplete/reordered streams, corruption and bounded recovery. The final
Node24 locked `tools/build.sh` passes in25.974s, with both EOFs, no leaks and all
tracked PIDs absent. Its module remains f9b0d18fd8f8bd3536da4b71f71f723995013d65021f60da9806885a7c1ac18a.

## Publication peaks and recovery plan

The initial source-only grant was1MiB; the coordinator subsequently admitted
authored controls only at3MiB TOTAL/120s, including earlier failures, owned
maintained source, journal, capture, report and terminal bytes. Source plans
include all overlapping publication classes and unit temporary output. Actual
per-publication censuses and complete encoded preflights are retained in
`verified-controls-and-plan.json.gz`, with physical independent-report totals
above. Process RSS peaks were not measured; these are filesystem publication
measurements, not performance or memory-acceptance claims.

The retained genuine START-work is27,630 literal bytes /28,672 allocated bytes.
The new encoder measures7,883 bytes /8,192 allocated bytes, plus a separately
charged recovery receipt. This is measured storage recovery, not an estimate of
the missing MARK or full genuine report.

Before another original, census **all** frozen retention and reserve the complete
remaining START/MARK/actualEND work, Host/snapshot, WARP/payload, raw-global,
scanner/CLI report, source-exit, driver, diagnostic and terminal futures. Include
recovery receipts, overlapping pending files and4KiB rounding. Keep the existing
TOTAL, deadlines and joint free-space floor. Refuse before recorder creation if
these futures do not fit. Before each logical publication, measure its complete
encoded representation and admit it before opening anything; charge actual
retention and active stream futures on every encoded write. Compressed logical
files must be read through the recovery adapter, never assumed to exist raw.
Only actual custody/EOF/joins/quiescence permit the terminal transition.

The frozen four-root capture census is54,439,936 bytes before the external dated
note. The old52MiB combined limit leaves only86,016 bytes, already less than one
512KiB report reserve. **That original layout remains inadmissible.** No frozen
artifact was rewritten, reclaimed or moved, and no old limit was raised. A fresh
queue handoff must provide a concrete complete fit; these controls do not grant
another game run or prove the Classic300/301 or HD26000 route fits.

## Preserved failures and limits

The first outer control failed after its large child phase passed because the
recorder recovery receipt lacked `logical`; the receipt writer was corrected.
The second outer control failed on a temporary-directory cleanup/census ENOENT;
the new guard restarts a fresh census a bounded number of times, without caching
admission. The third outer control passed its large/irreducible/finite-failure
child phases but armed the metadata receipt fault during authentication. The
fresh fourth scope restricts that fault to the later game receipt. All earlier
failed scopes and source preimages remain retained, with their original failure
status. A read-only verifier initially demanded a recorder-close failure that
did not occur; corrected verification requires only the observed later failures.

Final recovery verification authenticates33 retained old evidence identities
and all four inherited DFOLD hashes. Git plus the owned additions patch recover
the source; no source-tree archive or duplicate game/module was made. The lost
genuine report, historical MARK shortfall and older7852 cause remain UNKNOWN.
Full Classic300/301 +HD26000 exact A/B, V8+SpiderMonkey disassembly and quiet
instructions remain outstanding. No adoption, gain or gameplay claim follows.
Box ID/state/expiry/stop receipt are all null.
