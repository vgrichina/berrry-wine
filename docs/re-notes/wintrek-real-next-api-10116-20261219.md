# WinTrek original past USER451: USER334 — 2026-12-19

Evidence: `scratch/runs/wintrek-real-next-api-10116-20261219/`.
Guest binary, input and API inspection here is solely Windows 98 emulator
compatibility work. No Wine reference, security work or real-user capture.

## Actual original run

One capacity check at 22:04:50.529 UTC measured 1,502,404,608 free bytes,
above the unchanged 1,500,000,000-byte floor; available RAM was 5,065 MiB.
The tiny read-only run acquired the build lock and emulator slot 1 without
waiting. Both canonical module hashes matched the 10084 build receipt:
normal `afb088c7e685bad3e2da51472752da81739192567a71c4ac2a8841f6dd114a7b`,
compat `f6f8ad81256ee6db1bc182062d662d029b164ad9551dfbca814326c8a556e3e9`.
No rebuild, module copy, download, provenance repeat, export or snapshot.
The existing source-view reader pinned runtime JS/source reads to published
`a21ec7caa2ac52270f5f5d284dcef79de80f990b`, with no WIP exemptions.

The original five-file package booted beyond the old USER451 batch-17 trap.
At batch 50 the real WinTrek frame/client displayed the start screen.
Ordinary pointer clicks at (20,32) and (40,53) opened File and selected New.
At batch 160 the guest Star Fleet Command window appeared. It remained
unchanged through batch 1160. Clicking (320,240) delivered WM_LBUTTONDOWN
at batch 1166 and exposed **USER.334 GETQUEUESTATUS**, flags `0x007f`,
at batch **1167**, far return **0017:063a** (linear `0x0011063a`).
The original process trapped, exited 1 and was never contacted again.
The native supervisor receipt records `leaked:false`; locks were released
at 22:05:54 UTC. Both module hashes were unchanged afterward.
This establishes New-menu progression, not gameplay, control consequence
or guest File Quit. Those remain unproved.

## Independent implementation candidate and tests

The [Microsoft GetQueueStatus contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getqueuestatus)
defines current queue categories in the high word and newly observed categories
in the low word. The existing Win16 Pascal ABI returns DWORDs in DX:AX and
removes the WORD flags argument plus the far return frame.

`adapter.wat` implements USER334 by sharing the existing production input
probe, queue classification/newness and observation helpers used by Win32
GetQueueStatus. It returns real state, acknowledges only selected categories,
and does not remove messages. `memory.cjs` inserts the dispatch and adapter
into a pinned source closure in memory only, then compiles with the ordinary
WATX options and the actual trampoline transform for compatibility mode.
This fragment is **not installed in shared source or canonical modules**.

`test/test-win16-queue-status.js` creates an authored NE executable with real
USER334, PostMessage and PeekMessage import relocations. Both published
canonical modules fail at USER334 (RED). Both RAM candidates pass fourteen
imported calls (GREEN): empty queues, zero/selective/full-WORD masks,
low-word acknowledgment, retained FIFO order and full message payloads,
DX:AX, Pascal SP, nonvolatile registers, selectors and caller/MSG guards.
The ordinary unit-tier listing discovers the new `.js` test.

The existing native queue-status neighbor suite also passes **82,155 checks
with zero failures in each mode**, covering sixteen threads, input, timers,
paint, remote sends, overflow, waits, process isolation and reinitialization.
Those tests use the same RAM candidate, not the foreign WIP source.

WINROIDS10100 explicitly retained `src/09e-win16-api.wat` ownership at
22:06:50 UTC. No handoff was granted. Its canonical build/Git priority was
preserved. The single capacity reading also left only 2,404,608 bytes above
the floor, below the owner's 4,250,000-byte sequential full-build estimate.
No required full build, shared-source fix, commit, pull or push was attempted.
The test and dated note remain uncommitted; the independent fragment and
new-file recovery patch are retained for adoption. Reproduce the RAM checks
with Node24, `FPC1031_BASE=a21ec7caa2ac52270f5f5d284dcef79de80f990b`,
`-r ./scratch/runs/wintrek-real-next-api-10116-20261219/source-view.cjs`
and that run's `memory.cjs normal` or `memory.cjs compat`, under available
weighted emulator locks and finite native supervision. Append
`test/test-getqueuestatus-api-batch.js` for the native neighbor suite.

All foreign WIP, manifests, holds, donors, 8UT proof, recovery maps/helpers and
archives are preserved. No box was created: ID/state/expiry/stop receipt null.
Ownership is released and this single-task worker stops.
