# Caesar III sidebar cancel and house-panel attempt, 2026-12-02

**Cancellation and occupied-house inspection remain UNKNOWN.** One fresh
ordinary route reached two tents and population 10. After one blank-sidebar
right-click, the red construction preview remained at the new clear-terrain
cursor location. The worker stopped on that ambiguity without a house click,
another cancellation attempt, or an emulator change.

This is Windows 98 emulator compatibility testing. Guest mouse controls act
inside the emulated game; they do not capture real user input. The route follows
[the static cancellation note](caesar3-cancel-inspection-static-20261202.md) and
[the established game route](caesar3-demo.md). Evidence is retained in
`scratch/runs/20261202-caesar3-sidebar-cancel-house-panel/`.

## Personally reviewed observations

- `before-cancel.png`, batch 4550: full 800×600 guest screen, **Dn 1980,
  Pop 10, Feb 500 BC**. Two tents stand beside the road. A red placement
  preview lies over the second housing location. No building information
  panel is open.
- The empty fluted sidebar strip at **(780,550)** is inside that current
  screen, outside the terrain and away from sidebar buttons. One ordinary
  renderer `rclick:780:550` was queued at batch 4590, followed by 100 batches.
  This uses renderer right-button down/up, not DirectInput-only edges.
- The cursor then moved to clear terrain at **(500,510)**, followed by another
  100 batches. `after-cancel.png`, batch 4790, still shows a red placement
  diamond at that location. HUD values remain unchanged. I personally viewed
  both full captures; the second is the final capture.

The requested disappearance check did not support cancellation, so the
conditional occupied-house right-click was not sent. **Panel name, positive
panel occupant count, current needs, water receipt, and evolution are all
UNKNOWN.** HUD population and visible tents do not substitute for a readable
house panel. Neither the command ACKs nor normal process exits qualify gameplay.
There is no guest-consumer trace proving why cancellation did not occur, so
this is not a diagnosed emulator defect and supports no speculative fix.

## Build, route and closure

All 12 available Caesar III snapshots had a different module SHA-256; none
was loaded. One original title → Start New Game → default governor → first
assignment → city route earned the displayed housing. Original installed media
were used in place and all 114 media hashes remained unchanged. Existing
compatibility patches were disabled with `WA_SKIP_EXE_COMPAT_PATCHES=1`.

Fresh strict source/build verification passed for 152 compiler inputs and
current module `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The retained passing ordinary full-build receipt from
`20261202-strict-build-generator-provenance-fix` matches that module; no new
build queue was requested. The current module and facts were pinned before
launch, with exact Git identity, relevant binary diff, untracked source patch,
and media/runtime hashes. No historical module or source substitution occurred.
Two unrelated, unused tooling files changed during the route:
`tools/route-build-pin.cjs` and `tools/uop-six-arm-results.cjs`; their initial
hashes and the later source diff are retained. All pinned runtime files used
by this route were unchanged.

CLI bound was 180 seconds; native game/controller bound was 210 seconds,
with a 230-second outer guard and a live 150-second controller quit guard.
The run held weighted emulator slot 1 (the app is not `bigMemory`). Explicit
quit was acknowledged at batch 4790, stdin ended, and actual CLI PID 2530097
closed **0, no signal, both stdout/stderr EOF**. Native receipts track the
actual controller/CLI and outer wrapper descendants: both wrapper levels
returned 0, no termination or leaks. All four recorded controller, CLI,
wrapper and board-watcher PIDs were subsequently absent. The watcher was
explicitly terminated and joined. Slot custody ended with the controller.

The control-session test passed. Process-free injected failure checks prove
that each task-owned wrapper propagates status 7 after retaining its receipt;
the actual successful route returned 0 at both levels. The injected check's
initial outer fixture omitted `__filename`; supplying that VM fixture field
fixed the check without changing the route wrapper or rerunning the game.
All 65 commands have matched replies and inputs were balanced. Initial broad
snapshot discovery exceeded the command-output buffer; narrowing the file
glob completed discovery before any game launch.

Disk admission reserved 6 GB plus 1.2 GB for snapshot/workspace safety.
The native 100 ms sampler observed a minimum **8,712,040,448 bytes free**;
neither disk nor deadline guards triggered. No snapshot was requested or
created, no performance data recorded, no box created, and no closed
controller contacted. Box ID/state/expiry/create/delete/stop receipt are all
null. No workers, downloads, Wine reference run, guest patches, Escape,
bare-terrain cancellation, forced calls, repeated blind packets, or public
deployment were involved.

Only this note is published. Both unique full captures, the current module,
provenance and lifecycle receipts remain with `result.json`, written last.
Further inspection would require a separately authorized bounded route with
a supported cancellation outcome; this task makes no new long-route or
gameplay-qualification claim.
