# Spelunky route-native-v2 incoming SIGTERM (worker 6336, 2026-12-15)

**Verdict: UNKNOWN external sender.** The retained evidence proves the
supervisor's incoming-SIGTERM callback and its subsequent owned-child sends.
It does not prove an exec-service timeout, tool-cell cancellation, watchdog
send, or OS sender. No causal source patch is earned. This investigation is
Windows 98 emulator compatibility/performance engineering, limited to the
one shared RTL6320 route that stopped at batch 21000 before the three lanes'
gameplay windows. It launches no game, compiler, fixture, worker or box.

Evidence: `scratch/runs/spelunky-route-signal-cause-20261215T6336/`.
`audit.cjs` reads the sealed RTL6320 and mixer6328 runs without changing them,
extracts bounded tool/control records and verifies their pins. `analysis.json`
contains the receipt, arithmetic, provenance and explicit unknowns. Selected
records are gzip files with raw/compressed SHA-256 and length in `gzip.json`.
The final contained manifest and `result.json` record publication separately.

## Actual custody and lifetime

The scope's production helper pins match the current files exactly:

| Source | SHA-256 |
| --- | --- |
| `tools/native-supervise.cjs` | `498c95294b504226c44aef2b8105c0f80c009bec60f642c1f8ce403e77da282e` |
| `tools/native-owned-command.cjs` | `1765c3b8cb73ac76f213cec876569aea8955b68f6307909380866a603928a68b` |
| RTL6320 `scope.cjs` | `b978ba47ca224d7c994dae0ff8c7bbf8d7108816cef8d8433a1eabdf25846050` |

The receiver receipt and send audit establish this ancestry on boot
`9873bc0e-e995-4daa-a028-8adb73bf2add`:

| Role | PID / start token | Parent and scope |
| --- | --- | --- |
| Worker Codex | `3677915 / 112176764` | Start token independently recorded by coordinator at 00:49:27 and 01:11:08; export identifies its command and actual close |
| `scope.cjs`, running production supervisor | `3711465 / 112334719` | PPID `3677915`, PGID/SID `3711465`, unchanged in incoming receiver observation |
| Supervised `route-run.cjs` | `3711483 / 112334726` | PPID `3711465`, PGID/SID `3711483` |
| Guest CLI `test/run.js` | `3711490 / 112334728` | PPID `3711483`, PGID/SID `3711483` |

The native level was `pdeathsig`: the literal command was wrapped in
`setpriv --pdeathsig KILL -- ...node route-run.cjs`. The supervisor creates
its child with `detached:true`. That gives the child a separate process group;
it does not give the supervisor an independent lifetime or tool lease.
The receiver was alive to record its callback and publish cleanup receipts.
Parent death's configured **KILL** is not evidence explaining the observed
incoming **TERM**. Sender identity cannot be inferred from this distinction.

The worker's retained rollout maps the owning shell command to
`exec-b73b2474-fa28-4355-b573-d77bb875d433`, tool session **97738**,
call `call_f21c1d493d7f465aa4e2a023e56c10b9`, worker thread
`01a2772c-6b7f-7d50-9e96-fe60f471b93d`. The command runs `scope.cjs
route-native-v2 650 ...node route-run.cjs`. It returned a running session after
`yield_time_ms:1000`; its code-mode cell completed at 01:15:09.207.
The command remained live afterward. A completed code-mode cell therefore
does not establish the command's termination time or cancellation deadline.

The owner command lifecycle reports start 01:15:08.204 and completion
01:16:57.954, duration **109.748847804 s**. Its native receipt begins slightly
earlier, at 01:15:08.115; these are different recording boundaries, not a
monotonic cross-clock measurement. The worker itself closed normally at
**01:25:19.309**, over eight minutes after the signal, with its event writer
finished and fsynced. Worker death/turn completion at 01:16:57 is unsupported.

## Timeline and deadline accounting

| UTC on 2026-12-15 | Retained event |
| --- | --- |
| 01:15:08.115 | Native supervisor starts; receiver and owned scope pinned |
| 01:15:09.207 | Initial tool cell returns running session 97738 |
| 01:15:32.077 | First controlled 1000 steps finish; later reads confirm frozen batch 1000 |
| 01:16:02.896–01:16:32.622 | `step 20000` completes successfully at batch 21000, frozen |
| 01:16:43.356–.394 | Boundary eval succeeds at frozen 21000; no quit/cancel requested |
| 01:16:47.303–.330 | Local image-view call; no process/control action |
| 01:16:57.860 | Incoming callback's receiver-identity observation |
| 01:16:57.863 | Native incoming-SIGTERM event; `priorTerminationReason:null`; termination begins |
| 01:16:57.866–.867 | Production `signalTree` audits TERM attempts to root 3711483 and CLI 3711490, with matching start tokens |
| 01:16:57.873–.881 | Four individual real Workers terminate and join |
| 01:16:57.882 | CLI observer records process exit 0 with no live Workers |
| 01:16:57.927–.929 | Native root exit 0 and native receipt completion |
| 01:16:57.954 | Owning tool command reports completion |
| 01:17:03 | Attempted next control step fails ECONNREFUSED; it follows the termination |
| 01:17:09 | `write_stdin` for 97738 retrieves completed exit-0 output |
| 01:25:19.309 | Worker Codex closes; export writer subsequently fsyncs |

The native incoming event is **109.748 s** after native start. Native runtime
deadline is **01:25:58.105** (650 s from the scope's admission clock), cleanup
deadline **01:26:18.105** (670 s). They were respectively **540.242 s** and
**560.242 s** away. `scope.cjs` resource monitoring recorded
`aborted:false`, minimum available RAM 4,670,201,856 bytes and minimum free
disk 6,428,078,080 bytes. Native disk trigger/failure are null. No resource
or native deadline termination preceded this incoming signal.

The guest's nominal `--max-seconds=600` is a separate CLI clock. The pinned
`test/run.js` excludes time spent in the frozen control wait by advancing its
deadline on wake. It is not the fixed outer native lifetime. Its max-seconds
path logs a limit and leaves the loop; it does not send SIGTERM to its parent.
The retained stdout reports SIGTERM orderly shutdown, not max-seconds expiry.

`ctl.cjs` has a **120000 ms** `spawnSync` timeout on each individual
`tools/ctl.js` invocation. Those control processes are sibling tool commands,
not owners of supervisor session 97738. The last successful boundary command
completed in 38 ms; the 20000-step command completed in 29.726 s. The selected
calls contain no quit, signal-send command, Ctrl-C write, explicit cancel,
cell termination or deadline setup for session 97738. The 120-second
control-client timeout does not establish a 120-second native tool timeout.
The owning command did not even reach 120 s. A differently anchored outer
deadline remains possible, but no retained record supplies its anchor or value.

Linux start tokens use 100 clock ticks/second. They establish receiver/root/CLI
creation at approximately 1,123,347.19 / .26 / .28 seconds since boot and parent
creation at 1,121,767.64. No monotonic signal/send timestamp or simultaneous
wall/monotonic calibration was retained. `clock.kernelBtime` is coarse current
metadata, not a substitute. The timeline above uses recorded UTC; no invented
monotonic termination value or clock-stability claim is used.

## What the sources prove

`native-supervise.cjs:supervise` installs the incoming callback before
yielding to child events. `onSignal` records receiver identity and
`siginfo:null`, then calls `terminate('supervisor '+sig,'incoming-signal',sig)`.
`terminate` takes the first reason and calls `signalTree('SIGTERM')`.
The outgoing audit logs attempts before identity recheck and records syscall
return separately. Both sends returned successfully; delivery remains marked
unverified. They prove the downstream send site, **not the original sender**
or that a particular downstream callback came only from those sends.

RTL6320 `route-run.cjs` also forwards received TERM/INT to its spawned CLI.
Consequently duplicate TERM delivery to the CLI is possible; the receipt does
not identify each CLI delivery. `test/run.js` handles TERM by setting its stop
state, waking the frozen wait, joining teardown and exiting normally. The
observed exit 0 is compatible with that path. It neither disproves cancellation
nor proves its sender. The terminal receipt proves actual child close, both
stdout/stderr EOF and fsynced logs. It adds no sender evidence.

`native-owned-command.cjs` exclusively owns piped stdout/stderr and the output
files. `route-run.cjs` passes inherited stdio to the CLI. The caller's resource
abort is the only explicit AbortController supplied to the production owned
command; its retained state was false. There is no separate retained lease or
cancellation deadline for the tool service. The frozen control wait likewise
has no 120-second lease in the inspected source.

The retained worker launcher remained alive and completed its export. Its
source forwards launcher cancellation to its direct Codex child, and stops
that child on event-stream failure. This case records neither failure nor
cancellation. The work-watchdog source nudges/resumes agents and prunes old
runs; its local event file has no event in this incident's window. None of
these observations identifies an unlogged external sender.

## Searches, missing evidence and next scope

The audit verifies the worker export's uncompressed SHA/length, both original
gzip logs, all 15 mixer external pins, its 27 contained hashes and seven copied
producer gzip artifacts. It selects 54 rollout tool/lifecycle records and 27
worker events for the owning command. Image payloads and unrelated conversation
content are excluded. Originals and sealed manifests remain untouched.

Read-only local Codex `logs_2.sqlite` queries found **zero rows** between
01:15:00 and 01:17:30 UTC, including the target thread. This is absent retained
coverage, not proof that no service action occurred. User-visible
`ascii-agent.service`/`wine-work-watchdog.service` journal selection has no
matching target PID/session cancellation or signal event. The daemon stderr
files contain no target identity. The available work-watchdog event file last
changed December 11. The process-log daemon's `/proc/.../fd` inspection was
permission denied; no privilege escalation or alternative access was attempted.
Journal visibility is limited to this ordinary user's available records.

The concrete missing record is one of:

- An existing OS signal-send/delivery event with sender PID/start identity,
  receiver `3711465/start112334719`, signal, boot ID and monotonic timestamp;
  or incoming `si_pid`, `si_uid`, `si_code` correlated with stable identities.
- An exec-service event linking session `97738` / command
  `exec-b73b2474-fa28-4355-b573-d77bb875d433` to the actual TERM send, giving
  cancellation reason, effective absolute deadline/lease, sender/receiver
  identities and monotonic timestamps. Tool yield and normal completion alone
  cannot supply this.

No bounded waiter control was run: no specific candidate mechanism was proved
in available records, so a known-sender demonstration would not resolve this
historical case. No generic fix, signal ignoring, watchdog change or renewed
game qualification is claimed.

Worker 6332 owns any future game qualification. Its fresh scope should reserve
new output names and endpoint, pin Node/source/module/parent PID starts, and
keep the actual owning tool/controller alive until production supervision has
published close, both EOFs, fsync, each Worker join and identity cleanup. Set
one fixed native runtime/cleanup deadline at admission; account separately for
the guest's frozen-time clock. If the exec service supports an explicit outer
deadline, its **recorded effective deadline must cover native cleanup**, and
its send/cancel event must be retained. No such configurable setting was
established here, so `yield_time_ms` is not a recipe for a longer lease.
Any lifecycle fixture testing a subsequently identified tool mechanism should
use a non-guest waiter and actual production supervisor with finite deadlines,
retain its first failure and known sender, and compare the changed mechanism
before a new game scope. This is guidance, not a proved repair or handoff gate.

Publication is report-only, explicit own path, with one strict normal
pull-and-push attempt after commit. Its actual outcome is retained in the run.
No source/shared fold edits, old endpoint contact, actual game, compile or
quiet box were performed. Box ID/state/expiry/stop receipt are all null.
