# NetHack bounded original-observer investigation, 7656

This is an incomplete investigation recipe, not a perf-suite entry.
See [the diagnostic note](../../../../re-notes/nethack-capture-stall-cause-7656-20261217.md).

Evidence lives in `scratch/runs/nethack-capture-stall-cause-20261217T7656/`.
`cost-fixture.cjs` is an authored bounded 512-MiB comparison, with separate
`cost-flat.json` and `cost-blocks.json` receipts. It is not game evidence.
The Node executable is `/home/user/.nvm/versions/node/v24.18.1/bin/node`.

`capture.cjs`, `config.json`, `runtime.json`, `load-recipe.json`, `launch.json`
and `loaded.jsonl` retain the NEW diagnostic capture's exact inputs and source
pins. `observe.cjs` records actual compiled JS bytes and Worker lifecycle, and
relocates only host output writes from the literal fingerprint paths into this
run's `outputs/`. No guest VFS/state or fingerprint is changed. Its original
module and compatible S remain at their authenticated 7524/7632 paths; do not
copy media or create another character to recover them.

The standalone maintained SHA helpers in `shared.wasm` and `unshared.wasm` recover
with `tools/full-memory-sha256-build.cjs`; their exact hashes are checked by the
maintained consumer. The actual capture uses the supported explicit
`full-memory-sha256-block-crossings-v1` policy. Every crossing retains full memory
coverage and complete fresh globals; flat full-memory endpoint hashes remain.

`capture/nethack_win32/original/load-proof.json` passes full pre-STEP admission.
`original/observer-cost.jsonl` gives bounded phase evidence through batch 147.
`watchdog.json` and `native-capture/receipt.json` retain the 180-second termination
and five-second cleanup. This scope FAILED: there is no complete original,
recording, WARP or Worker-join qualification. No stale endpoint/helper retry is
authorized by this recipe. The missing outer close receipt is a separate
run-local driver bug; its tool exit 0 does not establish capture success.

`checks.cjs` retains focused receipts and all 49 full-state checks. The new
`test/test-perf-observer-cost.js` is discovered in UNIT. The older intermediate
host-write coverage test is RED in both the current adapter and an unchanged-HEAD
observer control. Preserve both logs. `build.stdout.log`/`build.stderr.log` and
the build receipt record the separate locked Node 24 build.

All active original/native/full-state/work/lifecycle/perf-suite gates remain OPEN.
No CPU gain is claimed and no quiet box was created. Box lifecycle fields are null.
