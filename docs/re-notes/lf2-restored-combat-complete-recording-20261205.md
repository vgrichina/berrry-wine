# LF2 restored combat capture attempt, 2026-12-05

The complete representative combat capture remains unmet. This worker exhausted
both permitted native game scopes through two orchestration errors. No new
guest steps or combat were observed. The isolated suite is preparation only,
with CPU null; the incomplete game WARP is excluded from canonical admission.

Evidence: `scratch/runs/lf2-restored-combat-complete-recording-20261205T210523/`.
This continues [the actual S1202 combat checkpoint](lf2-current-match-combat-gameplay-20261205.md)
and the registered [Little Fighter 2 note](little-fighter-2.md). Guest keyboard
input implements Windows 98 emulator compatibility, never real-user capture.
The reduced three-fighter profile remains; full stock-roster capacity is
unqualified. Historical P3 punches damaged human P2 with the CPU distant;
there is no new CPU damage, defeat or match-completion claim.

## Passing preparation

An actual finite CLI sleep fixture and its normal restore use a persistent
nonce, balanced consumed keys, and at most five total guest steps per request.
Both record END and both endpoint-global records, close the writer FDs before
ordinary quit, and exit 0 with stdout/stderr EOF and no native leaks. Strict
FULL V8 and SpiderMonkey verify all 512 MiB, all 4411 mutable globals and the
sole instance at both fixture endpoints. Fixture results do not qualify the
game recording.

All retained media SHA-256 pins, the original executable hash, retained module
hash and historical S2495 hash match. The module is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
Historical S2495 and its mismatched module, original recipes, previous partial
recordings and the prior incoming SIGTERM with unknown sender are preserved.
No identity gates were bypassed.

## Two closed game scopes

Scope 1 used `/usr/bin/node`, which lacks zstd support, instead of the Node
24.18.1 path specified by the prior recovery file. Snapshot load failed before
restore. Driver and guest exited 1, both output streams reached EOF, and native
custody reports no leaks. No disk-inbox request was sent to this scope.

Scope 2 used `/home/user/.nvm/versions/node/v24.18.1/bin/node`. It normally
restored all 19 host parts from `startup/exact1201.wasnap`; authoritative META
batch is **1202**. The screenshot at that same boundary is byte-identical to
`startup/exact1202.png`. Independent snapshot decoding verifies all 512 MiB
and all 4410 saved globals plus the synthetic run-depth global at zero against
the WARP start endpoint. `normal-restore-proof.json` passes. The personally
viewed scene shows human fighters 2 and 3 prone together and the sword-bearing
CPU standing nearby. A single still does not establish new combat.

The first disk-inbox request successfully captured that PNG, then attempted
`Object.keys(require.cache)` through control eval. That eval context has no
`require`, so the diagnostic failed. The controller caught the error, sent
TERM and then KILL after its two-second grace. Native driver exit is 1;
guest termination is SIGKILL, both streams EOF, no leaks. This cleanup is
attributable to the worker's invalid diagnostic, not an incoming unknown
signal or an established emulator defect. The disk request has no final reply;
it was never resent. Custody receipts were inspected before endpoint requests;
no dead inbox was contacted and no third game scope was opened.

The fingerprint remains screen 800x600, batch size 100000, clock=batch,
tick 200 ms. The intended aligned recording starts at actual S1202 and ends
1252: 50 batches means **10 guest seconds**, not 1000. No step was reached.
The 50,331,648-byte incomplete WARP has one start-global record and no END.
Game writer closure before ordinary quit, normal exit, the 8–12-second window,
and strict FULL V8/SM at both game endpoints were not achieved.

## Recovery and publication

`game2-restore/command.json` retains the actual invocation. Use the specified
Node 24.18.1 binary and retained `current.wasm`, facts and region map; do not
use `require` in control eval. Filename guesses must never replace META batch
inspection. The current task authorizes no further game scope.

Each game had 180-second admission, 600-second native runtime, 608-second
cleanup and a 780-second outer bound. The 512 MiB guest takes one global
weighted flock slot. Disk guards stayed above the 1.5 GB floor. No workers,
quiet boxes, emulator/source edits, Wine reference runs or deployments.

`scratch/perf-suite/lf2-restored-combat-complete-recording-20261205/` accepts
its isolated preparation with `allowPreparations` and refuses measurement.
CPU for both engines and box ID/state/expiry/create/delete/stop receipt are
null. Other suite entries are untouched. Recovery evidence includes exact Git,
relevant binary diffs, retained module inputs and controller scripts; runtime
path inventory is explicitly not an actual-read audit. This is documentation
only; no build claim. Owned processes and watcher are checked absent, slots
released, and `result.json` written last after publication and cleanup.
