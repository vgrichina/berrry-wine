# Settlers III zero-transfer investigation, 8312

UNREADY: no verified gameplay, owned action, normal game Quit, gameplay WASNAP/WARP or restore proof.

The [dated investigation](../../../../re-notes/settlers3-zero-transfer-8312-20261218.md) records one fresh original diagnostic scope. Normal SETUP/FileConverter/s3Demo launch was observed, but the diagnostic cycled in an earlier loop and did not reproduce the requested zero-entry fault. No causal emulator repair or performance result was established. The second, post-fix scope was unused.

Reuse the original 81-file package and retained module through the documented recovery recipe; no guest, registry or clock bypass. Evidence: `scratch/runs/settlers3-zero-transfer-8312-20261218/`. Preparation entry: `scratch/perf-suite/settlers3-zero-transfer-8312/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-zero-transfer-8312`.

Only verified gameplay followed by restore verification and fixed-work WARP evidence can make this a runnable performance entry. No benchmark box was created.
