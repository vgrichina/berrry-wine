# UT348: synchronous live command entries

Evidence: `scratch/runs/20261202-ut348-synchronous-command-observation/`.
One fresh original ready-screen route captures **`Fire` followed by
`Button bFire | Fire`, first with action DWORD 1, then with DWORD 2**.
All four entries belong to **main**, the instance omitted by the predecessor's
sampling. This establishes live command text at ExecInputCommands and the
nested alias text; it does not establish Fire script execution, a changed
bFire property, readiness, a started match, or weapon firing.

Guest input and read-only original inspection serve Windows 98 emulator
compatibility, never real-user capture. Read with
[accepted input](ut348-ready-input-20261202.md),
[static boundary](ut348-fire-command-static-20261202.md), and
[prior incomplete handoff](ut348-live-command-handoff-20261202.md).

## Copied entries and visible consequence

`copied-entries.json` is the maintained `[eip-entry]` exit summary, copied
synchronously during each instance's `log_eip` callback rather than sampled
after a batch. All four records have ECX `1e310000`, EIP `10d99a40`,
NUL-terminated UTF-16, and null text/action read errors. The action is the
full DWORD at ECX+`ea8`, not a byte or boolean.

| Order | Instance | ESP | UTF-16 pointer | Command | Units | Action DWORD |
|---|---|---|---|---|---:|---|
| 1 | main | `179ff798` | `104ff14a` | `Fire` | 4 | `00000001` |
| 2 | main | `179ff1cc` | `1d522c38` | `Button bFire \| Fire` | 19 | `00000001` |
| 3 | main | `179ff758` | `104ff14a` | `Fire` | 4 | `00000002` |
| 4 | main | `179ff2e4` | `1d522c38` | `Button bFire \| Fire` | 19 | `00000002` |

The process-wide four-record cap suppresses **26 later in-window callbacks**.
Their strings, instances and action values are UNKNOWN; in particular this
scope does not characterize the release command/action. Records retain callback
order, but no individual batch stamp. No further route or observer rearm was
attempted to obtain different entries. Missing cooperative records cannot
establish zero cooperative execution.

`ready.png` was personally inspected at frozen batch 671: textured Morpheus,
Tournament DeathMatch / 30 frags wins the match / Press Fire to start.
Exactly one ordinary renderer down at (320,240), processed at 671, is balanced
by up at 681. The host consumes the 0x201/0x202 tuples; ten control requests
receive ten successful replies. `final.png`, personally inspected at 695,
shows the same ready prompt and camera, with a different animated sign.
The match transition and downstream script/player effect remain UNKNOWN.
Return 1 after the original void dispatch proves none of those effects.

## Identity, bounds and closure

All **600 installed original files** match retained original sizes and SHA-256
before and after. No media/configuration edit or download occurred. The runner
owner's explicit release precedes the cohort. One ordinary full
`tools/build.sh` passes under `/tmp/wine-build.lock`, held through native/CLI
closure and postflight. Strict maintained provenance passes all 152 inputs
before and after; the inventoried sources have zero drift. Retained artifacts:

- Module: 2,624,624 bytes, SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Facts: 3,497,900 bytes, SHA-256 `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`.

The exact callable range uses maintained module/original-VA syntax:
`--trace-eip-range=engine+0x10383a40-engine+0x10383a40`,
`--trace-eip-detail --trace-eip-entry --trace-eip-entry-action=0xea8`,
`--trace-eip-from=671 --trace-from=671 --trace-to=694`.
Fresh loader resolution reports preferred Engine base `10300000`, loaded
`10d16000`, delta `00a16000`; body RVA `83a40` resolves to `10d99a40`.
The first 32 loaded code bytes match the installed original after
PE HIGHLOW relocation. No historical runtime address, module or snapshot is
used for execution or probe selection.

`launch.json` and `commands.ndjson` preserve exact commands: registered
`ut348_demo`, `DM-MorpheusDEMO -window`, cooperative 100000-block batches,
20 ms guest ticks, seed 42, registered OpenGL. One weighted emulator slot;
720-batch/180-second CLI caps, finite 45-second command/review bounds,
175-second controller guard, native termination/cleanup bounded by 210 seconds.
Eight focused observer test groups and the task-local evidence checks pass.
The build emits its existing wall-budget warning; no performance claim follows.
The global evidence checker reports unrelated existing records; this run's
containment/completeness is checked separately.

Explicit quit is acknowledged, stdin ends, actual CLI exit and close are 0,
and both pipes reach EOF. Controller/slot/native/locked launcher exit 0;
noLeaks, all owned runtime/watcher PIDs absent, watcher joined, owned locks
released. Evidence is below 60 MB; native sampled free disk exceeds 8.3 GB.
Only this note and ignored run files are authored. No shared source/test/TODOS
edit, alternate input/focus/binding experiment, guest write/forced call,
console/cheat, rejected-action retry, browser, replay/WARP/snapshot, benchmark,
worker or public promotion occurred. Box ID/state/expiry/create/delete/stop
receipt are all null. Own-note publication is retained; result.json is written
last, ownership is released, and this single task stops.
