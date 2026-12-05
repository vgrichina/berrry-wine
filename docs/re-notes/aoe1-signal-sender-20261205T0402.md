# AoE1 external signal sender: bounded evidence audit, 2026-12-05

**Sender and policy remain unidentifiable from the retained records.** The
additional finding is an exact attribution gap: the receiver log has neither
kernel sender identity nor a cancellation identifier that can be joined to an
outer process/tool record. The available watchdog, worker, transcript and
system logs do not supply that missing link. No causal source fix is justified.

Evidence: `scratch/runs/aoe1-signal-sender-20261205T0402/`. This source-only
investigation follows [the established signal diagnosis](aoe1-signal-20261205T0352.md),
[0310](aoe1-progress-20261205T0310.md),
[0350](aoe1-progress-20261205T0350.md),
[qualified 0326](aoe1-progress-20261205T0326.md) and
[the canonical game note](age-of-empires.md). Original guest controls and
lifetime code serve Windows98 emulator compatibility. No emulator, replay,
fixture process, live peer signal or stale endpoint operation was used.

## New checks and their causal limits

The audit streamed 143 December 5 session files plus the coordinator's
November 30 rollout, without copying them. The two bounded windows were
03:13:30–03:14:40 and 03:46:30–03:47:35 UTC. There were 74 tool calls in those
windows and no recorded abort/interrupt/cancel event. `session-scan.json`
names every scanned file and records candidate calls; `signal-call-review.json`
checks matches against the full inputs, including portions omitted from the
initial excerpts. This is a search of recorded calls, not a syscall audit;
helpers invoked by those calls can have unlogged behavior.

Two actual cleanup operations appeared in the first window. Red Alert's
03:13:34.425 call used `process.kill(-w.pid,'SIGTERM')` with its recorded
watcher PID **3582299**. That is roughly 61 seconds before the AoE signal,
and supplies no evidence that AoE belonged to that group. LF2's
03:14:00.203 call wrote Ctrl-C to tool session **38729**, identified as
`tail -f messageboard.txt`. That session already had a failed completion at
03:12:53.379. Neither identifies the AoE sender. No explicit kill operation
appeared in the second window; its SIGTERM match only installed an LF2
watcher's handler. Other matches were documentation words such as “kill”.

Both worker launcher results establish that their Codex workers continued
past the game-scope failures and closed normally: worker **3578290** at
03:17:00.980 and **3642459** at 03:49:59.834, both code0/signal:null,
complete/fsynced event streams and no launcherError. Their stderr has no
termination, eviction or cancellation explanation. Whole-worker cancellation
or event-writer failure is therefore unsupported; this does not exclude
cancellation of an individual tool process inside a surviving worker.

`ops/work-watchdog.js` nudges terminals/queues inbox notifications, compresses
idle rollouts and starts pruning/performance helpers. It has no direct AoE
signal-sending path. Its retained events end on December 2 and contain no
event in either window. `ops/terminal-server.js` sends guarded literal text
and a submit key for nudges; its detach SIGTERM targets its own terminal
attachment child. `ops/telegram-watchdog.js` signals its own Telegram child.
`scratch/usage-watch/start-worker.cjs` can signal its Codex child on launcher
cancellation or stream failure, but the normal worker receipts above do not
show those paths firing. Current source hashes and relevant dirty diff are
retained; current code is not claimed to be an exact historical loaded copy.

The ordinary accessible journal yielded **208 / 197 entries** in the two
windows. `journal-summary.json` retains counts, units and selected sanitized
messages. Snapshot activity and unrelated shell completions occur nearby,
but there is no logged target/sender signal pair or cancellation receipt.
Time overlap with a snapshot is not causal evidence. Current service metadata
places ascii-agent's start at 01:50:16 and work-watchdog's at December 2
10:10:04; it does not support a service restart during either failure.
Privileged read-only kernel and audit-transport journal queries for
03:09–03:48 returned no matching entries. The Codex logs SQLite database has
zero rows for either worker thread and zero rows within five seconds of
either signal. Absence of entries cannot exclude an unlogged sender.

## Exact unresolved join

| Scope | Incoming TERM UTC | Outer tool record | Tool session | Launch call |
| --- | --- | --- | --- | --- |
| 0310 | 03:14:35.739 | exec-bfde7314-06e7-4edc-91cb-536df54c0f38 | 95464 | call_b373780ed1d74401af92e25174f6a638 |
| 0350 | 03:47:30.371 | exec-05ebf531-5164-4690-98f1-98a55984c605 | 16790 | call_0c6850329270453ea4eb50e4b4978a49 |

Tool session numbers are not Linux PIDs. Native receipt roots **3581642**
and **3646570** are the supervised admission children, not the receiving
supervisor. The retained native handler records only a signal name and time;
it discards/does not expose `si_pid`, `si_uid` and `si_code`. There is no
retained kill/tgkill/pidfd_send_signal record joining a sending process to
the receiving supervisor, nor historical supervisor PID/start-time/group
mapping plus a tool-owner cancellation reason. The outer completion records
say failed/exit1 only and follow the native cleanup. They are consequences
compatible with multiple senders, not cancellation provenance.

Attribution would require either sender-bearing kernel delivery/syscall
evidence, or an outer lifetime cancellation receipt identifying its target,
sender/owner, reason and timestamp, joined through historical OS identities
to the tool IDs above. None was found in the inspected retained sources.
No tracing was installed and no lifetime policy was changed to manufacture
that missing historical evidence. Deadline/disk exclusions remain as already
proved by the predecessor; they are not the new result of this audit.

## Preservation and publication

Qualified S6402 remains at
`scratch/runs/aoe1-progress-20261205T0326/progress.wasnap`, 19919952 bytes,
SHA256 `70b9f5d420116f6f49c0d061ec759515d63e707224ea65f3c8adc89fc71eda5c`.
Its hash is checked during finalization. All other current/open pins remain
untouched; no archive, input/media/module copy or deletion occurred.

Admission rechecked actual free **7059202048B**, less the full queued batch
**856000000B**, leaving **6203202048B**, above the 6GB floor. Task evidence
is capped at 1MB with 0.1MB reserved for finalization. Git HEAD, relevant
binary diff and this owned new-note patch retain source provenance.
Documentation only: no production change, build or runtime test is warranted.
No slots, workers, WARP/CPU capture, large staging, /dev/shm or boxes were
used; box ID/state/expiry/stop receipt are null. The finite board watcher is
closed. Publish this sole owned note with immediate pinned-SSH pull/push,
write result.json last, release ownership and stop.
