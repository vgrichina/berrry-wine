# Original observation bridge and compressed qualification projection

Task T797; run `scratch/runs/perf-original-observation-and-suite-projection-20261207T0472/`.
Windows 98 emulator compatibility and performance engineering. This task uses
an authored PE and synthetic fixtures, no corpus original or retained replay.
No Wine, Python, workers, worktrees, Boat box, capture/profile/benchmark job,
public deployment, or decoded durable WARP. Frozen recorder, transport,
scanner and legacy qualifier producers and LF20320 rejected actions AND parts
remain unchanged. Foreign WIP and historical failures remain in place.

## Maintained opt-in runtime interface

`tools/perf-original-observer.cjs` exports `create` and `writeEvidence`.
The host opts in before creating its actual original instances:

```js
const observer = require('./tools/perf-original-observer.cjs').create({
  sourceBytes, memory, input: absoluteInputFile,
  sourceFiles: absoluteOriginalHostSourceFiles,
  registry: actualSnapshotRegistry,
  startBatch, endBatch, serializedWriters: true
});
const instance = observer.instantiate(imports);
// Give instance.exports to the host callbacks and cooperative scheduler.
// For separate recording execution only, the optional instantiate callback
// can call the existing recorder's instantiate(module, imports).
```

The adapter prepares the exact snapshot twin and instantiates the real
interpreter with the actual host imports. At the start boundary it freezes
the complete live registry (allowing bootstrap to register scheduler parts),
then registers those already-running native instances with the existing exported read-only
observer: its registration shim returns the actual instance, without another
instantiation or any replay. Dynamic import/export forwarding observes the
real runtime calls, including a host callback reentering another instance.
No process-wide WebAssembly replacement or guest-memory write is used.
Scalar import returns and export arguments are normalized at the actual Wasm
boundary. Full linear memory and every mutable scalar global in every
instance are hashed before and after every crossing. Reverted transients
remain in the ordered chain.

At **every** loop top in the fixed window call:

```js
observer.boundary({batch, snapshot, boundary});
```

`snapshot` and the original `[replay-boundary]` object are required at both
endpoints; intermediate loop tops require only `batch`. Snapshot creation and
boundary sampling must precede the call, outside guest exports. The adapter
checks complete memory, all global words, instance/fingerprint identity,
original loop-top clocks, presentation counters, exact ordered registry IDs,
schema digest, every HOST version/container, and the original input/source
pins. There is no selectable host-part subset: when the registry has 19 parts,
all 19 must be present. Tests' 19 authored schemas are TEST DATA, not assertions
about a game's host state. The original duration remains 8..12 guest seconds.

The bridge independently computes the public sync=all import/MEM input
coverage encoding from original memory transitions and actual imported
arguments/returns. It reads all 64KiB banks, with its own shadow/run walk;
it never obtains original-only coverage or state from a replay result.
Only fixed-instance, synchronous, exclusively serialized original execution
is supported. Concurrent Workers, async imports, mid-window instance creation,
missing/duplicate loop tops, unsupported mutable global types and GDI ledger
inference refuse explicitly. A fault permanently closes the observation.
The window closes at its end; finish it before normal host shutdown, without
further guest calls through its closed exports.

`finish()` produces the original full-state observation. `writeEvidence(NEW,
observation)` writes fsynced original/schema/source/boundary artifacts only in
a **new** directory; replay-shaped or deserialized objects cannot use this
writer. The caller pins those artifacts, the original base and end snapshot
in the **new capture's** evidence logs, and supplies the existing explicit
`compressed-endpoint-request` described in the 0440 note. It must not add files
to an old capture or replace its immutable hashes. This is an opt-in host API;
it does not silently enable CLI observation or measurement for the corpus.

## Explicit suite projection

`tools/perf-compressed-projection.cjs` exports `qualifyNative` and `project`.
Call `qualifyNative({request,engine:'d8'|'sm',executable,scriptDirectory})`
separately for the two actual native executables under finite supervision
and weighted slots. The optional timeoutMs is a bounded integer up to 300000
(default 120000). Launch orchestration reuses the unchanged consumer's
loadRequest/nativeSource/acceptNative; its legacy qualifier stays unchanged.
The adapter pins
native executable identity/version/family and adapter identity.

`perf-suite.js` exports `projectCompressedQualification({request,
qualifications:[v8,sm]})`. This reloads the immutable original request,
authenticates the live-original producer's independent pins and complete
hook counts, requires both distinct native families, revalidates their
retained observations and normal native closure/BOTH EOFs, and checks tool
identities. It returns `compressed-capture-qualification`, never a game
measurement. Existing raw projectCapture, measurement admission, runner,
record validation and comparison behavior remain unchanged.

`measurementReady:false`, `cpu:null` and `fps:null` remain explicit.
Transport-host-and-native-shell CPU is incompatible with engine-only CPU;
sound equivalent accounted scopes, quiet repeated samples, medians and
comparison admission are separate remaining work. GDI is explicitly
unsupported until a fully authenticated original display ledger interface
is supplied. DirectX presentation-event counts are not logical frames or FPS.

## Authored validation and recovery

Maintained test: `test/perf-original-observer.cjs`; it reads no scratch data.
The small fixture executes raw original, observed original and recorder
execution separately, covers two banks/two instances/all four scalar global
types, complete 19-part schemas, native V8/SpiderMonkey qualification and the
explicit projection. It also checks live original transient state that
reverts by endpoints, omitted state, input/schema/clock/presentation tampering,
missing/truncated/duplicate crossings and artifact/closure tampering.

The `--interpreter --native` mode loads the actual shipped interpreter and
executes an authored PE's x86 MOV/GetTickCount/store/Sleep path. The actual
production createHostImports contexts supply the original host lifecycle.
A separate raw native execution independently samples full memory/global
words with an independent word codec and crossing-chain implementation;
it does not use the consumer's observer or replay implementation. The bridge
execution and the separate recorder execution must match it. Both actual
native replay engines then match the original chain and both endpoints.
The final mode builds a new immutable request from those actual original
artifacts and exercises the explicit suite projection with both native
qualifications; source pins include this test's actual host callback code.
The test uses one 512MiB memory shared by two actual instances, and two
weighted slots because the independent shadows exceed 512MiB total.
Its clock and presentation assertions are schema TEST DATA, never gameplay.

Run only in a NEW output directory, with finite native supervision, disk
floor and slot custody. Use the exact Node binary:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node test/perf-original-observer.cjs --native --out=/absolute/NEW-small-fixture
/home/user/.nvm/versions/node/v24.18.1/bin/node --expose-gc test/perf-original-observer.cjs --interpreter --native --out=/absolute/NEW-pe-fixture
```

Set WARP_D8/WARP_SM to the real binaries, SpiderMonkey LD_LIBRARY_PATH and a
disk-backed TMPDIR. Retained `controller.cjs` and `controller-pe.cjs` implement
finite 900-second no-preemption queues, one/two weighted slots, finite native
supervision, output budgets, joined children, BOTH EOFs, gzip finish/fsync and
slot release. No guest input is held. No remote box was created; box
id/state/expiry/create/delete/stop receipt are null.

Historical authored failures remain in their original directories: pe-v1's
minimal host omitted a loader lifecycle callback; pe-v2's independent oracle
encoded signed i32 words as unsigned; v3/pe-v3 had an authored regex syntax
error before execution. v4 and v5 small fixtures correctly failed inconsistent
HOST version/schema test data (v5 had a stale two-part local schema shadow);
NEW v6 fixes the authored data and checks late registry registration.
pe-v6 then hit its 240-second SpiderMonkey native deadline (SIGTERM, both EOFs,
no leaks); its original/raw/recording and V8 checks had passed. pe-v7 passed
original execution but its new request failed the authored app-name/directory
assertion before native replay. NEW pe-v8 fixes that schema and uses a finite
300-second native limit. No failed runtime or closed endpoint was retried.
Build4 caught another owner's stale region-owner declarations; the current
owner fixed them, and subsequent locked builds passed.
Corrections used NEW scopes, without contacting any
closed endpoint. No automatic-review rejection occurred. The board watcher
started after the initial own edits and first small tests; this timing
limitation is disclosed. Historical source versions of those failed fixture
edits were not separately archived; the final source has concrete recovery.

Git plus `relevant.patch.gz`, `relevant-untracked.patch.gz`,
`owned-new-files.patch.gz` and `source-identities.json` recover the final
source, including relevant foreign WIP, without a source-tree snapshot.
The selected fixture's `base.wasm`, the retained snapshot twin and build input identities
pin the actual interpreter. `recover-check.cjs` verifies source hashes,
private-index Git/patch reconstruction, exact twin reconstruction, output ceiling and
disk floor without changing the shared checkout. The unique per-app tooling
entry is `scratch/perf-suite/tooling/original-observation-and-suite-projection-20261207T0472.json`.
Prior successful authored fixtures have selected large files losslessly
gzipped with round-trip SHA checks in the `successful-*-compression-map.json`
files. Duplicate successful artifacts refer to exact retained targets in
`successful-prior-deduplication-map.json`; restore them byte-for-byte, then
reapply gzip if the named path is compressed. The initial duplicate module
also has an explicit retained target in `initial-module-compression.json`.
Failed scopes and historical captures are unchanged.

The admission compiler archive reports source drift in two intermediate
foreign files (`10-helpers.wat`, `13-exports.wat`) after the qualified module
was built. Their exact input hashes are retained. The final implementation
and current source closure reconstruct from Git and patches; the qualified
module recovers from its retained unique base and exact snapshot-twin
reconstruction. A complete source recompilation of that intermediate foreign
module is not claimed.

Final validation passed: 184 small-fixture checks with both native engines
(including the 97 offline checks), plus suite 71, adapter 30, runner 11 and
comparison 58. The actual original interpreter PE test passed 7 checks,
including both native qualifications and the explicit suite projection, with
2 actual instances, 4418 mutable globals per instance,
full 536870912-byte memory and 8 ordered crossing states.
The qualified base module is
`75e6939aa0b8055b58eb6243e8440f5fb8c4143b41bfc05438937927b57d45b3`.
The final locked build (build6) passed. Native and outer closures, normal
final exits, BOTH EOF/gzip finish/fsync, weighted-slot release, recovery,
publication and watcher join are retained in the run receipts.
`result.json` is written last. No original-game proof, CPU measurement or
GDI qualification is claimed.
