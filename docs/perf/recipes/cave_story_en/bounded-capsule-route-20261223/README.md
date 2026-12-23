# Fresh bounded browser caller

The archived `client.cjs` uses `tools/cave-move-plan.cjs` before queue submission.
An invalid plan returns a local refusal without calling the queue. The browser
retains its independent 120-total-step, 60-per-segment and six-segment limits.
Create a new run directory and copy this caller there; never point it at a
retired queue. The optional directory argument is used for finite host fixtures.

Focused test: `node test/test-cave-move-plan.js` (unit tier). Run-local
`test-client-bound.js` additionally exercises this exact caller with a fresh
host-only real file queue: 125 refused without a published command, legal120,
legal1 and state accepted, then separate finish and actual client join0.
Evidence: `scratch/runs/P1-cave-bounded-capsule-route-20261223/`.
The initial host observer missed the final finish publication before client
exit; its negative receipt is retained, and the corrected observer inspects the
final file after actual join. No guest ran during those checks.

The earlier capsule attempt is permanently closed. This is a separate fresh
scope authorized by ROOT's 2026-12-23 04:08:19 exact queue. Runtime results and
source/media identity will be added after the single original closes.
