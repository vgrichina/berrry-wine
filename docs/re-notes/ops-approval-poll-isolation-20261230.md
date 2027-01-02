# Ops approval polling isolation — 2026-12-30

Published implementation: `0ad937bca5b02ee5c318ec5a33056e8e22a03506`.
Evidence: `scratch/runs/P0-ops-approval-poll-isolation-20261230/`.

Telegram approval monitoring requested the full `/api/state` response merely to obtain its approvals. The existing loopback server answered its static page, but the full-state observation exceeded 12 seconds and the receiver recorded “Local dashboard unavailable”. This established unnecessary coupling to dashboard telemetry. No newer owner inbox message was found; this is not evidence that an owner reply was lost.

The server now exposes read-only `/api/approvals`, using the existing terminal approval scanner without reading dashboard telemetry. The Telegram monitor uses that route. Existing origin/host checks, terminal identity validation and approval decision routes remain in place. Normal chat delivery and other bot commands are unchanged.

## Validation

The new server-source endpoint test and disposable live-tmux identity test first failed with HTTP 404. After the change, the endpoint test passed, two selected terminal tests passed (five unrelated tests intentionally skipped), and all 41 Telegram/delivery tests passed under the existing Node 20.20.2 service runtime. The endpoint test holds dashboard telemetry pending while checking approvals, HEAD, method and origin handling. The terminal test rejects a replaced pane identity.

The normal Node 24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` completed with exit 0. Its normal 28.4-second wall-time warning remained a warning; budgets and gates were unchanged. Both emulator module hashes stayed unchanged:

- Tail: `fa535fe1ee82411acc0591c60b2af33f8aae37906bde493feb8c97d92e08c28f`.
- Compat: `d0ccc1c8cd5c1d370030eb63060ce05fda86c9419d09ec0a3955fa373f11ab4c`.

An isolated temporary server using the same Node executable and roots answered approvals and was then closed. The existing loopback service was subsequently restarted from the published implementation with its original roots and arguments. Old server PID 893081 and receiver PID 2693920 were verified absent. New server PID **3626620**, start **245013237**, and receiver PID **3626874**, start **245016293**, were verified live; the existing watchdog PID 8136 restarted the receiver.

Two fresh receiver heartbeats completed without a new approval-monitor error. The historical error timestamp was preserved. Live approvals probes returned HTTP 200 with an empty scan in 224 ms and 33 ms. The final concurrent observation returned approvals in 51 ms while the full-state response exceeded the deliberately bounded 5 MB capture cap. These are functional observations, not performance benchmarks or proof of complete dashboard health.

The ongoing local server log is `scratch/runs/P0-ops-approval-poll-isolation-20261230/live-ops.log`; it belongs to the live service and must not be deleted as temporary test output.

No emulator/game source, resource guard, retention policy or permission decision changed. No game, worker, browser, remote box or public deployment was launched. Cleanup request 7941 and the SimCity Windows-reference request remained unanswered at closeout; this fix does not authorize either action or qualify gameplay.
