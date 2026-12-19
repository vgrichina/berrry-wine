# DemonStar shareware CLI preparation 9056

**UNREADY — no runnable fixed-work measurement capsule.** The one CLI discovery
run failed at batch2656 with `MIDI SysEx transport unsupported: internal TinySynth
unavailable`, before a title or LEVEL01 screenshot. This preparation is distinct
from [9040](../fixed-work-9040/README.md). It does not replace its browser evidence.

Evidence: `scratch/runs/demonstar-cli-fixed-work-9056-20261219/`.
Detailed outcome: [9056 notes](../../../../re-notes/demonstar-cli-fixed-work-9056-20261219.md).
The `suite/demonstar_shareware/recipe.json` deliberately uses
`kind: game-preparation`; validation must count zero measurement recipes.

## Recover and reproduce the blocker

Keep the original installer and complete normal-installed tree at the stable
ignored paths in `lib/demonstar-shareware-files.json`; use
`node tools/recover-demonstar-shareware.cjs --check` to verify all17 files.
The original installation/evaluation began2026-12-19. Preserve its deadline;
this recipe authorizes no reinstall, clock/trial reset, imported registry/save,
download, settings change or audio disable.

The actual source was Git `c2579b2f80eefc7e0eb8a85a99424bb4efef0af9`, no code
overlay. The retained `source-view.cjs`, `base.txt`, `build.cjs`, compiler facts
and provenance describe recovery from Git without copying a source tree.
With Node24 first on PATH, the recorded build was:

```sh
FPC1031_BASE=c2579b2f80eefc7e0eb8a85a99424bb4efef0af9 \
NODE_OPTIONS="--require=$PWD/scratch/runs/demonstar-cli-fixed-work-9056-20261219/source-view.cjs" \
flock /tmp/wine-build.lock node scratch/runs/demonstar-cli-fixed-work-9056-20261219/build.cjs
```

The retained build helper refuses overwriting evidence; future reproductions
need a new owned output directory and current canonical source review. Exact
tested module SHA-256:
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
The route command, inside the retained finite native supervisor and emulator
slot1 lock, was:

```sh
node test/run.js --app=demonstar_shareware --no-build \
  --wasm="$PWD/scratch/runs/demonstar-cli-fixed-work-9056-20261219/fixed.wasm" \
  --quiet-api --quiet-blocks --branch-clock --wall-clock-ms=1797654883560 \
  --batch-size=20000 --max-batches=10000000 --max-seconds=580 \
  --stuck-after=0 --control=19056 --frozen --no-close
```

The native wrapper also set `WINE_REGION_MAP` to the coherent retained
`fixed-map.js` and the Git source-view preload for every child. The calendar
value above is the historical launch's real date, not permission to backdate a
future run: future authorized work must preserve the ongoing evaluation period.

Maintained control sequence: `tools/ctl.js -s :19056 step 100`, PNG;
`step 1000`, PNG; inspect the images; `step 10000`. There were no game inputs.
The last step failed at batch2656; its subsequent PNG refused connection.
The session is terminal: do not contact its endpoint or run an unchanged retry.

## What remains

A maintained CLI MIDI receiver with real semantics must exist before another
ordinary gameplay route can be qualified. Then choose observed useful LEVEL01
fixed boundaries and presentation denominator before capture, earn a bounded
quiet snapshot, prove same-input restore with `tools/snapshot-verify.js`, and
retain the complete supported WARP END/transport plus exact API/presents/PNG/
full-memory/all-mutable-globals comparisons across every instance/thread.
No such capsule, functional equality or CPU result exists in9056. Queue final
CPU/instructions only with at least3 qualified games or full A/B on a quiet
`wine-bench-*` box. No box was allocated here.
