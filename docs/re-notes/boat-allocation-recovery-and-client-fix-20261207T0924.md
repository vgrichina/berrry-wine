# Boat allocation path recovered: one fresh lifecycle verified

At 2026-12-07 09:03 UTC the API-key path successfully created a temporary
default box, executed a minimal command, retained its CPU metadata, and stopped
it normally. The box is verified archived. This unblocks fresh allocations for
H3 priority and T797 heavy work, subject to current service availability and the
shared two-box limit. It does not complete either game's work or establish any
performance result. CPU and FPS are null.

Evidence: `scratch/runs/boat-allocation-recovery-and-client-fix-20261207T0924/`.
The earlier perf0900 HTTP 503 and CLI-login HTTP 401 remain unchanged. The cause
of that 503 is unknown; this task did not reproduce it or prove a client defect.
Neither response was an automatic review rejection.

## Diagnosis and actual service facts

- Installed CLI read-only status reported healthy API at `https://boat.dev`.
- API-key `GET /limits` returned 200, `canStart: true`, one active sandbox,
  maximum 100 active, and start counts 0/12 minute, 0/60 hour, 4/200 day.
  The unrelated expired CLI login does not establish an account limit.
- Complete pagination before allocation found no exact prior name
  `wine-bench-perf-native-202612070900`, no running bench boxes, and only the
  coordinator active. No operation targeted the coordinator or foreign boxes.
- The existing `scratch/boat-box.js` create route/body match the authoritative
  [create API](https://docs.boat.dev/api/reference/sandboxes/create-sandbox).
  `tools/bench-box.js` already implements the detached command/status protocol;
  that existing exec implementation passed the fresh remote health command.
  No client source was changed.
- One request used `POST /sandboxes`, name
  `wine-bench-boat-repair-202612070903`, `ttlSeconds: 1800`, `noEnv: true`,
  and a distinct retained UUID `Idempotency-Key`. It returned HTTP 202,
  `sandbox.created`, at 09:03:36.928Z. Cloudflare receipt:
  `a6625baec83b3e67-ARN`; no separate request ID was returned.
- Created box `bx_f4pa3cm7` at 09:03:36.909Z, expiry 09:33:36.839Z.
  Minimal exec returned the exact health marker and parseable `lscpu -J`:
  x86_64, AMD EPYC, four cores. No engine was installed or module uploaded;
  engine versions and module SHA are null.
- Normal stop completed at 09:03:51.762Z, operation
  `stop_e8afc61e2eec7cf3`, `forced: false`. GET verified `archived` at
  09:03:51.829Z. Archive is successful cleanup; deletion was not requested.
- Independent detached cleanup guard was armed before allocation with a
  ten-minute deadline, and joined with exit zero after verified stop.
  No emulator slots, guest inputs, game processes, captures or benchmarks ran.

## Concrete recovery

Use the API key read directly in code from
`/home/user/.config/wine-ops/boat-key`; never print or retain it. Absolute Node
is `/home/user/.nvm/versions/node/v24.18.1/bin/node`. The task-local
`inspect.cjs` retains sanitized HTTP status/time/resource facts and complete
pagination, while `attempt.cjs` records the successful bounded lifecycle.
These are evidence and recovery examples, not a new production client.

For subsequent heavy work, recheck API health, API-key limits and every list
page under the shared allocation lock. Reconcile the exact earlier unique
name before retry; include unresolved shared reservations in the two-box cap.
Use a new task-owned name and an idempotency key persisted before POST, with
independent cleanup custody and server TTL. Follow the authoritative
[idempotency contract](https://docs.boat.dev/api/reference/sandboxes/create-sandbox)
and [API limits route](https://docs.boat.dev/api/reference/account/get-boat-limits).
Do not treat this successful request as proof that future allocations cannot
fail. Failed/unknown runtime scopes and automatic-review rejected actions and
parts remain closed. Do not reuse this archived health-test box.

Historical runs, LF20320 frozen producers, foreign WIP and source bytes were
preserved. No source fix, build or native qualifier was needed for this service
health test. This note alone is published; run receipts and the tooling perf
entry remain ignored evidence. No credentials, source archives or media were
copied. `result.json` is written after all evidence and child cleanup.
