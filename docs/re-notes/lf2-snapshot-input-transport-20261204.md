# Snapshot input transport identity, 2026-12-04

The admission defect documented in
[LF2 file-backed recovery](lf2-file-backed-recovery-20261204.md) is fixed in
`lib/snapshot/session.js`: `NON_EXECUTION` now matches `input(?:-file)?=`.
Both supported input transports produce the same execution fingerprint;
changing a file path cannot reject an otherwise compatible checkpoint.
This is emulator guest-input compatibility, not real user input capture.

The existing inline-input policy already permits a continuation schedule to
differ after restore. The file loader supplies exactly that same schedule
string to the existing parser, without trimming or argv expansion. Therefore
file paths belong to the same exclusion. Only this alternative changed:
module identity, schema, integrity, part digests, execution options and all
restore checks remain enforced. Unknown flags such as `--input-file-mode=`
remain in the fingerprint. No saved fingerprint is rewritten or overridden.

`test/test-snapshot-input-transport.js` calls the production fingerprint and
snapshot session with authored data, without instantiating or executing Wasm.
The valid baseline fails both fingerprint equality and actual restore
admission on the file path. After the fix, four save configurations (absent,
inline and two literal file paths) restore across all four transports:
16 successful restores verify saved batch, memory and host state. For each
save, ten execution/unknown-option changes refuse before memory or host
state changes (40 refusals). Temporary containers and session exit listeners
are removed. Two earlier fixture-authoring failures (missing run export,
then missing global section) are retained separately from the valid baseline.

The focused transport, control, census, format and refusal-allowlist tests
pass. The unchanged file-loader regression passes 155,999 bytes and 6,000
ordered actions, including validation and Linux inline E2BIG controls.
The new `.js` test is included in default unit-tier discovery.

Evidence: `scratch/runs/20261204-refill-0933-lf2-input-file-fingerprint/`.
The mandatory locked full build passed; its log and publication receipt are retained
there. The production change and regression are independent of the foreign
uncommitted `test/run.js` transport implementation; that file was only read
and tested. No LF2, game, browser, emulator route, controller, worker or Boat
box was launched. LF2 recovery/body readiness remains UNKNOWN. No screenshot,
gameplay or performance claim follows from this synthetic admission fix.
Box ID/state/expiry/stop receipt are null.
