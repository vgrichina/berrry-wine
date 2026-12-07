# Return Fire recovered media and responsive original gameplay

Run `scratch/runs/return-fire-verified-media-and-first-playable-screen-20261207T0560/`
recovered the authentic media and reached responsive original gameplay. This
was Windows 98 emulator compatibility engineering with ordinary guest input.
No emulator source change, guest modification, forced call, timing override,
Wine, Python, heavy capture, WARP, profile, benchmark or Boat box was used.

## Verified recovery without changing the existing partial tree

The maintained `tools/fetch-fixture.js` implementation from `1e18cb4ab`
exports `fetchFixture` and `loadInputs`. The task called
`fetchFixture('return_fire_demo', {...loadInputs(repo), root: task+'/media-root'})`
in `acquire.cjs`. This existing root parameter allowed an absent, task-owned
destination while preserving the original partial installation. The direct
Archive.org request succeeded. The original ZIP passed its 942701-byte size,
SHA-1 `d0adc4af348f0e255d60d59c8ba24b760d3cb729` and SHA-256
`8e55e2761753d1773cbf52d86eb30900a977f7b281ccc920ffb80fbb5b5e56be`.
All 58 original payload sizes/hashes and 57 companion mappings passed the
maintained planner. The ZIP was checked in memory; no duplicate distribution
archive was retained. The unique recovered installation remains in task staging.

Only that verified complete installation was registered, through the task-local
preloader. The existing app settings, including the real 8-bit desktop, remain
intact. The registered original `test/binaries/candidates/return-fire-demo/`
partial tree has identical before/after inode, timestamp, size and content-hash
observations. The prior 0352 `local-partial-sync` result remains unchanged.

## Native gate and the single original

A newly authored small PE exercised all three serialized controller queries,
all eight PNG paths, seven coordinate samples spanning the admitted
5..635 by 25..475 family, and all eleven admitted keys. Actual guest callback
counts were seven mouse downs/ups and eleven key downs/ups; every sample's
client lParam matched. Native dequeue/dispatch observations corroborated input
delivery. Both quiet saves succeeded, with continued guest execution after
each. The fixture quit normally with both EOFs and gzip finish/fsync receipts.

The detached owned controller then ran exactly one original, 03:50:57–03:52:02Z,
using one global weighted emulator slot and a finite 900-second admission queue.
The original bounds were 2700 seconds, 1200 advances, 16 choices and eight PNGs.
Actual work was 195 advances, six balanced choices and seven reviewed PNGs:

- Batch 50: visible One Player/Easy launcher, `view1.png`.
- Ordinary Play click at (175,312): complete colored bunker, `view2.png`.
- H: deployment to the terrain view, `view3.png`.
- W held for 20 batches and released: vehicle displacement and scrolling
  terrain away from the bunker, `view4.png`.
- Subsequent H: `view5.png`; a firing consequence is **not established**.
- D then W: visible changed heading and further displacement, `view6.png`.
- Post-save continuation at batch 195: `view7.png`.

This establishes responsive deployment, movement and steering, beyond a menu.
Combat success, objectives, sustained play, audio quality and logical FPS remain
unqualified. CPU and FPS are null in the per-app perf entry.

## Checkpoints, pins and closure

The first meaningful responsive state was saved immediately at quiet batch 121:
`first-responsive.wasnap`, 1513075 bytes, SHA-256
`04b5663cf94c1415ccf25ea240a563d2ad77f2729750c3eeca9eba6fef024359`.
It remains retained after continued gameplay. The later checkpoint is batch
190, `continued.wasnap`, 1599406 bytes, SHA-256
`396e3b0e593d6abc9a48641f05e5c3f18fff77ecab775ead73fd7eb8b43db628`.
Both saved on the first next quiet batch within the bounded +40 opportunity;
execution continued after each. Every container chunk verifies, and all 19 host
parts, module identity and execution fingerprint are present. An original
checkpoint restore was not executed under this single-original allowance.

Actual module SHA-256:
`4b896e8c74d34a0c29f63b1af32bdf8508caecbcfddcdabe02e48ff1a8ea2d86`.
Actual Node was `/opt/actions-runner/externals/node24/bin/node`, v24.22.1.
The exact command vector is `original-args.json`; it uses the registered app,
640×480 screen, batch size 100000, default service clock, entropy seed 560,
software renderer, frozen ordinary stepping and snapshot control.

Git `ca763b6e73c18972e1b9a260c61f31aa08a3e84f` plus the two retained source
patches reconstruct all 296 pinned runtime records in memory; all 135 original
runtime loads match. The exact module is retained separately. `RECOVERY.txt`,
`runtime-records.cjs`, `entry-recovered.cjs` and `recover.cjs --check` provide
checked recovery without changing the shared checkout. `--command` prints the
future fresh-scope checkpoint-load vector; admission and native supervision
are still required. Closed task controllers must never be reused.

Fixture, original and outer supervisor exited zero. All inputs were up, the
renderer queue was empty, both streams reached EOF, gzip completed and fsynced,
all seven recorded runtime/launcher PIDs were absent, and the slot was released.
Minimum controller-observed free home space was 10217312256 bytes. Supervisor
discovery used the available pdeathsig/process-group layer; no claim of kernel
fork-event census is made. Box ID/state/expiry/create/delete/stop receipt are
null. Frozen producers, rejected actions and parts, foreign WIP and historical
failures were preserved. No code fix required a build or source commit.

Per-app entry:
`scratch/perf-suite/return_fire_demo/verified-media-and-first-playable-screen-20261207T0560.json`.
