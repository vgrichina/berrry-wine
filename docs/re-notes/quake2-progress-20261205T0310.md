# Quake II: crossed the low breach beyond the guard ledge

Evidence: `scratch/runs/quake2-progress-20261205T0310/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful navigation advance completed: leave the second guard's
raised ledge on its right side and cross the low broken-wall opening into
the sparking ribbed passage.** The crossing collected the visible Health
pickup, raising HP81 to **95**. Personally viewed original and restored F1
screens show **kills 2/21, goals 0/1, secrets 0/3**. The previous kills and
ledge ascent are not new progress. The base elevator and level transition
remain unverified. No further movement was attempted after the crossing.

Qualified **S12573** restored with the unchanged retained module and exact
predecessor recipe. Initial exploration approached the sloping debris on the
left, without establishing a passage. The adjacent opening returned to the
crate aisle; that exploration was reversed before entering the ladder hole.
An ordinary **F9** then successfully reloaded the predecessor's authentic
quick-save, returning to the ledge (`23-f9-reload.png`, S13836). No failed or
unknown runtime occurred. Exploratory controls remain in `commands.jsonl`;
closed exploratory images were pruned with a hash inventory.

The useful route from that authentic reload is **Right32**, release, settle5;
**W30**, release, settle10; **A15**, release; **W35**, release, settle10.
This reaches the rock-edged low opening (`24-ledge-right.png` through
`26-breach-threshold.png`, S13973). Then **Left8**, release; hold **C+W35**,
release W, settle10; release C, settle20. The crouched crossing reaches
S14026 (`27-crouch-breach.png`) and the standing arrival reaches **S14046**
(`28-beyond-breach.png`). I personally viewed these frames and the F1 count.
The opening is on the right of the sloping support when viewed from the
retained ledge; walking straight toward the red sky was not the route.

F6 at S14126/14136 visibly reports **Quick Saving... Saving game... Done.**
Four authentic quick-save files were exported without modification at S14216;
`authentic-save-manifest.json` records guest mappings, lengths and SHA-256.
**F9 was actually tested on this new save**, stepping through the reload to
S14371. I personally viewed `31-new-f9-reload.png`, which returns to the new
passage position at HP95. This is a visible authentic reload check, not an
assertion that game reload preserves every frame or internal value.

New normal checkpoint **`breach-passage.wasnap`, S14372**, is **9,430,456
bytes**, 6356 pages, one instance and 19 parts, SHA-256
`79aca32287091be90f60fee2ea507333e31fe8fe6bb7d57cdd30db53e3b7847d`.
All issued keys were released and consumed before saving. Snapshot-status
reported done with no refusal. The checkpoint faces along the ribbed passage
immediately beyond the breach; no elevator completion is implied.

A separate ordinary process actually restored S14372 and stepped to
**S14373, S14378 and S14438**. Original `32-saved.png` / `33-plus5.png`
match restored `34-restored.png` / `35-restored-plus5.png` byte for byte:

- `5d7b7b2c3e4b8a2cb653c2899bc30386719d5a43557b9a68ef4de40903533fcf`
- `2334641b29b228a3325f6b692fdce8b4808aaf42b8d408a5bd938180f9793d0c`

I personally viewed both restored frames and `36-restored-count.png`.
This verifies normal restoration and short continuation, not strict
whole-memory equality.

Recovery, under one weighted emulator flock slot and finite
`tools/native-supervise.cjs` supervision:

```sh
node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=120 \
  --max-batches=23000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0310/breach-passage.wasnap
```

The retained module remains SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **76 recorded retained input pins** and **229 runtime source hashes**
match before and after the run. All qualified and open-comparison inputs
remain retained. No prior input was archived or replaced. Module compilation
commit and guest-launch Git HEAD remain unknown; preparation HEAD, relevant
tracked binary diff and untracked JavaScript patches are retained. Shared
JavaScript was not frozen; this is not a fresh-main build qualification.

Finite blocking `flock -w 900` acquired slot3 before either guest. Both guests
exited 0 with output EOF; native supervision exited 0 with `leaked:false`.
All four tracked PIDs are absent. The slot and board watcher are released.
No workers or remote boxes were created: box ID/state/expiry/stop receipt are
all null. No failed restore was retried.

Evidence stays below 20 MB of the hard 100 MB cap. Synchronous writes were
guarded before writing with 4.5 MB reserved for finalization and a 6 GB free
disk floor. Coordinator whole-batch reservation was 1010 MB before launch;
native supervision sampled minimum free disk **7,740,723,200 bytes**.
Only selected screenshots, unique checkpoint/save bytes, logs and recovery
patches are retained. Only this documentation note changed; no build was needed.
