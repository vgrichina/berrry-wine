# Telegram orchestrator bridge

Native Node.js; no npm dependencies. The bot runs separately from the agent so a terminal permission prompt does not stop Telegram polling.

- Token: ignored `scratch/telegram-token.txt`, mode 0600.
- Pairing, owner, update cursor and pending approval: `scratch/telegram/state.json`, mode 0600. Only the paired private Telegram account can chat or approve.
- Health: `scratch/telegram/health.json` and `watchdog.json`.
- Logs: `scratch/telegram/service.log`. Never print the token.
- Raw incoming updates: `scratch/telegram/updates/<update_id>.json`, mode 0600. The bridge writes and syncs each update before advancing its acknowledgement cursor. These records include commands, callback queries and attachment metadata; they are recovery records, not an automatic replay queue.

With the service stopped, run `node ops/telegram.js --pair`. Open `https://t.me/WineAssemblyBot?start=CODE` with the returned code within 30 minutes. The bot greets the account after pairing. Start the service with:

```sh
tmux new-session -d -s wine-telegram 'node ops/telegram-watchdog.js >> scratch/telegram/service.log 2>&1'
```

The dashboard must be running on port 8098 (`OPS_URL` can select another loopback port). The registered `orchestrator` in `ops/terminals.json` must refer to its current tmux pane and PID. Send `C-c` to the `wine-telegram` session to stop the service. A stale watchdog lock requires checking the PID before removing it; do not start two pollers.

Send plain text to leave a message in the agent inbox (below). `/status` shows tasks, `/screen` reads the terminal, `/approvals` refreshes a pending command approval, and `/help` explains controls. Only final answers to `[Telegram]` user turns and explicitly marked `[Telegram update]` milestones are forwarded from the registered Codex session. Routine commentary and autonomous goal summaries stay on the dashboard. Approval notifications remain immediate. Direct replies should be brief and conversational; milestones should report completion, failure, or a blocker needing the user. Code fences render as monospace, with no repeated sender heading. Replies use a persistent queue in `state.json`; delivery receipts and retry errors are recorded there. The queue resumes after restart. Quiet-mode upgrades discard old unsolicited queued updates and recover recent Telegram turn identities without replaying history.

**Inbox, not typing.** The bot never types into an agent pane. Every owner message (any length) is appended to `scratch/telegram/inbox.jsonl` (mode 0600) as one JSON line written with a single append, and the bot acks `Saved #N`:

```
{"id":N,"at":"<ISO time>","text":"<message or caption>","attachments":["/abs/path/scratch/telegram/inbox/<iso>-<msgid>-<name>"]}
```

Ids are consecutive integers derived from the file, so they survive restarts. Owner messages do not expire when polling is delayed: old chat is saved just like new chat. `Saved #N` confirms inbox persistence, not that an agent has read or completed the request. Images, files, voice notes and other attachments are saved under `scratch/telegram/inbox/` (mode 0600, Bot API 20 MB limit) and only their paths are recorded; a message with an attachment is always inbox content even if its caption looks like a command. Commands (`/status`, `/blockers`, `/screen`, `/approvals`, `/help`) are answered by the bot and kept in the raw update archive, not the agent inbox. If attachment download or handling fails, the raw text and Telegram attachment metadata remain available there for manual recovery. `/queue` shows the last id and each consumer's cursor; `/cancel` explains that saved messages cannot be withdrawn.

**Consumers** watch the file and keep their own cursor `scratch/telegram/inbox.<agent>.cursor` (a plain integer: the last id read). Claude agents run a Monitor or background `tail -n0 -F scratch/telegram/inbox.jsonl`; Codex reads past its cursor when awakened by new input, worker completion, or a scheduled check, with background inbox monitoring and the watchdog retained. Do not start repeated model turns solely to poll an unchanged inbox; follow the [coordinator waiting policy](COORDINATOR.md#wait-for-outcomes). The cursor records reading, not reply completion. For receipt-enabled consumers, check `node ops/telegram-send.js --pending --consumer AGENT` on wake and reply with `node ops/telegram-send.js --consumer AGENT --reply-to INBOX_ID --text-file /path/to/private-reply.txt`. This command advances the read cursor only after confirmed delivery. A plain terminal answer does not deliver a Telegram reply. Consumers are listed in `ops/work-watchdog.json` under `telegramInbox.consumers` (`agent` names the cursor; `agentId`, full or first UUID group, resolves the pane through `ops/terminals.json`).

**Fallback nudge.** The work watchdog (not the bot) compares the inbox with each consumer's cursor. When unread entries are older than `staleMs` (3 min) and the consumer's pane is at an empty prompt or shows Goal stalled / a usage limit, with no draft or prompt open, it sends one fixed line, `[Telegram inbox] N unread in scratch/telegram/inbox.jsonl - read past your cursor` (plus `/goal resume` for a stalled Codex goal), at most once per `cooldownMs` (15 min) per consumer. Message text is never pasted. Nudge state is in `scratch/work-watchdog/state.json` under `telegramInbox`; it honours the watchdog's `paused` control. Approval buttons still answer the registered `orchestrator` pane through `/api/approval-decision`, unchanged.

Approval buttons bind the private account, Telegram message, prompt fingerprint; buttons stay valid while that exact prompt is live. Identity includes the registered target and complete normalized approval prompt; unrelated background output does not create a new request. Clicking rechecks the current dashboard prompt, then the terminal endpoint rechecks the pane/PID and prompt. Choices are accept once, decline, and—only when present in the live menu—always allow the exact displayed rule. No automatic acceptance or policy bypass. Other kinds of prompts require inspecting the terminal. Approval attempts are consumed before sending, preventing automatic replay after ambiguous delivery. Old buttons are retired when a different prompt appears or the prompt closes. Clicking a stale button automatically retrieves the current request without applying the stale choice.

Approvals use a bold heading and monospace command/rule entities, preserving literal text without HTML interpretation. Copied terminal menu choices and keyboard instructions are omitted. `/screen` is monospace too. Long output is split with valid per-message entity offsets. Eligible pending approvals are reformatted in place; past chat history is not rewritten. Standalone leading “Orchestrator” labels are removed from new replies.

The watchdog restarts its own child after exit or 60 seconds without a heartbeat. Telegram requests time out after 15 seconds and dashboard requests after 8 seconds. This supervises the bridge, not the orchestrator or dashboard. It cannot run while the host is asleep or powered off. Incoming action cursors advance before delivery to prevent replay. Outgoing text is retried until confirmed: an ambiguous network failure can duplicate a reply, but never automatically repeat an approval action.

API reference: [Telegram Bot API](https://core.telegram.org/bots/api).

## Delivery receipts

Set `deliveryRequiredAfter: N` on each migrated consumer in `ops/work-watchdog.json`, using the last confirmed reply id, not merely the read cursor. Messages after N remain pending until `scratch/telegram/deliveries/AGENT/INBOX_ID.json` records all acknowledged Telegram message IDs. Older history retains legacy cursor behavior. The watchdog checks these receipts even if the read cursor advances and nudges with `pending ... check delivery receipts`; `/queue` shows pending delivery.

The sender persists each acknowledged chunk and deduplicates repeats with the same text. Rejected sends remain pending; successful chunks are not resent. Network ambiguity or a process crash during sending requires inspecting Telegram and the saved receipt before reconciliation; never delete an uncertain receipt and blindly resend. A stale `.lock` requires checking that its sender is no longer running before removal. Do not also emit `[Telegram update]` for the same reply. Legacy uncorrelated sends remain available for separate milestones, not inbox completion.

## Busy Codex inbox notifications

Set a Codex consumer to `deliveryMode: "codex-queue"` to notify its registered full thread through `codex queue`, including while it is working, compacting, or has a terminal draft or approval open. This never types into the pane or answers approvals. The work watchdog checks every 30 seconds; queued consumers use `queueStaleMs` (default zero), so new pending requests do not wait for idle. A new pending-ID set bypasses the previous set's cooldown; unchanged requests retain the cooldown, including uncertain queue failures. Global and per-terminal pauses still apply. The `codex` executable must be on the watchdog PATH, or set `CODEX_BIN`.

The queued notification prioritizes replying before autonomous work or worker closeouts, using the receipt-aware sender. Queue acknowledgement is not a Telegram reply: the inbox remains pending until confirmed delivery. Legacy consumers retain guarded terminal nudges.

## Media updates

Photos: `node ops/telegram-send.js --photo FILE [--photo FILE2] [--caption TEXT] [--key KEY]` (legacy milestone path, never an inbox reply). `ops/telegram-media.js` uploads with native `FormData` (no npm). Bot API limits: a photo over 10 MB, over 10000 px in width+height or past a 20:1 ratio is downscaled to a 2560 px JPEG (`sips` on macOS, ImageMagick `convert` on Linux), else sent as a document (50 MB). Only the first photo carries the caption; a caption over 1024 characters becomes a follow-up text. Receipts follow the reply rules: `scratch/telegram/deliveries/media/KEY.json` records each acknowledged message id, the default key is derived from the photo bytes and caption so an identical repeat sends nothing, a rejection resumes after the acknowledged steps (one in-process wait on a 429 up to 60 s), and an uncertain network failure is never resent automatically.

**Evidence notifier.** `node ops/telegram-evidence-notify.js [--root CHECKOUT] [--label NAME]` scans `CHECKOUT/scratch/runs/*/result.json` every minute. A run is new when its `result.json` (written last by convention) is newer than the notifier's first start (`since` in `scratch/telegram/evidence-notify.json`, so runs landing during downtime still go out) and has been settled for 30 s. It is sent when it has images or numbers: `performance.samples` rates, perf-looking leaves of `results`/`metrics`/`measurements`, else a perf `kind` or a summary that quotes fps/ms/%/CPU. Each digest is one text (run id, app, outcome, reviewed, commit, what was measured, up to six numbers, summary) plus up to three images, round-robin over runs, preferring recorded `screenshots`, after/end/gameplay frames, then a before/after pair, and skipping near-empty (blank) PNGs. At most one digest per 10 minutes; up to eight runs are described and the rest are listed by id. Every run id is recorded once in the state file (`sent`, `skipped` with a reason, `invalid`, or `uncertain`); none is sent twice.

**Opting out:** a run with `"private": true`, `"sensitive": true`, `"notify": false` or `"telegram": {"notify": false}` (or `outcome: "running"`) is recorded as skipped and never sent. Images must be regular files inside the run folder.

Manual: `--once` runs one pass, `--runs ID,ID` sends a digest of named runs now (ignores the gap and `since`), and `--dry-run` prints the planned messages without sending. `scratch/telegram/evidence-notify-health.json` shows the last pass, pending count and last error; an `uncertain` run needs a look at Telegram and its receipt, not a resend.

Laptop agents and the Boat write evidence into their own checkouts, so one notifier runs on each side with the same bot and owner chat (identity checked with `getMe`/`getChat`, never printed). Each runs from `scratch/svc/tg-evidence/ops/`, the two files `telegram-evidence-notify.js` and `telegram-media.js` exported from `origin/main` with `git show`, and points `--root` at the live checkout, so neither checkout's HEAD or index changes:

- **Boat:** tmux session `wine-tg-evidence` running `node scratch/svc/tg-evidence/ops/telegram-evidence-notify.js --root ~/wine-assembly --label Boat` in a restart loop, logging to `scratch/telegram/evidence-notify.log`. Stop with `tmux kill-session -t wine-tg-evidence`. It does not poll `getUpdates`, so it never competes with the bot service.
- **Laptop:** tmux session `wine-tg-evidence` running the same script with `--label laptop` in the same restart loop and log. Stop with `tmux kill-session -t wine-tg-evidence`. It survives the agent session but not a reboot or logout; restart it with the same command. A launchd agent was tried and is not used: a background `node` reading a checkout under `~/Documents` waits on macOS privacy (TCC) consent and never starts.

Start (from the checkout root; `LABEL` is `Boat` or `laptop`):

```sh
tmux new-session -d -s wine-tg-evidence "while true; do node scratch/svc/tg-evidence/ops/telegram-evidence-notify.js --root $PWD --label LABEL >> scratch/telegram/evidence-notify.log 2>&1; sleep 60; done"
```

To update either, fetch, re-export both files with `git show origin/main:ops/NAME`, and restart it. The notifier lock (`scratch/telegram/evidence-notify.lock`) keeps one per checkout.
