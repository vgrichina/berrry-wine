# Quake II: living reposition to the central sloped cover

Evidence: `scratch/runs/quake2-progress-20261205T0419/`.
Original game guest input serves Windows 98 emulator compatibility testing only.
No patches, cheats, forced calls, binding changes, WARP or CPU capture were used.

**One new navigation advance: move from the armor-shard wall to the central
sloped cover, breaking the immediate view of the pursuing guard.** HP falls
from65 to46 during the escape, then remains46 during the short observation,
authentic reload and normal checkpoint restoration. I personally viewed the
guard, retreat, new position, save completion and living restored frames.
This establishes short living recovery at a different position; long-term
safety, health gain, objective completion and a level transition are unproven.
No attack was issued. The fourth kill from0404 is already recorded and is
not new progress here; its diagnostic death checkpoint was never loaded.

Living **S15890** `quake2-progress-20261205T0352/armor-shards.wasnap`
restores to S15891 byte-identical to its retained `12-restored.png`.
From there: **Left50**, release, settle5; **Left50**, release, settle5
(guard fire, HP58); **A25**, release, **W30**, release, settle5;
**S+A35**, release both, settle5 (HP52); **S60**, release, settle5;
**D50**, release, settle5 (HP46); **D+W60**, release both, settle5.
The final diagonal movement reaches the sloped central structure at S16286.
Another20 batches preserve HP46 at S16306. Exact commands and consumed
releases are in `commands.jsonl`; no additional navigation followed.

New authentic **F6** save visibly reports **Quick Saving... Saving game...
Done.** at S16326 (`10-f6.png`). Four unmodified save files and their guest
paths, sizes and hashes are retained in `authentic-save-manifest.json`.
**Actual F9 reload passes:** press5, release, step5, then10-batch increments
with captures through loading. S16446 is still loading; S16456 is visibly
living at HP46 (`reload130.png`), and S16461 remains living at HP46
(`reload135.png`). No long unobserved reload wait or second F9 was used.
Closed duplicate loading captures were removed only after verifying byte
equality to retained `12-reload20.png`; hashes and recovery recipe are in
`closed-duplicate-captures.json`. All unique inputs and qualified capsules
remain retained; nothing was archived.

New normal **`central-cover.wasnap`, S16462**, is **9,833,833 bytes**, SHA-256
`312dc61546bd7e96560636968af306c1f4d2d7565ad8661f7ca71c05e486f6d9`,
6469 pages, one instance,19 parts. Snapshot-status reports done, no refusal.
All issued keys were released and consumed. One fresh ordinary process
actually restores it and steps to **S16463 and S16468**. Both full PNG pairs
are byte-identical, and I personally viewed both living restored frames:

- `14-saved.png` / `16-restored.png`: `219cd06f853e1f66ff52a5371d3425ac13edfbb781b8b3b026bd78c81185e59e`.
- `15-plus5.png` / `17-restored-plus5.png`: `c52cbd1ffc6b3f2347a8c3ea77d5fac6cc3878065f9be35625a95a599c7fe655`.

Recovery uses the exact0404 recipe, substituting only the new checkpoint:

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

Before each guest, `/usr/bin/node` was verified as **v20.20.2**, SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`;
retained module SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All96 retained input pins and229 runtime source hashes match before/after.
Preparation HEAD, relevant tracked binary diffs and untracked JavaScript
patches are retained. Module compilation commit and exact guest-launch HEAD
are unknown; shared JavaScript was not frozen. This is not a fresh-main build
qualification or strict whole-memory equality test. No causal code changed,
so focused verification was the actual input, save/reload and PNG comparison;
no build was required.

Finite native supervision and blocking `flock -w900` held global slot3 for
both guests; Quake II is not bigMemory. Both guests exited0 with EOF, native
supervision exited0 with `leaked:false`; tracked identities are absent and
the slot and board watcher are released. Earlier pre-guest scopes closed
without launching a guest: the first had closed control stdin while waiting
for the slot and was terminated (native143/no leaks); the next refused whole
707MB admission (native2/no leaks). A finite headroom wait then admitted the
ordinary run without changing the guard. No failed native runtime or WASNAP
restore was retried. No workers or boxes were created: box ID/state/expiry/
stop receipt are all null.

Evidence remains below25MB with a before-write22MB runtime guard and3MB final
reserve; negative cap test passes without creating its target. The latest
0419 coordinator707MB reservation was checked before admission; the6GB floor
was unchanged. Main supervision sampled minimum free disk6,527,025,152 bytes.
Only this note is committed. Result metadata is written last after publication.
