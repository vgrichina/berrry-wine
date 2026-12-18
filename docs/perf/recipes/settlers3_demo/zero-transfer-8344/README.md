# Settlers III original demo, worker 8344

UNREADY: gameplay, owned action, normal Quit, gameplay WASNAP/WARP and restore proof remain unverified.

The [investigation](../../../../re-notes/settlers3-zero-transfer-8344-20261218.md) records two fresh original scopes reproducing the predecessor's terminal EIP0 fault. The late narrow control exhausted its 1,024-callback cap before the final transfer; exact consumer and zero provenance remain unknown. Synthetic RET and helper controls do not establish a causal repair. The third, postfix scope was unused.

Recover with the existing original package and retained published six-fix module as described in the investigation. Evidence: `scratch/runs/settlers3-zero-transfer-8344-20261218/`. Preparation: `scratch/perf-suite/settlers3-zero-transfer-8344/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-zero-transfer-8344`.

No runnable performance entry or benchmark number is claimed. No benchmark box was created.
