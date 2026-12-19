# Original Quake shareware: three preparation entries

These entries intentionally validate as three preparations and zero runnable
measurement recipes. See [the family notes](../../../re-notes/quake1-shareware-family-9176-20261219.md)
for media recovery, full shared PAK identity, default settings, exact run
commands/evidence and current compatibility outcomes. No CPU/FPS is inferred
from the CLI or DOS driver's diagnostic rates.

The retained capture is pinned to Git `331d27f4bd144a6f16ade26689f5d5b7abdbd30a`
plus the owned registry overlay. In this shared dirty checkout the ordinary
preflight correctly refuses foreign FPU WIP. Reproduce the recorded
validation using its source view:

```sh
FPC1031_BASE=331d27f4bd144a6f16ade26689f5d5b7abdbd30a \
NODE_OPTIONS=--require=./scratch/runs/quake1-shareware-family-9176-20261219/source-view.cjs \
node tools/perf-suite.js validate --suite=docs/perf/recipes/quake1-shareware-family-9176/suite
```

Fresh ordinary reproduction after recovering original media (use the normal
weighted emulator lock and a new native-supervise 600-second deadline for
each command; never reuse an old controller endpoint):

```sh
node test/run.js --app=winquake_shareware --max-seconds=580 --max-batches=1000000 --batch-size=20000 --quiet-api --quiet-blocks
node test/run.js --app=glquake_shareware --max-seconds=580 --max-batches=1000000 --batch-size=20000 --quiet-api --quiet-blocks
node tools/toyvm/dos-app-run.js --app=dos_quake --seconds=580 --guest-seconds=105 --input='25:key:Escape,28:key:Enter,31:key:Enter,51:down:ArrowUp,54:up:ArrowUp,56:down:ControlLeft,59:up:ControlLeft,62:key:Escape,65:key:ArrowUp,68:key:Enter,72:key:y'
```

The retained Windows control journals and bound corrected route are the
concrete observed menu/player/Quit recipes. Use the same original settings;
WinQuake's unresolved initializer is a blocker, not a reason to run alternate
settings or claim a playable entry. Before a performance capture, admit enough
storage for the entire exact state and WARP, bind every future input, verify
snapshot restoration and complete replay, then measure fixed work on a quiet
bench box in V8 and SpiderMonkey. DOS uses the toy VM; no Win32 snapshot
recipe is assigned to it.
