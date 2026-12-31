# LF2 fixture spawn options repair, 2026-12-31

The new run-local caller puts the existing `cwd` and `env` object inside
`spawnOptions`. That is the entire caller change. The maintained queue and driver
already forward this object correctly; no production change is needed.

Evidence is `scratch/runs/P2-lf2-fixture-spawn-options-20261231T1430/` (`D`).
This is Windows98 emulator compatibility and guest-input preparation. The
[previous failed native scope](lf2-stage15-current-prerequisite-20261231.md)
remains closed, its caller SHA `26cf5a71…` unchanged, native **FAIL**, original
**UNRUN**. No previous grant, endpoint or save state was reused.

`D/native/native.cjs` and `D/caller.patch` contain the exact necessary fix.
`D/test-spawn-options.js` evaluates that caller's actual configuration expression
and launches the maintained `tools/bounded-control-queue.cjs`, its maintained
driver, and the retained actual `native/desktop.cjs` entry in separate local
control directories. A read observer records the desktop entry's cwd, environment,
grant path and exact grant hash without replacing the queue, driver, policy or
desktop. The corrected configuration delivers all four correctly. Four controls
detect missing environment under `spawnOptions`, missing cwd under
`spawnOptions`, a nonexistent grant path, and a missing scope variable.

These are deliberately pre-acquisition controls, not normal native fixtures.
Every control uses an explicitly invalid authored grant. The unchanged native
policy rejects its authority before calling allocation guards or acquiring a
display. Missing environment and nonexistent grant cases fail at the actual
desktop read instead. Missing cwd/scope are observed boundary mismatches; no
claim is made that the unchanged policy reached its later cwd/scope assertions.
All five actual queue processes exit1, their children exit1, and both output
streams reach EOF, gzip completion and fsync. There is no fake normal receipt.
`D/affected-boundary-controls.json` states `nativeQualified:false` explicitly.

The first local control failed because the observer matched a desktop frame
deeper in the stack while loading policy, then attempted to recreate its RAW
file. Its original `controls/` evidence and stderr remain. The corrected observer
matches only the direct desktop caller; the five successful controls are in
`controls-v2/`. This local instrumentation failure grants no native/game credit.

`D/current-authentication.json` rechecks all167 compiler inputs,196 canonical
files and524 stock assets against the unchanged current binding. Physical and
retained P0 modules/facts match `P0-after-mac-offload-20261231T0908`: tail module
`e5c5cf85ee4771b19f7531af9993d62d74f057d0ebbfc21c7993dafd85f8b86b`, compat
`c544323867164e58c880b4515dabf89a85ccdf073976918eac2445a97d22bbfc`.
Normal locked FULL and focused qualification are reused from P0; no compiler,
production code or stock asset changed. The relevant working-tree binary diff
is empty. The old failed caller, maintained queue and driver hashes also match.

The new caller is a source repair, not an admitted standalone remote bundle.
Fresh helper/worker/namespace/contract bindings and current ROOT physical/source
authentication are still needed before staging. Then separate finite ROOT
grants must authorize actual staging, all-unique lossless file return, real
normal/refusal/forced-deadline native fixtures, another complete return and
physical closure. A distinct fresh original grant is required afterward.
No existing authority is extended by this repair.

The unchanged original route must retain RAW first and return every unique file
losslessly before semantic acceptance. Both full16-host/7-alias and input
censuses, exactly one awaited actual finish and all actual normal joins remain
required. Fresh stock RGB565 Stage1-5 gameplay, onward combat, audio/input,
Escape and original closure remain unproved. Original runtime/cleanup/whole
bounds remain45+10+5 minutes before16:00Z, with postflight margin required.

No host, API phase, lease, native fixture, browser or original was allocated by
this worker. Box ID/state/expiry/stop receipt are all null. ROOT retains its two
hosts for Cave/Claw; this work has no authority over them. Result/recovery
metadata is retained in D; no new music, media, game state or performance claim
was produced.
