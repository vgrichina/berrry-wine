# Moto Racer font callback preparation — UNREADY (8464)

2026-12-18. See [the compatibility note](../../../../re-notes/moto-racer-font-enum-8464-20261218.md).

GDI.330 has a real Win16 callback adapter and authored public coverage including
independent receiving DS. The earlier original postfix enters the callback,
then exits on C0000094 in block007300d2. The final receiving-DS correction has
no original retest: the two-scope cap is exhausted. Installation, generated
shortcut, solo race, driving, lap progress and normal Quit remain UNREADY.

`scratch/perf-suite/moto-racer-font-enum-8464/moto_racer_bmg_demo/recipe.json`
is preparation only: zero runnable measurements, no gameplay snapshot or WARP,
and no CPU timing. Recover the unchanged sixteen original members through the
run-local stage.cjs and retained original MOTORACE.rar.
