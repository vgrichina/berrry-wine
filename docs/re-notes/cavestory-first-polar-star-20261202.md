# Cave Story Polar Star attempt, 2026-12-02

**No game launched.** The full locked build passed, but the run-local
post-build verifier failed before gameplay because it opened
`00-regions.wat` instead of `src/00-regions.wat`. This is an author-created
harness error, not an emulator or route defect. The terminal scope was not
restarted. Gunsmith-room entry, Polar Star pickup, firing and player-caused
object/enemy consequences remain unproved.

Evidence: `scratch/runs/20261202-cavestory-first-polar-star/`.
This task concerns Windows 98 emulator compatibility using the original game
and ordinary emulated input. No guest memory edits, patch, cheat, save import,
Wine reference, snapshot, WARP, browser, profile, Boat box, CPU/FPS measurement,
worker or deployment was used. No automatic-review rejection occurred.

## Route and controls reviewed before the build

Read `CLAUDE.md`, current `AGENTS.md`, Dashboard requests and the workflow,
CLI, build, Cave Story preparation, current-execution, active-window,
clean-record, first-weapon and gunsmith-route notes. Personally inspected the
gunsmith-route `dry-shore.png`, `pillar-top.png`, `shore-edge.png` and
`below-ceiling.png`. Decoded the installed Shift-JIS `Manual/KeyControl.html`
with JavaScript: arrows move, Down examines, Z jumps and X fires.

The predecessor's useful obstacle remains precise: at batch 4004, Right 5
then Right+Z 58 reached approximately pillar-top height but was about
20 display pixels short horizontally. A later dry-shore launch is the next
ordinary-input hypothesis. The planned approach preserved the successful
two-spike route, then advanced toward the dry edge before jumping. No
water-floor jump was repeated here, and the hypothesis was not tested.
`route-stages.json` retains proposed ordinary inputs only; they were never sent.

## Build, resource admission and terminal failure

Before building, free disk was **1,541,033,984 bytes**, exceeding the total
reservation **1,537,624,624 bytes**:

- 1,520,000,000-byte common guard;
- 3,000,000-byte total selected-evidence allowance;
- 2,624,624-byte fresh module;
- 12,000,000-byte incremental build workspace, including atomic artifact/facts
  publication (the existing combined WAT is overwritten in place).

`admission.jsonl` retains the calculation. The driver also required the full
reservation again before launch and before each slot attempt. Neither stage
was reached, so **no renewed launch admission, slot acquisition or gameplay
is claimed**. The intended finite limits were 300 seconds for any free
nonblocking weighted slot and 880 seconds for gameplay, weight one.

The supervised command executed the complete:

```sh
flock /tmp/wine-build.lock bash tools/build.sh
```

The build succeeded, including its nonfatal wall-budget warning. The same lock
retained `current.wasm` and compressed compiler facts. The fresh module is
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
It was never instantiated by this task. Recovery uses the preflight Git
revision, `source.patch.gz`, `runtime-new.patch.gz`, `source-pins.json`,
`watx-facts.json.gz`, and the retained module. Decode compressed files with
`gzip -cd`; Git is the source archive, with no source-tree or media copy.
The allowed DirectX source remained
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
the retired GetCaps source was never recreated or executed.

The subsequent `check-build.cjs` failed with ENOENT at its first relative
compiler-input key. Consequently `build-check.json`, the chained control-session
test and the original-game launch were never reached. The unchanged failing
verifier remains evidence; no corrected verifier was substituted into the
closed scope. `postflight.json` is a later static artifact/source/media audit,
not retroactive execution admission. All 435 registered media files matched
their earlier pins before and after the scope. The native disk-monitor focused
test passed separately; that does not make the overall harness successful.

Close promises were attached at spawn. The terminal failure was recorded at
17:50:45.564 UTC; native supervision finished at 17:50:45.592, exit 1, no signal,
no termination request and no leaked processes. Its integrated 250 ms monitor
made 180 samples, minimum **1,531,105,280 bytes**, with no trigger or read error,
and remained active through child exit. This stayed above both the guard and
the 1.5-billion-byte hard floor. The owned board watcher closed with SIGTERM.
All tracked processes were independently checked absent. No game requests or
key edges exist, so no outstanding request or held guest key needs cleanup.

## Preparation and publication

The canonical perf recipe remains unchanged. A new immutable nested
`scratch/perf-suite/cave_story/first-polar-star-20261202/cave_story/recipe.json`
is PREPARATION only: default measurement loading refuses it, explicit
preparation loading accepts it, and new recording, denominators and quiet
timing are absent. No historical timing is inherited.

This note is the only tracked change. The final artifact audit checks hashes,
containment, original media, closure and the 3,000,000-byte evidence cap
excluding the single retained fresh module. No PNG was generated or retained
by this task; the four reviewed historical PNGs remain in their original run.
`result.json` is written last after explicit own-path commit, immediate strict
pull/push and evidence validation. Box ID/state/expiry/create/delete/stop
receipt are all null. Ownership is released and this single task stops.
