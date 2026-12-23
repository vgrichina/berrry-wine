# Spelunky Classic fresh supported session: disk guard stop

**Incomplete: a real resource blocker stopped the sole fresh scope before
gameplay.** At 01:02:29.243 UTC the caller's 250 ms `/home` monitor measured
5,993,783,296 free bytes, below the owner's 6,000,000,000-byte floor. Its
self-SIGTERM closed the supervised tree. No tutorial/first-cave HUD, movement,
Z jump, X whip, level interaction, original mixed audio or normal guest Quit
was established. No completed-game-step cadence is reported.

Evidence: `scratch/runs/P1-spelunky-supported-session-gameplay-20261223/`.
Only one original scope was launched. It is permanently closed; its queue,
client and browser endpoint must never be reused. No deployment occurred.

## Authorization and current published inputs

Main was pulled first, successfully. ROOT's fresh assignment and runtime
priority handoff at 00:55:18.828 followed the completed
[bounded P2 managed-session diagnosis](classic-cave-managed-session-20261223.md).
Its ordinary polling positive controls and supported cancellation/timeout
controls passed. The historical cancellation cause remains **UNKNOWN**;
this task neither repaired it nor bypassed cancellation or review.

The selected published source is
`57c8c87360bae5c12609b76e134591a60ea49fb8`; HEAD and origin/main matched at
admission, and all 7,756 runtime/compiler source OIDs and lengths were
reauthenticated there. Published `host.js`, `lib/browser-shell.js` and
`lib/apps.js` include the current `uopGate.strikeRegime: 64` app policy.
The attempted later policy getter was refused by the already closed queue;
no actual all-instance getter result is claimed.

The canonical module was used **by reference**, never through the shared
dirty build:

`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`

It is 2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All 188 actual reads by its successful compiler process (176 unique paths),
all 165 WAT fact inputs, and the complete relevant compiler source inventory
match current main. The retained successful native compile receipt and exact
Node 24.18.1 identity were checked. Browser compilation independently returned
the same module hash. No new compile, locked FULL or runtime-code change is
claimed. All 14 foreign held files and their actual Git binary diff remained
byte-identical through closeout.

## Material caller corrections completed before the original

The fresh caller uses published `Lifecycle`, `launchChrome`, `connect`,
`waitForBrowserEndpoint`, `closeBrowser`, pinned-reader/handler, Git source
view, bounded control queue and native supervision APIs. Actual exports and
the 17-file local helper closure were authenticated; no unpublished helper,
source-tree copy, media copy, worktree fallback or alternate launch tier was
used. Source-reader regression checks and all 15 pinned-media fixtures pass.

The host-only HTTP preflight exercised the **same maintained HTTP handler**
used by the original, checking status, length and SHA-256 for pinned source,
app media, available shared files and the referenced module: 1,598 responses.
`src/api_table.json` returned HTTP 200, `application/json`, 804,231 bytes,
SHA-256 `122d053313cf7f9364082862dd477a919ffadbf62253832469960d0466b444b8`,
and parsed as 5,094 entries. It also served correctly during the original.
`build-info.js` is deployment-only and absent in Git; its expected 404 was
retained, with no fabricated file or `WINE_BUILD` value.

The maintained DLL graph inspected the actual original EXE and supersound
imports. It found genuine supersound, shared `msvcrt.dll` and `oleaut32.dll`.
The app's 76 manifest/media pins plus six additional available shared files
make 82 media pins. The shared `stdole2.tlb` is available; `stdole32.tlb` and
`olepro32.dll` are absent on this box. The runtime treats missing shared
system data as optional and has builtin system-import behavior. Missing
app-local ole32/common-control/shell candidates are recorded in the graph;
they do not establish an emulator failure. No binary was substituted.

Host-only workspace preparation exercised maintained
`transients.create({directory: shortPrivateBase})`. The actual encoded socket
pathname was 85 bytes, within the 107-byte pathname limit. Private mode 0700,
owner, device and filesystem type matched `/home`; no `/dev/shm` was used.
A 16 KiB external write plus hardlink proved the combined allocation census
observes the external workspace and counts shared inodes once. That
preflight workspace and base were removed without starting children.

ROOT clarified at 00:56:26 that the old 256 MiB output allowance was a caller
choice. The actual route selected and enforced **64 MiB = 67,108,864 bytes**
over the complete evidence directory **and** identity-pinned short workspace
base, from before the first child through native join. The route has bounded
8 MiB controller logs, 4 MiB browser events, selected named screenshots, and
no video/profile/WARP outputs. Symlinks are counted without traversal and
inodes are deduplicated. Reservation and enforcement use the same cap.
`short-workspace-preflight.json` preserves the earlier host-only probe's
256 MiB metadata with `liveMonitorStarted:false`; the actual admission and
live guard receipts authoritatively record 64 MiB.

The native owner owns the maintained workspace object and watches its queue
child. After the whole supervised tree joins without leaks, maintained
workspace cleanup retains any unique downloads and removes disposable state.
This also covers cancellation of the browser controller. No manual recovery
or cleanup of foreign paths was used.

## Sole finite original and actual stop

Admission at 01:01:51.455 UTC held the heavy lock and all three emulator
locks. Free disk was 6,229,716,992 bytes against the exact floor plus actual
cap requirement of 6,067,108,864; available RAM was 3,666,755,584 bytes against
the 2,500 MiB gate. The watchdog was live. The actual fleet inventory also
recorded an independent laptop Diablo II process; it was neither contacted
nor changed. The new route and that existing original were within the
three-run fleet limit.

Bounds stayed 1,800 seconds, 15 seconds startup, 40 seconds native cleanup,
and 1,900 seconds outer timeout. The native process group, pdeathsig and
ordinary supported managed tool sessions retained normal cancellation.
No timing, renderer, audio, clock or game setting was changed. The normal
direct app URL launched once, with the original main Worker enabled and
serial threads disabled. Chrome was 151.0.7922.108 / V8 15.1.206.16.

The reviewed `01-startup.png` shows the **Starting Spelunky Classic** launcher
waiting for the program. It is not a title, tutorial or gameplay frame.
Its bracket has zero completed GM steps and no audio context. No guest key
was sent before closure. A later policy-read request was rejected at queue
admission, before any endpoint dispatch.

At the actual guard trigger, combined owned output was 7,905,280 bytes,
owned descendant RSS 2,454,761,472 bytes and available RAM 3,079,696,384.
The failure was specifically the free-disk measurement, not output or RAM.
Across all 151 samples, maximum combined allocation was 11,620,352 bytes and
maximum RSS 2,566,483,968. Both remained under their unchanged limits.
The independent native disk monitor's last sample was 6,001,086,464 bytes at
01:02:29.080; the caller's next sample crossed the same exact floor.

Linux SA_SIGINFO observed TERM at 01:02:29.244151947 from PID **3676591 to
itself**, UID 1000, receiver start token 181374946. This directly matches
the authored resource guard's self-signal. It does not explain the separate
historical Codex cancellations. Native supervision finished at
01:02:29.412, child exit 1, signal null, `leaked:false`. No deadline expired.

## Closure, failures and remaining work

Native tool 98497 and client tool 16311 both joined with status 1. Chrome's
actual ownChild wait reports code 0, signal null and both pipe EOFs. Its
close request is UNKNOWN because the failed scope refused stale endpoint
traffic; the native group was already terminating. The close helper's
`normal:true` describes its child terminal result, **not normal guest Quit**.
The controller reports cancellation, no quit ACK, actual child close and
both EOF/gzip-finish/fsync receipts.

All 23 known identities were absent, all four locks free, and the native-owned
workspace `/tmp/ss23-kiL1Z1/wine-browser-PzsESu` plus private base removed.
The signal audit was READY, disposed and fsynced with exactly one record.
Positive whole-scope runtime release to ROOT/current fresh Cave was posted
at **01:04:24 UTC**. Later offline work never contacts the stopped endpoints.

The original handler served 174 responses, including four WAB1 bundles;
every response hash was reconstructed and checked. Seven denials preserve
the deployment-only build-info miss, absent stdole32/part and olepro32 lookup
paths. These optional misses are not falsely named as the cause of the stop.
The one completed queue exchange is preserved with exact zero-based ID and
original request/response JSON bytes.

Two host-only mistakes remain visible: preparation attempt 1 incorrectly
looked up the C audit source in the JS-only input map; the corrected attempt
uses the authenticated helper closure. The initial offline closeout verifier
assumed one-based queue IDs; it failed after writing valid closure receipts.
The separate corrected offline verifier checks the published zero-based
schema and passes. Neither failure relaunched or contacted a guest scope.

Healthy original gameplay, input consequences, progressing mixed audio,
observed Escape menu/confirmation/normal Quit and completed-GM-step cadence
remain open. Full speed is 30 completed GM steps/s; page or present rates
are not substitutes. Unsupported browser snapshots remain a checkpoint/perf
gap, not an ordinary-play prerequisite. No perf recording was attempted.
All full200/active100/full512includingzero, actual instances/globals/hosts/
crossings/input, actual restoring-process preSTEP plus independent END,
both exact native engines and projection requirements remain unchanged.
Laptop GPU-bound work, CPU7992, CopyRecord fold, software COPY and all old
scopes stay closed. The rejected Cave temporary-file cleanup was untouched.

`result.json` is written last after notes publication and evidence validation.
Box ID, state, expiry and stop receipt are all null; no box was created.
