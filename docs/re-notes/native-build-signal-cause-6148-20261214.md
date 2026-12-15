# Native build signal cause 6148 — 2026-12-14

6136's incoming SIGTERM sender remains **UNKNOWN**. No retained receipt proves
an exec timeout, cancellation actor, terminal hangup, process-group send or
resource-watchdog action. No lifecycle fix is justified by timing alone.
This is emulator compatibility engineering; no real-user input capture or
security target. This investigation ran no game, emulator, browser, build or
replay and did not reopen the parked Populous route.

Evidence is in `scratch/runs/native-build-signal-cause-20261214T6148/`:
`retained-verification.json`, `tool-window.json`, `source-review.json` and
`result.json`. The original [6136 note](populous-qualified-tutorial-6136-20261214.md)
and sealed `scratch/runs/populous-qualified-tutorial-20261214T6136/` remain
unchanged. Its result SHA-256 is
`879a684eb696d76d5bc7b2124aa5a689b0e9e78f4a30ebbcda2595592718f416`;
its 147-file manifest SHA-256 is
`7f24d15c864194a896934f5a865b51faa9a2393e1dba6bb0a60427f1648361d5`.
All 147 lengths/hashes and 27 gzip records verified, with a 64 MiB inflation
ceiling per gzip. All 12 actual native close/both-EOF receipts report no leaks;
all 78 unique recorded receiver/root/tracked PIDs are absent. No orphan
cleanup was warranted or attempted.

## Authenticated sequence and clock limits

Receiver `2886389/start109363195`, parent `2877892`, PGID=SID `2886389`,
boot `9873bc0e-e995-4daa-a028-8adb73bf2add`, owns BOTH supervisor instances.
The caller awaits the build while its board-watch promise remains active.
Two process signal listeners explain the two callbacks; these are not two
independent victim processes and do not prove two delivered OS signals.

| UTC on 2026-12-14 | Retained event |
| --- | --- |
| 16:59:52.975 | Tool command execution starts, session `60899` |
| 16:59:57.911 | Build receipt starts; root `2887219/start109363706`, detached PGID `2887219` |
| 17:00:25.081 / .086 | Board-watch receiver identity observation / incoming callback event |
| 17:00:25.090 / .101 | Build receiver identity observation / incoming callback event |
| 17:00:25.101 | Build termination begins, `incoming-signal`, prior reason null |
| 17:00:25.108 | Outgoing build-tree TERM event |
| 17:00:25.122 / .124 | Build root signal exit / native finish |
| 17:00:25.129 | Awaited build assertion fails, then caller unwinds to `finally` |
| 17:00:25.143 | Tool command completion records failed exit **1** |
| 17:04:57.909 | Build primary deadline, 272.808 seconds after incoming event |

Native `events.at` and deadlines are `Date.now()/1000` epoch seconds;
ISO observations are wall clock too. `receiverIdentity()` runs before
`note()` timestamps its event, accounting for the observation/event offsets.
Neither timestamp is a kernel signal-delivery timestamp. Start tokens are
Linux process-start ticks on that boot, not epoch seconds. The root/receiver
token difference is 511 ticks; no tick-frequency or UTC conversion is assumed.
Tool `started_at_ms`/`completed_at_ms` are epoch-like milliseconds; its duration
is 32.166765732 seconds. There is no retained shared monotonic-clock anchor
that authenticates cross-service submillisecond ordering. Caller control flow
and native event order support the causal ordering above independently of
that gap.

## What the bounded caller/tool check establishes

The sealed worker's first event derives author thread
`01a27579-c45f-75e0-a334-8bb3a149bb56`; its fsynced complete event stream has
inflated SHA-256 `df8448918a5954f0167d933b82c780a0786a1dad585dba15c68586e469f916c9`.
The worker wrapper's actual child-close PID is `2877892`, matching the native
receiver's parent; it exits normally at 17:05:14.289. Parent start identity
is not available in that close receipt.

Only this author's 16:59:50–17:00:27 tool metadata and one exact-session
terminal follow-up were selected. Launch call
`call_fa6c07d75e4b455dbdb216bd46d2708b` returns session `60899`, chunk
`856f71`. It invokes Node24 `orchestrate.cjs`, requests a 1000 ms yield,
and supplies neither explicit timeout nor TTY option. Omission does not prove
the exec service's effective lifetime, shell behavior or TTY allocation.
The 17:00:09.693 poll sends empty input; chunk `ce2f4b` still reports session
`60899`. CommandExecution `exec-ea14fc18-8a18-4f63-80b7-7f180f955122`
ties process/session `60899` to this command and records exit 1 at .143.
The 17:00:43.427 exact-session poll, chunk `611d95`, confirms exit 1.
No session number is treated as an OS PID. A historical wrapper status 143
elsewhere cannot identify this sender or its send time.

The maintained sources match 6136's recorded source pins:
[native-owned-command](../../tools/native-owned-command.cjs) awaits actual
child close and EOF and connects caller AbortSignal to `stopOwned`;
[native-supervise](../../tools/native-supervise.cjs) installs per-instance
process listeners and records outgoing sends separately. The direct caller
passes an AbortSignal only to the watcher. Its explicit `finally` abort is
after the awaited build assertion, and cannot cause the earlier incoming
TERM. The build has no caller AbortSignal. No earlier caller cancellation,
output failure, cleanup deadline or runtime deadline owns termination.

The disk guard's last sample at 17:00:24.969 is 3,832,188,928 free bytes;
sampled minimum 3,831,414,784 exceeds its 1,560,000,000 floor, with null
trigger/failure. This excludes that guard as the recorded initiating cause.
The documented work-continuation watchdog sends idle-session messages, not
process-kill actions. No retained authenticated resource-watchdog action
was found in this bounded evidence; other external actors are not excluded.

The detached build root differs from the receiver's process group. Native
forwarding sends only to pinned owned process identities, and does not send
a negative-PGID kill or target its own receiver. The .108 outgoing event
explains downstream build-tree termination; it is not incoming OS sender
evidence. `senderAudit:null` means even this optional outgoing audit was off.
An external group-wide send remains possible but unproved. No SIGHUP callback
is recorded, and the active wrapper is `setpriv --pdeathsig KILL`, not TERM;
neither supplies a TERM sender attribution. Exec-service cancellation or
shell/terminal forwarding cannot be excluded without service-side records.

## Missing prerequisite and next bounded recommendation

Request no rerun on this evidence. The next useful evidence-only step, if
separately assigned, is one exact exec-service lifecycle/cancellation record
for thread/session/command above at 17:00:25, or an already-retained OS siginfo
record for the pinned receiver. Stop if that artifact does not exist.
Node signal callbacks cannot reconstruct missing `si_pid/si_uid/si_code`.

A future observational record should contain: schema version and immutable
event ID; boot ID; UTC plus monotonic timestamp and units/anchor; thread,
tool call, command execution and exec-session identifiers; command identity;
receiver and sender PID/start/parent/PGID/SID; effective timeout/deadline and
TTY/PTY identity; cancellation request ID, actor, reason, requested/accepted
times and send site; signal, syscall target type (PID/group), target value
and syscall result; separately linked received siginfo and close/EOF receipt.
Unavailable fields must be explicit null. Resource-watchdog actions need the
same target identity plus threshold observation and action ID. An outgoing
send alone still does not prove receipt. This specifies future evidence,
not an implementation, timer change, global signal ignore or tracing bypass.

Future gameplay qualification still lacks a completed required build,
canonical pins, fresh actual positive/wrong-target CLI qualification and a
reviewed receipt before an original marker. Syntax and fake controls do not
satisfy these prerequisites. The prototype remains UNQUALIFIED; there is no
whole-build, original-game, YES, gameplay, snapshot, CI, Windows, performance
or clean-module success claim and no inherited authorization to resume.

The initial source slice exceeded the requested 16 KiB cap: 19,263 bytes
across the two maintained files and direct caller companions. This is a
recorded investigation deviation, not claimed bound compliance. Source
expansion stopped. Audit-script errors and their corrections are retained
in `evidence-authoring-failure.json`; in particular Node's default buffer cap
terminated its own short-lived Git listing child, unrelated to 6136. No
explicit signal/cleanup command was issued.

All parked originals, rejections 5348/5216/5248/4696/2928/SlaveZero, exact
cleanup paths including `/tmp/tls5624-board-read.txt`, physical zzz1a/zzz2,
Caesar's unknown exec-service 143 and PocketTanks remain untouched.
No agents/workers, Telegram, remote box or deployment were used. Box ID,
state, expiry and stop receipt are null. Only this documentation path is
committed; validation and the single strict normal publication attempt are
recorded in the run result.
