# Production runner: earned snapshot-load prerequisite

This change implements maintained `--snapshot-load` support in the production
runner for Windows 98 emulator compatibility and performance engineering.
It does not qualify a real Solitaire production entry or measure game CPU/FPS.
Evidence: `scratch/runs/perf-production-runner-earned-snapshot-input-20261207T1144/`.

The production config accepts `snapshotLoad: {path: ABS_RECIPE, sha256: SHA}`
only with exactly one matching `--snapshot-load=ABS_WASNAP`. The pinned recipe
has `schemaVersion: 1`, `kind: "earned-snapshot-load-recipe"`, SHA-256 pins
`snapshot`, `module`, `executable`, `runtime`, and an ordered `hostSchema`
array of all 19 `{id,version}` descriptors. Paths are absolute. `module` is
the exact base module, before the existing snapshot twin transform.

Retain the runtime manifest while earning the checkpoint, with
`require('./tools/perf-earned-snapshot.cjs').runtimeManifest()` under the exact
absolute Node24 interpreter used by the saving CLI. It records that Node ELF,
version and options, the region-map pin, maintained host/runner/snapshot/replay
and consumer sources, literal relative helper dependencies (including timing/input
helpers outside lib), package manifests and PNG implementation. Keep the
source commit and relevant normal-context/binary patches, actual module and
private input pins. A later source or runtime change requires the exact saved
recipe; generating a new manifest cannot establish an old capture's provenance.
The authored test generates its manifest after the actual native save with
unchanged source/runtime bytes and explicitly earns no original-game credit.

Admission checks the pinned recipe, snapshot, module, executable and complete
runtime source set before a production guest instance runs. Module bytes,
execution fingerprint, source hashes, Node identity/options, region map,
snapshot batch and full host schema must match. The existing session still
performs its structural preflight and host admission. The load must begin at
`startBatch` itself: batches and guest time retain their saved absolute identities.
No clock change, window truncation or new skipped crossing is introduced.

After the real native session restores over boot, a synchronous verifier
compares every one of the 536,870,912 memory bytes, including every absent/zero
page; every saved instance identity and mutable global, using canonical scalar
words; the added run-depth globals; every canonical JSON/blob host part; and
all host digests. It compares the complete saved run-loop input queue/counters
before replacing future input, even though that part's ordinary digest is empty.
A mismatch throws before the first resumed loop top or STEP. Continuation input
is applied only after this check. The runner obtains its effective input identity
from its own actual attach packet, without depending on another owner's input
parser edits. The load proof is written once into each NEW original/record scope.

Original and separate recording use the same recipe and must produce identical
load proofs, endpoints, crossings and input coverage. Both native qualifications
and suite projection receive the exact unchanged original `finish()` object in
that same process. Snapshot recipes, load proofs and observation JSON are
recovery evidence; none can mint the WeakMap original capability. The new proof
pins also enter the capture descriptor. No frozen recorder, transport, scanner,
legacy qualifier, historical GDI audit or rejection action/part is edited.

## Validation and recovery

The focused native helper fixture uses actual 512 MiB memory, two instances,
six mutable globals per instance (including compiler globals) and 19 host parts.
It covers wrong module/snapshot/runtime/Node/options/region-map/host pins,
absolute batch/fingerprint drift, both saved and zero memory pages, each global
of both instances, every canonical host part, omitted executable admission and
JSON authority refusal. The data-only run-loop test exercises continuation
replacement order, saved queues, unchanged ordinary behavior and failed proof
before step. Session preflight regressions and the locked absolute Node24 build
are required alongside these tests.

The authored production integration uses a small PE with ordinary guest
GetTickCount/Sleep/SetPixel/ExitProcess calls. A native CLI earns the checkpoint;
separate original and recording CLI processes restore it before the unchanged
10,000-guest-ms window. Each proves full512 memory, all 4,417 saved mutable
globals plus the zero run-depth global (4,418 at prepared endpoints), and all
19 actual canonical host parts. Its complete proof retains
94 call/return crossings and two endpoints: 96 full512 memory observations per
native engine. Both actual V8 and SpiderMonkey engines and the same-live-object
suite projection must pass. The optional published exact cache still compares
every byte on a hit and changes neither crossing/global coverage nor ASCII chain.
Production native deadlines remain 900000 ms EACH. CPU/FPS stay null.

For NEW directories, under finite weighted slots and native supervision:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/perf-earned-snapshot.cjs --out=NEW_NATIVE_FIXTURE_DIRECTORY
/home/user/.nvm/versions/node/v24.18.1/bin/node test/perf-earned-input.cjs
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/perf-production-runner.cjs --earned-snapshot --out=NEW_PRODUCTION_DIRECTORY
```

The production test needs actual `WARP_D8`/`WARP_SM` ELF paths and may use
`PERF_MEMORY_READER` with the unchanged published full-memory SHA helpers.
The task controllers retain their exact commands, source recovery patches,
stream EOF/gzip-finish/fsync and native supervision receipts. Use only a NEW
scope, never retained endpoints or JSON as a live capability. Git plus the
recorded runtime source patch reproduces tested host bytes; installed PNG bytes
are checked against the pinned npm inputs. No source-tree copy is required.
The preliminary coalesced own-hunk extraction included adjacent foreign
tracing changes; its record is preserved and excluded from publication. The
replacement private-index patch contains only the production callsite change.

The first helper fixture's assertion expected four globals rather than the
compiler's actual six. Its failure remains; NEW fixture directories correct the
assertion. The initial local production queue omitted the H31152 board-priority
check and held slots1/2 from 11:41:56 until 11:44:17. This admission error is
recorded. It was not preempted. Later fixture admission explicitly waits for
actual Heroes III release, with the original finite 900-second queue deadline.

Final validation passed: 49 native load checks, 41 session preflights, six
input-order checks and the locked Node24 build. The NEW final production fixture
restored absolute batch 7 / guest time 60,000 ms and ended at batch 8 / 70,000 ms.
Original/record load proofs agree; both actual native proofs and live projection
pass. Recovery verifies all 317 runtime/input identities from Git plus the
retained patch and pinned inputs. All 46 recorded runtime/controller PIDs are
nonrunning, both slots are released, and all 54 retained gzip files validate.
The offline evidence audit initially confused the 4,417 base globals with the
4,418 prepared endpoint globals; that failed audit is retained separately from
the unchanged passing native proofs. Its NEW correction checks both counts.

## Real Solitaire entry remains unqualified

No original game was launched here. The retained ten-second Solitaire workload
still has 91,507 exports and 16,005 imports: 215,026 complete 512 MiB memory
observations, or 115,441,204,723,712 bytes per native engine. The prior cost audit
is retained as a feasibility result, not a new game CPU measurement. No unchanged,
predictably failing 900-second qualification is launched. The earlier HTTP503
allocation failure remains unchanged; this task creates no benchmark box.

Still needed is an authentic earned save with its exact runtime/host recipe,
a visibly grounded legal Solitaire continuation for the full 8..12 guest-second
window, complete original/record agreement and both native proofs within the
unchanged deadlines. Producer/consumer cost needs further justified work that
preserves all bytes, zeros, crossings, globals, host parts and clock identities.
Only after those checks can quiet repeated actual-game CPU trials yield a
measurement-ready entry. The separate per-app preparation entry records this
remaining blocker with CPU/FPS null and no fabricated game qualification.
