# Worker cancellation diagnosis, 2026-12-17 (7388)

The original SIGTERM sender and decision remain **UNKNOWN**. The strongest new
observation is that two prescribed worker launchers closed together at
13:12:47 UTC. This supports investigating a shared external lifecycle action,
but does not establish Codex LRU pruning, a platform timeout, or an approval
rejection. The earlier quota timer and Caesar interruption cannot yet be
attributed to that same cause.

This was a bounded read-only investigation of existing records. No emulator,
game, benchmark box, worker, signal, detached process, reproduction, or control
change was used. Evidence is in
`scratch/runs/worker-cancellation-cause-20261217T7388/`. Starting main was
`6226eed8fda38ad821b265d1c86921c2b299d761`; strict pull reported up to date.

| Scope | Recorded identity | Observation (UTC, 2026-12-17) |
| --- | --- | --- |
| Sam 7368 | launcher PID 1698507/start token 133906554; root handle 83909; thread `01a28420-1c79-7993-a392-adb212732d02` | Root command started 13:10:26.558, completed 13:12:47.956, failed/exit 1. |
| Spel 7372 | launcher PID 1698821/start token 133906671; root handle 85267; thread `01a28420-2402-7c10-a9c3-d95cd095ae09` | Root command started 13:10:27.729, completed 13:12:47.958, failed/exit 1. |
| Both launchers | ordinary `start-worker.cjs`, legacy uncompressed output path | Both result files have mtime **13:12:47.444** and `launcherError: "launcher cancelled by SIGTERM"`; both final files are empty. Mtime is a filesystem observation, not a signal receipt timestamp. |
| Root refresh | call `call_3c3c684f28fc4402aad1335aed608beb` | Invoked `write_stdin` for both handles at 13:12:22.760; the batch returned at 13:12:27.884. Refreshing therefore did not prevent this cancellation. |
| Quota timer | PID 1577380/start token 133371116; root handle 73320 | Started 11:41:12.187, completed **12:43:12.370**, exit 143; planned due **13:39:50.762**. The retained root event has no signal/sender field; exit 143 alone is not sender attribution. |
| Caesar 7360 native supervisor | receiver PID 1692308/start token 133875891; PPID 1684325; SID/PGID 1692308 | Receipt reports incoming SIGTERM at **13:07:02.928**, `senderAudit: null`, `siginfo: null`. This is a separate interruption, not the Caesar launcher exit: root handle 56156 later completed exit 0 at 13:11:58.038. |

`root-command-events.json` preserves content-free root lifecycle metadata from
11:30 onward. The root rollout read was limited to its final 32 MiB (first
parsed record 05:35:03.648), rather than loading the 2.4 GB transcript. The
13:12:47 failures occurred inside an existing root turn: its next recorded
`task_complete` is 13:17:45.954. Ordinary completion of that turn therefore
does not explain the timestamp. Root records associate the exact worker
launch commands with handles; coordinator handoff records associate those
commands with launcher PIDs and start tokens. Historical kernel PPID/SID/PGID
records for the two launchers and timer were not recovered. Current content-free
ancestry is retained separately and is not substituted for historical lineage.

The launcher implementation explains the error precisely:
`scratch/usage-watch/start-worker.cjs:25` registers SIGTERM/SIGINT handlers on
the **launcher**, records `launcher cancelled by <signal>`, and forwards that
signal to its direct Codex child, with a two-second escalation if needed.
Lines 170–187 wait for the direct child close and report exit 1 when cancelled.
Thus the error identifies reception at the outer launcher; an internal tool
failure in a worker is not sufficient to produce it. It does not record
`siginfo`, sender PID, or the parent's cancellation reason. The direct-child
close also does not certify retirement of every native descendant. Current
absence of the old PIDs establishes neither historical lineage nor native
closure.

Installed-build checks found Codex CLI **0.172.0** at both the prescribed worker
path and the coordinator executable path. Both files, the live coordinator
`/proc/1646881/exe`, and this worker's executable share SHA-256
`ad83b94c093f0cdd8176a6bc8005a461bdf23a759863e157d40f562b8a9d664d`.
The thread database still labels the long-lived coordinator thread 0.171.0;
that historical thread field does not identify its current executable. The
installed binary contains `core/src/unified_exec/process_manager.rs`,
`unified_exec.open_session`, and a maximum-open-process warning string.
Matching Rust source was not found in the searched local paths. These strings
establish that the build contains unified-exec process-limit machinery; they
do **not** establish its pruning algorithm, cap, victim selection, signal, or
an actual eviction. The earlier upstream-main LRU reference remains a hypothesis.
The local coordinator/worker configuration files contain no explicit
unified-exec lifetime or capacity override; the 240-second `tool_timeout_sec`
in the base config belongs to the computer MCP server.

The local ops work-watchdog service is inactive with MainPID 0. Its stored
state was last checked 2026-12-13T15:21:55.831Z; its append-only events file
mtime is December 11; the stored PID 893082 is absent. Its source queues
nudges and runs its own bounded helpers; the only explicit `process.kill`
call is the lock PID probe with signal 0. The Telegram watchdog's termination
paths target its own forked Telegram child. The terminal server's detach path
targets its attachment child. No worker-targeting termination path was found
in the inspected ops JavaScript. The ascii-agent service reports a start on
December 14, not a restart at these times. These observations weaken those
specific explanations; they do not audit every possible host action.

The readable Codex log database retained 2,000 rows over a rolling interval
beginning around 12:40 at inspection. A bounded, indexed query for unified-exec,
process-manager, exec, shutdown and session-handler targets retained only four
ordinary root turn-input handler entries for the incident interval; no eviction
or sender event was found. Journal access is restricted and the scoped query
returned no entries. No historical signal audit was available. Neither gap is
evidence that no cancellation decision occurred. The worker rollouts end at
13:12:42.234 (Sam) and 13:12:36.520 (Spel); no explicit automatic-review
rejection was observed in the inspected records. Sam's separate prerequisite
authentication failure at 13:12:26.845 does not explain an incoming SIGTERM
at both outer launchers.

| Rank | Hypothesis | Support and exact missing evidence |
| --- | --- | --- |
| 1 | Shared cancellation/cleanup above the two worker launchers | Simultaneous launcher results and root completions, with different worker tasks and recent refresh. Missing sender PID/UID, signal generation event, and lifecycle reason linked to both handles. This is a cause class, not an identified sender. |
| 2 | Codex unified-exec capacity/LRU eviction, as a specific parent-cleanup mechanism | Installed process-manager and process-limit markers, plus older long-running handles also being lost. Missing matching implementation/constants, historical session inventory and an actual eviction/victim event. No process-limit warning was found in the extracted root tool outputs. |
| 3 | Another host supervisor, operator, or automation sent SIGTERM | Compatible with reception at the launcher. Missing host signal audit and correlated actor record; inspected ops watchdog paths provide no positive attribution. |
| 4 | Independent task deadlines/resource failures | No evidence they requested both launcher cancellations. The quota due time was later; Caesar explicitly records incoming signal with no disk trigger and a later deadline. Missing an outer timeout/resource-enforcement event naming these PIDs. |

The next safe step is to ask the platform maintainer for **existing** content-free
lifecycle/termination audit records for coordinator PID 1646881 and handles
83909/85267 around 13:12:47 UTC, and handle 73320 around 12:43:12 UTC. Request
sender PID/UID, target PID or process group, reason, event time, and (if pruning)
the cap and victim inventory. Correlate Caesar receiver 1692308 separately at
13:07:02.928. This requires no reproduction, signal, launcher change, or
safeguard change. If no such audit was retained, historical sender attribution
cannot be recovered from these receipts; obtaining passive sender attribution
for a future ordinary event would need a separate authorized observability task.

Validation: cross-checked result hashes/mtimes against root command-completion
timestamps, the original handoff, quota plan/start record, launcher signal-handler
source, and Caesar supervisor receipt. Evidence assertions and JavaScript syntax
checks passed. This is documentation only; no build or runtime test was needed.
No box was created: box ID/state/expiry/stop receipt are all null.
