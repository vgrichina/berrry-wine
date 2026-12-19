# Anno 1602 original demo: ship movement, task 9104

**UNREADY for performance measurement.** Original demo gameplay, visible ship
movement and normal application Quit are proven. The maintained gameplay
snapshot verifier passes. No quiet headful browser sample or CPU measurement
exists. This is one preparation entry, not a measurement recipe.

See the [dated gameplay/media note](../../../../re-notes/anno1602-gameplay-fps-9104-20261219.md).
Evidence is in `scratch/runs/anno1602-gameplay-fps-9104-20261219/`.
Current main `1cd418023` contains the data-only callback-review build repair;
its runtime module/facts/map are byte-identical to the discovery build at
`621fb28ccfae1eec31fd2ae65c6e6d946828e6c8`. No emulator behavior was changed.

Declared work is **474..796**, 322 batches, branch clock, 20,000 blocks per
batch, default service clock (5,000 blocks), default audio/calendar, 800×600,
software DirectDraw. The selected ship Seacloud turns and moves north from
about (320,306) to (300,215). This is a fixed amount of guest work, not FPS.
`input.json` is the complete earned plan, including menu history and the
future water press/release at 474/476. Use its **identical string** for source,
verification and capture. Do not remove old inputs or append a new plan to a
retained seed: the saved HOST/run-loop state includes the whole plan.

`gameplay.wasnap` was earned at exactly 474 from an ordinary original-game
boot. SHA-256: `0aa04e34c767c10ef064512c1b6b5832c8702e4bcbf0f842e5d25af50de71744`.
The maintained verifier passes 25 chunks, complete memory, all 5,154 mutable
globals in each of seven instances, all 21 host parts, 6,831 guest import
crossings, round trip and equal A/C PNGs. The end image was personally viewed
and is byte-identical to the independently earned interactive end image
(SHA-256 071e48faafb0c953aec609dad5ab7fbe8d7a739c1abc7c2b35fc234b099d5b43). No memory-only or
translation-region exemption was used.

For this checkout, the retained exact commands are `earn-command.json`,
`verify-command.json`, `route10-command.json` and `capture-command.json`.
`launch.cjs` uses maintained native supervision, slot 2 without waiting,
600-second deadline and an unchanged 1,510,000,000-byte free-disk guard.
Check the current fleet cap, available RAM and free disk before a fresh scope.
Never reuse a closed scope's control endpoint.

```sh
NODE24=/home/user/.nvm/versions/node/v24.18.1/bin/node
RUN=/home/user/wine-assembly/scratch/runs/anno1602-gameplay-fps-9104-20261219
# Fresh verification only; the retained verification has already passed.
"$NODE24" "$RUN/launch.cjs" verify-handoff "$NODE24" tools/snapshot-verify.js \
  --out="$RUN/verify-handoff-new" --from-snapshot="$RUN/gameplay.wasnap" \
  --reuse-from-snapshot --at=474 --k=322 --timeout=170 --gzip-reports -- \
  --exe="$RUN/1602.exe" \
  --vfs-tree=test/binaries/win98-games-a-d/Anno1602-demo-SW/extracted \
  '--cwd=c:\\' '--exe-guest-path=c:\\1602.exe' \
  --dll-seed=test/binaries/win98-games-a-d/Anno1602-demo-SW/extracted/Maxnet.dll,test/binaries/win98-games-a-d/Anno1602-demo-SW/extracted/Maxsound.dll,test/binaries/win98-games-a-d/Anno1602-demo-SW/extracted/Language.dll,test/binaries/win98-games-a-d/Anno1602-demo-SW/extracted/smackw32.dll \
  --no-build --wasm="$RUN/fixed.wasm" --quiet-api --quiet-blocks \
  --branch-clock --batch-size=20000 --screen=800x600 --max-batches=1000000 \
  --max-seconds=580 --stuck-after=0 --live-present --input="$(cat "$RUN/input.txt")"
```

The `1602.exe` alias is a hardlink to the original EXE, used only for reads. It avoids the
registered browser-manifest dependency when mounting the complete original
tree through supported CLI VFS flags. It is not a patched executable. Do not
edit either name in place. Recreate it with `ln` only after verifying the
original hash from the dated note. On another machine, re-earn a seed from
that machine's admitted source/configuration instead of rewriting fingerprints.

Validate the preparation with:

```sh
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/anno1602_demo/gameplay-9104/suite
```

## Quiet headful laptop handoff

The shared ops Xorg display is not a qualifying target. No GPU identity or
browser timing is inferred from its four AMD EPYC vCPUs or CLI batches.
No benchmark box was created; replay-only quiet boxes may not receive the
repository or game tree.

First restore the original 456-file tree and generate its registered manifest
with the maintained command below. It requires **2 GiB free**, which this ops
checkout has not met. Preserve that guard. Build current main with Node 24
under the normal build lock. Record exact Git/owned overlay, module SHA,
manifest/media hashes, browser/version, CPU, actual GPU/driver, renderer/backend,
800×600 game resolution, canvas/window/DPR, audio settings and machine load.
Use the actual browser's GPU diagnostics; do not infer a GPU from a VM model.

```sh
node tools/gen-win98-games-a-d-manifests.js --only=anno1602_demo
# Start the maintained local dev-server by the repository's normal procedure.
RECIPE=docs/perf/recipes/anno1602_demo/gameplay-9104
# Use a fresh, absent gate path and evidence directory on the laptop.
CHROME=/path/to/real/chrome node tools/profile-web-frames.js \
  --app=anno1602_demo --headful --query='?debug&perf' --seconds=30 --warmup=8 \
  --guest-script='gate:/absolute/laptop/run/ready@480' \
  --present-log=/absolute/laptop/run/presents.json \
  --sample-eval="$(cat "$RECIPE/sample-start.js")" \
  --report-eval="$(cat "$RECIPE/sample-end.js")"
```

While the gate waits, use the maintained browser controls and current screenshots
(or the visible page) to follow New Country → Start Game → default name/Return
→ red flag. Select the actual player ship, give a far-water left-click order,
allow at least ten seconds of gameplay warmup, and then create the gate file.
Release any frozen control state before opening the gate. If driving by hand,
enable user input through the maintained controls. Declare the next 30 seconds
as the active movement/turning interval. During it,
issue ordinary left-click orders to different open-water destinations before
the ship arrives; record actual times and points. Verify selected start/mid/end
images show continued movement/turning, not a menu, loading or idle sea. Right
click is Cancel. If activity or machine quietness is not established, reject
the sample rather than quote its timings. Do not change audio/render settings,
arm instruction/hit tracing, set a CPU-rate lever, or use SwiftShader/headless
numbers for the requested result.

The existing profiler writes raw present timestamps by source and page rAF
statistics. The two small sample expressions use `WinePerf.snapshot()` and a
rAF observer to retain actual per-interval deltas, elapsed milliseconds and
snapshots. Start/end browser performance timestamps and the actual counter
window length are retained; admit only intervals covered by the observed active
window, including any delayed report. The printed `report-eval` JSON includes raw rows, median and p10
(floor((n−1)×0.1) in sorted samples). Preserve it with the profiler log and raw
present log; retain real interval durations because timers can stall.
Report **actual PRESENT/s** and **page rAF/s** separately. The HUD's `guestFps`
is a present rate, not application FPS. Anno has no validated logical-frame
counter registered here, so **application FPS remains null/unmeasured** unless
an authoritative application counter is independently established. Neither
page rAF, CLI batches nor WARP CPU time supplies that missing metric.

## Complete WARP attempt

The sole recording scope ran 06:16:20..06:26:23 UTC on 2026-12-19, with
complete effects, all import/export synchronization and the same full plan.
Its predeclared 600-second runtime deadline caused SIGTERM; after the unchanged
three-second grace, the remaining recorder child received SIGKILL. Native
status is 143, no tracked leaks, no disk trigger; minimum free space was
1,902,800,896 bytes. Only START 474 was emitted. END 796 and the finalized
transport manifest are absent. The emitted files are incomplete recording
evidence; gzip transport integrity alone would not qualify the missing window.
No replay, second capture, shorter window, CPU-rate adjustment or benchmark box
was attempted. `capture-status.json` and the native receipt retain this outcome.
This is a recording feasibility blocker, not a gameplay compatibility failure.
