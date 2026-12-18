# ut348_demo: exact D3D texture hash validation

D3DTex6644, 2026-12-15. **Historical recovery only; current-source qualification failed and no optimization was adopted.** See [dated findings](../../../../re-notes/d3d-texture-exact-6644-20261215.md). Partial mip/region upload remains OPEN, including unanswered clarification5238.

Origin/main62f95dfd9 changes texture-cache/diagnostic/attachment state and global/function layout. These old-source snapshots cannot be promoted to it. The original-corpus gate fails; fresh finite producers and all current-source functional/quiet gates are required. No recipe.json, recovery.json or canonical current-source suite is published here. The exact candidate and historical receipts remain in the ignored run; only documentation is published. Partial mip/region upload remains OPEN.


This recipe runs original guest code inside Wine Assembly. It uses no Wine reference, guest executable edits, metadata edits, counter masks or shortened windows. D3D original software checkpoint: ut-d3d.wasnap (batch580); complete null600..1200 corpus: ut-null-window.warp.gz.

Evidence root: `scratch/runs/d3d-tex-20261215T6644/`. Historical current6 comparison source is bd14661c07223493588aff45a5fb5a794cf2144b, with only the function9564 hash change for V and an entry NOP for N; complete current6 module SHA pins are in the dated findings. Current6 qualification is incomplete and superseded; no current6/current7 CPU result exists. Original checkpoints retain their own source identity. Keep their named source module and snapshot twin; prove complete non-code/function-local compatibility before a cross-build replay. Never edit META.

All compiler, guest, snapshot and full-state phases acquire ALL3 emulator locks and the RAM/disk guards sampled every250ms. Use Node24, finite native supervision and both stream EOF/descendant-absence checks. Build uses `flock /tmp/wine-build.lock bash tools/build.sh`. These commands describe work to run only after admission, not permission to overlap another worker.

## Original producer

Window 600..1200; fresh GL checkpoint attempt580+19. The original D3D boot used580+100 and actually saved580; its original job is retained verbatim. Software establishes rendered gameplay; the null executor supplies the paired original WARP corpus. GL uses `--gl-gps=software|null`; D3D uses `--d3dim-renderer=software|null`. Renderer selection is private to the run, never an app default change.

The immutable per-route `plan.json`, `game.json` and comma-delimited `input.txt` retain the exact arguments and private renderer override. The arguments below are the fresh GL software control. The original D3D null producer is pinned separately by `job-ut-null-capture.json` (source c36f3288d), with `original.snapshot.wasm` and its named twin; do not substitute the unused later D3D preparation plan. Initial GL invocation:

```text
--no-build
--wasm=/home/user/wine-assembly/scratch/runs/d3d-tex-20261215T6644/current4-control.named.wasm
--app=ut348_demo
--quiet-api
--quiet-blocks
--no-close
--branch-clock
--entropy-seed=42
--screen=640x480
--stuck-after=0
--present-frames=600
--input-file=/home/user/wine-assembly/scratch/runs/d3d-tex-20261215T6644/routes/ut-gl-software/input.txt
--batch-size=200000
--clock=service
--cpu-blocks-per-second=15000000
--args=DM-MorpheusDEMO -window
--gl-gps=software
```

Boot with `--snapshot-save=580+19:<new-owned-run>/start.wasnap --snapshot-save-exit`, a genuinely fresh finite producer and a named start PNG. Inspect the software PNG for world/HUD before admission as gameplay. Restore with the identical arguments/module and `--snapshot-load=<...>/start.wasnap`; complete the original window through batch1200. A failed/UNKNOWN process scope is closed permanently; use a separate fresh scope for any authorized investigation.

## Qualification and recovery

Preserve unique original START/native END WASNAPs, selected start/end PNGs, WARP segments and transport/global-boundary manifests, input, module pins and exact source patch. The per-route `pmu-plan-current6.json` identifies authentic segments and full-window denominator. The strict replay must reach original END/FULL/GHASH with every crossing and full memory/all mutable global endpoints, plus raw IEEE FP state (the replay rejects NaNs). Live software C/V/N must match original PNG md5, GPS/API/block counts, full meaningful guest/global/FP/host state. Shared-heap physical authority identities use only the maintained complete bidirectional importer-validated bijection, with every backing byte and unknown field significant.

All six fresh current-source functional gates must pass before any new measurement box is allocated. The authenticated WARP-only closure runs on an owned quiet `wine-bench-d3d-tex-6644-*` box. Record actual Node/V8/tier, PID/start, five-byte FIFO ACKs and enabled intervals for at least three interleaved C/V/N repeats. Compare gain with null/noise and reject any game slower by more than1%. Retain V8/SpiderMonkey native captures. Backcopy every unique artifact with SHA verification before verified archive and retain expiry/stop receipt.

## Historical recovery limits

The per-route original plans and qualification receipts live under `scratch/runs/d3d-tex-20261215T6644/routes/`; UT D3D also has root-level original receipts. Current6 plans retain each original source/module, START/END, WARP segments, input and transport/global-boundary manifests. They are historical metadata, not current-origin qualification. No generated `suite-current6` recovery path or final JSON should be assumed to exist.

Closed original artifacts are byte-recoverable through the root `closed-*-recovery.json` manifests and per-route closed-host manifests. Restore dependencies in manifest order, verify complete decoded bytes/SHA/EOF before use, and keep original source identities. Use only a complete actually validated historical suite if present; never infer validation from a prepared directory. Reacquire missing registered game media. For changed production layouts, earn genuinely fresh finite producers instead of editing META or reinterpreting old state.

Historical capture-only capsules actually exist at `scratch/runs/d3d-tex-20261215T6644/suite-current4/{ut-d3d-null,ut-gl-null}/suite/ut348_demo/`. Each route has a separate `validation-pass.json` one directory above `suite/`, recording one validated recipe, zero preparations and `targetMet:false`. This validates original capture/recovery metadata, not current-source behavior or CPU performance.

Restore closed-manifest dependencies first. In each capsule, use `recovery-files.json`: resolve every `recoverySource` relative to the repository, verify exact bytes/SHA, and link it at the listed relative path beneath a fresh destination. Keep the original module/source identity. Under ordinary ALL3 admission, validate that recovered historical capsule with `node tools/perf-suite.js validate --suite=<destination-parent> --required-apps=ut348_demo` using its pinned tool/source context. Do not copy its success to changed origin/main.

## Reproduce a historical module

Inspect the archived `stage5.cjs`, `current4-control-source.json`, `current4-variant-source.json` and `current4-modules.json` under the evidence root; do not rerun the whole script into occupied output paths. Current4 uses Git `c6c8aee8a0a0c2582c0de85ba475e87955518a44`. Original producer plans may name earlier control modules, which must retain their separately recorded Git pins. The later current6 build recipe is not a replacement for an original producer module.

Use Node24 and the pinned Git-reading `source-view.cjs`, excluding every physical foreign modification. Compile the selected original source config with `tools/build-compile-wat.js --out=<fresh-owned-output>/control.wasm --names`; then apply `lib/snapshot/wasm-state.prepareModuleBytes` to the named module for the snapshot API. V uses only the exact retained hash patch. Historical N inserts opcode0x01 after function9564 local declarations and re-encodes only the code section, as recorded in stage5; cross-build qualification must report entry-nop-control. Verify full output SHA against the original plan/module pins before reuse. An original-source reproduction mismatch requires investigation or a genuinely fresh producer, never an edited snapshot META. These instructions recover historical evidence and do not qualify changed origin/main.
