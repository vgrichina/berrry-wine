# Fixture fetch redirect cleanup — 2026-12-04

T-12552c6e: reproduced and repaired one acquisition error in the original
fixture recovery tool for the Windows 98 WebAssembly emulator. No game media
was downloaded or changed. Evidence is in
`scratch/runs/20261204-fixture-fetch-redirect-cleanup/`.

A server response with `Location: http://[` made `new URL()` throw inside
the asynchronous HTTP response callback. That exception escaped the download
promise and terminated the process, bypassing `fetchFixture`'s `finally` and
leaving its private stage and fetch lock behind. The next invocation would
see `fetch-in-progress` and require manual stale-lock recovery. The authored
child-process regression failed against the original implementation with an
uncaught `ERR_INVALID_URL` (see `before.log`). Redirect parsing now passes
the exception to the existing promise rejection path, so ordinary cleanup runs.

Two new maintained checks use small text ZIPs and localhost HTTP only:

- A malformed redirect rejects without process termination or automatic retry;
  the stage, lock and destination are absent afterward. An explicit fresh
  attempt verifies the recorded synthetic archive hash and publishes a complete
  fixture. The bounded child runs with strict unhandled rejection behavior.
- A truncated body with a larger declared Content-Length rejects on connection
  closure, publishes nothing and releases the lock. A fresh request succeeds;
  every published payload matches its authored bytes, including an empty asset.

`node test/test-fetch-fixture.cjs` passes all 56 checks. The full
`flock /tmp/wine-build.lock bash tools/build.sh` passes. It emits only its
ordinary wall-time budget warning on the shared box; all enforced budgets pass.

The earlier generic completeness correction (099f471d7) and final assessment
repair (3ba62ec1c) already exist and were retained. Existing maintained controls
cover required DLLs, optional absence, guarded inventory and same-size identity
failures, preexisting partial sync preservation, lock/publication collisions,
concurrent companion removal at manifest publication, and CLI exit status.
Final acquisition reports `fetched` only when its final planner says complete;
otherwise it preserves that planner's status. Hash/size failures occur before
ZIP parsing/publication. No supported retry merges with preexisting partial
files, and existing incomplete destination files remain untouched.

Remaining useful boundaries: unguarded local manifests intentionally assess
presence and recorded sizes only, so same-size bad bytes need a recorded trusted
integrity policy before they can be rejected. Abrupt process termination still
needs manual stale-lock recovery; this change handles a normal HTTP failure,
not crash recovery. The downloader has a deadline but no caller cancellation
signal. Tests for cancellation would need an explicit API contract first.
The previous final-completeness notes describe a now-fixed historical finding;
the maintained final-status and CLI controls prove the current behavior.

No emulator, browser, worker or Boat box was started. Box ID, state, expiry
and stop receipt are null. Git and the retained owned patch recover source;
temporary fixtures are deleted by the maintained test's `finally`.
