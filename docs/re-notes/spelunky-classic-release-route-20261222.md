# Spelunky Classic release-route attempt, 2026-12-22

**Incomplete: the admitted controller failed before Chrome or the original
game started.** No movement, jump, whip, level interaction, mixed-audio or
normal guest Quit evidence was earned. Evidence belongs to
`scratch/runs/P1-spelunky-classic-release-route-20261222/`.

The run-specific caller required `tools/browser-chrome-start.cjs`. That file
exists locally but is untracked and absent from published main
`3d765169a85b12127fb4a783950110e5b5bead79`. The published source reader
correctly refused it with `unpublished source refused`; it never fell back
to the shared worktree. This dependency should have been caught during
preflight. Published `browser-startup-lifecycle.cjs`,
`native-browser-endpoint.cjs` and `native-browser-close.cjs` alternatives
exist, but were not exercised in this attempt. This caller failure does
not establish that normal browser execution is unavailable or that the
original game regressed. The failed scope is permanently closed, without
another admission or stale-endpoint use.

## Authenticated inputs

Main was pulled first and again before admission. The retained canonical
module was authenticated by reference at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`:
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
Its successful original compile receipt, canonical invocation, Node 24.18.1
executable hash, 188 actual compiler reads across 176 distinct inputs and
165 WAT fact inputs match published main. It has 5,175 mutable globals.
The module was never instantiated here; the dirty shared build was unused.

The run retains 7,754 Git source pins, 360 browser asset pins, 76 original
media/manifest pins, the relevant binary diff, and hashes of the 14 held
proposals and four cancelled Cave handover files. None was edited by this
worker. ROOT subsequently adopted the Cave files for its separate P0 task.
Original media remain at their installed paths, without duplicate copies.
The selected Chrome binary and Node executable are hashed in
`runtime-inputs.json`. No HTTP/browser media response occurred.

An earlier preparation assertion also found that the local
`tools/browser-static-pins.cjs` is unpublished. That helper was excluded;
the corrected inventory used Git objects and passed before admission.
This preparation correction did not launch a guest or repeat a recording.

## Admission and complete closure

Admission occurred only after Elasto's author posted whole-scope closure
and positive release at 00:04:41 UTC on December 23, and ROOT lifted its
transient capacity hold. Fresh admission recorded 6,671,519,744 free bytes
and 3,976,192 KiB available RAM. All four actual heavy/emulator locks were
held. Bounds were 1,800 seconds plus 40 seconds cleanup, with an independent
1,900-second outer timeout and 45-second kill grace. The live disk guard
was exactly 6,000,000,000 bytes at 250 ms, with a 268,435,456-byte output
allowance checked at admission. Its sampled minimum was 6,671,466,496 bytes;
no disk trigger or native cancellation occurred.

Native supervision ran 00:06:12.918–00:06:30.222 UTC, exited 1 with signal
null and no tracked leaks. The controller also exited 1; stdout and stderr
both reached actual EOF and gzip finish/fsync. Its error cleanup attempted
SIGTERM against the caller (`sent:true`), whose terminal signal remained
null. The native owner's incoming SA_SIGINFO receiver was READY and fsynced,
with zero observed records; there is no incoming cancellation sender to
attribute. This is not a successful controller Quit or guest Quit.

`closed-scope.json` verifies the supervisor, timeout wrapper, controller,
caller and queue client are all absent, the owned empty Chrome profile is
removed, and all four locks are free. The native tool and queue client both
joined with status 1. No browser process, guest, replay, build or benchmark
box was created. Box ID, state, expiry and stop receipt are all null.
Runtime priority was positively handed back to ROOT for the next fresh
Cave Story worker at 00:07:14 UTC. This worker retained only its notes
closeout; it does not reserve another Classic runtime turn.

## Remaining route and validation

A corrected caller using a published, authenticated startup path and a
fresh authorized original scope must still show ordinary movement, Z jump,
X whip and a concrete Up+X chest/crate or Down+X item interaction; progressing
original mixed audio; and the observed Escape Pause/Menu Quit path. The
installed original v1.1 README documents those interactions and Escape as
Pause/Menu (Quit Game). Inspect the actual menu and use its ordinary
controls; no confirmation sequence was observed here. Historical tutorial
routes ended with host Stop and do not satisfy normal Quit.

ROOT corrected the task at 23:50:56: a healthy screenshot/read-only HUD
baseline suffices before risky ordinary interaction. The documented lack
of a browser snapshot entry point remains a checkpoint/perf gap, not an
ordinary-play blocker. No browser framework, new recorder, settings/clock
change or GPU-null substitute was attempted. Guest input/read-only
inspection is Windows 98 emulator compatibility work, never real-user
capture.

The 30 completed-game-steps/s target and GPU-bound speed work remain with
the laptop. No cadence or CPU measurement was made; shared software-host
presents cannot substitute for completed steps. Preparation-only perf rows
remain unchanged. A perf entry still needs full200/active100, all 512 MiB
including zeros and every actual instance/global/host/crossing/input,
actual restoring-process preSTEP and independent original/record END
parity, both exact native engines and maintained projection. CPU7992,
CopyRecord/Delphi and software COPY attempts remain closed.

Focused Node 24 source-reader and pinned-media checks passed. Closure,
source/WIP hashes and the failed controller receipts were checked offline.
Only these Markdown notes are published; no code or normal FULL build pass
is claimed.
