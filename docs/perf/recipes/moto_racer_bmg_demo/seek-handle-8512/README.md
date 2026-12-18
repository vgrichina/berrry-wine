# Moto Racer DOS seek preparation — UNREADY (8512)

2026-12-18. See [the compatibility note](../../../../re-notes/moto-racer-seek-handle-8512-20261218.md).

Public DOS3Call seek baseline traps on an unallocated handle; fixed16-case
regression passes with CF1/AX6 and preserved cursors/registers. Related NE,
file, seek, font and callback/context controls plus locked build pass.
Original postfix passes the actual00106d0c/72f8 seek with that error, then
traps at001053e3 with a bad BP frame. The producer remains UNKNOWN.

Installation/generated shortcut/solo race/owned driving/lap/normal Quit
remain UNREADY. Exactly two originals were exhausted and closed. No external
box or timing. This is preparation only, zero runnable measurements; no
WASNAP/WARP. Recover the16 immutable original members using run-local stage.cjs
and retained MOTORACE.rar, not direct payloads or seeded state.

Recipe: scratch/perf-suite/moto-racer-seek-handle-8512/moto_racer_bmg_demo/recipe.json.
