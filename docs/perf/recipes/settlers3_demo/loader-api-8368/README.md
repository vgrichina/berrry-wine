# Settlers III original demo, worker 8368

UNREADY: gameplay, owned action, normal Quit, gameplay WASNAP/WARP and restore proof remain unverified.

The [investigation](../../../../re-notes/settlers3-loader-api-8368-20261218.md) repairs active-block relative-JMP invalidation using a baselineFAIL/fixedPASS generated regression and the captured actual helper. The original postfix passes the stale loader dispatch and reaches VirtualFree(0x8420000, 0xd600, 2) → 1 → `PECRYPT32: MEMORY ERROR!` / ` - Deallocation error.`

Recover with the existing original 81-file package, predecessor source-assets manifest and the retained modules documented in the investigation. Follow the normal SETUP/FileConverter/s3Demo route. Evidence: `scratch/runs/settlers3-loader-api-8368-20261218/`. Preparation: `scratch/perf-suite/settlers3-loader-api-8368/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-loader-api-8368`.

No runnable performance entry or benchmark number is claimed. No benchmark box was created.
