# Quake II: entered the orange-panel room beyond the ribbed passage

Evidence: `scratch/runs/quake2-progress-20261205T0321/`.
Original guest controls were used solely for Windows 98 emulator compatibility
testing. No patch, cheat, binding change, WARP or CPU capture was used.

**One new useful navigation advance completed: continue from qualified
S14372 through the ribbed passage and enter the adjoining orange-panel room.**
I personally viewed the corner, threshold and arrival (`02-passage-forward.png`
through `05-onward-room.png`). Arrival S14558 retains HP95. Original F1 at
S14618 shows **kills 2/21, goals 0/1, secrets 0/3**. The previously crossed
breach, prior kills and pickup are not new progress. No elevator, objective
completion or level transition was verified. The ladder hole was not revisited.

Exact route after the initial +1 batch: **W35**, release, settle5;
**Right40**, release, settle5; **W45**, release, settle5. The latter meets the
right jamb with the opening on the left. **A15**, release; **W30**, release,
settle5 crosses into the new room. No further movement or attack was issued.
All ordinary controls are retained in `commands.jsonl`.

An enemy becomes visible at the left of the original F1 screen. Damage during
the following F6 save steps reduces HP95 to **80** (`07-f6-save.png`). That
frame visibly reports **Quick Saving... Saving game... Done.** Four new
authentic quick-save files were exported without modification at S14728;
guest mappings, sizes and hashes are in `authentic-save-manifest.json`.
**Actual F9 reload passed**: S14883 (`08-f9-reload.png`) returns to the new
room position at HP80, personally viewed. This checks visible game reload,
not exact preservation of internal state or elapsed enemy simulation.

New normal checkpoint **`onward.wasnap`, S14884**, has 6397 pages, one
instance and 19 parts, **9,612,945 bytes**, SHA-256
`530eee0d0b1b58091dcf51cf563b72690b85d63617c51e850bd3fd35105d1549`.
All issued keys were released and consumed;
snapshot-status reported done with no refusal. The saved position is exposed
to the enemy on the left; it is not a cleared or safe room.

A separate ordinary process actually restored S14884 and stepped to
**S14885 and S14890**. Original `10-saved.png` / `11-plus5.png` match restored
`12-restored.png` / `13-restored-plus5.png` byte for byte:

- `3ebc09840c2ef28336634446bf473bfe206b81b5ec2797794220df8b55c8841e`
- `b730c8da4504e8ddbf33c67314ec6cd722bac80a9ad462bfb90fa59a39dc5242`

I personally viewed both restored frames: HP80 at +1, HP75 at +6 from further
enemy damage, with the same damage reproduced in the original continuation.
The short restored F1 request did not display an overlay by S14905
(`14-restored-count.png`); no restored count-screen verification is claimed.
The original F1 count is the count evidence. Normal restoration and short
visible continuation passed; strict whole-memory equality was not tested.

Recovery uses the same Node **v20.20.2**, `/usr/bin/node`, retained module and
arguments as the predecessor, under one weighted emulator flock slot and
finite `tools/native-supervise.cjs` supervision:

```sh
/usr/bin/node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=120 \
  --max-batches=22000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0321/onward.wasnap
```

The module remains SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All **81 retained input pins** and **229 recorded runtime source hashes**
match before and after the run. All qualified and open-comparison capsules,
modules and inputs remain retained, including S14372 and its authentic saves.
Nothing was archived, replaced or pruned. Preparation HEAD, relevant tracked
binary diff and untracked JavaScript patches are retained. Module compilation
commit and guest-launch Git HEAD remain unknown; shared JavaScript was not
frozen, so this is not a fresh-main build qualification.

Finite blocking `flock -w 900` acquired slot3 before either guest. Both guests
exited 0 with output EOF; the native supervisor exited 0 with `leaked:false`.
All five tracked PIDs are absent. The slot and board watcher are released.
No failed/unknown runtime or restore retry occurred. No workers or remote
boxes were created: box ID/state/expiry/stop receipt are all null.

Evidence remains under 20 MB of the hard 100 MB cap. Synchronous writes were
guarded before writing, with 4.5 MB reserved for finalization and a 6 GB free
disk floor. The current whole-batch reservation was **1055 MB**, verified
against free disk before admission. Native supervision sampled minimum free
disk **7,768,756,224 bytes**. Only selected named screenshots, unique new
checkpoint/save bytes, logs and recovery patches are retained. Only this
documentation note changed; no build was required.
