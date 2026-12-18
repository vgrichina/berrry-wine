# Serious Sam bounded dictionary ingestion, CPU7784 (2026-12-17–18)

This is Windows 98 emulator CPU/memory/fault compatibility and performance
engineering. It adds an optional exact evidence ingestion mechanism; it does
not change the guest CPU. Candidate1094 remains unadopted. Evidence belongs in
`scratch/runs/serious-sam-ingest-dictionary-cpu-20261217T7784/`.

The explicit options are `ingester: 'memory'` and a finite
`ingestionMemoryBytes` budget. Installed Node24.22.1/Zstd1.5.7 demonstrated
actual dictionary compression before implementation: 16,384 incompressible
native bytes referenced from a 32,768-byte dictionary compress to 20 bytes;
correct-dictionary recovery is exact, missing/wrong dictionaries fail. The
maintained regression adds deterministic native raw and gzip controls.
Defaults retain the installed CLI and old format. An in-memory load of
published682c88593 proves default manifests, recipes and payloads byte exact
for raw, gzip and dictionary cases. Old production files are never rewritten.

Optional payloads use `literal-zstd-dictionary-v2` recipes. Compression uses
level19, one native thread, windowLog23, and hashLog/chainLog20. Admission
reserves 256 MiB native workspace, two dictionary copies, two bounded32 MiB
source chunks, and1 MiB stream buffering. The independent proof clears and
refills the dictionary storage from the authenticated permanent compressed
base, validates its raw identity anew, and compares recovery against a fresh
original source stream before durable publication. Ingestion and this proof
create no raw dictionary file. Independent later CLI recovery retains its
ordinary disk dictionary and full reservation; Node recovery is optional.
The maintained `compressMemory` method supplies the actual input identity
meters, gunzip, codec options and close handling to ingestion and the census.

Recipes record actual Node pipeline joins, stream closure, errors and finite
deadlines, with separate dictionary/prepass/new-source/recovery receipts.
They do not manufacture subprocess exit codes or pipe EOFs. Actual close is
observed separately from pipeline completion, including `autoDestroy: false`
sources and file sinks with asynchronous destruction. Abort and cleanup share
the original finite deadline. If stages remain open, failure retains the same
active sentinel and unpublished files. A durable quarantine receipt records
the incomplete state; a separate receipt records any eventual actual join
before releasing custody. Late source-open resolution follows the same rule.
A late close never promotes a failed object.

`focused-v4` passes the expanded discovered UNIT test and historical-default
comparison. Controls cover opaque JSON whitespace/duplicate fields/negative
zero, native raw/gzip dictionary use, missing/wrong/corrupt dictionaries,
independent source identity and every-byte comparison, budgets/floor/deadlines,
actual sink failure, delayed destruction and late-open quarantine, partial
publication, duplicates, interrupted producer custody, and cold CLI/Node
recovery. The shared-method counting sink is independently decoded as well.

All failed entries remain preserved. The first census entry refuses occupied
peer locks before child birth; the next caller stops before encoding because
of a shadowed local source function. Corrected A1 then measures all378 objects
and43 bases. Two focused failures expose masked comparator errors: generic
close failure and actual iterator-return AbortError obscure the noncanonical
gzip comparison failure. The implementation now preserves late stream errors
and aggregates every actual proof cause/join. Stronger controls require the
exact comparison cause and actual closure; no failed proof becomes success.

B1 creates69 trial objects, then rejects object13a60fa5 at an unnecessarily
strict encoded-length check. Its retained182,663-byte prefix is exact; a later
nine-byte empty Zstd frame exceeds that byte count while remaining within the
original184,320-byte allocation bound. The initial meter-topology hypothesis
is disproved. Causal-v1 stops on a read-only Node export instrumentation error;
v2 proves both paths exact but fails its old-length hypothesis assertion.
Causal-v3 passes: identical source/raw/dictionary/options and188 input chunks
select finalization twice in the default path versus once in an authored
write-callback-joined control. The outputs differ only by
`28b52ffd2000010000`; the single-end output equals the retained prefix exactly.
All three independently recover every original byte. Production end logic is
not forked, and compressed output is not trimmed or normalized.

Fresh A2 uses the maintained production method for all378 objects and43 bases.
All843 original recipe/payload/base/group/store file pins remain unchanged.
Six encoded lengths differ from A1, but EVERY physical allocation bound is
identical. Full payload allocation is10,051,584 bytes. All recipe/base/directory
ceilings, the largest complete recovery and CLI dictionary, diagnostics,
reserve, source allowance and ALL7,229,440 retained prior bytes yield a complete
84,762,624-byte bound inside the fixed128 MiB scope. A2 observes267,407,360-byte
peak RSS,32,117,585-byte maximum sampled external memory and29,689,197-byte
maximum sampled ArrayBuffer usage, inside the768 MiB whole-process provision.
No partial corpus projection, old-object resumption, padding or allocation
ceiling increase qualifies B2. It starts every object anew in `new-store-v2`.
Its before-write byte bound and after-close actual block check enforce the
same accepted physical allocation ceiling. Each original source proof and
cold CLI/Node every-byte/SHA comparison must pass. A durable completed-object
journal bounds each receipt to16 KiB, at most6,193,152 bytes for all378, inside
the8 MiB diagnostic allowance. Old failed objects and results remain retained.

B2 reaches the unchanged300-second runtime deadline and closes by SIGTERM at
2026-12-18T00:17:16Z, with actual stdout/stderr EOF, unchanged source pins,
no supervisor leaks and successful all-three-lock reacquisition. It retains
294 trial complete objects;293 have durable independent-new-source plus CLI
and Node cold every-byte/SHA receipts, totaling446,467,422 original bytes across
the two cold decoders. Objectc0817c5a lacks the completed cold receipt. Neither
the old69 nor these293 qualify the required full378. Peak sampled scope usage
is34,508,800 bytes; minimum sampled free disk is1,788,014,592 bytes. The resource
floor and allocation bounds remain intact; full-corpus exactness is unearned.

This task closes UNADOPTED, with no third corpus attempt. The author's Node24
locked build is not run because its full-B2-pass prerequisite is unmet. The
store/test implementation stays uncommitted in the shared tree, preserved as
an exact patch against Git and explicitly marked unqualified. Only this dated
note and the Serious Sam index entry are published. All failed results,
partial objects, full causal compressed outputs and per-object receipts stay
retained. The final result records this incomplete outcome, not a released
ingestion enabler or a successful full-corpus proof.
An independent post-failure check against CPU7704's sealed evidence inventory
confirms all843 historical store-file byte counts and SHA256 values unchanged.
The shared default and compatibility Wasm binaries also retain their pre-scope
identities; this is not a substitute for the unearned author build.

No CPU/performance/complete60 admission is inferred. No game, benchmark box,
Mac access request, old sample, offload, cache/KEEP/frozen cleanup, or floor
relaxation is part of this enabler. Mac requests5607/5608 remain pending;
CPU7772 stays closed. Box ID/state/expiry/stop receipt are null.
