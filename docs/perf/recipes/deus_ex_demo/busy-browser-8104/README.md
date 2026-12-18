# Recover the 8104 busy browser Training profile

This is a diagnostic route, **UNREADY** for fixed-work CPU measurements. See
[the dated note](../../../../re-notes/deus-busy-browser-8104-20261218.md).
All game input and interpreter/native observations implement or measure Win98
emulator compatibility/performance for the original Deus Ex demo.

Evidence is retained in `scratch/runs/deus-busy-browser-8104-20261218/`;
`REPORT.md`, `profile-summary.json` and `native-summary.json` index it.
The existing-schema preparation lives at
`scratch/perf-suite/deus-busy-browser-8104/deus_ex_demo/recipe.json`;
an identical retained copy is `perf-preparation.json` in the run.
`perf-validation.json` proves preparation validation and measurement refusal.

## Recover source, module and original media

Use canonical Git `951a6cbfff288bb3060a41d8e6c752a4c037fad3`, with no source
changes. Preserve shared peer WIP: the run-local `source-view.cjs` selects those
canonical tracked reads in place, rather than making another checkout or source
archive. `excluded-peer-wip.patch` and compile/runtime read manifests record the
excluded current-tree differences. Restore non-Git media by the registered
`lib/apps.js` manifest for `deus_ex_demo`; validate all 111 paths against
`media-before.json`. Do not copy media into evidence. Before/after hashes match.

Recover the retained actual tested named module directly by its SHA-256
`317315eb28507d6299aca0a4ed10d9637f48ec06c27ffd855b297290c1d95fe1`.
Fresh canonical build recovery (from the repo root, after normal board/resource
coordination) used:

`FPC1031_BASE=951a6cbfff288bb3060a41d8e6c752a4c037fad3 FPC1031_VIEW_LOG=$PWD/scratch/runs/deus-busy-browser-8104-20261218/recovery-reads flock /tmp/wine-build.lock node --require ./scratch/runs/deus-busy-browser-8104-20261218/source-view.cjs tools/build-compile-wat.js --out=scratch/runs/deus-busy-browser-8104-20261218/recovery.wasm --names`

Compare both module hashes with `module.json`; facts/index names are retained.
The actual browser module was the named output, not a snapshot-prepared wrapper.

## Recover the live route

`browser4.cjs` is the small retained driver around existing dev-server,
`profile-game-workers` and worker counter/census exports. `supervise4.cjs`
records the finite native supervision and resource guards. The existing untracked
profiler helper is retained individually as run-local `profile-game-workers.js`,
with its original path/hash in `non-git-helper.json`; restore that exact helper
when recovering a box that lacks it. Do not rerun it into
its closed evidence directory or contact its old endpoints. Start a newly named
ordinary run, with a free weighted slot, RAM admission >=2.5 GiB and disk >1.5 GB.
The old temporary Chrome profile was removed after verified closure.

Use headful Chrome with the existing explicit SwiftShader flags (for a diagnostic
WebGL context on this ops box), debug/candidates/perf/rpc-census query, select
registered Deus Ex, and normal Launch. Keep D3D32/640×480, Threads/512 MiB,
stock clock and unchanged default quality/assets. Select Training via Escape,
Down×3, Enter. Walk W2500, E200 at the unlocked door, W850 through it. Turn left
and back into the red-floor room: the command journal records exploratory turns,
S700 and S500. The primary declared corner plan is D350 then six left movements
of -200 each, 24 steps per movement. This reveals the NPC observation window and
busy foreground desk. Raw `scope4/inputs.json` records every trusted event,
actual host/guest clock and relative delta. Numbered command JSON records exact
nominal requests and before/after state. Read those instead of assuming nominal
hold duration equals actual game duration. `corner-plan.json` was predeclared;
`reverse-census-plan.json` belongs to the separate count-only reverse sweep.

Selected named screenshots retain the unlocked door, entry, red foyer, NPC-window
busy views and original exit dialog. There is no frame series. All counters and
three page+Worker CPU-profile sets remain. `analyze.cjs` recovers the named
profile summary from raw profiles/facts. Its command bounds acknowledge CDP
start/stop skew; use actual counter deltas as the work denominator.

Normal exit was Escape, Up (wrap to Exit), Enter, Enter Yes. Scope4
`natural-exit.json`, `stop.json`, `closed.json` and native4 receipt prove
program exit, memory release, worker retirement, no forced stop and no leaks.
Scopes1–3 are retained failures and are not target profiles.

## Native code and future fixed work

Native recovery uses existing `tools/wasm-native.js`, actual named module,
`--index=1655 --engine=v8` and `--engine=sm`, with documented
`OBJDUMP=/usr/bin/objdump` and `--out` for unique native blobs. Both finite
captures passed; `native-captures2.cjs` and native2 engine receipts retain exact
commands. V8 15.7.57 TurboFan and SM C158.0 Ion are x64 baselines, not ARM64/M1 or
an optimization A/B. The first capture failed default objdump discovery and its
separate exit1/no-leak receipt is preserved.

No new WASNAP or WARP was earned. For future strict capture, create a **new original
seed** with every future input predeclared identically before original and restore.
Use existing ctl/snapshot/replay tools; pass strict state/API/PNG comparison without
HOST masking. Preserve old 8064 snapshots unchanged. Only then may a concrete
>=about1% candidate proceed to quiet-box fixed-work CPU instructions:u and both
engines' native comparisons. Do not infer a gain from this shared-box profile.
No benchmark box was created here: id/state/expiry/stop receipt are all null.
