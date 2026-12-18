# Serious Sam physical allocation bound, CPU7804 (2026-12-18, closed unadopted)

Windows 98 emulator compatibility and performance engineering. Evidence lives in
`scratch/runs/serious-sam-physical-bound-cpu-20261218T7804/`.
The single complete-corpus attempt failed its unchanged 300-second deadline
after 351 durable proofs. The transport remains unqualified and unadopted.
CPU7796's 37-object failure and CPU7784's 69/293 partial
stores remain retained and unqualified.

CPU7796's exact binary Git patch against `c84bde1c1` and both released source
pins were authenticated before preparing the new patch. `origin/main` was
synchronized without changing peer WIP. H3 acknowledged that the two maintained
source paths are outside its effective pinned Git source view. No shared outer
dependency or captured input was changed.

The retained failed payload is exactly 1,298,891 bytes with SHA-256
`15c640a0d55179bcc303ca297fe28fe202aa144c6b2c3bb6c285b2d77b880528`.
Its 318 data blocks require 1,302,528 bytes, but `st_blocks` records 1,306,624.
Read-only `debugfs` inspection proves the additional extent-tree block ETB0
16563969, alongside the same nine extents reported by `filefrag`. This confirms
filesystem metadata as the precise cause of the 4,096-byte discrepancy.

The new exported planning helper is explicitly limited to ordinary ext4 files
with 4 KiB blocks and no bigalloc. It reserves six blocks per rounded data
block, plus one external-attribute block: one data block and up to five metadata
nodes per single-block extent, without assuming packed nodes or contiguous
allocation. The [kernel extent-tree documentation](https://cdn.kernel.org/doc/html/latest/filesystems/ext4/ifork.html)
describes its inode root and maximum five external levels. A read-only filesystem
superblock check confirms these prerequisites on this box. The envelope does not
replace actual inode-block walks or the real free-space floor; global inode
tables, allocation bitmaps and journal are covered by real `statfs` admission
and the retained finish reserve.

All 378 inherited rounded encoded ceilings remain separate from physical
allocation ceilings, retaining the permitted optional final-frame headroom. Their
physical payload envelope totals 61,857,792 bytes, replacing the insufficient
10,051,584-byte rounded-data census. The admission calculation was
129,339,392 bytes before all retained old 7784/7796 allocations, preparation and
finish metadata. The admitted whole ceiling was 176 MiB including those old
scopes, with the original 300-second full-corpus deadline and 768 MiB RAM
provision. There is no dictionary cache, partial resume or smaller corpus.

Final review found that this complete admission calculation still inherited
rounded-data allowances for the raw recovery output (14,430,208 bytes) and CLI
dictionary temporary (7,745,536 bytes). Applying the same packing-independent
extent envelope to both yields a 240,226,304-byte fresh-scope calculation and
274,628,608-byte whole calculation, exceeding the admitted 176 MiB. This is a
post-failure review, not a new admission or cap increase. The corrected payload
bound and actual whole-scope enforcement do not establish a conservative
complete-scope physical proof. The captured admission bytes are preserved in
`physical-bound.json`; the limitation is recorded in `whole-bound-review.json`.

After H3's actual process/worker closure, both EOFs, all tracked PID absences,
all three lock releases and its explicit phase-boundary ACK were independently
reviewed, the focused phase passed on Node 24.22.1 / zstd 1.5.7. A new temporary
filesystem control wrote the failed payload's same bytes with fragmented
allocation: eight extents and an actual external extent-tree block reproduced
exactly 1,306,624 physical bytes. Its complete-scope cap and real disk-floor
refusals passed. The fixture was removed after inspection. Tracked unit controls
cover extent metadata, invalid bounds and whole-scope refusal; the existing
short-write retry, writev, peer growth, disk floor, identity, memory, deadline,
stream-close and quarantine controls passed. The test is discovered in the
unit tier. Published `682c88593` default manifests, recipes and payloads remained
byte exact for raw, gzip and dictionary cases.

The ONE fresh corpus began from START at 01:37:58.736 UTC. Its 300-second
deadline caused SIGTERM; the actual process closed at 01:42:58.766 and the
supervisor finished at 01:42:58.770. The 351 durable journal rows each retain
independent NEW-source byte proof, separately cold CLI and Node original-byte
and SHA recovery, actual stream joins and physical payload checks. Two durable
payloads used metadata beyond rounded data, and both fit the conservative
physical envelope. Object 352 is retained incomplete. There is no full378
qualification, partial resume, retry, deadline extension, conditional build or
code adoption. The original source pins remained unchanged during the phase.

The durable prefix records 107.42 seconds of task-level allocation-walk wall
time and 103.99 seconds of associated main-thread CPU, plus 26.30 seconds of
Store-check wall time and 28.27 seconds across 2,176 recorded dictionary
recoveries. These overlapping prefix diagnostics do not establish full-corpus
CPU attribution or a performance gain. Fixed same-byte/metadata controls still
reduce Store checks from 17 to 3; that focused mechanism proof is insufficient
for transport qualification.

The process scope closed with both EOFs, no leaks, all 246 tracked PIDs absent
and all three outer lock probes successful. The observed fresh-scope peak was
27,561,984 allocated bytes; the launcher observed free space no lower than
1,678,946,304 bytes. No whole-scope cap or disk-floor waiver occurred. At runtime
release, fresh retention was 15,994,880 bytes; old CPU7784 and CPU7796 retention
was 33,275,904 bytes. All payloads and failures were frozen; remaining finish
metadata was limited to 8 MiB beyond that actual census.

Independent terminal inspection verified all 843 historical pins against their
original sealed inventory, all 1,432 old CPU7784 entries against the retained
terminal inventory, and every one of CPU7796's 210 files plus its independently
sealed result. No historical partial store is promoted. The failed runtime did
not earn its planned complete before/after old7796 inventory comparison.

The two source paths remain uncommitted UNADOPTED WIP, including the inherited
CPU7784/7796 implementation. Exact final pins and a binary Git patch against
`c84bde1c1` are retained in `final-unadopted-source-recovery.json` and
`final-unadopted-code.patch.gz`; run helper recovery patches and the incomplete
store are retained. Only this dated disposition is published. No shared build
output was changed by this task.

No game, full60, quiet box, performance gain or candidate1094 adoption is granted
by this transport task. The Serious Sam CPU goal remains open. Box ID, state,
expiry and stop receipt are null.
