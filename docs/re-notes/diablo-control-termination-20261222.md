# Diablo ordinary-route terminal evidence, 2026-12-22

Evidence: `scratch/runs/P2-diablo-control-termination-20261222/`.
Read-only production source: main `727c0022b0551d185ff3ab21b8527c36606c402c`.
This is defensive native process-lifecycle engineering for the Diablo emulator.
No original game, closed endpoint, Wine, ptrace or seccomp was used.

## Historical observations and limits

The preceding `P1-diablo-headroom-cathedral-20261222` scope remains UNKNOWN and
permanently closed. Its native claim identifies receiver PID2439200, start
token175110431, parent2439193, PGID/SID2439170, lifecycle generation
`eab0dec0-3ca5-41a5-9608-1842170dee53`, boot
`9873bc0e-e995-4daa-a028-8adb73bf2add`. It started at07:37:45.208 UTC.
Request17 completed at batch6428 outside the Cathedral; request18 was unissued.
The native receipt, controller report, wrapper receipt and sender audit are
absent. Both gzip logs are ten-byte headers, without terminal/EOF evidence.

Retained Codex command-completion events identify separate tool sessions:

| Tool session | Completion UTC | Duration | Reported exit |
|---|---|---|---|
| 43814, queue7..18 | 07:39:29.409 | 28.966173917 seconds | 143 |
| 32261, route wrapper | 07:39:29.505 | 105.329401636 seconds | 143 |

These are tool results, not native signal or sender receipts. The completions
are96ms apart and precede the declared native/controller/ACK deadlines.
Historical sender, actual termination cause, native exit/signal, disk trigger,
live-floor completion and leaked status remain UNKNOWN. No OOM, disk guard,
successful cleanup or repository defect is inferred.

## Real-process discrimination

The run-local fixtures use Node24.18.1, the actual `native-supervise.cjs`,
`bounded-control-driver.cjs` and `test/control-session.js`. The hierarchy
preserves the production synchronous admission wrapper, asynchronous supervisor,
detached controlled child, stdin requests, stdout/stderr gzip pipelines, and a
separate queue process. A finite authored leaf replaces the game. Existing Linux
SA_SIGINFO auditing records injected sender identities at the scope/controller;
the production Node callbacks correctly retain null sender information.
The supervisor uses the actual8,000,000,000-byte disk floor and default host
isolation (`pdeathsig` here). Every fixture has finite bounds and an independent
watchdog. No emulator slots or heavy game resources are used.

| Injection | Native receipt | Controller report | Pipe outcome |
|---|---|---|---|
| Normal protocol Quit | present | pass | both EOF/gzip/fsync |
| AbortController cancellation | present | failure | both EOF/gzip/fsync |
| Controller TERM | present | failure | both EOF/gzip/fsync |
| Supervisor TERM | present | failure | both EOF/gzip/fsync |
| Synchronous wrapper TERM only | eventually present | failure | both EOF/gzip/fsync |
| Wrapper process-group TERM | present | failure | both EOF/gzip/fsync |
| Modeled tool-parent KILL only | eventually present | failure | both EOF/gzip/fsync |
| Supervisor KILL | absent | absent | two ten-byte gzip headers |
| Wrapper+queue TERM and supervisor KILL | absent | absent | two ten-byte gzip headers |
| TERM with resistant inherited pipe writer | present | failure | forced closure, explicitly no EOF/gzip/fsync |

The paired hard-loss fixture gives two externally observed TERM exits (shell
status143) and the missing native/controller/header-only shape. Its injected
supervisor KILL is known **only for that fixture**. It is a sufficient mechanism,
not evidence that Diablo received KILL. Parent loss alone did not reproduce the
missing receipts. Pipe-join failure also remained distinguishable: the controller
published its failed report and the supervisor published its receipt. All owned
fixture identities were checked dead; that observation is not retroactive proof
of the failed game's complete descendant discovery.

Eight maintained suites pass: native-supervise, disk, lifetime, sender-audit,
reservation, custody, bounded-control-driver and control-session. Their outer
native receipts record exit0/null signal, no tracked survivors and no disk
trigger. Test logs and exact source hashes are retained. The existing supervisor
TERM/INT/HUP handlers, outgoing signal audit, controller cancellation handlers
and receipt persistence work in these controls. No production source or tracked
test was changed, so no code build or original-game retry was warranted.

## Specific blocker

No maintained defect is reproduced that justifies changing these files. Abrupt
loss of the receipt owner prevents its terminal publication, but the historical
cause cannot be recovered from a claim or incomplete compressed streams.
Further causal attribution requires tool-side cancellation/termination records
for sessions32261 and43814 around07:39:29 UTC, correlated with receiver2439200's
start token and boot identity. Those records must identify actual targets,
signals, senders and escalation timing; the retained tool events do not.
Adding another TERM handler would not supply that missing historical evidence.

This assignment stops at that external provenance blocker, with no maintained
fix, original retry, performance/release claim or guard change. All14 held files
and the original failed artifacts are preserved. No box was created: box ID,
state, expiry and stop receipt are null.
