# Snapshot version refusal diagnostic — 2026-12-04

The production schema refusal now names current and saved part versions:
`snapshot: host schema differs (parts now clock:1,vfs:2; saved clock:1,vfs:1)`.
Previously this version-only mismatch printed identical `clock,vfs` lists.
This is emulator snapshot compatibility engineering; no guest state or route
was executed or changed. Evidence: `scratch/runs/20261204-snapshot-version-refusal-diagnostic/`.

Reachability was confirmed in the current clean `session.js` and `registry.js`
at Git `8377fbdb2d2dc86cf897191c0791c384d1cee99d`. `restoreFrom` checks the
registry schema hash before preflight and admission; the registry hashes
ordered `[id, version]` pairs. No existing version diagnostic repaired that
earlier branch. The authored regression failed against that code with the
old identical-name message, then passed after the change.

Only the error description changes. Current versions come from registered
parts. A saved version requires exactly one matching HOST chunk, a delimited
JSON header containing an integer `v`, and a completely decodable HOST body.
Missing, duplicate, malformed or truncated records report `UNKNOWN`; they
still refuse. Diagnostic parsing calls no registered part callbacks.
Module, configuration, schema and admission checks retain their order and
meaning. No migration, automatic fallback, identity substitution or version
reinterpretation was added. `registry.js` needed no change.

The existing codec/registry test now includes tiny authored session containers
with no prepared module or bound memory. Fifteen refusal controls cover the
version-only mismatch, nine malformed records, missing/duplicate HOST,
module/config precedence and the existing preflight version check. Sentinels
prove these refuse before registry admission, part admission, `beforeMemory`,
save or restore callbacks, and before publishing loaded metadata. A matching
schema/version control reaches ordinary admission and deliberately stops at
its sentinel. Fixtures and session exit listeners are removed in `finally`.

Validation passed on Node v20.20.2: codec/registry plus these controls;
snapshot format (including 616 outer-framing checks and HOST bounds);
snapshot metadata (14 tests); slide limit; refusal allowlist; and
`flock /tmp/wine-build.lock bash tools/build.sh`. The build reported only its
wall-time warning, with budget gates passing. Exact focused source/test pins,
own recovery patch, logs and publication receipts are retained in the run.
Focused dependencies were published and clean; foreign VFS/host/game WIP was
not used or committed. The full build checks the shared dirty tree.

This improves the actionable refusal described in
[the GTA2 next-route note](gta2-next-gameplay-route-20261204.md); it does not
make retained v1 snapshots compatible with v2. Original GTA2 snapshots, media,
modules and route evidence were not read, copied or hashed. No WASM module
execution, emulator, browser, game, capture, download, benchmark, Boat box or
worker was used. The format test allocates synthetic memory only. Tests that
instantiate WASM were excluded under the task restriction; native zstd is
unavailable on this Node version and remains untested. Original gameplay and
continuation remain unqualified. All box fields are null. Disk observations
stayed above 6 GB; `result.json` is sealed last after publication and release.
