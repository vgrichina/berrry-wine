# Quake II: short right strafe preserves living46HP

Evidence: `scratch/runs/quake2-progress-20261205T0433/`.
Original guest controls and read-only inspection serve Windows98 emulator
compatibility only. No patch, cheat, forced call, WARP or CPU capture was used.

**One different action: D20, release, settle5 from preferred0419 S16462.**
The player shifts right along the central sloped cover, with46HP before and
after. I personally viewed the initial position, changed position, authentic
save completion, actual reload and both normal restored frames. No metal-alcove
route was repeated. No new kill, health pickup, objective or onward passage is
claimed; the fourth kill was already recorded. This establishes a short
reposition without health loss, not long-term safety or a proven escape route.
Keep0419 S16462 HP46 preferred; the new same-health checkpoint is an alternate.

Initial S16463 PNG exactly matches0419 `16-restored.png`. D20 ends S16483;
its release is consumed during the five-batch settle toS16488. No further
navigation or attack follows. **F6** down5, release, step15 visibly reports
Quick Saving / Saving game / Done atS16508. Four authentic save files, guest
paths, hashes and sizes are retained in `authentic-save-manifest.json`.
**Actual F9** down5, release, step5, then individually inspected10-batch
increments remains loading through+120; +130 atS16638 is living46HP, and
+135 atS16643 remains living46HP. There is no long unobserved reload wait,
second F9 or death masked by a later respawn.

Normal **`right-cover.wasnap`, S16644**,6485pages, one instance,19parts,
is **9,899,700bytes**, SHA256
`73f24e0e55170d3ace9e4be01f818ea0c2b9c433cbfc2291f2a8d59a73204ee0`.
Snapshot status reports done and no refusal. All issued key releases are
consumed. One fresh ordinary process actually restores and steps toS16645
andS16650. Both full PNG pairs match byte for byte:

- `18-saved.png` / `20-restored.png`: `9b5833358c81b2e3fa1eb560e407b360fe7484e51d753cf92e5d5d5874396454`.
- `19-plus5.png` / `21-restored-plus5.png`: `431b736366077f5b822591e33d54ed9e15a547da48df827b339053e04221610a`.

Recovery uses the exact0419 command, substituting only the checkpoint:

```sh
/usr/bin/node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=900 \
  --max-batches=22000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0433/right-cover.wasnap
```

Before each guest, the driver verifies Node20.20.2 `/usr/bin/node`, SHA256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`,
and the retained module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The driver's argv0 is explicitly pinned to `/usr/bin/node`; guests spawn that
same executable. All2290419 host sources and96 retained input hashes match
before and after. **Before guest execution**, all229 host files were independently
reconstructed in memory from recorded Git HEAD plus recorded binary diff and
new-file patches; every hash matches. No source-tree copy was created. Module
compilation commit and exact guest-launch HEAD remain unknown; shared sources
were not frozen. This is not a fresh-main build or whole-memory qualification.
No code changed and no build was required.

Finite native supervision and blocking `flock -w900` held global slot3 for
both guests; QuakeII is not bigMemory. Both guests exited0 with EOF, supervisor
exit0 and `leaked:false`. All tracked processes and supervisors are absent;
slot and board watcher are released. An earlier pre-guest scope had closed
stdin while waiting for the slot and was terminated143/no leaks; no guest
loaded in that scope. No failed/unknown runtime was retried. No workers or
boxes were created: box ID/state/expiry/stop receipt are all null.

The0433 whole-fleet380,000,000-byte reservation supersedes obsolete totals;
the6GB floor is unchanged. Before-write guards preserve3MB of the25MB cap,
with a22MB runtime ceiling and passing negative write test. Native supervision
sampled minimum free disk6,302,728,192bytes. Every qualified/open input remains
retained; no archive or deletion occurred. Only this note is committed and
published; `result.json` is written last. Resources are released and this
single-task worker stops.
