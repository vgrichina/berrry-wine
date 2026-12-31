# Current-main build after the Delphi upstream merge

Source `b619d8e16a93dcf2928894ffb29e6b53e6299af1` passed the unchanged Node 24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` with an actual recorded exit 0. The earlier foreground attempt ended with tool SIGTERM 143 and is preserved as an unaccepted attempt. Build budgets and gates were unchanged.

The current compiler facts authenticate 168 inputs. All 196 canonical frontend pins match the published Git objects and physical files. Tail module: 3,008,697 bytes, SHA-256 `d4a4daade2724ee132d445a72035eafa03a4452a3d394d89bfde3266e0874ac8`. Compatibility module: 3,011,788 bytes, SHA-256 `0a0fba1b4026a14b26f94be2a510e215628c0c10523c09da1fd20437684da089`.

`test/test-delphi-fold.js` passed on both shipped modules. `test/test-delphi2009-fold.js` skipped on both because the local Verminest executable is absent; these skips are not passes and establish no Delphi 2009 game correctness. No performance measurement or guest run was performed for this build. Fresh Tier A gameplay may bind the new modules; earlier frozen `238e` runs remain evidence for their tested source only.

Evidence: `scratch/runs/P0-after-delphi-upstream-20261231T2326/`, including actual build exit, focused results, source binding and retained modules.
