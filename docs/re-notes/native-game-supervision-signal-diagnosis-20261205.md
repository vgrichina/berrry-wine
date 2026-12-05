# Premature game termination: signal custody diagnostics, 2026-12-05

The three retained scopes below entered native supervision's incoming-signal
callback before their declared runtime deadlines. No disk guard fired. The
upstream sender remains **UNKNOWN**; no concrete premature-termination defect
was established. This task adds maintained diagnostic coverage instead of a
speculative runtime change. No game, worker, box or endpoint was started.

Evidence: `scratch/runs/native-game-supervision-signal-diagnosis-20261205T202229/`.
`offline-audit.json` hashes the read receipts, results, log tails and lifecycle
sources and records the arithmetic below. Historical results remain untouched.
The game progress remains as recorded: Caesar population 10 and a charged Well
placement do not prove operating water service; Cave Story's First Cave route
remains incomplete. Guest input implements emulated Windows compatibility only.

## Retained observations

| Scope | Callback event UTC | Receiver → detached root | Seconds before native deadline | Direct-child exit |
| --- | --- | --- | ---: | ---: |
| Caesar `caesar3-current-city-service-gameplay-20261205T200858/game-native` | 20:18:38.119 | 1854650 → 1854662 | 153.376 | 1 |
| Cave `cavestory-five-step-door-gameplay-20261205T200038/record-scope` | 20:11:08.533 | 1852778 → 1853040 | 568.344 | 3 |
| Prior Cave `cavestory-exact-input-first-cave-gameplay-20261205T195040/record-scope` | 19:54:16.319 | 1798914 → 1798926 | 524.623 | 3 |

These are `events[].at` timestamps. The receiver observation is sampled a few
milliseconds earlier; neither timestamp identifies a sender. Each incoming
event has `priorTerminationReason:null` and `siginfo:null`. Its callback starts
termination, followed by outgoing TERM target lists and direct-child exit.
All three used `pdeathsig`: that wrapper requests **KILL** upon supervisor
death, which does not explain an incoming TERM callback at the supervisor.

The first Cave scope's 180-second fixture admission expiry is a separate scope:
it admitted no guest. Both games above had already acquired their slot before
the signal. `withAdmission` checks queue expiry before entry and removes its
handlers at closure; it does not apply the expired queue timer to running work.
The run-local 780-second overall callbacks also had not become due: the native
callbacks arrived 446.617, 31.651 and 75.369 seconds after native start,
respectively, following a queue allowance of at most 180 seconds. The declared
600-second runtime timers had not expired either.

Caesar's controller catches failed ACKs and explicitly signals its CLI. Its
TERM handler also forwards TERM. Those sends target its child, not the native
supervisor. They can explain downstream orderly shutdown without explaining
the upstream callback. Cave's retained controller ends on failed transport;
its supervisor independently owns the game process. Concurrent worker exits
and coincident timestamps supply no causal sender evidence.

## Lifecycle paths inspected

- `tools/native-supervise.cjs` detaches the target, pins PID/start tokens,
  discovers descendants and sends to rechecked individual identities. The
  `signal.targets` list is a candidate/attempt list, not a delivery or sender
  journal. Runtime deadline, disk guard, post-exit sweep and incoming callback
  causes are separate; an earlier cause retains precedence.
- `tools/native-proc.cjs` supplies process identity/group observations;
  `tools/native-supervisor-common.cjs` also contains group cleanup helpers.
  A shared/inherited process group is a propagation possibility, not sender
  attribution. Nested supervision may discover targets across detached groups.
- `test/control-session.js` kills its own child on framing/pipe failure.
  ACK timeout makes completion UNKNOWN and rejects pending work; the controller
  decides subsequent explicit cleanup. `close` follows pipe draining, while
  an exit code alone says nothing about either EOF or explicit quit.
- `test/run.js` handles TERM through orderly shutdown. Its stdin readline
  close handler deliberately does not stop work. EOF therefore must be recorded
  separately from signal delivery and scheduled/runtime completion.
- `scratch/usage-watch/start-worker.cjs` forwards cancellation to its direct
  worker and escalates after two seconds; stream failure has a similar local
  cleanup path. Neither source inspection nor retained timing establishes that
  path as a sender in these runs.
- `ops/work-watchdog.js` queues coordinator notifications and has bounded
  helper subprocesses; its own TERM handler stops its loop. The separate
  `tools/native-deadline-watchdog.cjs` signals explicitly bound Node/Chrome
  identities at frozen deadlines. No matching binding/send receipt for these
  games was established. Neither watchdog was contacted or changed.

Node signal callbacks provide no siginfo. A local `process.emit('SIGTERM',
'SIGTERM')` can enter the same callback, so even the `incoming-signal` label
alone does not prove external OS delivery. The retained launchers' overall
timers use local emit; the above bounds exclude those declared timer expiries,
without identifying another source. Missing sender data stays missing.

## Maintained coverage

Run `node test/test-native-supervise-custody.js`. It uses independently finite
authored Node children, actual maintained supervision/control-session paths,
and private disk-backed admission locks. It reads no retained-run artifacts.

| Fixture | Diagnostic distinction asserted |
| --- | --- |
| Direct supervisor TERM | Receiver identity, incoming callback, outgoing cleanup, pre-deadline arrival; sender remains null |
| Owned process-group TERM | Inherited witness receives TERM; native target has a different group; receiver receipt still cannot identify sender |
| Nested supervision | Outer attempt includes inner receiver; both incoming causes and cleanup scopes persist, without minting attribution |
| Local JS signal event | Same incoming callback metadata can arise without an OS sender |
| Controller ACK timeout | UNKNOWN completion, controller's explicit child TERM, no supervisor incoming callback or outgoing cleanup |
| Control output limit | Maintained framing failure kills the CLI; no supervisor incoming callback |
| Stdin EOF | EOF observed while scheduled work remains alive, then finite ordinary completion without TERM |
| Runtime expiry | Native deadline owns termination; child handles TERM and exits 0; no incoming callback |
| Admission expiry/cancel | All three private slots held; queue timeout or cancellation starts no native scope/guest; 512 MiB weighs one and 513 weighs two |

All fixtures wait for actual child close and both output EOFs. Native receipts
must report no tracked survivors; the owned group witness also closes. An
orderly child exit 0 after TERM is deliberately asserted as distinct from
explicit quit. Existing signal, disk, PID reuse and post-exit lifetime tests
remain complementary. Global slots and production deadlines are unchanged.

The focused tests and locked full build passed. Recovery is Git plus the
relevant working diff and owned new-file patches retained in the run directory.
No gameplay fix was proved, so no fresh Caesar run was justified. No WARP,
engine replay, canonical CPU or service-operation claim is made. Box
ID/state/expiry/create/stop receipt are all null. All historical UNKNOWNs and
the rejected `/tmp/cave-task-docs.txt` compound action remain untouched.
