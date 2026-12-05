# Quake II: brief backward retreat exposes nearby guard

Evidence: `scratch/runs/quake2-progress-20261205T0454/`.
Guest input and read-only inspection serve Windows98 emulator compatibility.
No attack, jump, cheat, patch, forced call, binding change, WARP or CPU capture.

**One different brief retreat preserves46HP but does not establish a covered
passage or health route.** From preferred0419 `central-cover.wasnap` S16462,
ordinary **S15, release; Right10, release; settle5** backs away from the
central slope and turns toward its right side. Every five navigation batches
was captured and personally viewed before proceeding. S16488 reveals a
guard close on the left. Movement ends at S16493, still46HP; the short
checkpoint observation through S16500 also remains46HP. No damage occurred
in the inspected frames. This does not prove safety or longer survival.

The useful observation is that this short backward retreat exposes the
player near a guard; it is not qualified onward progress. No covered passage,
health pickup, new kill, objective or transition was reached. The safer-route
objective remains unmet. No green-edge/jump, MetalAlcove or fourth-kill action
was repeated. **0419 S16462 living46HP remains preferred.** All qualified/open
inputs remain retained unchanged; nothing was replaced, archived or deleted.
No authentic F6/F9 was issued because no useful living successor was reached.

Initial S16463 `01-start.png` is byte-identical to0419 `16-restored.png`.
Normal diagnostic **`backtrack-diagnostic.wasnap`, S16494** has6479 pages,
one instance,19parts, **9,953,626bytes**, SHA256
`1f74ebe976a06916e723afef5bb480953283a0eab5578e81df0819e09ed88286`.
Snapshot status reports done with no refusal, after both movement-key releases
were consumed. One fresh ordinary process actually restores it and steps to
S16495 and S16500. Both personally viewed frames are living46HP and both full
PNG pairs match byte for byte:

- `08-saved.png` / `10-restored.png`: `80f16223a45a858a0eec33118bc5cd38b45f8af191eb2a9e1efd43490aa67e52`.
- `09-plus5.png` / `11-restored-plus5.png`: `67e5fa6ac7e27449f64e1b5a5d60f13b25d2706ac0737b2c6f211ff544e6d319`.

This proves short living restoration, not strict whole-memory equality or a
safer position. Exact commands and consumed edges are in `commands.jsonl`,
`input-check.json` and the two stdout logs. Navigation captures are S16468,
16473,16478,16483,16488,16493; checkpoint captures follow at16495 and16500.

Preferred recovery remains:

```sh
/usr/bin/node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=900 \
  --max-batches=22000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0419/central-cover.wasnap
```

For diagnostic restoration only, substitute this run's new WASNAP. Use the
finite native supervisor and global emulator lock as in `driver.cjs`.
Before each guest, driver argv0 and executable were pinned to `/usr/bin/node`,
v20.20.2, SHA256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`;
module SHA256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All229 recorded guest-host sources were independently reconstructed in memory
from retained Git base `ab55c712f16488bd5c85878008ab862be8680e86`, binary
diff and four new-file patches before both guests. All recovered/current hashes
and96 retained input pins match before and after. `prepare.cjs` retains the
procedure. No source-tree copy was created. Module compilation commit and
exact guest-launch HEAD are unknown; shared host sources were not frozen.

**Recovery limitation:** `tools/native-supervise.cjs` was separately verified
against Git before each guest, and its `lib/cli-child-observation.js` dependency
is among the229 preverified sources. However, the additional native-only
`tools/native-proc.cjs` dependency was omitted from preflight reconstruction;
its Git recovery was checked only after closure. `native-helpers-postflight.json`
records that timing explicitly. Therefore the requested all-host-before-guest
qualification is incomplete; the postflight match does not retroactively meet
it. No further guest was launched to conceal or retry this omission.

Finite900-second native supervision,30-second cleanup allowance and blocking
`flock -w900` held global slot3 for both guests; this app is not bigMemory.
Both guests exit0 with output EOF; the native supervisor exits0 with
`leaked:false`. All tracked processes and supervisor are absent; slot and
board watchers are released. No failed/unknown runtime retry or automatic
review rejection occurred. No workers or boxes were created: box ID/state/
expiry/stop receipt are all null. No production code changed or build was needed.

Whole reservation `goal12-refill-20261205T0454-reservation.json` remains
unchanged at230MB, floor6GB. Initial free space6276808704bytes and observed
pre-restore free6231461888bytes exceed6.23GB. Before-write guards preserve3MB
of the25MB cap, with a22MB runtime ceiling and passing negative guard test.
Native supervision sampled minimum free6137192448bytes. Evidence remains
below13MB. Only this owned note is committed and immediately published;
`result.json` is written last. This single-task worker releases ownership
and stops with the unsuccessful safer-route attempt recorded honestly.
