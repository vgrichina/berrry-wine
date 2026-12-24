# Dungeon Keeper: current browser launch stopped at the disk floor

Run: `scratch/runs/P3-dungeon-keeper-menu-to-mission-20261224/`.
Recipe: [menu to mission](../perf/recipes/dungeon_keeper_demo/menu-to-mission-20261224/README.md).

The one fresh browser launch stopped during Boot, before guest startup was
confirmed. At **2026-12-24T03:34:58.245Z**, the maintained browser Lifecycle
reported `disk-floor:5996986368` at `after:CDP:Runtime.evaluate`: free space was
**5,996,986,368 bytes**, below the required **6,000,000,000 bytes**. The first
failed command and caller stack remain in `browser-error.json`; `lifecycle.jsonl`
retains the completed read followed by cancellation. No retry occurred.

There was one registered direct-app launch intent and zero guest gestures.
The local server served the browser manifest and eligible module, but no
KEEPER95 payload response was recorded. The last passive observation at
03:34:57.943Z had no guest process, main Worker, thread manager, renderer
manager or audio context. Guest startup after that observation is unknown;
the `boot` command never completed. No screenshot was taken. New Game,
Eversmile, digging, room placement, creature control, audio, normal guest Quit,
unforced guest retirement and host finish are unverified. This establishes
a resource blocker, not a game, semaphore, callback or input defect.

## Current inputs

ROOT's fresh dispatch registered worker1307886/start190916846 and
launcher1307876/start190916840, with deadline04:47:09.427Z and current guardian
1287371/start190810267 expiring06:14:23.591Z. Higher-priority rows were checked
by ROOT. The launch preflight rechecked the live identities, sole model,
guardian self-test/allowance, watchdog and exact disk/RAM floors. All three
emulator leases and the heavy-runtime lease were held. The native admission
sample was6,066,249,728 bytes free and3,931,881,472 bytes available RAM.

All166 installed original files total19,754,866 bytes. Each installed size and
CRC32 matches the central-directory metadata of the original `KDDATA.EXE`,
whose documented SHA-256 matches. All four documented payload SHA-256 anchors
match, including KEEPER95, Miles, first map and SOUND.DAT. The165-companion
manifest has the exact sizes and guest paths; all166 current SHA-256 hashes
are retained. Postflight rechecked the originals, manifest and installer.
This was read-only catalog inspection, with no extraction, media copy,
download, installation or substitution. These observations serve Windows98
emulator compatibility, never real-user input capture.

The runtime Git base was `c380e6b70a9b8049d0c814ded5a8ffe50540555f`.
Canonical module SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`
was reused by reference from the retained Diablo build. Its188 actual compiler
reads (176 distinct paths),165 WAT facts, compiler Node binary and successful
compiler receipt match published main. The Node version was24.18.1 with
NODE_OPTIONS unset. The pinned Git reader served published runtime inputs;
foreign held14/LF2/Warcraft GL work and the dirty physical module were excluded.
All17 foreign tracked hashes and their exact binary diff remained unchanged.
No emulator repair, code change, new test or new full build was justified.
Eleven prepared caller syntax checks passed before launch.

## Terminal scope and cleanup

The outer disk guard independently sampled5,996,707,840 bytes at
03:34:58.256Z and terminated its owned scope. The independent watcher sampled
5,996,699,648 bytes at03:34:58.265Z. Both recorded outgoing SIGTERMs; the
SA_SIGINFO receiver retained actual sender PIDs1311547 (outer supervisor) and
1311565 (watcher). This is separate from the historical unknown-signal scopes,
which were never contacted. RAM remained above2.5GB; this was a disk stop.

Actual tool94220 joined exit1. The outer supervisor ended SIGTERM with
`leaked=false`; the inner native supervisor recorded controller exit1 and no
leak. The controller's child close, both pipe EOFs, gzip finish and fsync are
retained in `queue/report.json`. Both whole gzip streams decode through EOF.
Chrome actually joined SIGTERM with both EOFs; its close was not normal.
The client and independent watcher also have actual joins. Inherited outer
TTY EOF and inherited client pipe EOF remain unknown/null; process absence
does not substitute for them.

Forty-two recorded native PIDs were absent, both supervised groups were empty,
and all five build/heavy/emulator leases were free. The local server closed.
The original owner's workspace cleanup receipt is missing: outer SIGTERM
interrupted that cleanup after native/client joins. The same worker then
verified the saved task-owned TMP device/inode/UID, all recorded PID absence
and empty downloads before removing only `/tmp/wine-browser-Z6GQ6S`.
`task-workspace-cleanup.json` records its actual removal. This is terminal
task cleanup, with no admission retry or manual capacity recovery.

Evidence, caller patches, publication and final closure are retained under the
run; `result.json` is written last after fsync. The board follower is joined
before final sealing. No workers, boxes, recording, capture bundle, snapshot,
benchmark, final CPU number, source-tree archive or deployment was created.
Box ID, state, expiry and stop receipt are all null. The ROOT guardian was
left untouched.
