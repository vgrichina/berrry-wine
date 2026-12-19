# HyperBall original gameplay preparation — 2026-12-19

**UNREADY.** One original installer reached default installation and ExitProcess 0; an incoming SIGTERM closed its process scope before installed launch. Gameplay, a paddle/brick consequence and normal game Quit remain unverified. No snapshot or WARP was recorded. No CPU/FPS claim.

See [the dated route note](../../../../re-notes/hyperball-original-gameplay-9120-20261219.md). Evidence: `scratch/runs/hyperball-original-gameplay-9120-20261219/`.

Validate preparation only, using the same canonical source view as the build when the shared checkout contains foreign WIP (see recovery.md):

`node tools/perf-suite.js validate --suite=docs/perf/recipes/hyperball/original-gameplay-9120/suite`

The preparation's build pins refer to ignored retained artifacts, recoverable from Git 1cd41802357b918fdddc7841368d2cfa1244ee22 using the run's recovery.md. The original archive/installer remain at their original 8928 paths. This entry supplies no runnable measurement recipe or authorised replay of a closed endpoint.
