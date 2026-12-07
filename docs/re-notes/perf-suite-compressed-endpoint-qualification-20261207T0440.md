# Compressed endpoint qualification consumer — 2026-12-07

Run: `scratch/runs/perf-suite-compressed-endpoint-qualification-20261207T0440/`.
Task T797, following published `f7803563ed60356c56050d70ae3494caaafa6044`.
Windows 98 emulator replay compatibility/performance infrastructure. Single
worker; no original game, retained replay, capture, profile, benchmark, Boat,
Wine, Python, worker delegation or worktree. Original fingerprints and all
frozen recorder/transport/scan/legacy qualifier sources remain unchanged.

## Implemented consumer

`tools/perf-compressed-endpoint-consumer.cjs` exports `loadRequest`,
`observeNode`, `qualify`, `acceptNative` and `validateObservation`. It consumes
the existing authenticated gzip reader and unchanged replay core. Each
decoded segment stays in bounded RAM; no expanded WARP, encoded capture
script or recovery directory is written. Both SHA-256 identities, exact
stored/decoded lengths, segment sequence/fingerprint links and terminal END
are checked. Missing, truncated, extra consecutive **and nonconsecutive**
segments refuse. The cap remains per buffer, not a process memory ceiling.

An independent grammar walk requires one initial SNAP, every mutable global
identity, balanced import/export crossings, contiguous batch marks, exact run
calls/counts, a final FULL hash and END at the last segment's EOF. An ordered
SHA-256 coverage digest includes every MEM range/payload and every import's
identity, instance, argument words and return words. It must match separately
pinned original coverage and input identity. There are no scan omissions or
input substitutions.

Qualification compares both original full-memory SHA-256 endpoints and all
mutable scalar global **words**, for every instance, against actual replay.
It also compares an ordered SHA-256 chain over full memory and all globals
before and after every import/export. Changes that revert before an endpoint
remain observable. The portable SHA implementation is checked against Node
crypto, including block/padding edges and a full fixture memory. Only the two
endpoints and the current crossing digest are retained; intermediate states
are hashed and discarded. Full memory is read at every crossing, so this is
a correctness consumer with potentially substantial CPU cost.

Original start/end WASNAP admission reuses the unchanged snapshot helper:
exact original base-to-snapshot twin, memory, all base globals, zero appended
wrapper globals, batch, instance identities, fingerprint, hermetic state and
host clock checks. An original pinned host-schema descriptor supplies the
ordered `(id, version)` pairs; their canonical codec digest must equal both
META schemas. Both HOST sets/versions and encoded containers are checked.
This preserves the original complete part set, including all 19 parts when
the original capture has 19; the tiny fixture declares its own two parts.
Original source/patch/module/input/snapshot/evidence pins stay mandatory.

Both loop-top clocks and all-instance presentation counters must agree with
original boundaries. The existing recipe guard still requires 8..12 original
guest seconds. This interface supports the DirectX presentation-event
denominator; it refuses incompatible GDI/mixed/partial ledgers. It does not
infer logical frames, FPS or original duration from replay speed.

## Explicit input and remaining suite interface

`qualify({request, engine, executable, scriptDirectory})` requires `engine`
`d8` or `sm`, an actual native binary, and a NEW caller-owned script directory.
The caller supplies finite native supervision, weighted slots and an output
budget. Each invocation pins consumer/tool/engine identities and reloads all
original artifacts after replay. Native success requires normal exit, both
EOFs, DONE, exactly the declared segment requests and a unique observation.
Failure retains the actual native receipt on `error.retained`.

The request is an explicit independent interface:

```js
{
  schemaVersion: 1,
  kind: 'compressed-endpoint-request',
  recipeDirectory: '/absolute/original/recipe/app',
  sourceBase, endSnapshot, sourceManifest, hostSchema,
  originalObservation, boundaryLog
}
```

Each named artifact is `{path, sha256}`, relative to the unchanged recipe
directory, and must occur exactly once in the **original** capture's pinned
`logs`. `hostSchema` is `{schemaVersion:1, parts:[{id,version},...]}` in original
registry order. `sourceManifest` is the original source path/hash manifest.
`boundaryLog` contains the exact two original `[replay-boundary]` lines.
`originalObservation` is:

```js
{
  schemaVersion: 1, kind: 'original-full-state-observation', inputSha256,
  endpoints: [
    {batch, memoryBytes, memorySha256,
     rows: [{instance, globals: [{index, type, words}]}]},
    // original end: same complete instance/global schema
  ],
  crossings: {encoding:'compressed-full-crossings-sha256-v1', events, sha256},
  inputCoverage: {encoding:'compressed-input-coverage-v1', sha256}
}
```

The exported read-only `observer` defines the crossing protocol used during
original execution. Original observation values cannot be generated from
the replay under qualification. The test records an independent authored
execution and compares it with a separate recorder/replay execution. Its
schema-shaped game assertions are explicitly synthetic test data, never
submitted as gameplay or measurement evidence.

Existing frozen producers do not supply this entire original observation
interface. **Integration therefore remains explicit and blocked at that
boundary:** a future suite projection must consume genuinely existing pinned
original observations (or separately authorized new captures), preserve all
existing admission checks, support the original GDI ledger when applicable,
and require proofs from both native engines. It must not add files to old
capture evidence, infer an original crossing proof from replay, or replace
immutable hashes. No legacy producer was edited to fabricate that interface.

There is no blanket ready flag. The consumer returns named qualifications,
`cpu:null`, `fps:null` and exact remaining work. `perf-suite` projection,
record validation, runner measurement and comparison still fail closed for
compressed recipes. Transport-host-and-native-shell CPU remains incompatible
with engine-only CPU; equivalent accounted scope, quiet repeated samples,
medians and comparison admission remain outstanding. This endpoint consumer
does not establish full suite measurement or an optimization claim.

## Validation and recovery

Maintained authored test: `test/perf-compressed-endpoint-consumer.cjs`. It
reads no scratch evidence. Final tests cover two instances, two 64KiB memory
banks, every supported scalar global type, both endpoint mutations for every
instance/global, transient memory/global changes at nested crossings,
authenticated chain refusals, evidence/source/schema/clock/presentation/input
tampering and post-result native closure refusals. Unsupported imported or
mutable global types fail explicitly. Native tests use actual V8 15.7.57 and
SpiderMonkey JavaScript-C158.0, with normal child closure. No input is held.
Final v7 passes **74 offline / 160 with both native engines**. Focused raw
suite/adapter/runner/comparison tests pass **71 / 30 / 11 / 58**, preserving raw compatibility.
The locked `flock /tmp/wine-build.lock bash tools/build.sh` passes.

Failures remain in their original directories: v1 authored `from:0` omitted
SNAP; v2 called a private perf helper; v3 used current instead of saved
previous-batch host clock publication; v4/v5 native parsing refused V8's
obsolete return-call flag warning. All were ordinary authored fixture errors,
corrected in NEW directories without relaxing admission. v4 did not retain
the nested stdout on parser failure; that evidence omission is disclosed.
v5 retains the genuine successful replay plus warning and normal closure.
No automatic-review rejection occurred, and no rejected action or part was
retried. LF20320 rejected bundle AND parts and historical failures remain
read-only. Final native invocation omits the obsolete flag.

The retained detached `controller.cjs` shows finite 900-second slot admission,
native supervision, disk floor, joined children, both EOFs, gzip finish and
fsync before release. It survives the foreground return. Every failed scope
is closed; no stale endpoint is contacted. `source-identities.json`,
`relevant.patch.gz`, `owned-new-files.patch.gz` and the published own-path
commit recover source without a source-tree archive. `recover-check.cjs`
checks hashes and reverse-applicability of retained patches without changing
the shared checkout. The authored fixture includes its tiny module and
compressed inputs; no game media or decoded replay is needed.

To regenerate, choose a **NEW** directory and use a finite supervised slot:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node test/perf-compressed-endpoint-consumer.cjs --native --out=/absolute/NEW-directory
```

Set `WARP_D8` and `WARP_SM` to actual native binaries, SpiderMonkey's
`LD_LIBRARY_PATH`, and disk-backed `TMPDIR` as in the retained controller.
The controller's old fixture prefixes are historical evidence, not reusable
run destinations. Retained output stays below 64 MiB. The unique tooling
entry is `scratch/perf-suite/tooling/compressed-endpoint-qualification-20261207T0440.json`.
CPU/FPS, box id/state/expiry/create/delete/stop receipt are null; no box was
created. `result.json` is written last after publication, recovery/custody
checks, watcher join and ownership release.
