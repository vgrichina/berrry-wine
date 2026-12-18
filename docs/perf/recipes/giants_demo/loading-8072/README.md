# Giants support8072 unready recovery

**UNREADY:** original Loading Giants only. No gameplay, movement/attack evidence,
snapshot, WARP, CPU measurement or emulator fix was earned. The ignored entry is
`scratch/perf-suite/giants_demo/recipe.json`, kind `game-preparation`; the maintained
loader accepts it only with `allowPreparations` and refuses measurement.

The [dated investigation](../../../../re-notes/giants-loading-8072-20261218.md)
records the archive close/zero-handle reads and the uncertainty about their cause.
This is original guest execution inside a Windows 98 emulator, inspected through
API traces. No guest modifications, disassembly, clock/quality workaround or Wine
reference behavior is part of recovery.

Use Git source `e0cb27cbed41026f88f371d0ac07a9df47989e9d` in the shared main
checkout. Its compiler/host code equals `4152cce28d61613c7016ef59574ac4d2845124d4`.
The retained existing Git-source preload at
`scratch/runs/giants-loading-8072-20261218/source-view.cjs` excludes peer WIP;
its owned-source set is empty. Preserve peers and use the build lock. Rebuild
an unnamed module into a new owned evidence directory, without a source copy:

```sh
FPC1031_BASE=e0cb27cbed41026f88f371d0ac07a9df47989e9d \
  flock /tmp/wine-build.lock node \
  --require ./scratch/runs/giants-loading-8072-20261218/source-view.cjs \
  tools/build-compile-wat.js --out=NEW_OWNED_RUN/control.wasm
```

Compare against the actual executed module's SHA-256
`abfdc0b628e0760f934b660823da4d72ba866855bb1270f8104f2889dae8cd9d`.
The existing module is retained once, at
`scratch/runs/deus-ex-cpu-8064-20261218/control.wasm`; its
`compile-reads.3656928.json` pins the compiler inputs. Our `tested-build.json`
and runtime `*-reads.*.json` record module identity and canonical source reads.
`foreign-wip.patch` documents exclusions; it is not an adopted patch.

Recover missing original media on demand using the maintained app fixture and
manifest, preserving the original installed Bin/Stream layout and INI. The
recorded 105,849,143-byte package SHA-256 is
`79d79803eef53ecf833f4915c116ac6c110c0c80ef3f45a60ffde4b772f5bf27`;
the existing CAB/unshield group mapping is documented in
[the shared game notes](../../../../re-notes/giants-demo.md).
The fixture plan here is local-complete by presence/sizes only. Our
`media-before.json` and `media-after.json` pin all257 original files unchanged.
Do not substitute a flat extraction tree or edit game data to advance loading.

Exact actual arguments are in `scheduler-command.json` (default budget) and
`filebridge-command.json` / `clock-boundary-command.json` (historical documented
100,000-block budget). Their matching `.cjs` controllers and native supervisors
retain finite bounds, existing slot3 flock, disk/RAM admission, canonical preload
and quit/EOF closure. Run them only in a fresh owned output scope: their outputs
are write-once and every old runtime endpoint is closed. Source pin/environment
are `FPC1031_BASE` above, `FPC1031_VIEW_LOG=<new-owned-audit-prefix>`, and
`NODE_OPTIONS=--require=<absolute-source-view-path>`. Node24.18.1 was used except
the first failed controller, which used Node20.20.2. No service-clock override
was supplied. Do not compare batch counts across different budgets as elapsed time.

Retain the selected loading PNGs, compressed API logs, state JSON, commands,
source audits, original manifests and `closed-scopes.json` in
`scratch/runs/giants-loading-8072-20261218/`; no frame series, game-media copies or
source-tree archive is needed. The first unsupported-status failure and the
24 MiB trace-cap failure remain explicit in the scope receipts.

A future READY entry requires a demonstrated generic emulator correction,
original playable world and ordinary movement/attack, then an earned gameplay
snapshot and authentic fixed-work WARP with maintained state checks. Loading
renders cannot satisfy those conditions. No benchmark box exists; all box lifecycle
fields are null. Final performance measurements belong on approved quiet boxes.
