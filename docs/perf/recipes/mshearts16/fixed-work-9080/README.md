# mshearts16 fixed work 9080

**UNREADY for performance measurement:** the sole recording stopped at batch
848 before input 860, then reached its native 600-second closure deadline.
No actual END or completion manifest exists; partial WARP bytes are diagnostics.
The new offline snapshot and its legal card-turn continuation are verified.

The retained new quiet snapshot and its declared visible-card work are described
in [the task note](../../../../re-notes/mshearts16-fixed-work-9080-20261219.md).
`input.json` records the fixed future click. Evidence is ignored, never committed.

The exact source and runtime recipes live in
`scratch/runs/mshearts16-fixed-work-9080-20261219/`; the original snapshot is
`scratch/perf-suite/mshearts16-fixed-work-9080/start.wasnap`. The verifier's
`verify-same-plan/S.wasnap` additionally carries the declared future-input plan.
Use Node 24 with zstd support, the retained exact `fixed.wasm` and `fixed-map.js`,
and the retained pinned Git source view. Do not substitute the physical shared
working tree or a later module.

The following reruns the maintained snapshot verifier against the same-plan S
in a **new output directory**. It does not repeat the WARP recording attempt.
Before launch, check free disk remains above 1.5 GB and take a free emulator
slot; `launch.cjs` reserves slot 2 without waiting, has a finite 600-second native
supervisor and a 1.6 GB disk guard. The original controller is closed; never
contact its retired port.

```sh
NODE24=/home/user/.nvm/versions/node/v24.18.1/bin/node
RUN=/home/user/wine-assembly/scratch/runs/mshearts16-fixed-work-9080-20261219
"$NODE24" "$RUN/launch.cjs" verify-recipe "$NODE24" tools/snapshot-verify.js \
  --out="$RUN/verify-recipe-new" \
  --from-snapshot="$RUN/verify-same-plan/S.wasnap" --reuse-from-snapshot \
  --at=841 --k=219 --timeout=180 --gzip-reports -- \
  --app=mshearts16 --wasm="$RUN/fixed.wasm" --branch-clock \
  --batch-size=20000 --max-seconds=175 --gdi-display-audit \
  --input=860:click:201:340
```

The snapshot restores the earned deal; no seeds, registry writes or private
card-state setup are needed. Both original media must retain the hashes in
the task note. `verify-same-plan/verdict.json` is the recorded PASS from this
worker, while `verify/verdict.json` preserves the earlier different-plan round
trip FAIL. No shared-box CPU timing is a benchmark, and no benchmark box was
created.

The `suite/mshearts16/recipe.json` entry deliberately uses the maintained
`game-preparation` schema. Validate it with:

```sh
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/mshearts16/fixed-work-9080/suite
```

This records **one preparation, zero measurement recipes**. It must not be
submitted as a qualified replay or combined with timing receipts.
