# Native supervisor run reservation (5748, 2026-12-14)

This tools/lifecycle fix supports emulator runs. All executed fixtures here are
independently authored Node programs; no emulator, game, PE, Wine or security
target is involved.

## Confirmed failure and bounded fix

Two actual API caller processes pause immediately after their real recursive
`mkdirSync(run)` using a finite file barrier. Each invokes the production
`supervise` API with a different Node child, spawn sentinel, argv, streams and
exit code (17 or 23). The parent holds the children until both callers have
either launched or refused. Before the fix, both distinct sentinels appeared,
both callers returned success, and the later receipt replaced the earlier one.
Their exit/close events and both stream EOFs were joined before evaluating RED.

Only `tools/native-supervise.cjs` prelaunch reservation and terminal publication
change. After existing level/option preparation and before command spawn, an
exclusive `wx` open creates `.native-supervise.claim`, containing the lifecycle
generation and receiver identity. This claim persists after success, async exec
failure, synchronous spawn validation failure or an abandoned owner. It is never
automatically deleted or recovered. A caller-created enclosing directory remains
valid. Existing terminal and pending receipt paths, including dangling symlinks,
refuse before launch. The terminal fsynced pending receipt is published with an
atomic no-replace hard link, then its pending name is removed. A publication
collision leaves the existing terminal file and this owner's pending intact.

Unknown or spent scope means use a fresh run directory. The claim is ownership
coordination between supervisor callers, not protection against arbitrary writers
removing files. There is no stale-owner signalling or recovery. A synchronous
`spawn` argument error has a persistent claim but no terminal receipt, preserving
the existing API exception behavior; asynchronous exec errors retain their own
terminal receipt on the thrown error. Level capability probes retain their
existing behavior; the exclusivity assertion counts command `cp.spawn` calls.

## Validation and precise remaining prerequisite

`node test/test-native-supervise-reservation-5748.cjs` uses only fresh temporary
paths by default. `NATIVE_RESERVATION_EVIDENCE` optionally retains its own output
under a caller-supplied fresh directory. The tracked test reads no run archive.

The final eight control groups passed: concurrent single ownership with loser
zero command spawns; completed receipt/claim byte preservation; unknown pending
and abandoned claim refusal; distinct directories both succeed; async exec
failure receipt preservation; synchronous spawn failure spends the claim;
terminal collision does not replace the foreign marker and retains pending exit
19; invalid level does not reserve a valid caller-created directory.

Exactly reversing this task's implementation patch restored the original source
SHA and reproduced concurrent RED with two sentinels in a separate fresh scope.
The patch was restored in `finally`, with exact SHA verification. Original source
SHA: `23ff9beb26c3ffefe8d0f6aff0f959c552fb0a8efc9426ed42ccd049862f231a`.
Fixed SHA: `ab931a5215c28125b373bf33edd7aeb72caa2c6033d200e4623dc8996d9fa4c7`.

Base native-supervise, custody, lifetime, sender-audit (nine tests), disk, and
route-scope/process-tree caller checks passed. Node 24 PATH plus
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Supervisor, test and six
native dependencies/wrappers had unchanged before/after hashes during those
checks and the build. Authored command and outer caller joins record actual exit
or exec error, close, both EOFs, and PID/start-token absence or reuse.

At the end of 5748, the requested `test/test-native-supervisor-leader-exit.cjs` refused **before any
fixture** because its existing guard requires 6,000,000,000 free bytes on `/home`.
The build admission observation was 4,053,262,336 free bytes. This check is not a
pass, and its guard was not changed. Its source uses the separate maintained
Forsaken supervisor. No foreign files were cleaned and no failed runtime was
retried. Required focused validation was incomplete, so the three owned files
remained uncommitted WIP; no pull or push was attempted in 5748. Follow-up author
5756 corrected that authored fixture's admission using enforced output bounds
and real filesystem samples, preserving the 1.5 GB owner floor. The fresh whole
leader-exit fixture, reservation controls, all required focused checks and Node
24 locked build passed with the exact released supervisor implementation.
See [5756 resource correction and completion](native-scope-fixture-5756-20261214.md)
for the new evidence, retained early failures and publication outcome.

## Evidence and limits

Evidence: `scratch/runs/native-scope-reservation-20261214T5748/`, with original
RED, initial GREEN, exact reversion RED, final GREEN, focused/caller/build logs,
actual joins, source patch, input/dependency hashes, artifact manifest and final
`result.json`. Process discovery remains sampled; the inherited supervisor
receipt is not proof of complete fork discovery or pipe EOF. The authored test
observes its own explicit command/outer pipes separately. No Workers are created,
so Worker termination joins are inapplicable. Small Node scopes took an
all-or-none nonblocking available pair of emulator-slot locks; build admission
recorded over 2.5 GiB available memory and over the 1.5 GB free-disk floor.

The 5744 receipt-collision history remains unchanged: its caller reopened its
own stdout/stderr/outer paths before the supervisor refused the existing receipt.
This supervisor fix does not own caller redirections or retroqualify those logs.
Win98 oracle fixture bytes are unchanged. No CI, performance, Windows parity,
clean-module, remote box or deployment claim is made. Box id/state/expiry/stop
receipt/watchdog are all null. Foreign WIP and the 5740 shared-heap ownership were
untouched.
