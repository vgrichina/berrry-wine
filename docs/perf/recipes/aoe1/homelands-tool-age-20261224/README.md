# AoE I Homelands Tool Age: stopped startup recipe

Report: [dated note](../../../../re-notes/aoe1-homelands-tool-age-20261224.md).
Evidence directory: `scratch/runs/P3-aoe1-homelands-tool-age-20261224/`.
This is provenance and failure recovery, not an accepted performance recipe
or authorization to rerun the closed attempt.

The original command was:

```sh
env -u NODE_OPTIONS /home/user/.nvm/versions/node/v24.18.1/bin/node \
  scratch/runs/P3-aoe1-homelands-tool-age-20261224/launch.cjs
```

Actual tool TTY 35315 joined 1 after the disk guards stopped startup.
`launch-intent.json` records the one ordinary `?app=aoe1&candidates&perf`
navigation. `commands.jsonl` retains the sole failed boot command. No gesture,
successful boot, Save Game, snapshot or finish command exists.

Read `compiler-equivalence.json`, `source-config.json`, `checkout-before.json`
and `foreign-before.binary.patch` for exact current published Git and excluded
foreign WIP. Runtime source is recovered from commit
`d06950504ed2f5049906a5240ad26c9cc04cdfa9`, without applying that foreign patch.
`source-audit.jsonl` retains actual scoped source reads; the pinned HTTP
inventory and `http.jsonl` retain served files and the canonical module hash.
There is no source-tree archive.

Canonical module reference:
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Its donor source audit, compiler census, WAT facts and successful compile
receipt are named in `prepare.cjs`. All 188 actual compiler reads and 165
facts inputs were compared with current published main. If that artifact is
unavailable, recover from its recorded published Git/compiler recipe; never
substitute the physical dirty module or claim its execution from an HTTP row.

`media.json` gives the original installer and all 129 registered media paths,
sizes and SHA-256 values. `prepare.cjs` compared each file against the original
installer's pipe-extracted bytes. Keep media in place. Missing originals need
owner local-library sync; this task authorizes no substitute downloads.

Callers are retained in the evidence directory and
`owned-caller-new-files.patch`; `callers-frozen.json` records their actual
prelaunch pins and syntax checks. Post-run verification scripts were added
after closure and do not alter the frozen runtime. No changed maintained code
or new full-build result is claimed.

For read-only failure inspection, use `browser-error.json`,
`independent-watch-terminal.json`, `outer-native-joined.json`,
`native-result.json`, `queue/report.json`, `closed-scope.json` and
`validation.json`. Whole gzip decode, pipe EOF, gzip finish/fsync, actual joins,
PID/group absence, TMP deletion and all five free leases were checked by the
same author. Failed/unfinished queue IDs remain unfinished; never send to or
resume this queue. `result.json` is written last after publication and final
watcher closure. All box fields are null; no performance measurement exists.
