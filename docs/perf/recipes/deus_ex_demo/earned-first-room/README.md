# CPU8064 earned first-room preparation

Evidence: `scratch/runs/deus-ex-cpu-8064-20261218/`. No demonstrated gain or
accepted measurement. The schema-valid preparation is `suite/deus_ex_demo/`
inside that run; `perf-suite run` must refuse it. No historical owner M1
measurement is relabelled as this run.

This recipe runs original guest code inside the Win98 emulator. Normal input
earns the room. No game patches, console cheats, snapshot edits, quality
changes or Wine reference runs are used.

## Recover the exact source and inputs

Use tracked source at `4152cce28d61613c7016ef59574ac4d2845124d4` in the shared
main checkout. The retained existing `source-view.cjs` reads that Git for
tracked build/runtime inputs, excluding all unadopted physical peer WIP; its
owned-source set is empty. Preserve peers and use the build lock. Recovery:

```sh
FPC1031_BASE=4152cce28d61613c7016ef59574ac4d2845124d4 \
  flock /tmp/wine-build.lock node --require ./scratch/runs/deus-ex-cpu-8064-20261218/source-view.cjs \
  tools/build-compile-wat.js --out=NEW_OWNED_RUN/control.wasm --names
```

Compare the named module against SHA-256
`317315eb28507d6299aca0a4ed10d9637f48ec06c27ffd855b297290c1d95fe1`.
`actual-module.json` pins the maintained `prepareModuleBytes` twin actually
executed by snapshot sessions. `compile-reads.*.json` lists the162 tracked
inputs. `excluded-peer-wip.patch` documents exclusions, not an adopted patch.
Git is the source archive; there is no source-tree copy.

`media-before.json` hashes all111 registered original/support inputs. Recover
missing files on demand from the app registry's source URLs; do not duplicate
full media. `DeusEx-browser.ini` comes from the maintained app-file INI merge
with `iniSetForHost(item,'browser')`. The retained file and its two **exact
absolute** VFS-mount arguments belong to the snapshot fingerprint. Keep them
when restoring; never repair a mismatch by editing META.

## Earn and resume

`earned-route.txt` retains observed ordinary keyboard/right-click input
batches; `earned-route-and-turn.txt` adds the16 future relative moves.
`earned-software-scope/receipt.json` records actual producer arguments;
`null-producer-command.json` records the separately booted null route.
Training world, unlocked door and room PNGs were personally inspected.

Common arguments are `--app=deus_ex_demo --no-build --no-threads
--batch-size=200000 --clock=batch --tick-ms-per-batch=25 --branch-clock
--entropy-seed=42 --screen=640x480 --repaint-every=10 --stuck-after=0
--quiet-api --quiet-blocks --no-close`, the pinned named WASM, both retained
VFS mounts and `--d3dim-renderer=software` (or independently earned `null`).
Retain the original detail/decals/sound/framecap settings. Admit ordinary
weighted locks, RAM/disk guards and finite native supervision before running.

The saved checkpoints are `earned-room.wasnap` and `earned-null.wasnap`, both
batch1600. Do not cross renderer fingerprints. `turn-fresh-command.json` and
`null-profile-command.json` record fixed1600..1920 continuations. The original
controlled save has no future input queue; a requested input file is a real
run-loop change at restore. No endpoint of any closed scope may be reused.

## State and measurement limits

`software-verify-command.json` is the maintained verifier invocation using
`--from-snapshot`, `--reuse-from-snapshot`, gzip reports and exact reference
capsules. Its overall verdict is **FAIL**: A/C full endpoints/pixels match,
but round-trip `HOST/run-loop` differs only at `inputArg`/`scheduledInput`
because the16 future moves were added after saving. `A-end.wasnap` remains
the raw base for `C-end.wasnap` and its payload; the original room save is
the base for `S2.wasnap`. Keep these dependencies and absolute paths intact.
`recovery.json` lists unique retained files, hashes and source/route recovery.

The named Node20 profiles and all-thread histogram are diagnostic only. Native
V8 15.7.57/SpiderMonkey C158.0 captures pin the actual prepared module, not a
variant or the owner's ARM64 browser. Integer dispatch is the largest pool;
no exact ≥~1% change was established. No WARP or quiet timing batch was started
for a speculative/subthreshold candidate. No box exists; all box lifecycle
fields are null.

A future measurement needs its genuine busy-room route, a checkpoint already
containing the exact future schedule, complete maintained state verification,
an authentic fixed-work WARP and strict before/after PNG/API/GPS/block checks.
Only then can a justified change enter a quiet ephemeral retired-instructions
A/B with actual V8/SpiderMonkey native captures. This preparation supplies no
permission to substitute a lighter route, old measurements or edited metadata.
