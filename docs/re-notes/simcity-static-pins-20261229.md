# Canonical browser static pins, 2026-12-29

Run: `P2-simcity-static-pins-20261229`. This repairs a shared boot prerequisite
for SimCity, Cave Story and Claw. It does not retry the permanently closed
SimCity boot at `P1-simcity-current-main-gameplay-20261229`, or establish new
gameplay, sound, Quit, retirement or performance results.

## Cause and change

The failed original used 185 static pins at `ba129bfb3733d2e6a239d5d17f1205da72245bb0`.
Its canonical index declares 128 runtime scripts, including four shared
transforms outside `lib/`: `tools/wasm-replay/wasm-sigs.js`, `log-format.js`,
`gexport.js` and `observe-globals.cjs`. The old enumerator restricted traversal
to `lib/` and omitted `.cjs`. Missing transforms cause the first snapshot
consumer to throw while destructuring `gexport`, before a game is launched.

The enumerator now reads the actual immutable `WINE_RUNTIME_SCRIPTS`
declaration, retaining its named paths, and follows the existing literal
library/Worker dependency scan with `.cjs` support. It also follows explicit
page script and metadata links, the manifest's icon members, and the declared
conditional isolation worker `sw-coi.js`. Host initialization additionally
requests `src/api_table.json` for ordinal resolution; that single declared data
object is included. This is not a directory grant for `src/` or `tools/`.

The resulting inventory has 196 pins: all 185 old pins have identical lengths
and SHA-256 values, plus four replay scripts, the manifest, four declared icons,
the isolation worker and the API table. Paths and contents come from the exact
Git commit. Enumeration never consults physical worktree files, substitutes
generated content, or enumerates game media. The authenticated reader still
refuses stale, missing, duplicate, extra, malformed, wrong-length and wrong-hash
inventory rows; the shared handler retains its path and per-read checks.

`build-info.js` is explicitly deployment-generated and ignored by Git. The
canonical index documents its local 404 and uses the `dev` version fallback.
It remains unauthorized; a physical deployment artifact cannot enter these
pins. `manifest.webmanifest`, by contrast, is tracked and explicitly linked by
the page. Its contents and declared icon bytes are now available through the
same pinned handler. No public deployment was performed.

## Validation and recovery

The assigned helper and old `test/test-browser-static-pins.cjs` were untracked
on the starting main. This task publishes the helper and moves the affected
test to discoverable `test/test-browser-static-pins.js`, in the unit tier.
No other helper or source ownership is adopted.

The focused test executes the actual canonical loader in an isolated VM,
verifies its `dev` fallback and all 128 emitted URLs, then evaluates the actual
browser byte adapter, four transforms and first snapshot consumer without Node
`require`, `module` or global `Buffer`. Removing the replay pins reproduces the
original `gexport` exception and four HTTP 404 responses. The complete reader
and actual shared HTTP handler return exact Git bytes for every entry, the API
table and metadata. Controls cover omission, duplicate/unknown paths, stale
commit, SHA/length changes (including the `.cjs` entry), traversal, noncanonical
paths, unauthorized source/tool paths, optional catalog assets, bundles and
changed disk media. The inherited lower-reader invalid-commit control now uses
a directory without physical Git source bytes: its authenticated physical-byte
optimization previously made the old test's expected 404 incorrect. The static
reader's own stale-commit rejection is separately tested.

`test/test-browser-pinned-media.cjs` and `test/test-web-pwa-metadata.js` also
pass. The final normal locked Node 24 FULL passes with unchanged gates and
budgets (55 processes, compiler 284.5 MB). The first FULL's cross-platform
calibration warning is retained; the final FULL is under budget. Current
modules remain:

- Tail: 3,000,691 bytes,
  `bd92fc70f3a8269ba62dac7a2f3cd5fd2f154fb32bb2e96be2d83e00ac709623`.
- Compatibility: 3,003,772 bytes,
  `3add67b5cbf89ff08f2af4a1467d2bb09e5948d71c2e0beab1bce27e91985188`.

Evidence is in `scratch/runs/P2-simcity-static-pins-20261229/`, including the
historical inventory SHA, complete current pins and new-object hashes in
`dependency-closure.json`, actual-entry reproduction, focused logs, normal FULL
log, exact owned-file patch and publication receipt. `result.json` is written
last. Git plus the recorded patch recovers source; normal `tools/build.sh`
recovers modules. No source snapshot, game/browser runtime, emulator lease,
external box or public deployment was allocated. Box ID/state/expiry/stop
receipt are all null. P1 callers must regenerate pins against current published
main and obtain their separate fresh runtime handoff; old failed scopes stay
closed.
