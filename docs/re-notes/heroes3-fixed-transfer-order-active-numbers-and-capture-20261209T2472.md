# Heroes III fixed transfer order: fresh active numbers and capture

Run: `scratch/runs/heroes3-fixed-transfer-order-active-numbers-and-capture-20261209T2472/`.
Recovery: `scratch/perf-suite/heroes3_demo/unique2472/`.

This is emulator compatibility/performance work with ordinary emulated minimap
input. Fresh original New Game/dialog controls earn seed1873 on published
`3c265875b259b815b294e4b8f1385f46d04c211b`. Ordinary200k-batch preparation
then earns seed1945, preserving the held minimap drag and its future queues.
No2456/2464 or legacy1966/1974 snapshot is an input.

The locked build and an independent fresh WATX compile agree exactly. Canonical
SHA-256 is `ad3073dd9e766d21243d9a3099415db9fafc59ae878202f4e1714b468566d19a`;
the snapshot twin is `4841eeee726819c4479c8bb98e4271931dfd89caaf7ec2b933b8a9e58a78755f`.
The unchanged WASM bytes do not identify the fixed host by themselves:419 runtime
files, the exact3c265875b host, compiler inputs/executable, region map, required
media and Node24.22.1 ELF are separately pinned. Only minimal runtime/media and
minimal verifier commit/tree/pinned-runtime Git metadata are transferred;
there is no repository checkout or source-tree archive on the bench box.
Prepared processes execute the pinned snapshot twin; every window checks its
actual compile hash. Supplemental stdole2 support-media bytes also match exactly.

The final fixed work is1945..2993 with200,000-block batches from the outset.
Five independently prepared processes each complete136 compositor publications
in40,484,635 abstract guest milliseconds. Original service5000 clock readings
are77,462,232→117,946,867ms, retired blocks387281137→589704312, paused time6005ms
at both ends, with no active instances at either endpoint. Thus
**FPS=guestFps=136/40484.635=0.003359299151394103** (the retained arithmetic is
136*1000/40484635). Both counters count actual completed DirectDraw-backed
compositor publications; there is no distinct logical-game-frame counter.
The guest duration is abstract CPU service time, not physical monitor time.

USER is `process.cpuUsage()`/native RUSAGE_SELF across all process threads,
starting after restore and canonical start inspection, ending before end-save,
PNG and full-hash work. CPU-only processes have no publication observer hooks;
concurrent tier-up remains included. Raw USER milliseconds are18809.042,
18898.378,18453.464,18583.298,18142.005. The actual median is repetition4:
**18583.298ms/136=136.64189705882353 USERms/publication**; range
18142.005..18898.378ms (133.3970956..138.9586618 USERms/publication).
No CPU reciprocal or wall-clock FPS is reported.

All seven windows match in count, guest-clock readings and all23-chunk complete
endpoints. Separate maintained DirectDraw and terrain observations have identical
full pixel/sequence/actual-copy provenance chains. Actual coverage is34 changes
above15% of the592×544 terrain region,38 terrain hashes and41 presented-image
hashes; maximum publication gap is22 batches. The inherited40-change diagnostic
remains failed and recorded as a caveat. Actual mouse release and empty queue
checks pass. No queue is drained, redraw forced or maintained acceptance weakened.
Selected gameplay PNGs285/289/292 show actual terrain movement with stable UI;
their observed terrain changes are57.69%,80.10%,70.72% respectively.

The complete numerical evidence and perf-suite JSON are twice SHA/length checked
and fsynced locally before expensive capture. An earlier1873..2993 preparation
scope remains separately retained:143 publications/43191640 guestms,
FPS0.0033108258913067436, five-window median20093.357ms=140.51298601398602
USERms/publication. Its planned first32 batches would miss the first large pan,
so all five timings and both observers were repeated from the new1945 seed.
These are different fixed-work scopes, not substituted counts or a speedup A/B.

The initial startup scope closes UNKNOWN before guest execution because two
required runtime JSON tables were omitted from staging. Its logs/closure remain
retained; a separate fresh scope with the complete runtime earns the seeds.
No failed endpoint is contacted. A local numerical postprocessor also records a
one-ULP difference between equivalent floating division orders; it is corrected
to check the exact retained numerator*1000/guestMilliseconds expression, without
changing any measured numerator, count, duration or runtime proof.

A second offline inspector initially assumes a nonexistent batch field on
capture events. Its failed source/schema evidence is retained. The corrected
inspector uses the already exact renderer-sequence/full-pixel/genuine-transfer
join to the uninterrupted scene ledger, and additionally checks that publication
286 belongs to the actual restored1961..1969 segment. No guest is rerun and no
maintained acceptance changes.

A custody caveat is retained: shell-launched background watchdogs did not survive
their launcher's cleanup. The gap was discovered at17:46; a detached watchdog
with parent PID1 and a verified heartbeat replaces them without extending the
original150-minute deadline. Finite native process custody and the server's
three-hour expiry remained active throughout. Watchdog continuity is not claimed.

ORIGINAL and independent RECORD each complete the planned first32 batches,
1945..1953..1961..1969..1977, in four eight-batch segments. Every segment restores
only its phase's own saved end. Both chains match the uninterrupted scene's full
pixel and genuine canonical/layer transfer sequence, including the actual large
terrain pan at1958/pub285 (57.6904685% changed terrain) and the next publication
at1963/pub286 after restoring1961. The previously missing canonical tag is present.

| Segment | Batches, each phase | Publications | Guest ms | Crossings |
| --- | --- | ---: | ---: | ---: |
| 0 | 1945..1953 | 0 | 336353 | 8422 |
| 1 | 1953..1961 | 2 | 276258 | 20182 |
| 2 | 1961..1969 | 1 | 316579 | 8612 |
| 3 | 1969..1977 | 1 | 278951 | 8824 |

Each phase totals4 publications,1208141 guestms and46040 crossings. Acceptance
covers the entire512MiB including zeros, all8 actual instances,4469 live twin
globals per instance versus4468 saved canonical globals plus separately checked
zero run depth,19 host parts, all23 chunks,9 boundary marks per segment, every
crossing and exact input coverage. Independent RECORD also matches ORIGINAL's
full state, crossings and inputs; all compressed members, grammar and transport
hashes pass. These audits are not actual native engine replay receipts. All8
new guest scopes close native0/null signal with no leaked processes.

The1977 endpoints retain mouseButtons1 and the actual queued move to696,93,
with the exact remaining scheduled-input and host queues. No release, drain,
forced redraw or weakened comparison is added. Snapshot metadata confirms real
positive window upload orders and genuine layer-copy generations across all16
start/end snapshots; the unused shared GDI surface remains truthfully unused.

Unique2472's executable recover.cjs verifies the retained chain offline, stages
only pinned minimal runtime/media/proof, and prints phase-specific bounded resume
commands. Next is index4,1977..1985, using each phase's own1977 certificate and
snapshot on a new owned quiet box. The remaining full current window is
1977..2993:1016 batches,127 eight-batch segments per phase. Whole-window/corpus
qualification and actual native d8/SpiderMonkey replay receipts remain false
(zero receipts). Historical full3001 obligations and qualified ORIGINAL1905,
diagnostic ORIGINAL1913, paired1897, legacy1966/1974 and every old numerical claim
remain unchanged and separate.

Locked build, independent compile, maintained restore-order regression,
30 continuation checks, all seven numerical/end-state windows, all8 full-state
segment acceptances, PNG/hash review, executable recovery verification and
minimal-stage identity checks pass. The517-file historical preservation check
passes. The diagnostic and custody caveats above remain explicit.

Owned box `bx_dxmnpwhg` is verified archived at `2026-12-09T18:31:06.612Z`, before expiry
`2026-12-09T20:28:54.474Z`, with stop operation `stop_83b86a8792ccddb9`. Unique evidence is
retrieved, twice SHA/length checked and fsynced before stop; no emulator processes
remain. Stop request/API receipt and original finite deadline are retained.
The detached watchdog is disarmed only after verified archive; delete time is
null. No other box or old failed process endpoint is contacted.
