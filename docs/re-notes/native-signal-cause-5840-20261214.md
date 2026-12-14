# First incoming SIGTERM boundary, 5840

5828's first recorded SIGTERM sender remains **UNKNOWN**. No maintained launcher
or supervisor defect is proved. This is emulator-run custody engineering, not
security research. No original/game/PE/WASM/browser execution or old endpoint
contact is part of 5840.

Evidence: `scratch/runs/native-signal-cause-20261214T5840/`. The retained original
is `scratch/runs/outwars-recorder-shot-20261214T5828/`; its UNKNOWN, zero shots,
host-input closure limits and parked route remain unchanged.

## Historical receiver and lifetime reconstruction

| Object | Identity / real lifetime |
|---|---|
| Outer supervisor | PID 2203894, start 106819719, PPID 2195399, PGID/SID 2203894 |
| Nested supervisor | PID 2203913, start 106819726, PPID 2203894, PGID/SID 2203913 |
| CLI child | PID 2203926, start 106819747, PPID 2203913, own detached PGID 2203926 |
| Boot | 9873bc0e-e995-4daa-a028-8adb73bf2add |
| Outer native | start 09:55:58.114Z; primary 10:05:58.099Z; cleanup 10:06:28.099Z |
| Nested native | start 09:55:58.323Z; primary 10:05:58.303Z; cleanup 10:06:28.303Z |
| CLI budget | `--max-seconds=570`, downstream of the nested launch |
| Tool launch | 09:55:58.038Z call, 1000 ms initial yield, session 75099; command completion 09:57:41.598Z, exit 0 |
| Tool polling | empty session poll called 09:56:08.886Z; returned still running at 09:56:13.952Z |
| Worker parent | Codex PID 2195399, worker session 01a273f6-14cb-7100-9e86-1d21b4b4f42b, launched 09:50:36; actual close 10:04:11.511Z, exit 0 |
| Worker recording | complete gzip stream, writer finished 10:04:11.512Z, fsynced .513Z; 472099 raw bytes and launcher SHA verified |

The exact outer shell command, recovered from the complete rollout, was:

```sh
cat scratch/runs/outwars-recorder-shot-20261214T5828/authored-startup-gate/stdout.log
/opt/actions-runner/externals/node24/bin/node scratch/runs/outwars-recorder-shot-20261214T5828/owned.cjs outer 600 /opt/actions-runner/externals/node24/bin/node scratch/runs/outwars-recorder-shot-20261214T5828/launch.cjs
```

The first outer incoming event is 09:57:41.248Z (receiver observation .241Z),
103.134 seconds after its native start and 496.851 seconds before its primary.
It has `priorTerminationReason:null` and `siginfo:null`. The nested event is
.265Z (receiver observation .254Z). The outer records cleanup sends to
2203913 and 2203926 at .250Z; the nested records its send to 2203926 at .271Z.
The exact current `native-supervise.cjs` and `native-owned-command.cjs` hashes
match 5828's retained output-admission pins. The downstream call path is
`onSignal` → `terminate` → `signalTree`, whose sends identity-check targets.
These historical events lack per-send API results and delivery provenance;
they do not independently prove which send caused the nested callback.

Both native receipts have `senderAudit:null`. Disk trigger/failure are null;
sampled free-space minima exceed 5 GB against the 1.6 GB floor. Neither native
deadline nor the disk guard initiated this first termination. Both output
receipts record actual exit 0, close and both EOFs. This is orderly signal
cleanup, not a normal CLI quit or evidence of any particular sender.

`native-owned-command.cjs` cancels through the native observer on an explicit
AbortSignal or output failure. The historical caller supplied no AbortSignal,
and the output receipts have no failure. `native-supervise.wrap` selected
`setpriv --pdeathsig KILL`; that setting governs the supervised child when its
parent dies. It does not explain an incoming SIGTERM callback on the living
outer supervisor. The worker parent was still alive six minutes later.

The reviewed worker launcher `start-worker.cjs` has explicit cancellation and
stream-failure sends to its direct Codex child, with a two-second KILL
escalation, but no ordinary worker runtime timer in this path. Its separately
bounded ref-digest and post-close notification operations are not the native
run's lifetime. Its successful close/eventlog receipt records no cancellation
or stream failure. This does not exclude sends from other actors or unlogged
platform paths. Current launcher source is an inspection, not proof of its
historically loaded bytes.

No explicit kill/cancel call occurs in the retained worker's tool calls before
the signal. The previous call at 09:57:30.601Z only captured/read retained
output. The tool's process-completed event at .598Z follows the signal; it is
not a timeout/cancellation receipt. Neither the launch arguments nor the
available tool schema expose a hard tool-process lifetime. The one-second
yield is a response wait, not a demonstrated hard runtime budget. Therefore
the actual hard platform budget remains **unavailable**, not assumed to be
600 seconds, 100 seconds, or unlimited.

## One authored fixture

`test/test-native-signal-cause-5840.cjs` accepts a caller-owned existing
directory with a pinned `plan.json`; it never reads retained run directories
by name. Its main and nested parent use the same maintained
`runOwnedCommand`/`native-supervise` helpers and reserved output roles. A Node
leaf and one actual Node Worker use `worker-git-inventory.cjs` and
`worker-consumption-recorder.cjs`. No desktop service, guest memory, game,
network endpoint, or browser is created. This covers the custody path, not
equivalence to the original game's full preload stack.

Before launch the plan pins command, Node executable, helper hashes, Git
inventory, a fixed 210-second native primary and 30-second cleanup, resources,
and the actual tool options (pipes, 1000 ms yield, hard budget unavailable).
Each parent records its own read-only ancestor identities before child
creation, then bounded scalar liveness samples. Native outgoing auditing is
explicitly selected only for this fixture and inherited into its nested
scope; the default outside this run is unchanged.

The only allowed late control is scheduled at 170 seconds in this same
finite fixture. It verifies its owned parent identity and records intent and
API result around self-SIGTERM at the exact authored callsite. Native signal
handlers remain unchanged. No spontaneous event may be relabelled as that
control; earlier termination clears the pending control. Native epoch
deadlines remain primary throughout. Incoming Node callback siginfo remains
null, including for the known control.

The single launch started at 10:09:36.061Z under tool session 65982. Its outer
receiver was PID 2225589/start 106901514, parent 2219209; nested receiver
2225630/start 106901546; leaf 2225640/start 106901551. Actual native deadlines
were 10:13:06.061Z and cleanup 10:13:36.061Z. Their initial own-lineage records
precede child creation. Bounded liveness samples retain the expected ancestor
identities through the observation period.

No spontaneous premature event occurred. At 10:12:26.062Z the explicit control
recorded sender/target 2225589/start 106901514; the exact send is
`test/test-native-signal-cause-5840.cjs:107`. `process.kill` returned true; the
outer incoming event followed at .064Z, 170.003 seconds after the plan epoch.
Its source is attributable to this authored control only. This is not a
reproduction or attribution of 5828's unknown sender.

Six native outgoing audit rows record three attempts and their returned-true
results, with matching caller/target start tokens and lifecycle generations.
Each send still reports delivery unverified; Node incoming callbacks still
have null siginfo. Both native scopes terminate for incoming SIGTERM, have no
disk trigger/failure, and retain the original fixed deadlines. Both
owned-command receipts show actual exit 0, close, both EOFs, fsynced logs,
no output failure and no tracked survivors. The actual Node Worker exited 1
and its `terminate()` resolved 1. Its earlier ledger terminal is explicitly
`consumption-complete`, distinct from actual Worker exit. The parent ledger
terminates at exit; both ledger hashes/lengths and the matching shared
inventory hash verify. The parent alone owns the checked Git batch.

All three authored PID/start identities were absent at closure. Discovery is
sampled, not a complete fork journal. The actual outer tool returned exit 0;
its API does not expose independent EOF booleans for its own pipes. Both
nested process boundaries have explicit EOF observations; outer tool EOF is
left unverified. No auxiliary watcher governed fixture cancellation. No
second fixture, pass hunt, ignored SIGTERM or timeout extension occurred.

## Evidence boundary

Dec 5/6 final notes were read before authoring: the earlier direct/group/local
emit controls already establish generic ambiguity. The UT no-argument local
emit produced `supervisor undefined`, unlike a named SIGTERM. Outgoing audit
support and its later inherited-option repair already exist. No retired
ptrace/seccomp method, global signal hook, native handler replacement, or
foreign-process investigation is revived here.

The missing historical channel is a sender-side or execution-service receipt
for tool session 75099 joining **PID 2203894/start 106819719/boot identity** to
the exact sending callsite, actor/reason, signal and API result, or kernel
delivery siginfo joined to an origin record. Neither receipt timing nor
absence of outgoing audit proves that a tool, ops watchdog, or user did or did
not send it. No source fix, policy change, timeout extension, game relaunch,
or owner action is justified by the present evidence.

## Validation and disposition

The single fixture and its independent retained-receipt verifier passed.
Node v24.22.1 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
passed. This was an ordinary current-tree build with a cached physical module;
no clean-module, performance, CI or Windows parity claim is made. No production
hunk changed, so a causal source reversion is inapplicable. The 5768 output
preflight and exclusive claims remain unchanged. No game/oracle/input or
thread-alias file was edited.

Only the new authored fixture and this note are intended for Git. Raw
receipts, compressed historical first-failure receipts, bounded rollout
extracts, source recovery patches, verification and manifest belong to the
ignored run folder; `result.json` is written last. No emulator slots or Boat
boxes were used. Box ID/state/expiry/stop receipt are all null. Ownership is
released after final local commit/publication disposition and watcher closure.
