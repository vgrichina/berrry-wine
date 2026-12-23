# Spelunky Classic published startup, 2026-12-23

**Incomplete.** The caller now uses published startup APIs, and a material
short-workspace correction started Chrome and compiled the authenticated
module. That fresh scope was subsequently cancelled before gameplay.
No healthy tutorial/first-cave HUD, movement/jump/whip, level interaction,
original mixed audio or normal guest Quit was established.
Evidence: `scratch/runs/P1-spelunky-published-startup-20261223/`.
Both spent scopes are permanently closed; neither endpoint is reusable.

## Published caller correction

Main was pulled first and was `6a460c22d6cbcb92689f3a43dd47fd83027cc235`.
The earlier December 22 Classic scope/caller was not used as a seed or endpoint.
Before any native/browser admission, the Git source reader rejected
`tools/browser-chrome-start.cjs` with `unpublished source refused`.
That helper was neither imported successfully nor adopted.

The fresh run-specific caller composes actual published exports:

- `browser-startup-lifecycle.cjs`: `Lifecycle`, `launchChrome`, `connect`,
  adopting the real Chrome child before endpoint readiness.
- `native-browser-endpoint.cjs`: `waitForBrowserEndpoint`, under the same
  finite startup deadline.
- `native-browser-close.cjs`: `closeBrowser`, plus the adopted child's wait.
- Maintained pinned-media, Git source-reader, bounded queue, native
  supervision and the published Cave receiver attachment; disk-backed
  disposable state uses published `browser-transients.cjs`.

`published-helper-closure.json` and each `caller-preflight.json` record Git
bytes, transitive local dependencies and actual selected function exports;
the fresh caller closure contains 20 paths. These checks go beyond syntax
or local existence. Source-reader and pinned-media focused tests passed
under the exact Node 24 executable. No foreign untracked helper, framework,
recorder or emulator change was introduced. Run-dependent callers remain
in ignored evidence; this publication changes Markdown only.

## Current inputs

The canonical module is referenced at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All 188 actual reads of its successful compiler process (176 distinct paths)
and all 165 WAT fact inputs match current published main. Its canonical
command, successful native compile receipt and Node identity are referenced
in `compiler-equivalence.json`; the shared dirty build was never used.
Node is 24.18.1, SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
There are 7,755 published source entries and 76 hashed original app
media/manifest inputs, reverified at admission without copying media or
source trees. The second scope's actual browser compilation matches the
canonical module hash. Chrome identifies itself as 151.0.7922.108,
JavaScript engine 15.1.206.16.

The 14 held proposals were never edited. An offline check caught that the
initial `held-fourteen.json` hashes describe the source reader's published
view rather than actual WIP. `held-fourteen-actual.json` corrects that label
and verifies preservation using the **byte-identical actual Git binary diff**
before and after, SHA-256
`cbcf426a953e4e6104509f6bdf6cdffda5e1dd4e2f5ba8a5c30055cf4d265596`.
It also records actual worktree hashes outside the source-reader process.

## First scope: socket path failure

Admission at 00:21:16.879 UTC held the heavy lock and all three emulator
locks, with 6,581,714,944 free disk bytes and 4,214,743,040 bytes available RAM.
The current fleet and watchdog were checked. Bounds were 1,800 seconds plus
40 seconds cleanup, and a 1,900-second outer timeout with 45-second kill grace.
The live floor stayed exactly 6,000,000,000 bytes at 250 ms, with a
268,435,456-byte output allowance. Disk minimum was 6,574,084,096 bytes;
no disk or resource trigger occurred.

Chrome PID 3612520 terminated with SIGABRT. Retained stderr says
`FATAL:chrome/browser/process_singleton_posix.cc:313] Socket path too long`.
The task-root TMPDIR made its SingletonSocket path 145 UTF-8 bytes, exceeding
the local `sockaddr_un.sun_path[108]` capacity. No endpoint or guest started.
The first scope's native/client tools both joined with status 1; Chrome's
actual wait and both EOFs, and controller EOF/gzip/fsync are retained.
The owned workspace was removed, 15 known identities were absent and four
locks free. Receiver audit was READY/disposed/fsynced with zero incoming
records. The first release at 00:22:37 was later superseded by ROOT.

## Authorized material workspace correction

ROOT explicitly authorized one additional fresh scope at 00:23:56.971 UTC,
with sequencing clarification at 00:24:24. Cave confirmed it had not admitted.
The entire first scope/caller/receipt set was frozen by hash and preserved.
No old endpoint or profile was reused. The new namespace is `normal2/`.

Published `transients.create({directory: ...})` received a fresh private
0700 base `/tmp/sp23-jogycE`. Actual stat/statfs prove it is on the same
disk-backed device/filesystem as `/home` (dev 64769, type 61267). The maximum
encoded socket path is 85 bytes, within the 107-byte pathname limit.
The caller rechecks the generated path and workspace identity. It uses the
published ordinary `?app=spelunky_classic&candidates&perf` direct-app route,
without debug mode, settings changes or fallback launch intents.

Second admission at 00:26:29.645 UTC had 6,316,826,624 free bytes,
4,005,617,664 bytes available RAM, and all four actual locks. The same
1,800-second run, 15-second startup and exact 6 GB/250 ms floor applied.
Chrome started, the canonical module compiled, and named screenshots show
the original loading artwork followed by teal background. Filename labels
`02-title` and `03-startup-options` do **not** establish title/options menus;
no gameplay HUD or Quit menu was visible. An Enter key was sent during
startup. AudioContext was running and advanced from 6.211 to 6.502 seconds
in one bracket, but its voice list was empty: this is not original mixed-audio
proof. Completed GM-step counts remained zero; no cadence is reported.

The pinned HTTP handler served 170 responses over 125 distinct paths.
Its denial log also includes `build-info.js`, `src/api_table.json`, shared
DLL/TLB lookups and `olepro32.dll` locations. These are retained honestly;
76 app-manifest pins do not prove complete browser-request coverage.
The trace does not establish that those denials caused a game failure.
Future caller preparation must review which published source/shared-media
paths the maintained browser actually requires, without worktree fallback.

Moving the workspace outside the evidence directory exposed an output-guard
omission: the inherited `size(d)` monitor measured evidence only. ROOT noted
it at 00:27:00, after admission. The native 6 GB guard covered the same
filesystem throughout; its minimum was 6,136,360,960 bytes with no trigger.
The original resource guard had no trigger (max evidence output 2,945,024
bytes, max descendant RSS 2,633,043,968 bytes). Later observations placed
workspace allocation around 4.2–4.5 MB, but the earlier combined peak is
unmeasured. A supplemental guard was prepared; it refused because the
receiver was already absent and **never became active**. The initial board
claim that it was active was corrected immediately. A future admission
must count evidence and its verified external workspace under the same
268,435,456-byte cap from the beginning, without double-counting.

## Actual cancellation and final closure

At 00:28:07.643 UTC, Linux SA_SIGINFO observed SIGTERM from PID 3619060,
UID 1000, the receiver's outer timeout parent, to native receiver 3619062.
The upstream reason is **unknown**. Neither disk nor RSS/output guard
triggered. `outer-wrapper-attribution.json` retains the exact own-tool launch
command: `timeout --signal=TERM --kill-after=45s 1900s`, followed by the four
`flock -F` wrappers and exact Node/preload/native-owner paths. Tool session
73151's terminal receipt reports 105.423 seconds, so it does not demonstrate
expiration of the declared 1,900-second bound. Historical parent `/proc` argv
and its upstream signal initiator were not captured; no elapsed-time guess
is promoted to a cause. No diagnostic relaunch was made.
Native supervision forwarded TERM, escalated to KILL and joined
at 00:28:12.748 with signal SIGKILL, exit null, no leaked descendants.
The controller reports parent cancellation; both streams reached actual
EOF, gzip finish and fsync. The native tool joined 137 and client tool 1.
No later guest/endpoint command was admitted. This was not normal guest Quit.

`normal2/closed-scope.json` verifies all 32 known identities absent. The
owned short workspace and private base were removed only after native and
controller joins and an identity check; downloads/crashes were empty.
Chrome's separate ownChild terminal receipt is unavailable because its
controller was killed; native absence and controller streams do not invent
that ACK. Receiver audit is READY, disposed and fsynced with one observed
incoming signal. All four locks were free. All frozen first-scope bytes and
actual held14 diff remained unchanged. Final positive runtime release to
ROOT/current fresh Cave was posted at **00:30:06 UTC**. No runtime remains
owned, and no further scope or retry is authorized here.

## Remaining ordinary and laptop work

A healthy tutorial/first-cave HUD/screenshot baseline, movement, Z jump,
X whip, concrete level interaction, progressing original mixed audio, and
observed Escape menu/confirmation/normal Quit still need a new original run.
The v1.1 README documents arrows, Z, X, Up+X chest/crate, Down+X pickup and
Escape Pause/Menu (Quit Game). Host Stop or browser cleanup is not guest Quit.
Guest input/read-only inspection serves Windows 98 emulator compatibility,
never real-user capture. Normal Workers, renderer, game settings, audio and
clock were retained; no HD 5 ms timing was used.

The unsupported browser snapshot path remains a checkpoint/perf gap, not an
ordinary-play admission prerequisite. Laptop owns GPU-bound speed work;
30 completed GM steps/s is full speed, and presents or recording FPS cannot
replace that denominator. Preparation-only rows remain unaccepted. A perf
entry still needs full200, active100, full512includingzeros, all actual
state/crossings/input, actual restoring-process preSTEP plus independent END,
both exact native engines and maintained projection. CPU7992, software COPY
and failed recording attempts stay closed. No benchmark box was created:
box ID, state, expiry and stop receipt are all null. No deployment occurred.
