# Deadlock original demo preparation — 2026-12-18, worker 8568

**UNREADY for performance.** No earned gameplay snapshot, verified restore,
WARP replay or CPU measurement exists. This is a preparation inventory entry,
not a runnable benchmark or support claim.

```sh
node tools/perf-suite.js validate --suite=scratch/perf-suite/deadlock-original-demo-8568
```

Expected: zero measurement recipes and one preparation. Measurement must
refuse this entry. The app ID `deadlock_demo` is an inventory label, not a
registered app or fabricated installed route.

See the [dated investigation](../../../../re-notes/deadlock-demo-8568-20261218.md)
for the single authenticated downloadable demo, original README/license,
complete installer closure and recovery recipe. Evidence is retained in
`scratch/runs/deadlock-original-demo-8568-20261218/`. Normal installation begins
at the original SETUP.EXE, followed by its genuine default installed start.

That default installation passed in original scope 1. Its created shortcut
started the game, which failed before the menu at `BWCCRegister`. The browser
private-DLL system-directory search now has a baseline FAIL/fixed PASS
regression and passing full builds. Actual game advancement after that change
is unvalidated: the reserved second run's 600-second queue expired below the
task's explicit 2.0 GB admission threshold, without starting a browser/game.
Do not count the loader regression as an original gameplay pass.

Any future gameplay measurement must first earn an owned colony construction
and its turn consequence, save an actual quiet gameplay WASNAP, verify exact
restore, then capture fixed useful WARP work. Do not replace these with an
attract screen, installer timing or invented work counters. Queue enough real
workloads before creating an authorized quiet benchmark box. No benchmark box
or performance number was produced here.
