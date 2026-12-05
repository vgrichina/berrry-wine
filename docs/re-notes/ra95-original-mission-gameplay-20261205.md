# Original RA95 mission attempt: missing runtime helper

Run `scratch/runs/ra95-original-mission-gameplay-20261205T180205/` reached a
concrete startup blocker: the original 246-source closure lacks
`test/cli-wave-callback-owner.js`, imported by the original runner at line
3082 after its module read. The sole original runner attempt exited 1 before
restore or a ping ACK. No current mission capture, mission action or visible
consequence exists. Guest instruction execution is unproven. This is Windows
98 WebAssembly emulator compatibility engineering; ordinary input would serve
only the emulated game. No guest behavior or fingerprint was replaced.

Published `38e73d091` qualifies module-read fencing only. Its original
`scratch/runs/ra95-original-startup-20261205T1600/recipe.json` remains byte
identical, SHA-256 `0625953ea6d4f9155db937b04d27063c30ab72f4490d614a75c86eafa775190b`.
The new run retains its 246 source records, 15 helpers, authenticated 27-member
pngjs package, Node v24.18.1 executable and all 32 input pins. All source bytes
were independently recovered and input hashes rechecked after closure/build.
Original thread-manager load-time uncertainty remains unknown.

The intended checkpoint is original S30789 at
`scratch/runs/ra95-progress-20261205T0515/mission.wasnap`, SHA-256
`e74471693aa9a4e1b9bca345237984e34efbe5ecf3d078a64405e1575a046fab`.
Offline verified META retains 19 parts, main/cooperative instances and exact
execution fingerprint `--app=red_alert_95_demo --batch-size=100000
--clock=batch --tick-ms-per-batch=33`. Base module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
snapshot twin is `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
Both and original media/settings remain in place. Offline META inspection is
not restore qualification. The first offline inspection used Node 20 without
zstd support and failed; the same read-only verification passed with the
original pinned Node 24. No game retry occurred.

The new maintained entry supports a parent-owned child stdin pipe, restores
the current native disk floor of 1,560,000,000 bytes and serves prepared source
bytes to source-file reads. Before any original allocation, a separate harmless
parent/controller nonce handshake passed with close and both EOFs; the actual
controller repeated it before launch. The real-child focused test also proves
the child pipe returns the exact nonce and callback failure cleans up. No
`/proc/fd` writes or outer `/dev/null` command delivery was used.

One fresh native original runner child ran at
18:05:13.737–18:05:14.063 UTC with a 590-second runtime deadline and 8-second
cleanup allowance. RA95 is fixed 512 MiB, without bigMemory, so production
admission held one weighted global slot (1). Its recorded minimum free space
was 6,031,593,472 bytes; no disk refusal occurred. Native exit 1, both output
EOFs, independent ESRCH and `/proc` absence were recorded. The parent/controller
also closed. The original transfer was removed. No closed endpoint was
contacted, and no second game attempt was made.

`recipe.json` and `runtime.json` record the exact failed original context.
`supplemental-recipe.json` preserves those original source/input records and
adds a 4462-byte helper candidate from the original Git revision
`d342f6b1583f104bf229c2bfdb3f1be9832ff357`, SHA-256
`ee1a07cb813ba85205f5093f2c496ed86b1ab2218f0ca463fbef9a1a2def31fe`.
`isolated-original-import.cjs` authenticates and imports that original helper
in a finite native child without guest allocation or global slots; it exits
0 with close, both EOFs and PID absence. The historical runtime did not pin
this helper's bytes, so their historical identity remains UNKNOWN. This prepares
a same-Git candidate for the demonstrated omission; the 247-source runner remains
untested and may have further dependencies. Never treat the isolated import
as game boot or gameplay qualification.

The 53 focused checks passed on Node 20 and the original Node 24; the locked
full build passed. Evidence contains exact Git/diffs, source and input hashes,
native receipt and closure checks, with no source-tree/media copies, new
snapshots, WARP exports, boxes or CPU claims. Box ID/state/expiry/stop receipt
are null. All historical UNKNOWN, qualified and OPEN evidence and all
automatic-review-rejected scopes remain untouched. Prior1648 remains a closed
pre-guest refusal under retired storage policy, not a game failure.

Perf-suite `T-797f7d86-2926-4c12-9343-2d1e89762b43` links through
`scratch/perf-suite/red_alert_95_demo/original-mission-gameplay-20261205T180205.json`
and the original
`mission-progress-20261204/red_alert_95_demo/recipe.json`. Original fields
and **EXCLUDED_INCOMPLETE** WARP status are retained. The new status is
**STARTUP_BLOCKED_MISSING_ORIGINAL_IMPORT**, restore/gameplay unqualified,
CPU null. Existing historical progress is not downgraded or used as fresh
visible evidence. Publication, ownership release and resource closure precede
`result.json`, written last.
