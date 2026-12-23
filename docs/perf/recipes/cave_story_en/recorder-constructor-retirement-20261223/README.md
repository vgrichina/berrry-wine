# Partial recorder construction cleanup recovery

The [finding](../../../../re-notes/cave-recorder-constructor-retirement-20261223.md)
describes the constructor failure ownership gap and its functional coverage.
This is a lifecycle fix recipe, not an accepted game measurement or perf entry.

Recover the tracked versions from the commit containing this recipe:

- `tools/wasm-replay/record.js`
- `tools/perf-production-runner.cjs`
- `test/run.js`
- `test/test-perf-recorder-constructor-retirement.js`

Evidence is in `scratch/runs/P2-cave-recorder-constructor-retirement-20261223/`.
The run retains the base commit and owned diff, per-scope source hashes, actual
native receipts, compressed stdout/stderr, and locked-build step/calibration
receipts. Failed development scopes are preserved. No source tree or game
binary archive is needed.

With current owner resource admission and runtime leases, run the new unit,
`test/test-perf-recorder-failure-retirement.js`, and
`test/test-wasm-replay-export-ranges.js` under maintained native supervision.
Use Node24.18.1 and a fresh short disk-backed TMPDIR so the desktop socket fits;
never reuse a historical scope, socket, handle or failed output directory.
The CLI fixture clears inherited process-desktop authority itself. Retain the
failed case's actual error rather than accepting an unrelated exit 1.

Before publishing code, run the normal physical build with NODE_OPTIONS unset,
Node24.18.1's bin directory in PATH, and
`flock /tmp/wine-build.lock bash tools/build.sh`. Do not change the build budget,
scanner defaults, complete-window rules, or the owner resource floors.
The author also runs the affected regression after publication.

The failed owner exposes only close/report. Close awaits rollback and rejects
with the original constructor exception; report distinguishes failed
construction and secondary cleanup failures. It does not grant successful
recording, completed performance work or original-game acceptance.
