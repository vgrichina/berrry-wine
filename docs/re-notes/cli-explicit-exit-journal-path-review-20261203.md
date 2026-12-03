# CLI explicit exits and command-journal closure (2026-12-03)

**Actionable source finding:** `--control-stdin --control-command-progress=PATH
--auto-mouse=0,0,1,1` without `--max-batches` reaches the explicit status-2
exit at `test/run.js:2686`, after journal startup at 1830–1831. Its diagnostic
is `--auto-mouse with --control needs an explicit --max-batches (the sweep is
pre-scheduled per batch)`. No control-mode guard excludes this combination:
the progress option requires stdin control, and that mode makes the default
budget Infinity (332–335). With otherwise successful ordinary initialization,
the finite-coordinate check passes and the finite-budget check fails before
stdin command installation (8738). The auto-mouse block runs before module
compilation at 5470, although earlier CLI compilation/read/setup may occur.

`process.exit(2)` cannot settle `mainRun`, so neither the failure-cleanup catch
nor the outer Promise finalizer at 14232 can retire the journal. This is a
source-established closure gap separate from the already repaired missing-pin
guard. **Runtime reproduction of this error is UNKNOWN in this task.** No
production or tracked-test edits were made, and no existing WIP is qualified.

## Explicit exit inventory and control flow

Line numbers refer to the current source pinned in this run's
`source-pins.json`, based on Git `43e0407df2b5032e0ca3de2c5fee1c52ecf70efa`
plus the retained relevant diff. These are actual calls, excluding the signal
handler's comment and assignments to `process.exitCode`.

| `test/run.js` line | Trigger / status | Relationship to journal |
|---|---|---|
| 264 | Invalid D3DIM renderer / 2 | Top-level option validation, before `main()` and start; no started journal to close. |
| 328 | Frozen without HTTP or stdin control / 2 | Before start; also excluded when the progress option's required stdin mode is present. |
| 364 | Memory size outside 512..2048 / 2 | Top-level option initializer, before start. |
| 1221 | Invalid stuck-after / 2 | Top-level validation, before start. |
| 1244 | Unknown app / 1 | Top-level app initializer, before start. |
| 1538 | Threads plus no-threads / 2 | Top-level validation, before start. |
| 1722 | More than 16 count addresses / 1 | Top-level validation, before start. |
| 1878 | Compiler returns failure/no binary / 2 | Inside main after start, only in the compile branch; no control-mode exclusion. Would bypass finalizer if reached; not executed. |
| 2682 | Auto-mouse lacks four finite coordinates / 2 | Inside main after start; compatible with stdin control and a finite explicit budget. Source-only additional branch of the same validation gap. |
| 2686 | Auto-mouse with nonfinite batch budget / 2 | Selected finding above; stdin control's ordinary default reaches this condition. |
| 5475 | Pinned artifact fails `WebAssembly.compile` / 1 | Inside main after start; catch rethrows for unpinned modules but explicitly exits for pinned ones. No control exclusion. Not executed. |
| 5507 | Present layout stamp disagrees with JS mirror / 2 | After successful module compile; absent stamps skip the check. No control exclusion; not executed. |
| 5874 | Invalid VLAN IPv4 octets / 2 | After instantiation; requires VLAN_IP and owner support for setter. No stdin-control exclusion; API-support reachability not runtime verified here. |
| 5892 | Pipe std attach returns zero / 2 | Requires PIPE_STD, exported pipe attachment, and failed attachment. No control exclusion; actual zero-return trigger not established here. |
| 6975 | Registry import throws, e.g. missing named input / 1 | Inside `if (ctx.vfs)` and REG_IMPORT; ordinary missing-file error caught locally and exits. No control exclusion; not executed. |
| 6996 | Save import throws / 1 | Inside `if (ctx.vfs)` and IMPORT_SAVES; missing input or lack of required app can reach catch. No control exclusion; not executed. |
| 7158 | Declared DLL seed missing / 1 | Non-DLL-target graph-resolution branch invokes `onMissing` with seed true; registry or explicit DLL seeds are mandatory. No control exclusion; not executed. |
| 7642 | Debug prompt answer q / 0 | Function body after start, invoked by breakpoint/stepping/watch/API-break paths. The stdin incompatibility comment is not an enforcing guard; no demonstrated impossibility with progress enabled. Interactive path untested; no claim that NDJSON commands deliver q. |
| 11891 | Batch execution catch after crash diagnostics / 1 | Main batch loop after start; no control exclusion. Requires the diagnostic calls to finish; later diagnostic failure could instead reject. No injected exception or runtime crash used. |

Thus seven calls precede startup and twelve lie in main or its callbacks after
startup. The latter are conditional bypass candidates, not twelve reproduced
defects. The named helper, reader and failure-cleanup modules contain no explicit
`process.exit` calls. The focused test's watchdog exit at line 407 belongs to
its test process, not the CLI. Missing-pin now sets `exitCode = 2` and throws;
its already tested fix is excluded from this finding. Other exitCode writes
leave Promise cleanup possible and are not immediate exits.

## Bounded observation and its limit

Evidence: `scratch/runs/20261203-cli-explicit-exit-journal-path-review/`.
Only two tiny authored JS child scopes ran, sequentially under
`tools/native-supervise.cjs`: 10-second runtime, 15-second cleanup deadline,
one-second grace, and 6 GB disk floor. Both joined without leaks or forced
termination; tracked process IDs were absent afterward. No full CLI import,
WASM, build, emulator, browser, game, replay, download, box or worker ran.

The first error child failed to parse before startup: the authored selector
ended the budget span too late, redeclaring AUTO_MOUSE. Native exit was 1;
stderr records the SyntaxError. No journal was created. Its absent terminal
metadata says nothing about production shutdown. The original harness is
recoverable from `failed-check.patch`; `selected-seams.txt` preserves its
overbroad selection. This error child was not retried.

The one corresponding control narrows that span to the actual MAX_BATCHES
initializer and supplies `--max-batches=1`, keeping valid coordinates and stdin
progress enabled. `check.cjs` selects verbatim option, startup, full auto-mouse,
and finalizer/reporter seams; authored bindings replace unrelated setup and
the guest run. It uses the actual maintained journal, Worker reader, and
failure-cleanup helper. Its finalizer closes after the scheduling block returns.
Exit was 0; retained types were READY and coverage-ended, reason shutdown,
terminal true. The terminal file snapshot records retirement requested; the
post-close shared snapshot records joined. No command was admitted. This
control demonstrates ordinary seam fulfillment closure, not the failing
branch's observed production terminal state. `checks.json` records that split.

## Repair scope and focused regression proposal

Own only the auto-mouse validation in `test/run.js` and one focused group in
`test/test-cli-command-progress.cjs`. Route its two detected errors through
rejection while preserving status 2 and exact existing diagnostics, using an
already-reported error marker so the final reporter adds no stack; alternatively
move the validation before journal startup. Do not repair the missing-pin guard
again or alter command/ACK/reader semantics. Other post-start sites above remain
separate source-review candidates, with runtime behavior explicitly untested.

A future focused regression should select the maintained seams, use the real
reader, and check valid coordinates plus omitted budget under stdin control:
status 2, exact stderr, READY then terminal shutdown, awaited retirement joined,
and failure-resource unwind. Include finite-budget success and disabled-journal
controls, and a short-coordinate case for the adjacent guard. Use native finite
supervision; no full CLI or WASM is needed.

Existing implementation eleven-group and missing-pin twelve-group passes are
prior workers' results, not tests rerun here. Their tested uncommitted WIP and
unadmitted full build remain unchanged. Absence of terminal metadata cannot
establish a game stall, ACK delivery, or cause. Recorder remains UNCORRELATED;
GTA2 ctl10 remains UNKNOWN. The previously rejected temporary-path action was
untouched. No Boat box exists: ID/state/expiry/create/delete/stop receipt null.
