# Serious Sam same-write admission, CPU7812 (2026-12-18, closed unadopted)

Windows 98 emulator performance tooling for the exact Serious Sam CPU A/B.
Evidence: `scratch/runs/serious-sam-same-write-cpu-20261218T7812/`.
The single full attempt failed its unchanged 300-second deadline after 355
durable objects. The transport remains unqualified and the source UNADOPTED.

Before editing, both CPU7804 source pins and its compressed and raw binary Git
patch against `c84bde1c1` matched exactly. Main was synchronized while preserving
peer WIP. No game, full60, candidate1094 adoption or CPU gain follows from this
transport work. No benchmark box is used.

The optional physical I/O adapter passes Store requirements to the task guard
at the actual open/write/writev call. The guard composes fresh Store, new-scope
and all retained-scope requirements in one synchronous census. Nested scopes
share filesystem stats but retain separate inode sets, including hardlinks to
files outside the nested scope. Atomic-publication races restart the census;
uncertainty fails closed. No result or reservation survives asynchronous work
or a short-write retry. Default CLI encoding and receipt formats are unchanged.

CPU7804's prefix allocation-walk timings overlap other diagnostics and do not
constitute a complete benchmark. The causal control here must hold physical
write count and bytes fixed while changing only duplicate admission walks.

The sixfold ext4 payload envelope is retained. Recovery output and CLI
dictionary temporaries each receive a separately enforced physical quota:
rounded final data bytes plus 3.25 MiB. Before every actual 512 KiB write or
retry, current `fstat().blocks` plus the sixfold next-write extent envelope,
including an unaligned block and all five metadata levels, must fit that
quota. Encoded byte limits are separate. A filesystem unable to honor a quota
causes refusal before the write; the quota is not a prediction that metadata
will remain small.

The planner sums the two temporaries for each original object and takes the
maximum of those simultaneous pairs. The largest output has a 332-byte
dictionary; it never coexists with the unrelated largest dictionary. This
gives a 21,250,048-byte temporary peak, including both metadata quotas. The
prepared whole bound is 179,355,648 bytes before subsequent small preparation
growth, below the unchanged 176 MiB ceiling. All retained CPU7784, CPU7796 and
CPU7804 scopes, preparation, diagnostics and finish reserve are charged. Actual
whole-scope inode walks and the real owner floor above 1.5 GB remain mandatory.

The final admission calculation was 179,884,032 bytes including preparation,
below 184,549,376 bytes (176 MiB). This is an enforced-quota bound: unusually
large temporary metadata causes refusal, rather than consuming an unplanned
allocation. It does not assert a packing-independent sixfold full-file
envelope for both temporaries. Their actual next-write checks remain mandatory.

After the coordinator handoff and H3's actual frozen-retention acknowledgement,
the first focused admission refused transient available RAM below 4.8 GiB,
before creating a child. That error and outer lock receipt are retained.
A fresh admission passed the same threshold. Focused Node 24.22.1 / zstd 1.5.7
tests passed in 26.35 seconds with actual exit 0, both EOFs, no leaks, all 43
tracked PIDs absent and all three outer lock probes successful.

The fixed-byte/metadata causal control held three physical admissions constant
while eliminating three duplicate Store walks; file-stat visits fell from
10,393 to 9,605. Actual quota-constrained cold CLI recovery retained five
physical admissions and three file-quota checks while visits fell from 15,171
to 14,904. Cold Node recovery retained three admissions and two quota checks,
with visits falling from 9,143 to 8,985. These are deterministic mechanism
counts. Main-thread CPU and wall times are retained as shared-box diagnostics,
not final performance measurements.

Controls passed for both actual temporary paths' metadata-quota and disk-floor
refusals before I/O, actual fragmented extent metadata, retained metadata and
new data growth after asynchronous work, short-write retry refusal, writev,
caps, memory, identity, stream-close failure, late cleanup and quarantine.
Nested scopes preserve separate hardlink accounting while sharing one walk.
The repaired build guard was exercised with actual string, buffer and vector
writes in a task-owned private build directory; shared build outputs were not
changed. Published `682c88593` default manifests, recipes and payloads remained
byte exact for raw, gzip and dictionary cases. The maintained test is discovered
in the unit tier.

The ONE fresh corpus began at 02:09:48.613 UTC and closed by SIGTERM at
02:14:48.640; the supervisor finished at 02:14:48.643 with termination cause
`runtime-deadline`. Its final journal has 355 durable rows, each retaining
independent NEW-source proof and separately cold CLI and Node original-byte
and SHA recovery with actual stream/process closures. Object 356 is incomplete
and retained. The final durable identity is
`f092a50bef694954f98ced577f1ae35155b252cc740290321a423893487769c7`.
An initial live progress count of 351 was superseded by this final journal.
There is no partial resume, reused prefix, retry, build or code adoption.

The durable prefix recorded 6,467 physical admissions and 2,130 Store checks,
with 122.02 seconds of allocation-walk wall time and 117.52 seconds of associated
main-thread CPU, plus 6.76 seconds of Store-check wall time. These diagnostics
overlap and cover a different prefix and larger retained scope than CPU7804;
they establish no complete-corpus CPU gain. The focused same-write reduction
did not earn full transport qualification.

The process scope closed with both EOFs, no leaks, unchanged source pins, all
261 tracked PIDs absent and all three outer locks released. The observed
fresh-scope peak was 31,121,408 allocated bytes and the lowest observed free
space was 1,656,233,984 bytes. Whole allocation and disk-floor guards held.
At runtime release, frozen fresh retention was 17,850,368 bytes and all three
old scopes totaled 49,827,840 bytes; subsequent finish metadata was limited to
8 MiB beyond that census. The unused 176 MiB runtime allowance was released.

Terminal inspection independently matched all 843 original pins against the
sealed inventory, all 856 CPU7804 files and its sealed result, all 1,432 old
CPU7784 entries and all 256 CPU7796 entries (210 files), including physical
metadata. A terminal audit helper initially compared a hash to metadata that
also contained a path; its diagnostic is retained, and the corrected identity
comparison passed. No earlier receipt was edited or reclassified.

The two maintained source files remain uncommitted UNADOPTED WIP. Recovery
pins and exact binary Git patch against `c84bde1c1` are retained in
`final-source-recovery.json` and `final-code.patch.gz`; owned helper new-file
patches are retained separately. Only this dated disposition is published.
The Serious Sam CPU goal remains open. Box ID, state, expiry and stop receipt
are null.
