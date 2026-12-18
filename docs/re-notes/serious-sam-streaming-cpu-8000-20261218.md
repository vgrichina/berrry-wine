# Serious Sam streaming CPU replay, CPU8000 (2026-12-18)

This continues the existing sole-function1094 candidate measurement for Windows
98 emulator compatibility and performance. The fresh evidence root is
`scratch/runs/serious-sam-cpu-streaming-20261218T8000/`. The 7968 cold correctness
proof and published maintained codec tools remain their original scope. The
original combined300 trial remains failed and is neither rerun nor relabelled.
The preceding [7968 cold-proof note](serious-sam-cold-proof-cpu-7968-20261218.md)
and maintained tools published at `3ec6a2860` supply the source pipeline and
recovery foundation. This task changes run-local ingestion/custody/review
orchestration and publishes this dated note; it makes no maintained emulator or
codec source change.

The fresh `fresh-v4/` batch completes all60 samples and passes the original
production exactness, measured-native/disassembly and instruction gates. Every
candidate observation is below every control and null observation in its group.
Each median saving exceeds the absolute control/null median shift and every
arm's maximum-minus-minimum spread. Counts below are retired user instructions
(`instructions:u`), not elapsed time, frame rate or a broad corpus result.

| Engine / counter coverage | Control median | Candidate median | Null median | C minus V | Reduction |
| --- | ---: | ---: | ---: | ---: | ---: |
| Node V8 / all (full) | 568424799676 | 568179664835 | 568424435210 | 245134841 | 0.0431253% |
| Node V8 / main (active) | 566762032124 | 566518729342 | 566764407349 | 243302782 | 0.0429286% |
| SpiderMonkey / all (full) | 876564364089 | 876076901699 | 876564400589 | 487462390 | 0.0556106% |
| SpiderMonkey / main (active) | 876564554976 | 876077664072 | 876564455334 | 486890904 | 0.0555454% |

Each cell has five fresh samples per arm in the original fixed order. The full
60 rows and all spreads remain in the byte-preserved `fixed60-gate.json`
representation; its adjacent recovery pointer resolves the literal report.
`complete60-before-native-review.json` records complete identity and original
state/work verification before native review begins. The20 original native
review reports then pass before the aggregate gate runs. No source or codec
control contributes a timing row. The candidate is not adopted into emulator
source by this task; broader corpus qualification remains separate evidence.

The quiet machine exposes four AMD EPYC cores under KVM. The measured Node is
v24.18.1, V8 13.6.233.17-node.50; SpiderMonkey is JavaScript-C163.0 from the
official163.0b3 Linux jsshell archive. The separately installed standalone V8
16.2.49 supplies no measured rows. Linux perf6.8.12 collects the counters. Exact
`lscpu`, engine version output and executable SHA-256 pins remain in the setup
environment artifact, retained through `store/phases/setup/attempt-0/backcopy.json`.

The original measured module is SHA-256
`a79df464bfc9b17ff5544e78e1d3b52896409c3f635b82b3593103c640465a07`.
Control and exact-byte-null are both
`7712222ef9379cc58279ba2c648f8ab67052bbe376ce87543016195cc06b1fc1`;
candidate is
`6779c73449d3754e7d92892c72e56dc8d469ca1dd7cc56e984bd7d193e01ee11`.
Only function1094 differs. The shared non-code SHA-256 is
`b56c88eb40fa121e22bf50d8577a0d25482d63da14c17f54b2fd90c05a030968`.
This changes replay helper code solely to investigate Windows98 emulator
compatibility and performance.

All30 measured Node processes retain both native tiers: Liftoff entry
instructions19→15, memory instructions11→9 and image9664→9600 bytes; hot
TurboFan entry11→10, memory5→5, image8896 bytes and frame0x80 unchanged.
All30 SpiderMonkey native images retain entry17→15, memory11→10,
image7149→7141 bytes and frame0x60 unchanged. Complete original images and
disassembly, including SpiderMonkey's full gzip image and the checked1094
segment, are retained byte-exact. These native differences explain code shape;
the actual60-sample counts above establish the measured instruction reduction.

The coordinator's08:13 clarification applies the176MiB limit to the declared
original codec retention cohort. Historical6900/7236 WARP/module inputs remain
retained, separately inventoried and charged by actual filesystem free space.
They are not claimed to fit that176MiB cohort. No new game/module/WARP/snapshot
input copies are needed. All new source, compressed recovery objects, transient
files and output evidence count against the fresh44MiB envelope.

The existing upload-input inventory records the following actual costs. File
allocation totals101941248 bytes; parent directories separately allocate655360
bytes at inventory time. These existing inputs remain globally charged and are
not newly copied into the output envelope.

| Existing input cohort | Files | Logical bytes | Allocated bytes |
| --- | ---: | ---: | ---: |
| Historical7236 modules | 8 | 27925736 | 27963392 |
| Historical6900 replay/snapshot inputs | 15 | 70437565 | 70483968 |
| Other existing upload helpers/metadata | 19 | 3447343 | 3493888 |

`immutable-input-costs.json` preserves every path, original SHA, inode and
allocation. The original codec retention cohort allocates110522368 bytes at
that inventory; the newly owned output is charged in addition. This is not a
claim that every historical immutable input belongs inside176MiB.

The new path uses the maintained bounded Node memory ingester and decoder,
64KiB physical write windows, deferred receipt publication and fresh original
source comparisons after durable publication. Deduplicated objects also receive
an independently reopened original byte/count/SHA comparison. Complete original
gzip wrappers, native images, JSON bytes, unknown fields, inventories and process
receipts remain recoverable. Large derived JSON reports are compressed directly
from their literal memory representation without first writing a disk RAW copy.

All60 fresh samples retain the original fixed order, five repeats, control,
candidate and exact-byte-null arms, Node24 V8 and SpiderMonkey, and both original
all-thread/main-thread instruction-counter coverages. Original fixed work (8908 replay calls,84654105 blocks,451 marks,128 presents),
branch clock, full512MiB state, raw globals, API/GPS/PNG/block checks and actual
measured-process native images are unchanged. Before any native/disassembly
review, the complete collected batch passes the original production verifier
and have all60 distinct required identities. Original instruction/null/spread/
every-V/no-more-than1%-regression gates run only after complete collection and
native review. Old21/30/33/54 samples supply no measurement rows.

The physical envelope has30MiB for objects,2MiB for literal receipts,3MiB for
metadata and4MiB reserved for finishing, with the physical write bound below
44MiB in total. Every measurement-driver physical write obtains a fresh allocation check.
These are enforced ceilings, not a compression prediction from the old33-sample
fixture or a guarantee that future evidence will fit. An overflow fails the
whole scope before writing; no evidence or sample may be omitted or replaced.

Fresh input hashing, the crossbuild qualifier's sole1094 difference, literal
control/null equality and original reviewer pins pass. Fresh streaming class
boundary and literal-JSON byte checks pass. The Node24 locked full build passes;
its module is recorded separately from the immutable CPU measurement arms.

## Preserved failures and recovery

The first8000 launch allocates `bx_pstz3jb9`, uploads the original inputs and
starts only Node installation. A prospective joint-disk write veto escapes an
output callback. All local driver processes, including the incorrectly nested
watchdog, exit before any setup or sample command. This is a failed launch,
not a completed or partially accepted CPU batch.

A separate finite recovery-only scope retains the exact command history and
both unique installer logs with disk SHA readback. No failed engine endpoint is
contacted. It verifies there are no production results, then archives the box
at08:32:41.356Z, receipt `stop_8f8e6f45f3faeaf3/completed`. The create receipt's
expiry is11:30:53.046Z; the final stop observation retains the earlier literal
createdAt08:30:52.422Z and10800-second TTL. No box is resumed.

The separate `fresh-v2/` source catches output-write failures and starts its
finite custodian outside the supervised driver's process tree. A real controlled
child stop proves that the external finite sibling survives and joins with both
EOFs. Its preflight charges the complete current own and peer peaks once;
execution uses the maintained actual1.5GB disk/deadline guard plus bounded own
physical writes, without prospective peer-enum runtime loops. Historical guards
and failed scopes remain unchanged.

The second box, `bx_s4ked9yf`, installs engines but setup exits1 before the
producer can load: the inherited upload plan omits the wrapper's relative
`benchmark-command-recovery.cjs` dependency. It produces zero samples. A finite
metadata-only recovery retains command history, directory inventory and all
unique installer/setup logs with fsync and SHA readback before archive at
08:43:34.192Z, receipt `stop_d300e128a7ee9b9d/completed`. Its expiry was
11:39:35.814Z. The driver joins exit1 with both EOFs; the independent custodian
joins exit0 with both EOFs and no live PID. This box was already archived before
the coordinator's08:44 clarification arrived and is never resumed.

The separate `fresh-v3/` resolves and pins all42 upload files and10 literal
relative-dependency edges before allocation. The actual wrapper prologue loads
successfully; removing its recovery helper fails before any child birth. The
existing maintained helper is uploaded from its original path, without an input
copy. SpiderMonkey comes from the official163.0b3 archive needed by the original
native reviewers. Collection receipts reference preserved exact production JSON
rather than duplicating their sample bodies. A known command failure before any
terminal publication triggers finite metadata-only recovery immediately.

The third box, `bx_fm4ph6y2`, completes setup and three actual triplets.
Six samples are durably collected before the shared-RAM guard closes the local
phase while the first SpiderMonkey triplet finishes. The original process
scope fails; its nine actual samples cannot top up any later batch. A separate
finite file-only recovery verifies all original artifacts before archive at
08:58:59.949Z, receipt `stop_00e50b1935e54062/completed`. The create receipt's
expiry was11:47:57.821Z. Both the driver and independent custodian join exit1
with both EOFs and no live PID. The custodian's original recovery failure from
missing cap/finish environment remains recorded. A subsequent journal update
fails its exclusive-gzip check after verified archive; a small final receipt
references the preserved exact verified journal and archive receipt.

The new `fresh-v4/` passes the actual custodian bounds to its independent
sibling, including the physical-write preload. Recovery waits read-only for
3.5GiB available RAM before its single finite attempt, preserving the2.5GiB
floor during bounded ingestion. The actual original journal passes a focused
two-version gzip update test with both literal versions retained. Production
JSON dictionaries are separated by setup/Node/SpiderMonkey. Deferred review
holds one original production object at a time: its first pass proves all60
identities with the unchanged verifier, then its second pass performs native
review. All original byte/state/native obligations remain unchanged.

A fresh-v4 preallocation refusal at09:11:17Z detects a missing wrapper path
before lease allocation, API access or child birth. The wrapper is restored
from its exact cold-proven source patch to the original path and SHA; a new
ordinary invocation rechecks the full42-file upload closure. The later batch
has no rows from any earlier failed box.

After all60 original state/native/gates pass, the fresh-v4 driver fails during
final recovery journal publication as shared disk headroom falls below its
unchanged4MiB finishing reserve. Its compressed journal is truncated and
unqualified; a pure gzip read records `unexpected end of file`. The independent
custodian's single recovery attempt also fails the exact store's original disk
floor. Both failures remain failures; no old runtime or engine endpoint is
resumed. The finite custodian remains alive until verified cleanup or its
original hard deadline. The new `final-file-recovery.cjs` has its own exact
new-file patch, independent cold source proof and finite supervision. It uses
the unchanged exact-store options to verify every original saved inventory
locally, then publishes/fsyncs/readbacks its complete journal before archive.
It invokes no guest, engine or command endpoint and contributes no CPU rows.
That first separate file-only scope also stops at the unchanged disk floor
after setup verification; its child exits1 with both EOFs and no leaks.
Following the coordinator's own exact-storage recovery, the separately frozen
`final-file-recovery-v2.cjs` uses a pinned source adapter and a new output root
under fresh-v4's memory-to-gzip JSON writer. Both source versions and their
independent cold source proofs remain. No failed output root is resumed.

Own derived7236 exact/portable proof reports,7040 disassembly comparison and
7176/7116/6960/6968 native proof reports retain every original JSON byte.
The latter five native reports first received exact gzip representations, then
those complete original gzip byte streams received memory-only dictionary
retention in `native-derived/store/`. Independent cold comparison proves both
representation links; `native-derived/recovery-map.json` records their original
encoded pins and recipes. The five gzip files allocated4894720 bytes; the
replacement recovery root at09:43:57 allocates2359296 bytes including helpers
and mappings. Whole-task interval additions2396160 also include concurrent CPU
collection and are not an isolated codec cost.
Each retirement follows independent every-byte comparison, original and encoded
SHA checks, durable recovery mappings, fsync and no-reader observations. All
unknown fields and original native bytes survive. The7536 duplicate proposal
refuses before mutation because its target already has three hardlinks; it
reclaims nothing. Game, module, WARP and snapshot inputs remain untouched.

Fourteen historical compiler-facts paths contain three byte-identical groups.
Eleven atomic hardlink replacements preserve every original path and SHA and
reclaim40902656 allocated bytes after original/base/temp comparisons, durable
mappings and no-reader observations. These are derived facts, not immutable
modules or replay inputs. A later fresh memory-only retention scope preserves
33 complete historical compiler-facts byte streams in `facts-derived/store/`,
with every original logical path and pin in `facts-derived/recovery-map.json`.
Each original is independently cold-compared; all hardlinks are enumerated and
all readers absent before retirement. This retires78041088 unique allocated raw
bytes; its complete recovery root at09:43:57 allocates991232 bytes. Eight paths with extra
external hardlinks fail the preflight enumeration and remain unchanged. The
initial refused helper and fresh successful helper are both preserved.

Further own7644 production and7236 watchdog derived
reports retain exact literal gzip recovery. No unique source or capsule is lost.

Closed-scope source recovery retains64 frozen helpers as exact Git new-file
patches originally named `closed-scope-sources.patch.gz`, with every decoded file compared
and pinned before retiring its loose representation. The active wrapper was
restored to the original path with its original SHA when upload closure needed
it. Active fresh-v4 helpers remain frozen. Closed-scope90 derived metadata files
are retained in `retained-derived/store/`, with original bytes, all unknown
fields and recipes in `retained-derived/recovery-map.json`. Their original raw
paths are recovery identities rather than loose files. The later final metadata
map resolves the old encoded source-patch path as well. Both store mappings give
the bounded Consumer.read recovery recipe; no disk RAW materialization is needed.

A further28 completed helper loose files retire only after the primary
`final-v2-owned-source.patch.gz` is independently cold-decoded and every
original file compared and pinned. Its original checker process failed on
patch-marker strings embedded in source; both original failures remain
recorded. A separate pure verifier proves55 sources plus its own separately
patched source. Active frozen fresh-v4 helpers remain present.

Fifteen closed diagnostic metadata representations, including the first failed
source-archive representation and historical derived-facts alias receipts,
retain every original encoded byte in the existing exact store. Their
`retained-derived/late-recovery-map.json` gives the original identity and recipe
before126976 metadata bytes retire. The late helper has its own new-file patch
and independent cold source proof. These are genuine exact-store objects and
literal receipts charged to the original classes; no quota is waived. Primary
source patches, immutable input-cost inventory and active evidence stay direct.

A final27 closed source/custody metadata representations retain every original
encoded byte in `retained-derived/final-recovery-map.json` before253952 allocated
metadata bytes retire. This includes the older64-helper and71-file source
patches: their complete encoded patches remain recoverable from that map.
The primary55-source patch remains direct. Both later retention helpers have
their own exact new-file patches and independent cold source proofs. No unique
source, capsule, original failure, unknown field or native byte is discarded.

After the original fresh-v4 runtime closes,13 further inactive helpers retire
only after fresh every-byte cold decoding from the already durable primary
55-source patch, original pin checks and no-reader observations. The existing
source proof and a fsynced messageboard entry precede retirement; a later
`closed-v4-source-retirement.json` records53248 allocated bytes retired. The
first relative-header lookup and subsequent metadata-write admission refusal
occur before any source retirement and remain unqualified preflights.

Ten closed native-review JSON reports and the retained-derived/facts-derived
bootstrap recovery maps receive exact literal gzip representations, fresh cold
comparison, SHA pins, fsync and adjacent recovery pointers before raw retirement.
The bootstrap maps now resolve through their `.exact-recovery.json` pointers;
their full original JSON bytes, paths and recipes are preserved. Forty-four
closed command/collection JSON receipts retain their complete original encoded
bytes in `closed-v4-small-receipts.json.gz`, with path/count/SHA and base64 bytes
per entry. Independent cold comparison and the durable proof precede retirement
of184320 allocated raw bytes. These compressed files and pointers stay charged
to the metadata class. Custody inventories, original production/native data and
the measured rows remain complete; no class is renamed to bypass a ceiling.

An optional attempt to gzip the closed6960 analysis stderr fails the actual
global disk guard after65536 output bytes. It remains a failed filesystem scope
and is not retried. The565051-byte original stderr remains unchanged. A separate
pure recovery proof regenerates the identical full gzip in memory twice,
compares every partial-prefix byte and preserves the pins and recipe before
retiring only the unqualified partial output. No measurement evidence depends
on that optional representation.

## Verified closure

The separate fresh file-only-v2 recovery passes at10:49:55.270Z after verifying
all21 inventories and976 complete files. Its406090-byte literal journal has
SHA-256 `89ef834d298142ee7df0885faacae8e5964aa2b0c9c05460824e278b2095d8e9`;
its48802-byte gzip has SHA-256
`a4a8714a63c4aa7259b5bcecd643fd0ac52ddcdae35c0f34652d36be92b18f85`.
Publication, fsync and independent journal readback precede the stop request.
The supervised recovery exits0 with both EOFs and no leaks. The original driver
and custodian join exit1 with both EOFs; their earlier failures remain failures.
The original launch terminal's `completed:0` fallback reflects the absent
experiment-terminal after recovery failure. Actual collection progress records
20 triplets/60 samples at10:21:34.072Z, with all60 distinct identities and
original production/native gates independently retained. No sample is replaced
or rescored by file recovery.

| Owned box | Created (create receipt) | Original expiry | Verified archived | Stop receipt |
| --- | --- | --- | --- | --- |
| bx_pstz3jb9 | 08:30:53.046Z | 11:30:53.046Z | 08:32:41.356Z | stop_8f8e6f45f3faeaf3 / completed |
| bx_s4ked9yf | 08:39:35.814Z | 11:39:35.814Z | 08:43:34.192Z | stop_d300e128a7ee9b9d / completed |
| bx_fm4ph6y2 | 08:47:57.821Z | 11:47:57.821Z | 08:59:00.346Z | stop_00e50b1935e54062 / completed |
| bx_q9jw796n | 09:11:52.141Z | 12:11:52.141Z | 10:49:54.812Z | stop_2120a35490e87fc5 / completed |

All times are2026-12-18 UTC. Stop observations also preserve each API's literal
createdAt, which differs slightly from the create response. All four boxes are
archived, with no live owned box, process or custodian. The API key cannot delete;
verified archival is the owner-approved cleanup state, and delete time is null.

At closure the fresh root allocates35700736 bytes: objects31125504,
literal receipts1736704 and metadata2838528, including directory blocks and all
failed scopes. The original codec cohort plus this output allocates146223104
bytes, below176MiB with the unchanged4MiB finishing reserve. Historical upload
inputs remain separately charged as above. The successful file-only supervisor's
sampled minimum actual free disk is1529511936 bytes. Final publication, Telegram,
result-file allocation and actual filesystem costs are recorded separately in
`result.json`, written last; no prospective claim replaces actual free space.

Final measurement, native review, gates and verified box closure remain in the
run's terminal receipts. No gain or adoption follows from source, codec,
admission or custody controls alone. No deployment.
