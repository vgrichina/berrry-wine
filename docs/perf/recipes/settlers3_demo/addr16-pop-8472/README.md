# Settlers III original demo, worker 8472

2026-12-18. UNREADY for gameplay, an owned action, normal Quit, gameplay WASNAP/WARP and restore proof. No performance number or external box; box ID/state/expiry/stop receipt are null.

The [investigation](../../../../re-notes/settlers3-addr16-pop-8472-20261218.md) repairs generic address16 POP admission through the existing EA/segment/operand-size machinery. Authored literal baseline FAIL/fixed 1,069 cases PASS, the 14 prior controls and existing POP/PE/NE width suites pass. The original executes MOV ESP / FS POP at `0x7b570c`, reaches `0x7b5720` with ESP `0x074fffd4` and FS:[0] restored to `0xffffffff`, then traps in the existing mapped-EAX zero-entry diagnostic at `0x7da5e6`. The later terminal state is reproduced offline; its consuming transfer, zero producer and preceding C++ exception cause remain unknown.

One fresh original runtime follows SETUP → DirectX notice → Welcome → default destination → FileConverter → s3Demo with normal Auto/clocks/quality. It closes native1/no leaks, Chrome0/both EOFs, profile removed and owned PIDs absent. Per-host retirement/memory-release receipt is unavailable on the fatal path; this is not normal Quit. A prior flock-only rejection launched no guest. No second original runtime or speculative repair.

Recover unchanged originals and retained ZIP by `source-assets.json` / `source-assets-final.json`, Git plus the owned patches, exact tested module/map/facts and scripts in `scratch/runs/settlers3-addr16-pop-8472-20261218/`. No media or source-tree copy. Preparation: `scratch/perf-suite/settlers3-addr16-pop-8472/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-addr16-pop-8472`: zero runnable entries, one UNREADY preparation.
