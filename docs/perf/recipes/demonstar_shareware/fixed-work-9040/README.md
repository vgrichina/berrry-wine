# DemonStar 4.04 shareware — UNREADY preparation

`suite/demonstar_shareware/recipe.json` is a maintained perf-suite **game-preparation**, not a measurement
recipe. Validate with:

```sh
node tools/perf-suite.js validate --suite=docs/perf/recipes/demonstar_shareware/fixed-work-9040/suite
```

The local app is `demonstar_shareware`; media recovery and licence limits are in
[the investigation note](../../../../re-notes/demonstar-corpus-perf-9040-20261219.md).
The ordinary registered browser route reaches LEVEL01, score0→200 and normal
Quit. The maintained snapshot system has no browser save/load entry point.
No CLI gameplay/snapshot route was tested within this task's two fresh scopes;
there is no eligible WASNAP/WARP pair or fixed-work replay denominator.

The useful intended work is LEVEL01 firing against enemies with score consequence
and nonzero presentation events. A future CLI task must establish that route
under unchanged settings/audio and `--branch-clock`, choose exact start/end
boundaries before capture, then use `tools/snapshot-verify.js` and maintained
WARP/replay to compare APIs, presentations, PNG, complete memory and every mutable
global. A refusal outside the documented non-hermetic list is a snapshot bug;
do not hop batches or disable audio. Seven wall seconds of browser input do not
supply guest time or fixed game work. No attempted window was shortened here.

No CPU result or benchmark box exists. Queue quiet-host measurements only for
at least three qualified games or a complete A/B.
