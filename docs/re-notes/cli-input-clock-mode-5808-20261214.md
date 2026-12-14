# CLI input trace clock label (5808, 2026-12-14)

The CLI input-consumption snapshot labeled every deterministic clock `batch`.
Its default selected clock is actually the aggregate CPU service clock. The
reporter now checks the already selected backing clock's `service` descriptor,
after the existing real-time override: `real`, `service`, or `batch`.
Only that string expression in `test/run.js` changes.

`batch` remains the observed execution-batch counter. `guestMs` remains guest
milliseconds from the existing non-advancing publication call; `lastGuestTick`
remains the last observed main host-reader return and can be stale/unavailable.
For service mode, milliseconds price aggregate retired blocks at the selected
blocks/second rate, plus existing idle charges. A block is not an instruction,
x86 frequency, wall-time interval or frame. No rate field or clock read was
added. The existing frozen `input-state` schema has no clock-mode field and is
unchanged. This corrects the legacy-label description in `docs/cli-run.md`.

Evidence: `scratch/runs/cli-input-clock-mode-20261214T5808/` (ignored).

- The first actual current-runner authored finite PE selected a service ledger
  at 5000 blocks/second with no clock/tick/app override. Public schedule,
  enqueue, dequeue, route and DispatchMessageA records all incorrectly said
  `batch`. Raw initial output is in `red-auto/stdout.log`.
- The corrected runner passed actual automatic service, explicit service,
  explicit batch, explicit tick, startup-mapped batch, and real-time controls.
  Selection observations come from the actual constructed clock descriptor,
  guest source, and read-only atomic ledger samples at existing trace snapshots;
  they are not inferred from requested arguments. Each service snapshot's
  milliseconds agrees with its observed ledger and rate.
- Exact on-disk reversion of only the reporter expression restored the failure
  on the same PE SHA-256
  `6e616876da61659a10f8c48b1d52fc0fa6fda169be819f8b6dced5d5bd7c88d4`
  and module SHA-256
  `b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.
  Restoring the fix restored the entire shared-runner SHA. After excluding
  process identity, the label, and the host throughput Stats line, stdout and
  all clock/ledger snapshots are identical. The retained guest memory dump
  includes GetTickCount=39, timeGetTime=39, QPC=40000 and the delivered MSG bytes.
  An initial comparison incorrectly included OS PID; that harness failure is
  retained and was corrected using the already closed runs, without rerunning
  either guest.
- Source-only tests execute the production selection and initialization with
  actual clock/trace helpers, including registered tick precedence, explicit
  service precedence, startup mapping and real time. They exercise every trace
  category and reject four wrong-mode reporter mutants through semantic output.
  Clock state and probe counts stay unchanged; the disabled observer retains
  the original reader and never samples its snapshot.

Focused passes: the new regression, startup clock, service clock/rate change,
batch clock, guest clock source, input consumption clock domain/state schema,
CLI tick/input source hooks, CLI control step progress, renderer initial input
state/button hold, service-clock WAT readers, snapshot codec/refusal allowlist,
and checked PE-load caller scan. Node 24.18.1 with its bin directory on PATH:
`flock /tmp/wine-build.lock bash tools/build.sh` passed; no new producer review
was needed. The tested module is a shared-tree build, not a clean-module claim.

Two additional attempted checks did not pass: the existing input-file test
expects the absent `const INPUT_SPEC = (() => {` source marker; the optional
control-phase test requires an unset `LTRIS_PHASE_TEST_OUT` evidence variable
and stopped before its child ran. Both failures are retained; neither test nor
the foreign runner regions were repaired, and neither command was retried.

Every authored CLI guest exited normally with code 0, actual native scope
closure and both pipe EOFs. All observed namespace/desktop Workers exited and
their terminate promises joined. Each guest held one available emulator slot;
unit tests held no emulator slots. Native PID discovery is sampled, not an
exhaustive fork census. This proves diagnostic correctness on the authored PE;
it makes no original-game pace/attract/menu/hut claim, Windows parity claim,
browser/CI/performance claim, or host memory-retirement handshake claim.
No original game, host input capture, remote box or deployment was used.

The change preserves guest clock APIs, publication/ledger advancement, startup
precedence, default CPU rate, calendar, CLI arguments and input delivery.
The foreign TLS-diagnostic additions in the shared runner remain uncommitted
by this task. Publication status and final commit are recorded in the run's
terminal result and messageboard.
