# CLI synchronous command error recovery (2026-12-04)

`test/test-cli-command-error-recovery.js` proves one ordinary real CLI session
rejects an invalid step, completes a valid step, and quits normally. It supports
recovering a long original-game route after a command typo; no original game or
route was run in this test.

Coverage inspected first:

- `test/test-cli-step-guest-exit.js`: actual guest ExitProcess rejects an
  unanswered step at close; no subsequent live recovery.
- `test/test-cli-step-exclusive-cap.js`: exact/split/exceeded batch caps; no
  ordinary command error followed by a live step.
- `test/test-control-session.js`: synthetic child/reply and fake-clock error
  cases; no compiled guest recovery sequence.
- `test/test-control-stdin-cli.js`: real Notepad throwing eval followed by
  snapshot/input/quit in closed trace windows, but no subsequent step ACK.
- `test/test-cli-command-progress.cjs` and `lib/cli-command-progress.js`:
  synchronous throw/adoption coverage of the optional journal enqueue path,
  using authored handlers or extracted production bodies, not this real-session
  sequence. `tools/ctl.js` exposes the supported `step` command; the stdin
  protocol and frozen stepping are documented in `docs/cli-run.md`.

The production `step` handler in `test/run.js` validates a positive integer `n`
before updating credits or installing a step waiter. `step(0)` therefore throws
`step needs a positive integer n` synchronously without changing guest state.
The ordinary stdin queue around line 8770 invokes the handler inside a Promise
executor and converts that rejection to an error ACK. The shared client removes
only the matching waiter for `ok:false`, leaving the session usable. This run
does not enable the optional command-progress journal.

The test reuses the maintained exclusive-cap test's tiny authored PE generated
with `makePe`: `push 0; call [Sleep]; jmp back`. This deterministic continuing
guest uses the emulated Windows Sleep API. There is no guest-state injection,
fake child, stdout or ACK. On one live PID it verifies:

1. `recovery-1`: `step(0)` rejects with the exact validation error; the process
   remains alive with no exit or signal.
2. `recovery-2`: `step(2)` returns exactly
   `{batch:2,ran:2,steps:2,frozen:true}`.
3. `recovery-3`: normal quit ACK `{quitting:true}`, actual close code 0, no
   signal, exactly two API calls/two batches in the retained log, no guest exit,
   trap or unimplemented API.

Validation: `flock /tmp/wine-build.lock bash tools/build.sh` passed; the single
focused invocation passed under emulator slot 1:

```sh
node test/test-cli-command-error-recovery.js --out-dir=OWNED_OUTPUT_DIRECTORY
```

The full sequence took 370 ms including startup and close. Limits were CLI
`--max-seconds=5`, exclusive `--max-batches=10`, client ACK deadline 10000 ms,
and an independent 15000 ms process-group kill/settlement guard (unused).
Failure cleanup kills only the owned detached process group and awaits close;
it sends no commands into a failed/UNKNOWN scope. Temporary outputs are removed
by default; an explicit output directory retains the authored PE and session log.

Evidence: `scratch/runs/20261204-cli-command-error-recovery/`. Tested source
HEAD was `5e199e6f9ae7afba8b48c90e20529ce642ea2499` plus recorded production
working-tree patches and the owned test patch. Full build and focused run used
module SHA-256
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
The retained module, compiler facts, logs, source patches and hashes permit
recovery; `result.json` records the final published test commit. Relevant tracked
production diffs were byte-identical before/after validation. Production/shared
files and foreign WIP were read-only and unadopted. No production failure or fix.
No games, browser, downloads, performance runs, workers or Boat boxes; box ID,
state, expiry and stop receipt are all null. Runtime and build scopes closed,
locks released, free disk remained above 6 GiB.
