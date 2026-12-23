# LF2 observer repair: recovery

Outcome: 90 original-snippet controls and 50 maintained observer assertions
pass; completed ordinary-update provenance remains unqualified. No fresh
original or combat/profile measurement was run. Read the
[finding](../../../../re-notes/lf2-completed-update-observer-20261223.md).
Evidence: `scratch/runs/P1-lf2-completed-update-observer-20261223/`.
This archive does not authorize another native/game scope.

Read-only byte verification, requiring no Wasm or guest execution:

```sh
node docs/perf/recipes/little_fighter_2/completed-update-observer-20261223/static-check.cjs \
  test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe
```

The helper SHA-gates the original PE, checks imports/scheduler, terminal,
pause/single-step, menu and load-skip bytes, and nine known primary calls.
It deliberately returns `completedUpdateObserverQualified:false`.
Static bytes alone do not prove interprocedural completion.

Recover stock media using the [stock recipe](../stock-gameplay-20261223/README.md).
Do not replace an inode shared with other work. Installed bytes match the
prior stock inventory and the registered v1.9 target. The coordinator's
stock-2.0 task requirement was erroneous and has been corrected; retain the
v1.9 payload rather than downloading a different version. Marker semantics
remain open. Module SHA and source authority are recorded
in `recovery.json` and the run's `compiler-equivalence.json`. Rebuild from
the pinned Git compiler source with the pinned Node only if that retained
module is unavailable; authenticate actual compiler reads before use.
Do not use the dirty physical build or a mixed source view.

`authored-sources.patch` archives only this task's new run-local scripts as
additions, not a source-tree snapshot. Apply/recover them into the named
run directory only when investigating the record. They depend on the
retained prior LF2/Diablo preparation metadata named in `authenticate.cjs`,
and the maintained source-loader/native supervisor from pinned Git.
Prior metadata and source recovery are in the
[earlier recipe](../logical-cadence-profile-20261223/README.md).
The scripts contain this expired roster/guardian and the original finite
deadline: **do not rerun these launchers**. A successor needs a new grant,
current ownership/floors/guardian and a new bounded scope. Never contact an
old endpoint or reuse the earlier failed `prove-counter.cjs`.

The run retains every failed fixture variant as a patch and all step traces.
`focused-initial.patch` is the first passing direct-instance control;
`focused-matrix-failed.patch` and `focused-matrix-fixed-failed.patch` preserve
the two authored failures; the boundary/candidate patches preserve subsequent
passing variants. The final source is in `authored-sources.patch`.
`focused-traced-steps.jsonl` and `focused-traced-maintained-steps.jsonl`
are the final pre-assertion traces. Maintained test counts are assertions,
not additional original game runs.

Useful original listings can be recovered with published
`tools/disasm_fn.js`: start `41d690`, count 7000, `--linear` (routine ends
at `42415d`; later text belongs to other routines); terminal-focused start
`4208b3`, count 4200, `--linear`. These are static disassembly commands,
not original-game execution. Raw PE checks use file mapping, never a live
guest memory patch.

Each scope's directory contains preflight, actual CLI/native/watch joins,
gzip logs and physical closure. `closure-verification.json` verifies all
retained streams by whole decode and rechecks owned process groups, TMP and
leases. `result.json` is written last. No accepted ORIGINAL, measurement plan,
performance entry, fresh FULL build, box, or ordinary Quit is claimed.
