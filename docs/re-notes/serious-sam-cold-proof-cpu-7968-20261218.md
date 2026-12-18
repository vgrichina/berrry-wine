# Serious Sam exact receipt producer, CPU7968 (2026-12-18)

The maintained receipt producer and complete cold codec correctness proof pass.
This supports Windows 98 emulator compatibility and performance evidence; codec
controls establish no guest CPU gain. Evidence lives in
`scratch/runs/serious-sam-cold-proof-cpu-20261218T7968/`. Prior 7940/7868 files,
failed processes and original 7704 corpus remain separate and preserved.

## Maintained change

`evidence-exact-receipts.cjs` stores optional literal JSON bytes in bounded gzip
frames, with durable publication, fresh bounded reads and quarantine of torn
publication. Unknown JSON fields and lexical bytes remain opaque. Its bounded
producer defers only independently proved non-base completions, commits permanent
bases immediately and requires a successful durable `finish()` before pending
receipts become readable. The implementation uses explicit object, byte and
memory bounds; failed producers cannot be resumed or retried.

The store supports bounded Node ingestion and recovery without raw disk targets,
checks its inline zstd frame envelope, joins source/codec streams, and obtains a
fresh physical admission at each actual write and short retry. Literal physical
writes use 64 KiB windows. `compareMany()` opens a fresh original source and
fresh target decoder per object. A CLI batch retains one bounded dictionary per
consecutive base, authenticates the encoded base and verifies every raw dictionary
byte before and after each target process. Node recovery also records dictionary
stream joins. The default 682c88593 manifest, recipes and payload bytes remain
unchanged when these options are omitted.

## Actual complete correctness proof

Production in the wholly new `full3-corpus` completed all 378 objects, 43 bases,
843 sealed original pins and 466 literal files, including the original 7812
journal. It independently proved 316,581,343 original encoded bytes and joined
782 source pipelines in 240.821 seconds. Original byte and physical inventories
were unchanged. The one combined 300-second run then timed out during CLI cold
verification. **That end-to-end throughput trial failed; it is not qualified.**

Under the coordinator's explicit fresh read-only investigation authorization,
`cold6-corpus` verified the entire immutable completed producer store from the
first object, in separate actual CLI and Node processes. Both passed: CLI
52.979 seconds; Node 24.055 seconds; supervised whole scope about 79 seconds,
exit 0, null signal, both EOFs and no leaks. Each reader independently reopened
all 378 originals, compared every encoded byte/count/SHA, reauthenticated all
843 pins, and independently enumerated and byte-compared all 466 original
JSON/journal files (2,618,140 literal bytes). Both preserved the completed
producer's entire byte and physical inventory. All source, decoder, dictionary,
stream and process joins were observed.

All 43 independent base objects were decoded among the 378 objects. Only 36
bases are referenced by the 335 dependent objects, requiring 36 CLI dictionary
reconstructions. Seven unreferenced base objects total 637 raw bytes. The earlier
`cold4` harness wrongly expected 43 dictionary reconstructions and failed after
its 378th CLI object; that failure is preserved, and cold6 repeated both readers
from the beginning. `full2` failed its literal enumeration (487 instead of 466),
and `cold5` refused entry before any runtime. Neither is counted as acceptance.

## Physical and source controls

Fresh per-write censuses charged both prior receipt roots, all six earlier CPU
roots, original 7704, 7940, every new 7968 scope and owned source/note costs.
Current peer reservations were sealed anew: Spelunky full 16 MiB preparation,
KKND retained six roots plus 2 MiB source/finish after explicit 104 MiB phase
closure, and root/Git reservations. No future release was credited early.

Cold6's complete planned own peak was 62,705,664 bytes against 62,914,560
(60 MiB); combined limit remained 184,549,376 (176 MiB), with a 4 MiB finish
reserve and actual 1.5 GB disk floor. Measured peaks were 57,008,128 own,
117,215,232 combined, 11,649,024 object class, 2,580,480 literal class, and
7,749,632 actual CLI dictionary bytes against its 8,167,424-byte quota.
Publication profiles retain each actual census and class/dictionary observation.
The failed full3 producer spent 131.249 seconds in 2,034 fresh syscall censuses.
A native traversal experiment was slower and was not adopted.

Only the failed full3's recoverable temporary dictionary was retired, after a
fresh original decode, every-byte/SHA comparison, actual joins and an fsynced
recovery recipe. Unique corpus evidence remains. Closed source/admission JSONs
are losslessly gzipped with independent byte/SHA checks and named recovery maps;
original 7940/7868 files were not modified.

Genuine focused-v3 passed under Node 24.18.1 in 69.521 seconds, including real
CLI/Node, resource and corruption controls, tracked unit discovery and default
682 byte identity. The locked Node24 full build passed in 22.981 seconds,
module SHA-256 `f9b0d18fd8f8bd3536da4b71f71f723995013d65021f60da9806885a7c1ac18a`.
Their exact maintained source/test hashes were reauthenticated before each
reader and publication; no changed source relies on an earlier test receipt.

## CPU continuation

CPU A/B is not yet measured. A fresh complete 60-row C/V/exact-byte-null batch,
both engines and original fixed work/branch clock, remains required. Native and
disassembly inspection and unchanged aggregate gates follow complete collection.
The original CPU entry guards remain unchanged. `cpu-input-authentication.json.gz`
records fresh immutable input/module/null/source authentication without executing
an engine, reading old measurement rows, contacting endpoints or creating a box.
`cpu-physical-draft.json` proposes a new smaller bounded streaming pipeline and
separate fresh admission; it is not a runtime grant or completion guarantee.
Box ID, state, expiry and stop receipt are null so far. No deployment or gain.

The maintained change was published as `3ec6a286010fbb27033f4f58d0b7b8ccf4ca1e1f`
with strict pull/push. CPU continuation uses the separate NEW namespace
`scratch/runs/serious-sam-cpu-ab-20261218T7968/`, with only 1 MiB source work
inside the current 2 MiB source/finish reservation. No old runtime was resumed.

`source-control-v1/terminal.json` and `proof.json` record an actual HTTP
backcopy control: six opaque files, 18 fresh responses with all finishes/closes,
all source end/close joins, four deferred receipt publications committed in one
durable bounded batch, then fresh Node decoding with every byte/count/SHA equal.
The unknown JSON fields and original gzip wrapper bytes survive. The process
closed 0/null with both EOFs and no leaks. Fresh upload/input pins, exact Git
recovery of two drifted helpers and original reviewer pins also pass. These are
source/storage controls; neither constitutes CPU or native performance evidence.

The new scripts defer original native/disassembly inspection until all 60
samples have been collected. They remain source WIP: the future complete-batch
object-class bound and actual production/custody qualification are not earned.
`runtime-refusal-v1/proof.json` verifies the entry gate actually rejects the
launcher before a lease, watchdog, store, box or API contact (expected 1/null,
both EOFs, no leaks). No runtime admission was created.

The fresh complete physical census is `physical-plan-v1.json`. It includes all
retained codec roots, every immutable CPU upload input and its directory costs,
new source/control files, current KKND64, Spel actual closure/future zero, and
root/Git reservations. With all immutable inputs conservatively included in the
176 MiB cohort, existing unique allocation is 212,922,368 bytes; including the
4 MiB finish and next-write bound exceeds 184,549,376 by 32,989,184 bytes. A new
44 MiB complete prospective CPU scope would require 258,633,728 bytes, exceeding
that limit by 74,084,352. At the measured live free space, remaining own/peer
reservations give 1,488,183,296 bytes, 11,816,704 below the unchanged 1.5 GB
floor. These current causes and the unresolved immutable-input cohort question
were posted to the coordinator for recovery/clarification; no exclusion, cap,
floor, deadline or original 2.1 GB CPU-entry waiver was inferred. The earlier
33-sample storage fixture is explicitly not a bound for future 60-sample data.

CPU timing, native V8/SpiderMonkey review and a gain claim remain unearned. Box
ID, state, expiry and stop receipt are all null; no box was created or contacted.
