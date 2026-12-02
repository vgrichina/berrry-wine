# AoE I: current Granary attempt, 2026-12-02

**Granary construction remains unknown.** One fresh registered original
`aoe1` runtime reached the personally viewed **Homelands** briefing, then
the controller's post-briefing advance exceeded its 30-second ACK deadline.
No world capture, current stock reading, Granary order, wood debit,
foundation, Builder panel, completed sprite or selected building HP was
obtained. This is a controller deadline blocker, not an established emulator
crash, deadlock or input defect. The scope was closed without retry.

Evidence: `scratch/runs/20261202-aoe1-current-granary-construction/`.
This was Windows 98 emulator compatibility work using ordinary guest controls.
No house construction was repeated. The original displayed objective requires
two **different** eligible Stone Age building types and 500 food; houses are
excluded. One Granary would be progress, not victory. The executable victory
predicate remains unknown; see
[the objective map](aoe1-homelands-objectives-static-20261202.md).

## Tested inputs

- Source HEAD: `0405364619a16e904302f47a16a6ea99f7415812`, plus
  `source.diff.gz` and `new-source.patch.gz`; `pins-before.json` records the
  source/dependency cohort. Entry-observer's explicit source release preceded
  this run. Full ordinary `flock /tmp/wine-build.lock bash tools/build.sh`
  passed; the enclosing flock remained held through runtime closure,
  postflight and watcher join.
- Fresh canonical module: `current.wasm`, 2,624,624 bytes, SHA-256
  `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
  Strict current facts: `current-facts.json`, SHA-256
  `2c2708c214fec9eafe9dcc72bb39d31ab010aa690060f2dbc6b8553aa10fed25`,
  152 verified compiler inputs. No historical module was executed.
- Installed declared originals: 129 files, 47,069,189 bytes, identified in
  `media-before.json` (SHA-256
  `6ab65df512612acba6f380539caf8fa637fd1ab76570a80e7e7d37cf4f3d7e5a`).
  Media, support files and source pins matched after closure. No media edits,
  downloads or copies; independent original-media authenticity was not tested.
- `command.json` records Node v20.20.2, cooperative 512 MiB guest, software
  renderer, 640×480, 200,000 blocks/batch and 50 ms guest tick. Explicit bounds
  were 350 seconds and 16,000 batches; native cleanup deadline was 380 seconds.
  Slot 1 was held. No timings or performance claims were taken.

## Observed boundary and closure

Captures 01–06 were personally viewed. Ordinary Single Player → Campaign →
new player → Reign of the Hittites → explicit Homelands selection → OK
produced the Homelands briefing at batch 1230. Its ordinary OK click had
balanced down/up controls and acknowledgements through batch 1260.
The next `step:450` request did not acknowledge before the controller deadline;
its planned `07-fresh-world.png` was never produced. `06-briefing.png` is the
last successful capture, not a terminal world image. A premature image-open
attempt reported the absent pending capture; it sent no guest command.

The controller sent SIGTERM once and retired the scope. Shutdown reported
batch 1538. Actual CLI close was 0 with both EOFs; controller, slot, scope,
launch and enclosing flock command exited 1. No explicit quit ACK or stdin-end
was obtained on this failure path. Native receipts report no leaks; all six
recorded native/watcher PIDs were absent, and the watcher was joined. Slot 1
was subsequently acquirable. The owning build-flock command closed after
postflight; a later nonblocking build-lock probe was occupied, so global lock
availability was not established. No stale endpoint was contacted.

The partial advance's delivery/cause and final world state remain unknown.
Historical 250→130 and separate-run 220→100 wood figures are not observations
from this run. No guest patches, forced calls, cheats, imported saves,
snapshots, WARP, replay, browser, workers, boxes or deployment were used.
