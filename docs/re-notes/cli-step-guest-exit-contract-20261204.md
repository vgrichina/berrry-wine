# CLI step interrupted by normal guest exit — 2026-12-04

This checks reliable control of the emulated Windows guest for game
compatibility. The only guest is an authored PE calling `ExitProcess(0)`;
no original binaries, games, browser, downloads, performance runs or Boat boxes
are involved. Production and existing shared files remained read only.

Existing coverage was inspected first:

- `test/test-cli-step-exclusive-cap.js` runs a nonterminating `Sleep(0)`
  guest for exact, split and past-cap steps; it never exits early.
- `test/test-cli-exit-diagnostic.js` exercises real `ExitProcess` without a
  pending control step.
- `test/test-control-session.js` and `test/test-control-stdin-cli.js` cover
  synthetic child-close rejection, without this authored real guest contract.

The new `test/test-cli-step-guest-exit.js` starts the ordinary CLI frozen,
requests exactly one `step(4)`, and sets an exclusive batch cap of ten.
The PE consists of `push 0; call [ExitProcess]`. The observed result is:

- One `[Exit] code=0`, one API call, exactly one completed guest batch.
- The CLI closes normally with process exit 0 and no termination signal.
- Exactly zero `[ctl]` replies: no successful full-step or cap-completion ACK.
- The shared client rejects the pending request with exactly
  `run.js exited before replying to guest-exit-1 (exit 0)`.

The test deliberately omits the optional client ACK deadline to prove close
settlement. An independent 15-second guard bounds the child process group
and the client promise, in addition to the CLI's five-second internal guard.
It issues no further commands after a failed or unknown result. The terminal
log and generated PE are retained when `--out-dir` is supplied; default
temporary files are disk backed and cleaned on exit.

Validation: the focused real-run test passed (including a fresh run after
strengthening its independent promise guard). The required locked full build
passed. No production defect was found, and this test does not prescribe a
new server ACK for early guest exit.

Reproduce after building, under any free normal emulator slot:

```sh
flock /tmp/wine-emu-slot-1.lock node test/test-cli-step-guest-exit.js
flock /tmp/wine-build.lock bash tools/build.sh
```

Evidence: `scratch/runs/20261204-cli-step-guest-exit-contract/`, including
focused logs, `guest-exit.log`, the uniquely generated `exit-zero.exe`, tested
module SHA-256 and module bytes, relevant foreign working-tree binary diff,
owned new-file patches, and the locked build log. Git commit plus recorded
diffs provide source recovery; foreign WIP was not adopted. `result.json` is
published last. Box ID/state/expiry/stop receipt are all null.
