# Build-facts canonical metadata reader fix — 2026-12-03

`loadFacts()` now requires `canonical === true` and rejects a present,
non-null `regionShake`. This closes the malformed metadata gap identified in
`24449c516` without changing compiler, seven-helper build, source inventory,
or module byte/hash checks. There is no established normal producer emitting
these malformed records, module-hash bypass, or historical capsule admission.

The maintained `buildFactsDocument()` producer writes boolean `canonical`
and `regionShake: null` for canonical output. Its shaken output is already
ineligible. Omitted `regionShake` remains explicitly supported: the version-1
schema in `docs/watx-facts.md` permits additive fields and maintained synthetic
declaration-cache fixtures omit this field. Presence therefore imposes the
null consistency check; absence does not create new build provenance.
Absent `build` still permits only the existing declaration-cache use, while
strict verification still requires both build and module fingerprints.
Present invalid or stale provenance never becomes legacy by this change.

Evidence is in `scratch/runs/20261203-build-facts-canonical-metadata-fix/`.
The independent `witness.cjs` authors two tiny source inputs, synthetic helper
and compiler identity bytes, and module identity text that is never executed.
It calls the actual `loadFacts()`, `verifyBuildProvenance()`, and perf-suite
preparation loader with freshly hashed outer pins. Before the fix, ten
malformed cases unexpectedly passed all three paths: string false/string
true, numeric/object/array canonical values, and boolean true with five
non-null shake values (string, zero, false, object, array). Afterward all 13
cases pass their expectations, including valid null, omitted shake, and false
shaken controls. No compilation or module execution is involved in this witness.

Tracked regressions generate their own disposable fixtures locally; they have
no dependency on scratch evidence. The 13-case matrix exercises the same three
maintained paths. An additional legacy test proves omitted shake plus absent
build/module pins still serves the declaration cache, refuses strict preflight,
and refuses contradictory shake metadata even without build provenance.
Existing seven-helper mutation, input inventory, missing-versus-mismatched
compiler/module, artifact pins, and preparation containment tests remain.

Validation commands:

```sh
node scratch/runs/20261203-build-facts-canonical-metadata-fix/witness.cjs --require-pass
node --test test/test-build-provenance.cjs
node test/watx-compiler-facts.test.js
bash tools/build.sh
```

The focused tests pass (46 tests and 116 compiler-facts checks). The full
ordinary build passes under the same continuous `/tmp/wine-build.lock` lease
as edits, tests, and own explicit-path commit/publication; its final receipt
is retained in `full-build.log` and `result.json`. The build's wall-time budget
warning is informational; its enforced checks pass. No timing conclusion is drawn.

Scratch witnesses were prepared first. Shared edits and lock queuing waited
for Heroes III's explicit 01:00:46 UTC closure/postflight source-lease release
after its missing `stdole32.tlb` prelaunch refusal; the snapshot trailer worker
then published and released before this worker acquired the ordinary lock.
Controller completion/release was also observed. No prior H3 pinned artifacts
were accessed, modified, or relabeled current. This facts-helper edit changes
the build fingerprint and the ordinary build regenerates current facts.

Initial discovery reads preceded the first evidence pins. Subsequent
before/read/lease-before/after input hashes identify intended reader/test
changes and concurrent foreign publications separately. Git commits plus the
relevant binary diff and owned new-note patch provide recovery; no source-tree
snapshot or retained module copy is needed. Artifact size/SHA-256 and real-path
containment are checked before `result.json` is written last. Evidence is
bounded to 20 MB and free disk remains above 6 GiB. Publication uses strict SSH
pull `--no-rebase --no-edit origin main` and push immediately after commit.

No game/browser route, historical module/capsule execution, replay/timing,
download, box/key access, deployment, worker, or rejected-action retry occurs.
Box id/state/expiry/create/delete/stop-receipt fields are all null. Ownership
and source lease are released after publication, and this single task stops.
