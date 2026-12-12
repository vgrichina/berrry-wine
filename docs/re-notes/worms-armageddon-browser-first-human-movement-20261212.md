# Worms Armageddon demo: first browser human movement, 2026-12-12

One fresh default browser run reached genuine Landgen generation and the first
observed Player One/Worm 1 turn. One balanced Left press moved the worm about
8 screen pixels left, persisting with every input released. No emulator repair
was needed. The run stopped after that response.

Evidence: `scratch/runs/worms-armageddon-browser-first-human-movement-20261212T4452/`.
This supplements the prior CLI route in [the demo notes](worms-armageddon-demo.md).
It qualifies this narrow browser input route, not a match, audio quality or
performance.

## Original inputs and actual browser

All 667 original payloads matched the tracked recovery inventory, including
game `WaDemo.exe` SHA-256
`7d6c456c0bd0f4bb197f0305e63e58aeb4868d325cc0110c74bb9d6e968c9bfd`.
The original 13,931,008-byte self-extractor matched
`f42800ec0831e43458e854de8befd075364dd2b442459ae221e68f4116a2d64e`.
The existing browser manifest has 666 entries; the main EXE loads separately.
No fetch, substitute DLL, guest modification, new terms acceptance or imported
save was used. This verifies extracted originals, not native installer acceptance.
Generated terrain, team/config data and registry changes remained in the fresh
browser profile and run-only VFS, subsequently retired.

The Node 24 locked full build passed. Tested source was published main
`bc4f5c2cb4847bdcce808bcdf7459ce5a2acd3f9`, with 158 compiler inputs and
2,185 pinned runtime/source inputs. Actual delivered module SHA-256:
`bea7ceea511eb1db8808c1fbbb91c5c4e03fba40e4fb183f259d589e59d19d88`
(2,798,651 bytes). Postflight checked 532 observed static/bundle members and
five complete bundle bodies; 29 supplemental assets matched existing published
Git blobs. The complete 667-file local inventory was unchanged afterward.
The dynamic local auth response was recorded separately.

The normal registered `worms_armageddon_demo` selection and Launch button were
used in a fresh visible Chrome profile. Audio, WebGL rendering, automatic slice,
clock/CPU settings, checked Threads control and `spawnProcesses: true` were
unchanged. The parent used the Worker backend; no CLI clock equivalence is
claimed. Actual graphics device was **ANGLE/Mesa llvmpipe software rendering**,
not hardware GPU acceleration. Browser version and launch arguments are retained
in `original/browser-process.json`.

## Route and first response

Ordinary balanced Escape dismissed the reviewed Worms title. Visible clicks
entered Single Player and its Quick Game panel, whose help text explicitly said
“Play a quick game against the computer.” No alternative mode was substituted.

The browser genuinely launched guest `landgen.exe`, process handle identity
`0x4004` (host instance processId 1001), with the original mission command.
It exited zero; production `process_spawn` logged four files written back and
zero deletions. The parent VFS then contained a fresh 1,670,868-byte
`c:\data\land.dat` and rendered the snow terrain. Browser instances share a
registry store; a separate CLI-style registry merge is not asserted.

The first observed match view showed the red human arrow over Worm 1 and
“Player One: 3 Sec,” timer 60. Two subsequent neutral views showed red Worm 1
and Player One labels, timers 53 and 46, and the same stationary worm at about
page `(308,452)`. No CPU input was issued. No initial CPU action was captured
or inferred: the prior CLI's Royalty-first ordering is not assumed to describe
this fresh browser's random state.

Exactly one trusted ArrowLeft down/up pair was issued, requested for 250 ms.
The DOM edge interval was 252.915 ms and controller receipt 253 ms. No aim,
attack, jump, weapon selection, skip, second movement or later turn followed.
The worm moved to approximately `(300,454)` and remained there in the next
all-up capture. The response timer was 34. A 150-by-250 terrain rectangle at
page `(430,300)` was pixel-identical across both neutral views, response and
persistence views, ruling out camera movement as the displacement explanation.

Selected proof images are `original/08-human-neutral-a.png`,
`09-human-neutral-b.png`, `10-one-left-response.png` and
`10-one-left-response-all-up.png`. Stop was requested immediately after this
single response/persistence observation; buttons, physical keys and input queue
were all zero/empty.

## Controls, closure and limits

Authored browser controls passed visible capture, trusted balanced mouse and
Left input, Worker startup stages, intentional import failure and unchanged
20-second readiness timeout. The reused controller distinguishes pending data
loading and incidental 404s from real PE/Worker/page failures. The observer
keeps the original parent identity and accepts an additional host only when its
process object belongs to that parent's published child record.

Focused checks passed: recovery, spawn-process/VFS merge, dialog focus,
control-input command, service clock, WAT clock ticks, host terminal stop,
Worker startup, launch progress and `tools/check-load-pe-callers.js`.
No code change, authored production RED/GREEN claim or postfix original run
was necessary.

The parent/child route held slots 2 and 3. Both host memories were released;
child exit was zero. Chrome stdout/stderr EOF and exit zero were observed.
Build, focused, authored and original native scopes all exited zero without
tracked leaks; all 99 receipt-listed PIDs were absent. The endpoint closed and
the owned temporary profiles were removed. Nested renderer/voice retirement
ACK details remain unknown beyond the observed memory-release state.

An auxiliary initial board-tail tool session returned 143 with unknown sender;
the actual controller, native supervisor and browser stayed healthy and closed
normally. It did not trigger a retry or stale-endpoint contact. Native log
files are regular files, not independently observed pipe EOFs. CI status is
recorded separately and remains unverified unless its retained query proves
otherwise. No Boat box was created: box ID/state/expiry/create/delete/stop
receipt are all null.
