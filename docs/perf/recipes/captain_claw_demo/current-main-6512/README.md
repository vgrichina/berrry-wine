# Captain Claw current-source recovery — 6512

The runnable suite is `scratch/perf-suite/captain_claw_demo/current-main-6512-20261215/suite/`, containing `captain_claw_demo/`. The tracked `recipe.json` and `recovery.json` mirror its metadata. Artifact paths resolve inside that runnable entry. Git retains source and recipes; the ignored entry retains the unique module, snapshots, WARP chain, images, raw states and evidence through hard links.

Source is canonical main `09b71d87342b4eadb58c032db3757ed2259963b8`, without overlays. The reused verified integration module is SHA-256 `9d99865ca81eb46b479376fa4574a8f45c790b961d1ae1cb72a0c9f2b63546fc`; all 162 WAT inputs, compiler inputs and emitter inputs match this source. Its earlier required Node 24/full-build receipt is pinned in the recovery evidence. This does not relabel any older measured module.

The 6396 historical snapshot actually rejects the current module fingerprint. This entry freshly earns Single Player at batch 500/S1500 through ordinary game input; maintained 48-batch restore and round-trip verification passes. No snapshot migration or old restore workaround is included.

Accepted **default input**: 1500:1548, 384 run calls, 10,329 guest milliseconds and 73 presentations. All actual native branch-clock exports are 1. Right, Jump, Sword and Fire advance real La Roca gameplay, score 0→10,100, health 100→90, ammunition 10→9. The independent null matches every raw memory byte and mutable global, all crossing/return events, PNGs, actual work and HOST/backing state using maintained shared-heap identity mapping.

Use Node 24.18.1 or newer:

```text
node tools/perf-suite.js validate --suite=scratch/perf-suite/captain_claw_demo/current-main-6512-20261215/suite --required-apps=captain_claw_demo
```

`recovery.json` pins the exact commands, Git readers, module, S, cold native start, complete raw WARP chain, authenticated gzip recovery and three unchanged registered runtime inputs. No SDK/archive download is needed when those files are present. On a shared checkout, use the pinned scoped Git reader with its exact `source.json`; the artifact-reader variant additionally exposes only this task's suite directory to scans. Materialize the retained harness and input files into a **fresh owned run**, adjusting output paths; never execute into immutable evidence directories.

Every fresh cold producer must strictly restore S with `--branch-clock --snapshot-retranslate` **before recorder SNAP**. Replay this already-cold WARP strictly without another reset. Never reset the historical warm WARP after SNAP or waive its reproduced MIDI `get_eip` mismatch. The same PNG event paths within all arms preserve identical HOST run-loop input strings.

Use exclusive all-three emulator locks, at least 4,500 MiB available RAM at admission, the unchanged 2,500 MiB continuous guard, disk above 1.5 GB with predicted output headroom, finite native supervision, EOF and actual Worker joins. No compiler overlaps a guest. An initial overlapping capture crossed the RAM guard and remains UNKNOWN, excluded from acceptance.

Gate `{age:524288,arenaMb:12}` does not earn maintained semantic equivalence. The private-memory GHASH mismatch is a known coverage gap, not a proven guest-state bug. Eight residual globals remain outside the maintained translation-state classification; an actual post-END breakpoint control yields different first callers, and GHASH accepts a deliberately changed caller export. Those inequalities remain pinned and source-classified. The suite's accepted producer is default; no gate gain or app configuration is inferred. No PMU/CPU/FPS/browser result is claimed, and all Boat fields are null. See the [full report](../../../claw-gate-6512-20261215.md).

The stronger production wait-return negative also changes its recovery destination on unchanged guest code/stack while GHASH accepts. Natural END recovery remains equal, so this is a guard-dependency gap rather than a demonstrated Claw wait bug. The entry pins all eight V8/SpiderMonkey native-code artifacts. Maintained integration and CLI validation pass; CLI `targetMet:false` is expected without measured engine receipts.
