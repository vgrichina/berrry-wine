# Settlers III live launch repair, 8248

UNREADY: original gameplay, responsive owned action, normal game Quit, gameplay WASNAP/WARP and restore verification are pending.

See [the live fault note](../../../../re-notes/settlers3-live-fault-8248-20261218.md). Actual preparation entry: `scratch/perf-suite/settlers3-live-8248/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-live-8248`.

Reuse the unchanged original 81-file package and source ZIP described in [8136's intake](../intake-8136/README.md). Archive SHA-256: `f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`. Normal browser setup with default ThreadsAuto/clocks reaches original FileConverter and s3Demo children. Six generic decoder/SEH repairs have live causal evidence, focused baseline FAIL/fixed PASS and locked full builds. All six pass their original causal faults; scopes14/15 reach a later zero-entry trap. The retained owning-CPU predecessor is 0x7b6b40 (live RET); the cause of the zero target remains OPEN. This worker publishes the six proven repairs under the coordinator’s bounded handoff. No gameplay or normal Quit is verified yet. Fresh private loopback recovery recipes and retained modules are in `scratch/runs/settlers3-live-8248-20261218/`.

Only after verified gameplay should a snapshot be saved, restore-verified and paired with fixed-work WARP evidence. No benchmark box or performance number.
