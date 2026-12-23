# Chapters I–II quest/combat task: media authentication blocker, 2026-12-23

This task stopped during LIGHT preparation, before a build, verifier or original
game launch. The documented Chapters source URL redirected to HTTP 404. The
archive item's current metadata contained no file matching either the Chapters
filename or its pinned SHA-1. The inspected retained references did not provide
a complete archive-authenticated support-file chain. Fresh quest/combat, audio
and normal Quit therefore remain untested; this is a source-provenance blocker,
not an emulator failure.

Evidence: `scratch/runs/P1-bg-chapters-quest-combat-20261223/`. Registration is
`baldurs_gate_chapters_1_2_demo`, candidate `baldurs-gate-chapters-1-2-demo`.
The separate BG1 interactive preview and BGII were not substituted. The initial
pull succeeded. Preparation examined published main
`df942b32fb0471deb6f0ef007c5e7d40cb8b8da6`; no module was compiled or loaded and
the dirty shared build was unused.

## Source evidence and its limits

The manifest pins the original package to SHA-1
`2e5256bc8c418aec51ea39ef1a5bf8640dd3317a`:

```text
https://archive.org/download/20230723_20230723_0858/Baldur%27s%20Gate%20-%20Chapters%20I%20%26%20II%20%28USA%29%20%28Demo%29.zip
```

One finite `curl -IL --max-time 30 --retry 0` request followed a 302 to
`dn720703.ca.archive.org/0/items/20230723_20230723_0858/…`, then received
HTTP 404 at `2026-12-23 04:10:59 GMT`. Curl exited 0 because this HEAD command
did not use `--fail`; that exit is not a successful source download. Raw HEAD
headers were not saved to a file; `source-availability.json` is explicitly a
structured transcription of the observed tool output.

A separate finite metadata request succeeded and retained its actual response
in `source-metadata.json` (SHA-256
`683eb02851d2758fb6fc735953aa0b79cb2544ad22d36f6dae538939d3b44089`). It listed the Silver Edition BG1 interactive
preview ZIP, SHA-1 `df6c2f77e4879bd25955a63d40e9b3a5bbc4c1b7`, but no Chapters
filename or pinned Chapters SHA-1. This establishes unavailability through the
documented recipe at this check, not permanent or universal unavailability.
No alternate package, source download or extraction was attempted.

December 20's named `media-before.json` and `audit.json` are absent. They were
not reconstructed from today's installed files. The retained December 2 and
December 7 notes explicitly distinguish support-file hash observations from
archive authentication. The older branch-clock recovery record preserves
snapshot/module preparation, not the missing original-package authentication.
No manual disk/session recovery was performed.

All 55 registered files were read and hashed without modification, totaling
653,010,356 bytes. `BGMain.exe` matches the maintained SHA-256 pin
`af46f2dfa8a7637a4f55b9d77024e17e5fa02a1b0ff11838ba7473adb163c10f`.
The prepared `Baldur.ini` exactly matches the published manifest's alias/config
text. These facts do not authenticate the remaining original payloads;
`media-observations.json` labels their hashes as current observations only.

## Scope and closure

ROOT's exact queue was Cave model3900579, then MDK2 model3900642, then Chapters
model3903192 only after both positive local whole-scope closures. This worker
never took runtime admission or any lease. It created no native supervisor,
client, Chrome, streams, sampler or temporary runtime root. Both finite curl
children were actually joined with exit 0. No stale endpoint was contacted.
`closed-scope.json` records this pre-runtime closure; it does not claim joins
for processes that never existed.

The published profile still contains the byte-checked
`bgmain-new-game-transition@0x599576` and
`bgmain-area-transition@0x593bd4` compatibility patches. Neither was edited,
broadened or applied by this task; no unpatched-original acceptance is claimed.
Original guest input and read-only ARE/CRE/DLG/TLK inspection were authorized
for Windows 98 emulator compatibility, but this task stopped before new guest
input or resource-route inspection.

The [fresh recipe](../perf/recipes/baldurs_gate_chapters_1_2_demo/quest-combat-20261223/README.md)
states the missing authentication prerequisite and ordinary route requirements.
December 20's movement/Tutor/audio/Quit observation remains historical and is
not credited as fresh quest or combat progress. Busy-scene speed and a complete
perf-suite entry remain open. No CPU/FPS claim, code change, full build,
deployment, worker or test box follows. Box ID/state/expiry/stop receipt are
all null. Findings-only publication uses two explicit documentation paths;
run evidence and `result.json` remain ignored.
