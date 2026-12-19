# WinQuake device palette9288: UNREADY performance preparation

The general device-palette API repair passes1133 authored checks and a real
Node24 locked53-gate full build. One original WinQuake -dibonly run reaches START,
walks, fires25→23 and quits normally. Exact colors remain UNREADY: source235 is
absent from the physical palette, causing2/10/9 nearest-color approximations in
three276480-pixel synchronous samples. Renderer versus physical backing agrees
at every sampled pixel. Default SciTech READ32 is separate.
See the [investigation](../../../../re-notes/winquake-device-palette-9288-20261219.md).

This suite contains one game-preparation and **zero runnable measurements**.
Final tested closure: Git9484ee74a481f697e5fc96bf9ffc1bc225ffff16 plus publication-owned.patch in
scratch/runs/winquake-device-palette-9288-20261219; all163 input hashes verified.
Final canonical module SHA256:d03daa3de54a27fd06faaf67ee8773b16ed41adba81c43d7db95a7d39c61f9f6.
The sole original run used the earlier d7d3461da283b0218c84b88cf8e2e1e5f99a00580c3a737a1f5cd0c1a67f6392 module; all five owned
source/test blobs are identical, and incoming changes concern D3D8/9 adapters only.
Recover from Git plus the exact patch/normal build; no output module copy was made.
Original nine-member ZIP/shared PAK recovery remains documented by9176.

Validate with the pinned Git-plus-owned source view, excluding shared foreign WIP:

```sh
FPC1031_BASE=9484ee74a481f697e5fc96bf9ffc1bc225ffff16 \
PALETTE_OVERLAY=publication-overlay.json \
NODE_OPTIONS=--require=./scratch/runs/winquake-device-palette-9288-20261219/source-view.cjs \
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/winquake_shareware/device-palette-9288/suite
```

No snapshot, WARP, full equivalence or CPU/FPS exists. Future work requires a newly
authorized original scope, a demonstrated causal repair for the missing color,
and the full storage admission for complete memory/globals/host state plus WARP.
Save a maintained snapshot with a bounded quiet slide at an observed world batch;
translate subsequent ordinary input from that actual batch. Verify the exact twin
with snapshot-verify.js, all complete WARP segments and terminal Quit continuation.
No partial-state, asynchronous screenshot comparison or at-exit substitute.

The completed original input plan/actual journal is retained in9288. Its port19288
is permanently closed; no command here authorizes contacting it or relaunching.
Keep registered defaults and documented-dibonly only, ordinary balanced input,
finite600s native supervisor, weighted emulator/build locks, >2.5GB available RAM,
and >1.5GB actual disk including full output peaks. No patches/config seeds/guard
suppression or Wine reference. Source and current build identities must agree.

Only an exact snapshot/WARP/equivalence recipe can become runnable. Queue a decent
repeated V8/SpiderMonkey batch before using an assigned quiet wine-bench-* box;
retrieve/verify evidence before archiving/stopping under an independent finite
watchdog. Record CPU/cores/engines/module, box times and stop receipt. No box was
created in9288; all box fields are null.

Final host-only incoming9484ee74a was checked:1133/0,544pixels and fifth fullbuild53/53+budgetPASS. Module and entire facts remain byte-identical to the fourth build. No null-GPU flag was enabled; no second original.
