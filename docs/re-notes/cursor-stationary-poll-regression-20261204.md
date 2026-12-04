# Stationary cursor polling regression — 2026-12-04

Extended `test/test-hidden-relative-mouse.js` with one self-contained Node
regression for emulated Windows guest cursor behavior used by original games.
It executes the production browser-input adapter in an isolated VM context,
the actual Win98Renderer input/window lookup, and actual host `set_cursor`.
The inert DOM supplies no cursor decision logic. Guest export boundary values
are inputs; this does not execute WAT ShowCursor or guest code.

After one initial mousemove, only the registered 100 ms callback updates the
visibility class. Independent literal expectations are:

| State | `guest-cursor-hidden` | Inline cursor |
|---|---|---|
| Count 0, arrow | false | `default` |
| Count -2, arrow | true | `default` |
| Count -1, arrow | true | `default` |
| Count 0, NULL | true | `none` |
| Count 0, restored crosshair | false | `crosshair` |
| Count -1, selected crosshair | true | `crosshair` |
| Count 0, preserved crosshair | false | `crosshair` |

The maintained CSS precedence assertion remains: the hiding class has
`cursor: none !important`. Browser computed CSS, visible pixels and scheduling
latency remain UNKNOWN. No pointer-lock lifecycle or duplicate thread matrix
was added. Existing polling in `test-browser-relative-mouse-latch.js` uses a
stub renderer and checks capture intent, so it was not equivalent coverage.

Validation: `node test/test-hidden-relative-mouse.js` PASS; a run-local mutation
that removes the polling callback's visibility sync fails at the first
stationary negative-count assertion. `flock /tmp/wine-build.lock bash
tools/build.sh` PASS is recorded in the evidence directory. Two preliminary fixture
failures (missing setTimeout binding, then canvas.focus) were setup errors,
not production defects. No production source changes were needed.

Timers are captured by a fake scheduler, never started, and discarded in
`finally`, including the unrelated keyboard interval. Unexpected timeouts fail
the test. The VM does not replace process-global DOM or timer APIs. No browser,
WASM, game, disassembly, media, Boat or workers were used; box ID, state, expiry
and stop receipt are all null.

Evidence: `scratch/runs/20261204-cursor-stationary-poll-regression/`. Git is the
source archive; baseline commit/hashes and relevant binary diffs identify the
read-only foreign source state. The owned patch and publication receipt retain
the exact test/note recovery information. Only the test and this note are
committed; final checks, preservation, cleanup and publication are recorded in
`result.json`, written last.
