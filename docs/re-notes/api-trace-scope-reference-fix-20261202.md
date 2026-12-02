# API-exit trace scope regression, 2026-12-02

Run: `20261202-api-trace-scope-reference-fix`.

The reported `traceApiOn` ReferenceError is established in the authored
API-exit test harness, not in the production runner. Both exact reproduction
logs from `20261202-entry-observer-main-coop` (`api-regression.log` and
`api-regression-base.log`) fail at `apiLogRequired(traceApiOn)` during VM
evaluation, before callback installation. Running the unchanged test here
reproduced that same failure (`before.log`).

`test/run.js` declares `let traceApiOn = TRACE_API && !TRACE_API_PAUSED`
in `main()` before the logging callbacks, and the later `trace-api` control
branch assigns that same binding. The harness extracted two later source
spans, omitting the declaration. No production scope fault was established;
the runner is unchanged, including default tracing and the main/cooperative
entry observer.

The existing tracked `test/test-api-exit-observer.js` now extracts the exact
production declaration and API counter state, supplies neutral unrelated
observer/option dependencies, and updates one obsolete mutation anchor to
the current mutable gate. A new authored control executes the exact production
`trace-api` branch after installing the actual API-exit closure. It verifies
initial pause, enable, pause between entry and exit, rearm without stale
correlation, retained filtering, EAX reads, counter folding, and inherited
logger switches. Existing disabled/default, typed/untyped, out-parameter,
ESP and mutation controls remain active. No tracked test reads run artifacts.

Validation: 12 API-exit callback groups and 8 entry-observer groups pass using
pure JavaScript/stubbed guest exports; the full ordinary locked build passes.
The initial added counter assertion expected #675 instead of #676 because
the direct authored paused callback itself increments the API count; that
test expectation was corrected and its failed log retained. There were no
guest/game/browser runs, WASM fixtures, performance measurements, boxes,
downloads or workers. This fixes diagnostic regression coverage and makes
no gameplay or performance claim.
