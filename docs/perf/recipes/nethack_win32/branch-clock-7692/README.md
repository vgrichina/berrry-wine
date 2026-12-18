# Bounded NetHack recovery recipe, 7692 (entry incomplete)

Evidence root: `scratch/runs/nethack-compact-corpus-completion-20261217T7692/`.
Use `/home/user/.nvm/versions/node/v24.18.1/bin/node`. This is a recovery recipe,
not an admitted perf-suite entry. `capture-process.close.json` records the
failed fixed180s original; no game WARP or native qualification exists. Never
reuse that process's endpoints or promote its start capsule to completed work.

`prepare.cjs`, `storage-admission.json`, `launch.json` and `capture-args.json`
retain the exact launch, unchanged inputs/flags/batch clock/live renderer,
immutable S145/module references and serialized resource admission. They are
historical provenance, not permission to rerun a closed scope. The valid S145
is in the 7632 run; the exact module, registry and VFS inputs stay in 7524.
Neither input is copied. Their full hashes are in `preparation.json`.

`published-snapshot.cjs` serves only four exact validated `9fae34a78` files from
Git: snapshot format/session, phase storage and verifier. `observe.cjs` installs
the TOTAL write guard, logs loaded-source hashes and Worker lifecycle, and
redirects only host export destinations into this owned run. Logical execution
flags and immutable VFS inputs stay unchanged. `route-audit.json` authenticates
actual compiled hashes and distinguishes the failed perf scope from the
separate successful full-state scope. Git plus the retained owned patches and
peer physical diffs is the source archive; there is no source-tree copy.

`verify-launch.json` and `fullstate/verdict.json` retain the actual full145..465
A/C/R check. `verify-preload.cjs` applies the same published snapshot code and
TOTAL guard to every writing Node process. `exact-phase-recovery.json` records
actual NEW-path reconstruction of both compacted capsules. To recover again,
load the corresponding `fullstate/*.recovery.json` and call the published
`tools/snapshot-phase-storage.cjs` `restore(manifest, NEW_PATH, limits)` with
explicit `minimumFreeBytes >= 1500000000`, `maxOutputBytes = 16777216` and
`timeoutMs = 60000`. The retained base, patch and manifest pins must all match.
Choose an absent destination within a freshly admitted bounded scope. Recovery
checks the full original bytes/length/SHA, joins the child and fsyncs the file.

Compact original/qualification JSON recovery uses
`tools/perf-proof-storage.cjs`. Call `recover({source: ABS_GZIP, destination:
NEW_PATH, plainBytes, plainSha256})` with the exact receipt fields from
`*.recovery.json`. Production-relative `source.path` pins are relative to that
production root. The concatenated gzip is a representation of the full JSON;
recovered data never grants a live original capability. Closed-control JSON
ledger recovery is recorded separately in `closed-ledger-recovery.json`.

`small-native-v7-process.*` retain the 197-check actual V8/SpiderMonkey fixture;
`production-v2/` retains the full512 compact/block authored production chain.
Both are authored controls, not NetHack qualification. `final2-*.close.json`
retain focused tests and locked-build joins. Earlier failed controls and the
identified orphan cleanup remain separate and unqualified. `result.json` is
written last after source publication and final inventory. No performance gain
or quiet-box measurement is claimed; no box was created.
