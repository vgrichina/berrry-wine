# Moto Racer original installer copy repair — preparation only

2026-12-18. See [the compatibility note](../../../../re-notes/moto-racer-copy-eof-8424-20261218.md)
and `scratch/runs/moto-racer-copy-eof-8424-20261218/copy-proof.json`.

The task-private Win16 call32 repair passes deterministic baseline-FAIL/fixed-PASS
and the original installer copies all 246784 uninstaller bytes exactly, advancing
past Error101 to 96%. The post-fix scope received external SIGTERM before the
installer completed; sender unknown. Installation, solo race, owned driving,
progress and normal Quit are unverified. No next emulator blocker is established.

`scratch/perf-suite/moto-racer-copy-eof-8424/moto_racer_bmg_demo/recipe.json`
is an UNREADY preparation entry: zero runnable measurements, no snapshot/replay,
no performance numbers. Recovery uses the retained original RAR and run-local
`stage.cjs`, which verifies all sixteen source hashes. No payload shortcut.
