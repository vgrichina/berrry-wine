# Original Civ II Win16 Move Pieces observation: startup disk guard

Run `20261203-civ2-win16-original-move-pieces-observation`, 2026-12-03 UTC.
**The one fresh registered browser launch was terminated by its disk guard
before the first tutorial screenshot or command-queue READY. No Move Pieces
selection or consequence was observed.** The post-city unit queue, active
unit and end-turn prompt remain UNKNOWN. No emulator defect is established.

This is ordinary emulated Windows UI/input compatibility work for Wine
Assembly. No roster or command-table static analysis was repeated. The
[short-temp tutorial route](civ2-win16-shorttmp-browser-turn-20261203.md),
[earlier blocked continuation](civ2-win16-visible-move-pieces-consequence-20261203.md)
and [starting roster](civ2-win16-original-tutorial-unit-roster-static-20261203.md)
are historical evidence, not current readiness.

## First blocker and observation limits

Preparation admission found 6,147,338,240 bytes free on `/home`; launch
admission at 07:14:33.277Z found 6,145,638,400 bytes. Both exceed the
6,000,000,000-byte floor plus 50,000,000-byte browser/temp/evidence reserve.
The independent native supervisor sampled every 100 ms and stopped the run
at 07:14:39.259Z when available space reached **6,013,313,024 bytes**, below
its 6,020,000,000-byte stop threshold but still above the floor. This is the
sampled minimum across 57 samples; it is not a continuous global guarantee.
The evidence does not attribute the shared filesystem drop to one process.

The browser log records navigation to the fresh local page and
`launching civ2_win16 ...`, then `Attempted to use detached Frame` at
`tools/web-input-probe.js:646` during its launcher/lobby polling. The native
receipt identifies disk termination as the first stopping condition. Local
404s during asset probes remain in the compressed console log; they do not
establish a missing required file or an independent game failure.

No language screenshot, tutorial UI transition, Washington map, View menu,
active unit name/Moves or end-turn prompt was captured. The twelve documented
prefix requests were rewritten into fresh owned templates but **none was
submitted**. No guest keydown/keyup, Enter, toggle, Skip Turn, guest message,
forced callback, patch or additional gameplay occurred. Key release and guest
input consumption have no runtime evidence. There is no command ACK or normal
quit ACK; supervised termination must not be reported as normal browser/CLI
closure. The closed scope was never contacted or relaunched.

## Verified preparation and retained build

Absolute Node `/home/user/.nvm/versions/node/v24.18.1/bin/node` was used for
preflight and launch. The maintained probe used headless installed Chrome,
1000×800 viewport, `--disable-dev-shm-usage`, and the fresh short disk-backed
temporary path `/tmp/c2o-RkRFHA`. The app's registry entry has no `bigMemory`
requirement; one weighted slot, slot 1, was held through `flock -n`.

All 339 deduplicated local manifest/original/codec paths were actually read
and hashed in place. Original `cd/CIV2/CIV2.EXE` matches SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`;
`TUTORIAL.SAV` matches
`21b36d9a00aaf1941b124130ffd7225984d2d77a53e36d0a8e25c3c88557cc49`.
No missing media was substituted or downloaded.

Canonical `build/wine-assembly.wasm` matches the retained successful ordinary
full-build provenance from the short-temp run: 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
That run's retained build log hash and current module identity are recorded.
**Current source was not rebuilt.** Foreign host/browser/keyboard/scanner and
`test/run.js` command-progress WIP was read-only; exact Git identity, relevant
binary diff and selected runtime pre/post pins are retained. The module's
actual browser response body and completed guest initialization are unverified.

Current checks passed under Node 24.18.1:

- `test/test-browser-key-reentrant-extra.cjs`
- `test/test-value-probe-segmented.cjs`
- `test/test-control-session.js`
- `test/test-web-input-probe-range.js`

These are harness/input checks, not successful tutorial execution. No ABI
rebuild was requested by a demonstrated failure, and no full build was run
for this note-only assignment. Fresh owned helpers were derived from the
documented route; no prior controller, watcher or endpoint was executed.

## Closure and publication

Native runtime was bounded to 540 seconds with cleanup by 565 seconds,
five-second TERM grace, 60-second app launch, 30-second launcher/protocol
bounds, 420-second continuation bound and 45-second per-action ACK bound.
The native scope ran from 07:14:33.290Z to 07:14:39.566Z and exited through
SIGTERM after the disk trigger, with `leaked=false` and no KILL escalation.
All 17 tracked native PIDs and the launch supervisor were independently
verified absent. Slot 1 was released and its nonblocking free-lock probe
passed. After that check, only the task-owned temporary directory and its
remaining Chrome files were removed; its absence was verified. No process,
temporary profile, build lock, emulator slot or board watcher remains owned.

Evidence is below 5 MB, with compressed logs and no captures, media/module
copies, snapshot, WARP, source archive or frame series. No timings/performance
claim, Boat box, worker, production/test edit, Wine reference, public deployment
or automatic-review rejection occurred. Box ID/state/expiry/create/delete/stop
receipt are all null. Only this note is committed with the run ID and passing
checks in its message, followed immediately by strict-SSH pull/push. Artifact
hashes are read back before writing `result.json` last. Ownership is released
and this single task stops at the recorded first blocker.
