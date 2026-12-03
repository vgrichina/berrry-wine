# Perf capsule/source-pin review — 2026-12-03

One CPU-light, documentation-only review after `7dce3264d` (source/module
preflight) and `d1e354c25` (build-generator provenance). Evidence:
`scratch/runs/20261203-perf-capsule-source-pin-review/`. No build, compiler,
game, browser, historical capsule/module replay, benchmark, remote box,
credential access, download or worker was used. The only executable controls
call maintained JavaScript readers on small authored files in that run.

## Maintained path and identity semantics

`tools/perf-suite.js:162` loads recipes. Only the opt-in `game-preparation`
`buildProvenance` branch (lines 170–179) verifies repository-relative facts and
module artifact pins, then calls `tools/watx-facts.js:167`
`verifyBuildProvenance()`. `loadFacts()` is the common cache reader. Strict
preflight throws on its refusal and additionally requires `build` and
`artifact`; it never falls back to recompilation or infers missing identity.
Legacy declaration-cache acceptance without these pins does not qualify a
current module. A preparation still cannot enter measurement execution.

The compiled identity is byte based, not inferred from HEAD or a recipe's
commit string:

- `inputs` keys are VFS basenames under `<root>/src`, independent of caller
  cwd or the facts-file directory. Each hash is recomputed, and the complete
  `.wat`/`.watx` filename set must match. `watx-closure.js` reads all such
  files into its VFS and records their original bytes; this inventory is
  deliberately broader than only reached include forms.
- The compiler fingerprint covers the four vendored parser/stages/codegen/
  compiler files, with names and separators. `buildFingerprint()` separately
  covers the seven named `BUILD_FILES`, binding the closure/options driver,
  protected-writer generator, compiler loader, layout stamp encoder, compat
  trampoline and facts writer. Changing any one of these seven helpers
  refused in authored controls. The compat helper is conservatively bound
  even though the primary artifact uses tail calls.
- The module fingerprint requires positive safe-integer byte length and
  SHA-256 of the final primary artifact. The build driver writes this after
  stamping and publishing validated artifacts (`build-compile-wat.js:295`).
  Equal size does not excuse a different hash. The verifier itself does not
  compile, validate wasm or mathematically derive the module from sources.
  Facts remain trusted producer records, not signed attestations.

An unrelated later `host.js` change does not change those immutable compile
inputs: the authored control with an extra later host file passes. This is
correct, and does **not** make that host compatible with an old snapshot.
Historical `game-measurement` loading instead binds original recipe/capture
artifacts, source-patch hash and assertions (`perf-suite.js:181–202`), rather
than demanding that today's source tree equal an old capture. Crossbuild
qualification separately requires original source-manifest pins and equal
filtered host manifests (`perf-crossbuild-qualify.cjs:204–229`); current gate
jobs also check requested source/module identities and qualified host sets.
Do not relabel an old module as a current build, or treat a newer Git label
as recovered compiler provenance.

## Containment and refusal

`perf-suite.js:140–155` rejects absolute paths, backslashes and `..` path
components, resolves symlinks, requires the real file strictly beneath the
real base, requires a regular nonempty file, and checks its SHA-256.
Preparation facts/module pins use the repository as base; ordinary capsule
pins use their capsule directory. Controls reject traversal, absolute and
backslash paths and a symlink escaping an authored repository (its target is
still inside this task's run). An internal symlink to the same pinned bytes
passes. No real external path was accessed by these controls.

This containment contract belongs to `perf-suite` artifact loading. The
lower-level `verifyBuildProvenance({file,moduleFile,srcDir,root})` API resolves
caller-supplied paths and does not promise confinement of them or of trusted
repository source/helper symlinks. Do not describe that lower-level API as
the capsule containment boundary. Neither layer establishes atomicity against
concurrent filesystem mutation; source leases remain relevant.

Missing facts/input/compiler/helper/module files refuse with unreadable or
ENOENT diagnostics. Existing wrong compiler/helper/input/module bytes refuse
as changed/fingerprint mismatch. A stale outer artifact pin can refuse at
`SHA-256 mismatch` before strict provenance is reached. Updating that outer
pin alone does not repair conflicting embedded provenance. Added or omitted
compiler inputs refuse on the set check. No refusal was reclassified as a
successful build or gameplay qualification.

## Bounded defect: malformed canonical-build metadata passes

Exact maintained code in `tools/watx-facts.js:124`:

```js
if (!doc.canonical) return { facts: null, reason: 'facts are from a shaken (non-canonical) build' };
```

This accepts `canonical: "false"` because the string is truthy. There is also
no consistency check that `regionShake` is null when `canonical` is true.
The producer writes `canonical: !shake` and `regionShake: shake ? shake.value
: null`; the reader accepts records that contradict that producer contract.
The strict wrapper at lines 167–182 does not close this metadata gap, and
the preparation recipe schema treats the contents of the facts file as an
opaque hashed artifact.

Offline executable witness:

```sh
node scratch/runs/20261203-perf-capsule-source-pin-review/review.cjs
```

`controls.json` records acceptance of `truthy-nonboolean-canonical`,
`conflicting-region-shake`, and `truthy-nonboolean-preparation`; the ordinary
`noncanonical-false` control refuses. The script constructs independent tiny
authored repositories, with synthetic helper text, a two-file source
inventory, and plain text module-identity bytes. It calls the actual
`verifyBuildProvenance()` and, for the preparation witness, actual
`perf-suite.loadRecipe()`. No copied compiler/source tree, module execution,
or actual shaken build is involved. Reproduction recreates only its own
`fixtures/` directory; use it before sealing evidence or in a recovered copy
with the same layout.

Severity is limited to malformed facts validation. No normal producer path
emitting these values, historical capsule acceptance, changed-byte hash
bypass, or gameplay/CPU qualification has been demonstrated. A future narrow
fix should require boolean `canonical === true` and consistent canonical
shake metadata, with authored regression controls; this task changes no
source. This is unrelated to the already known H3 getter/schema producer
gap and six-arm wrong-branch gap, neither of which is claimed as new here.

## Validation and preservation

All 36 authored controls pass, including seven helper-change refusals,
source inventory, compiler/module missing-versus-mismatch cases, outer pin
checks, containment and the bounded metadata witnesses. The harness initially
had a missing closing brace and failed to parse before either initialization
or controls ran; that authored syntax error was corrected. No tracked tests
were executed: `test/test-build-provenance.cjs` was inspected, including its
real-compiler generator regression, because executing that regression would
violate this task's no-build restriction.

Original media and all-instance start/end gates are unchanged. Static review
of `perf-suite.js:460–487` confirms complete END/empty-stack audit, work/mark
identity, two endpoint clocks, exact instance-count rows, matching instance/
kind/tid and monotonic counters, and the summed presentation denominator.
This review did not execute those gates or inspect/replay historical media.
It offers no new H3 movement, snapshot, runtime or performance qualification.

`inputs-before.json`, `inputs-read.json`, `inputs-after-controls.json` and
final `inputs-after.json` pin the same 14 instruction/source/test/doc files;
initial discovery reads preceded the pinned substantive review interval.
`git-before.json`, `git-after.json`, the relevant binary diff (empty at
baseline), foreign WIP hash comparison and the owned note patch retain Git
recovery context. Shared foreign WIP is never edited or reverted; concurrent
changes, if any, are reported separately from this review's stable inputs.
`artifact-manifest.json` checks evidence sizes, SHA-256 and real-path
containment (including the task-local symlink targets). `result.json` is
written last after explicit-path documentation commit and strict SSH
pull/push. Evidence stays below 10 MB and free disk above 6 GB.

All box fields (id, state, expiry, creation/deletion time, stop receipt) are
null: none was created. No automatic-review rejection occurred. Ownership
is released on the append-only board after sealing; this single task stops.
