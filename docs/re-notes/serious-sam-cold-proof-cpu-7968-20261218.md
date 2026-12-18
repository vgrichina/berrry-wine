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
