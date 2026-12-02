# Build, provenance and storage static review — 2026-12-02

Reviewed `2adea2941`, `083a5907a`, `7dce3264d`, `3e03159d4` and
`ad033400c` against current source at
`e752ec0e52fc6c0b463f34261ab3e1c86ae5f22f` (the reviewed implementation
files had no working-tree diff). Static compatibility engineering only:
no build, emulator, browser, replay, profiling, dependency installation or
new test execution. Existing logs were read, not rerun.

## P2 — Strict current-build provenance omits the build-side source generator

**Location:** `tools/watx-facts.js:134` delegates source freshness to
`loadFacts`; its compiler check at line 103 uses the four-file list at
line 40. Lines 104–123 check only `src/*.wat(x)`. Lines 137–146 then
compare the existing module to the existing facts' artifact pin.

**Concrete trigger:** retain a successfully built facts/module pair and its
preparation recipe, then change the generated wrapper body in
`tools/protected-writer-entries.js:331`, leaving `src/`, the four vendored
compiler files, facts and module untouched. For example, adding a `(nop)`
before the generated call changes the compiled wrapper body without changing
any identity the verifier reads. This is a build-source edit, not guest
binary modification.

**Why it matters:** this helper participates in every runtime compile:
`tools/build-compile-wat.js:163` reads the original source closure, line 167
prepares it, and line 193 records facts against the original closure.
`tools/watx-closure.js:115` calls `protectClosure`, which generates the
export wrappers. `tools/watx-facts.js:65` stores original input hashes and
only the vendored compiler fingerprint; it does not bind this transformation.
After the trigger, every verifier predicate still has the same inputs and
passes, although a current build would emit different module bytes.
`tools/perf-suite.js:173` also accepts the unchanged preparation pins and
calls this verifier, so it reports a successful current-tree preflight for
the stale build. The artifact SHA correctly identifies the old bytes; it
does not establish their correspondence to the current build sources.
Preparation still cannot become measurement evidence through this path.

**History:** `7dce3264d` introduced the strict verifier and preparation caller.
The narrower four-file fingerprint already existed in its parent for the
declaration cache. This is an inherited omission exposed by the new strict
current-build contract, not evidence that these commits changed gameplay or
corrupted an artifact. No runtime failure was reproduced or inferred.

**Focused follow-up:** bind the build-side transformations and compile/stamp
configuration as well as the vendored compiler and original WAT inputs;
at minimum include `protected-writer-entries.js` and audit the byte-producing
build helpers. Treat facts lacking this strict provenance as requiring rebuild.
Keep the legacy declaration-cache policy explicit if backward compatibility
is retained.

**Regression test:** use a tiny runtime closure through the real protection
and compilation path to emit facts/module and a pinned preparation. Verify
initial acceptance. Change only the wrapper generator to insert a `(nop)`;
require both strict verification and preparation validation to reject the old
pair before rebuilding. Rebuild the fixture, assert that module bytes changed,
and require fresh verification to pass. Use a disposable fixture, no retained
run dependency. This tests the caller's stale-build contract, not a duplicate
implementation of the fingerprint. Existing `test/test-build-provenance.cjs:16`
creates only the four synthetic compiler files and original WAT inputs;
its mutation cases cover those inputs and the module, not this generator.
`test/watx-compiler-facts.test.js` checks protection/compilation equivalence,
but does not test strict invalidation when the generator changes.

## Other reviewed behavior and limits

| Change | Cross-check and conclusion |
|---|---|
| `2adea2941` unchanged combined WAT | Bounded byte comparison includes wrapper, include order and EOF; loops handle short reads/writes. `test/test-concat-wat.js` covers same-size mutations with restored mtime, boundaries, truncation, appended bytes and nonregular outputs. Changed output is still truncated in place: interruption can leave partial diagnostic WAT, but this predates the commit (`openSync(..., 'w')` in its parent). `tools/build.sh:625` confirms this output is not compiled. No new interruption defect established. |
| `083a5907a` identical Wasm publication | `tools/build-compile-wat.js:238` still compares bytes after compilation and validation. Changed bytes use a temporary sibling directory and rename; retained hard links survive. Identical regular entries preserve their bytes/inode; symlinks take the replacement path. Isolation tests exercise same-size changed bytes, retained links, symlinks and denied redundant workspace. Multi-artifact publication is not a transaction, as before; stale facts plus changed tail bytes fail the new strict module pin. No new interrupted-write regression established. |
| `7dce3264d` remaining provenance behavior | VFS basenames resolve under repository `src/`, unrelated cwd is covered, input set changes fail, and the final stamped tail-call bytes receive the artifact pin. Missing/legacy module pins fail strict checking while legacy declaration-cache reading remains supported. Optional preparation pins pass through the repository containment check. Generator omission above remains open. |
| `3e03159d4` snapshot codecs | Tags 0/1 retain raw/zstd meaning; tag 2 uses matching zlib-wrapped deflate/inflate. Session META/DIGS stay raw. `tools/perf-gate-job.cjs:110` reads only raw META; `tools/snapshot-verify.js:143` compares decoded chunk data. Old readers' codec-2 rejection and Node 20's inability to read zstd are documented compatibility limits, not hidden regressions. Temporary-file rename predates this codec change. |
| `ad033400c` compact corpus | `archiveInputs` calls the maintained full archive verifier, matches exact member size/SHA and rejects duplicate logical mappings; mapped failures do not fall back to disk. `archivedChunks` caps decompression at 256 KiB and rechecks chunks/member hashes. Metadata is capped at 16 MiB, descriptor at 8 MiB, sample lines at 1,048,576 JS string code units and leaf maps at 100,000. The verifier caps archive/manifest/object counts and uses finite deadlines. Streaming delegates leaf parsing to `decodeSamples`; tests compare full raw/archive reports including UNKNOWN, split UTF-8, next-line leaves and edge samples. No concrete bounds or attribution regression established. |

Existing evidence inspected: `20261202-concat-unchanged-output/focused.log`
(14 cases), `20261202-build-disk-workspace/new-pass.log` (isolation pass),
`20261202-perf-capsule-source-verifier/{focused.log,result.json}` (88 focused
tests reported), `20261202-portable-snapshot-compression/node{20,24}-format.log`
(raw/portable round trips and zstd on Node 24), and
`20261202-census-compact-input/focused-final.log` (46 passes).
These logs do not exercise the generator-only provenance trigger.

Review evidence and exact identities:
`scratch/runs/20261202-storage-provenance-static-review/`.
No production changes. No box created: ID, state, expiry and stop receipt null.
