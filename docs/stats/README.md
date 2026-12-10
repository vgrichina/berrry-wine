# Agent usage statistics

`tools/agent-usage-stats.js` produced these files on 2026-11-04 and refreshed
them incrementally on 2026-11-18 (below). The session logs they summarise were
deleted afterwards to free disk.

- `agent-usage-daily.json` (Git-tracked aggregate) — one row per UTC day from 2026-03-26: commits on
  `origin/main` by author class (`codex`, `claude`, `ops` = the "Wine Ops"
  identity on the ops box, `human` = everything else), Codex and Claude tokens
  (input, cached, output, reasoning; Codex split by role), tokens per commit,
  and peak concurrent sessions. `coverage` and `sources` say what was scanned.
- `agent-sessions.json` (Git-ignored local index since 2026-12-10) — one row per
  agent thread: vendor, id, host, role, main model, start / first and last token
  use, total and output tokens, and the log file names it came from. No
  transcript text. Keep a private copy and restore it to this path before an
  incremental refresh on another machine; the last tracked copy is
  `git show 714c8b50f:docs/stats/agent-sessions.json`.

## How it was produced

```sh
# on the ops box (Codex coordinator + workers), from a copy of the tool
node agent-usage-stats.js codex --root=$HOME/.codex/sessions --root=$HOME/.codex/transcript-archives --host=boat --out=codex-boat.json
# on the laptop
node tools/agent-usage-stats.js codex  --root=$HOME/.codex/sessions  --host=laptop --out=codex-laptop.json
node tools/agent-usage-stats.js claude --root=$HOME/.claude/projects --host=laptop --out=claude-laptop.json
# merge with git and write these files
node tools/agent-usage-stats.js merge --in=codex-boat.json --in=codex-laptop.json --in=claude-laptop.json \
  --out=docs/stats/agent-usage-daily.json --sessions-out=docs/stats/agent-sessions.json
node tools/agent-usage-stats.js report --in=docs/stats/agent-usage-daily.json --weekly
```

### Refresh of 2026-11-18 (Nov 5 – Nov 18)

The Nov 4 logs were gone by then, so the refresh is incremental: days before
`--since` keep their token fields from the previous summary, commits are
recounted from git for every day, and the session index is the union of the
old and new ones.

```sh
# ops box: live rollouts (the tool is piped in over ssh, nothing is written on the box)
node - codex --root=$HOME/.codex/sessions/2026/11 --host=boat --out=/dev/stdout < tools/agent-usage-stats.js > codex-boat-live.json
# laptop: the Nov 8 archive of the box's Nov 3-6 rollouts and the retired coordinator 01a19022
node tools/agent-usage-stats.js codex --root=arch/sessions --root=arch/archived_sessions --host=boat --out=codex-boat-arch.json
# box: Codex's own per-thread totals, for rollouts that were moved off the box
sqlite3 -json ~/.codex/state_5.sqlite "select id, created_at, updated_at, tokens_used, source, cwd, model from threads where created_at >= strftime('%s','2026-10-30')" > state5-threads.json
node tools/agent-usage-stats.js codex-state --state=state5-threads.json --known=codex-boat-arch.json --known=codex-boat-live.json --host=boat --out=codex-boat-state.json
# laptop logs as before, then
node tools/agent-usage-stats.js merge --in=codex-boat-arch.json --in=codex-boat-live.json --in=codex-boat-state.json \
  --in=codex-laptop.json --in=claude-laptop.json --base=docs/stats/agent-usage-daily.json \
  --base-sessions=docs/stats/agent-sessions.json --since=2026-11-05 \
  --out=docs/stats/agent-usage-daily.json --sessions-out=docs/stats/agent-sessions.json
```

Two things are new in this refresh:

- **Rollouts compressed with xz.** The box now archives rollouts as
  `.jsonl.xz`, which the scanner reads through `xz -dc`.
- **Offloaded transcripts.** Between Nov 11 and 13, closed worker transcripts
  from Nov 7–13 were moved to expiring snapshots of leased boxes (retained
  to Nov 25–27); only an `.offloaded.json` stub stays behind on the box
  (1,261 stubs, naming `snapshotId` and `remotePath`). On Nov 18 all 18
  snapshots were pulled with `boat snapshot pull ID --path DIR`, streamed to
  the laptop archive, and every rollout was reduced to its `session_meta`,
  `turn_context` and `token_count` lines (1,283 rollouts, 20 MB; the
  `exact23` bundle is one xz stream split by its `mapping.json` offsets).
  Those were scanned as `codex-boat-offload.json` and passed both to
  `codex-state --known=` and to `merge`.
- **Totals only.** 829 threads whose transcripts no longer exist anywhere
  still use `tokens_used` from `state_5.sqlite`, put on the thread's start
  day, with no input/output split, so output and cached-input figures for
  them are undercounts. Their totals are not.

For the rollouts that were still on disk, the scanned per-thread totals match
`state_5.sqlite`, except for four threads that were still running when the
two were read. Nov 18 is a partial day (to about 05:30 UTC).

Only sessions whose working directory (Codex) or project directory (Claude)
names `wine-assembly` are counted. The counting rules — cumulative Codex
counters taken once per thread, Claude messages deduplicated by id — are in the
tool's header. As a cross-check, the per-thread Codex totals for the ops box
match `tokens_used` in Codex's own `state_5.sqlite` exactly (for example the
first coordinator thread, 6,881,830,876 tokens).

## What it does not cover

- **No logs before 2026-04-27 (Codex) or 2026-08-14 (Claude).** The first 776
  April commits and all of March have no token data; Claude Code sessions
  before mid-August were not kept.
- **Claude sessions that ran elsewhere.** About 860 commits from Aug 27 to
  Sep 20 carry a `Claude-Session: https://claude.ai/code/...` trailer (cloud
  sessions), and the commits authored as `Claude <noreply@anthropic.com>` on
  Oct 6, 10 and 11 (about 700) came from sessions whose logs are on neither
  machine. The Claude orchestrator that ran on the ops box from Oct 23 left no
  transcripts (its project directory was empty). Those days therefore show a
  misleadingly low tokens-per-commit.
- **Tokens are not comparable one-to-one across vendors.** Codex input includes
  cached input; Claude's cache reads and writes are separate fields and are
  added into its total. Both totals are dominated (~97%) by cache reads of the
  growing context, so output tokens are the better measure of work produced.
- Commits are dated by author date in UTC, so a rebased or cherry-picked commit
  counts on the day it was written, not the day it landed.
