# LF2 stock Stage Mode attempt: disk-floor stop (2026-12-24)

No Stage progress was earned. The single authorized browser scope stopped
during boot when its independent guard measured **5,988,474,880 B free** on
`/home`, below the fixed 6,000,000,000 B floor, at
`2026-12-24T00:34:29.880Z`. Its first termination signals followed at
00:34:29.882. No second scope, resource retry, endpoint reuse or manual disk
recovery occurred.

Evidence: `scratch/runs/P1-lf2-stage-onward-20261224/`.
[Recovery and limits](../perf/recipes/little_fighter_2/stage-onward-20261224/README.md).
Ordinary guest input and read-only observations here test Windows 98 emulator
compatibility. No real-user capture, guest patch or altered game data was used.

## Admission and source

Preparation began with fresh ROOT dispatch worker 1087356/start 189785947,
launcher 1087342/start 189785939. No emulator/browser/game began while Claw
worker 1080193 or launcher 1080179 remained. After both exited, the first
guardian self-test correctly refused its stale Claw row. ROOT removed that
retired row; the subsequent exact LF2-row self-test passed. Neither guardian
code nor rows were changed by this worker. Preparation/native admission
finished within the 30-minute bound.

Actual ROOT guardian 983123/start 189241893 and ROOT TTY 5753 were verified;
its expiry was 01:52:59.821Z, over 2,700 seconds away. The sole model and all
four physical leases were checked, acquired and explicitly forwarded. Native
admission at 00:34:10.275Z measured disk **6,279,704,576 B** and available RAM
**4,211,699,712 B**. Floors remained exactly 6 GB/2.5 GB, without an added
resource reserve. The one scope had a 2,400-second run/20-second cleanup bound,
disk-backed short TMP, 256 MiB allocated-output cap and 3,584 MiB summed-RSS cap.

Published `833bed831d4225951163d222fb7f483ced1521e9` matched origin/main at
authentication and runtime admission. All 188 recorded compiler reads/176
distinct inputs and 165 facts inputs matched current published source.
Canonical module `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`
(2,950,067 bytes) was authenticated by reference to the retained Diablo compile;
the dirty physical build and all 16 foreign modified files were excluded.
Their complete binary diff and file hashes remained unchanged afterward.

All 517 stock payload files, metadata and three shared payloads were checked,
including original inode/link identities. EXE SHA-256 remained
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`;
`data/data.txt` remained 3,445 bytes with SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
No media was copied or modified. Node was 24.18.1 with NODE_OPTIONS unset.

## Actual runtime boundary

Actual TTY 78047 joined exit 1. Outer supervision ran 00:34:07.626–00:34:30.017;
native owner 1099233 ran 00:34:10.507–00:34:29.988, exit 1, leaked false.
Its independent 50 ms guard caught the disk floor; the native 250 ms sampler
recorded a minimum 6,016,684,032 B without its own trigger, and the local guard
recorded minimum 6,008,643,584 B/3,952,857,088 B RAM with trigger null.
These sampling differences do not negate the independent stop.

Only `boot` was submitted. There were **zero successful completed exchanges**,
one failed controller reply (`UNKNOWN CDP error; no replay`), zero guest
movement/attack inputs and zero screenshots. Seven retained passive samples
are boot-only, with no observed guest presentations and null audio. Browser
logs report Worker instantiation shortly before the stop; the mounted-before-
first-slice and actual compilation receipts were never reached. Therefore
neither LF2's first slice nor an actual canonical guest compile is proved by
this scope. Prepared source/module equivalence is not runtime acceptance.

The two declared advancing-combat windows (35 s and 30 s, each minimum 25 s)
never began. No enemy/health/objective consequence, wave transition, scene
density, owning-endpoint contribution, CPU profile, sound or Save was earned.
The supplied stock readme documents no Save command; no invented command was
sent. Prior VS matches were not repeated or substituted. Their conditional
match-clock marker does not establish Stage simulation steps, and no Stage
clock interpretation or simulation-FPS claim is made here.

No ordinary guest Quit, ExitProcess 0, unforced retirement or client finish
was proved. Queue completion remains UNKNOWN after parent cancellation;
its `control-quit` label is not success. No manual controller Quit or invented
finish ACK was sent. Chrome joined SIGTERM, both streams EOF, normal false.

## Closure and validation

The worker checked all **82 recorded PIDs absent**, **four groups empty**, all
four leases free, owned TMP paths/handles absent, automatic workspace cleanup,
receiver disposed/fsynced, actual native/outer/client/Chrome/watcher joins,
and BOTH controller EOF/whole-gzip decode/finish/fsync receipts. This passes
physical closure only. ROOT guardian remained live and untouched.

Offline syntax/freeze and source-equivalent observer/profiler control checks
passed. Post-run audit verified 390 served responses/two bundles, all stock
media/module identities, the failed request/reply, seven boot samples and the
unchanged 16-file foreign diff. There was no emulator-source change or new
physical FULL build. No perf capture, full200 replay, A/B, bench box, deployment
or unrelated work occurred. Box ID/state/expiry/stop receipt are all null.

The exact blocker is disk capacity during boot. Stage progress, busy speed,
universal simulation semantics, audio/input/Quit/finish acceptance and the
perf-suite entry remain open. This consumed scope stays permanently closed.
