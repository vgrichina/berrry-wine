# Premature supervisor TERM: bounded source audit, 2026-12-05

The sender in the retained AoE, LF2 and Zuma runs remains **UNKNOWN**. No
premature termination cause was reproduced or fixed. This change adds an
opt-in sender journal at the maintained `native-supervise.signalTree` send
site, with a regression using small authored Node processes. No game,
emulator, worker, box, network investigation or host-wide monitor was started.
Game input in this project implements Windows 98 emulator compatibility.

Evidence: `scratch/runs/premature-supervisor-signal-source-20261205T224920/`.
`offline-audit.json` hashes the exact receipts and inspected lifecycle sources.

| Retained native receipt | Receiver PID / process group | Detached root | Incoming callback UTC | Seconds before deadline |
| --- | --- | --- | --- | ---: |
| `aoe-villager-training-progression-20261205T223928/ordinary/native` | 2184140 / 2184131 | 2184152 | 22:41:58.651 | 507.347 |
| `lf2-authentic-stock-arena-combat-20261205T223130/native` | 2170045 / 2170045 | 2170056 | 22:36:33.986 | 389.091 |
| `zuma-next-level-visible-gameplay-20261205T222859/native` | 2166712 / 2166695 | 2166732 | 22:31:57.278 | 579.718 |

Zuma's .431 timestamp is its finished receipt; .278 is its receiver observation
and .282 its incoming event. AoE's event is .653 after its .651 observation.
All three prior termination reasons are null; disk triggers and disk failures
are null. All three are at `pdeathsig` isolation, whose parent-death signal is
KILL, not TERM. A direct-child exit 0 does not establish ordinary quit.

## Source review and exclusions

AoE and Zuma use `startControlSession` to spawn a shell which execs the native
supervisor. Their driver's explicit `s.child.kill('SIGTERM')` therefore **can
target the supervisor**, unlike a controller whose direct child is the game.
These are real candidate send sites, not attributed historical sends. Their
overall timers (770 and 790 seconds) were not due; ACK/framing failure and
upstream driver cancellation have no sender receipt establishing an earlier
send. Zuma's retained output is only 11,915 bytes, below its one-million-byte
driver output cap; its terminal failure is child closure before a reply.
AoE closes with no driver failure artifact. LF2's driver is downstream of its
detached supervisor, and its own child cleanup targets the CLI. Its launch
timer's local emit at 790 seconds was not due.

`test/control-session.js` signals its direct child on output/framing failure;
ACK timeout alone rejects pending work with UNKNOWN completion. Parent
cleanup must be examined using the actual launch vector, not the helper's
name. `native-proc.killOwned` and the foreign-WIP
`native-supervisor-common.killOwned` pin the leader token before a negative
group send. A leader token alone does not establish that its PID equals its
current PGID; this review found no retained call proving that either helper
targeted these receiver groups. Neither helper was changed.

`native-supervise` detaches its target and discovers descendants even across
detached groups. An outer scope can therefore signal an inner supervisor by
individual pinned identity. Its legacy `signal.targets` remains an attempt
list; no historical syscall outcome can be recovered from it. The bounded
offline search found no matching receiver PID in 3,714 retained receipt or
watchdog binding/event files (19,838,699 bytes read). One unrelated older LF2
receipt exceeded the 128 KiB per-file bound and was skipped explicitly.
Missing/pruned logs are not negative proof.

Current `ops/work-watchdog.js` queues nudges and uses bounded direct helper
subprocesses; its loop's TERM handler only stops itself. Its retained event
log has no signal attribution. `native-deadline-watchdog.cjs` signals its
explicitly bound Node/Chrome identities; no matching binding/send was found.
`start-worker.cjs` forwards cancellation and stream-failure cleanup to its
direct worker child with a two-second escalation. Its source and existing
logs do not prove a send to these supervisor identities. Foreign launcher
and common-helper WIP remains untouched. External execution-service timeout
or cancellation is still an uninstrumented possibility, not a finding.

## Audit contract

For a fresh, authorized scope, set `NATIVE_SUPERVISE_SIGNAL_AUDIT` to an
absolute file in its evidence directory, or pass `--signal-audit=FILE` / API
`signalAudit: FILE`. The directory must already exist. The environment opt-in
can cover nested native supervisors when their environment inherits it;
the CLI/API path alone does not enable auditing in another process. API
`signalAudit: null` disables an inherited opt-in. No daemon is restarted or
existing scope contacted to enable it.

Every receipt gets a unique `lifecycleGeneration`. An audited send appends a
JSONL attempt containing caller PID/start token/boot/group/session identity,
target PID/expected token and observed group/session/parent/state, signal,
scope, reason and termination cause. The journal then records the send API's
return value, exception, or identity/child-state refusal, joined by generation
and attempt number. Targets are individual processes, not group sends.
The original identity check runs after the attempt append, immediately before
the send. Auditing adds no target discovery or signal authority.

A returned `true` records API acceptance; delivery and callback attribution
remain unverified. A callback has no Node sender siginfo and could also arise
from local JavaScript emit. A journal attempt without a result is incomplete.
Appends are synchronous but not fsynced, so crash/power loss may lose records;
the audit does not promise a complete kernel journal. An invalid/unwritable
path records bounded error metadata and a failure count in `senderAudit` in
the terminal receipt and still permits normal termination and escalation.
No commands, environment values or host-wide process traces are logged.

## Verification

`node --test test/test-native-supervise-sender-audit.cjs` checks a real disk
termination through nested production supervisors. The outer journal names
the inner receiver's exact identity, while the inner journal has a different
generation and preserves its incoming-signal cause. The test verifies paired
attempt/results, no tracked survivors, CLI opt-in deadline TERM/KILL
escalation, disabled auditing and audit-write failure without lost disk
cancellation. Each authored child has its own finite fallback lifetime.
Temporary fixture files are removed. Tests read no retained artifacts.

The audit tests passed on Node 20.20.2 and Node 24.18.1. Existing native
supervision, disk/cancellation, lifetime/EOF and control-session tests passed,
as did `flock /tmp/wine-build.lock bash tools/build.sh`. The first build stopped
at the active MIDI worker's callback census; its owner reconciled that review
before the successful full build. That foreign source was not edited here.
No performance claim or change to deadlines, ACK timeout, disk thresholds or
legitimate cancellation is made. Historical sender attribution and the
premature interruptions remain unresolved. Box ID/state/expiry/stop receipt
are all null.
