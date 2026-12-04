# LF2 short lane alignment, 2026-12-04

**VISIBLE_RIGHTWARD_MOVEMENT_CONTACT_GATE_STOP.** One newly authorized frozen
restore produced ordinary visible P2 movement; contact remained outside the
attack gate and no attack was sent. Evidence:
`scratch/runs/20261204-lf2-short-lane-alignment/` (`admission.json`,
`inspection.json`, `commands.ndjson`, `acks.ndjson`, `runtime-verification.json`,
`native/receipt.json`, `retirement.json`). This is original Windows guest-game
input/rendering compatibility inside the emulator. Previous endpoints stayed closed.

The immutable acquisition base SHA-256 was
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`;
`combat.wasnap` was
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`,
batch 1131, schema `e3e00e329920801b`, 19 parts. The retained twin
`1d10fd46f669645241527e4f8e2b375270f21a7f73adcc989ee93f3c953ae90c`
matched the production transformation. Production schema/container/trailer and
restored-part checks accepted the restore. All 517 media declarations,
manifest, installer/EXE source pins and reduced index matched. No override,
force, metadata rewrite, substitute, build, fresh boot or download.

`recovery-recipe.json` records actual argv and references the immutable
acquisition recipe. `admission.json` hashes the acquisition source manifest,
Git revision `07cb4bd4ab613e49d499057e416c3cc23c8ae227`, and both acquisition
patches. The recorded module-producing build entry matches the retained base.
Those existing acquisition inputs remain read only. Unused current WAT equality
was not required. Current runtime recovery uses prelaunch `runtime-current.patch`
and `runtime-untracked.patch`, exact Node identity and actual CommonJS hashes.
There were 135 consumed CommonJS files. Changed consumed files relative to
acquisition were `host.js`
(`84309d9cfdb88c563a2924f200a7be813ad323887c4a273941989aa654c3b7c9`)
and `lib/filesystem.js`
(`1ca2cbc68f690c006f1a0753aabba7a04efc8f185b475fbb69267ff47b4ac8fc`).
Prelaunch inventory also discloses changes/new entries for
`lib/guest-thread-host.js`, `lib/snapshot/metadata.js` and
`test/runner-experiments.js`. H3-owned host files were untouched.
Compiler-input hashing, disk comparison, file watching and external 200 ms
sampling observed zero live changes; all consumed files matched post-close.
This cannot exclude an unobserved transient change.

I personally inspected all three full 800×600 captures, including HUD/tags:

- `before.png`, batch 1131: byte-identical to acquisition `restore-before.png`.
  P2/tag 2 is occluded in blue Com's cluster; tag 3 tumbles left. All three red
  health bars are nonempty. No input was sent under occlusion.
- `opening-after.png`, batch 1139: after eight fully released batches,
  P2/tag 2 stands near (320,480), with clearly nonempty health. The same blue
  sword-bearing Com stands near (373,463); tag 3 is prone. This actual geometry
  supports D/right, with Com to P2's right. Contact is outside 48/12.
- `d-after.png`, batch 1143: after D down, two batches, D up, two released
  batches, P2/tag 2 stands near (373,480), about 53 px rightward. Blue Com also
  moved, near (433,440). Approximate separation is 60 horizontal/40 vertical,
  outside the attack gate. Com's stride/elevated-looking posture adds no safe
  basis for more input. Stop after the first visible movement consequence.

One direction pulse, zero second direction, zero S attacks. Total guest work
was **12 batches**: eight opening observation, two held, two released
(ten fully released batches). D down queued at 1139; D up queued at 1141;
all owned keys were balanced before quit. Nine matching successful ACKs cover
captures, steps, both edges and quit. ACKs prove transport/queue acceptance;
images show ordinary rightward movement across the pulse bracket without
proving specific guest event delivery. Opponent movement means no claim that
distance closed. Damage, attack effect, P2 kill and Com Lose (Dead) remain
UNKNOWN; no Summary, knockout, further wait, resend or retry.

The 60-second active guard and independent native supervisor's 84-second
termination/90-second cleanup deadlines bounded a 29.3-second scope. One
weighted 512 MiB slot, no bigMemory; finite nonblocking slot acquisition.
Disk exceeded 6 GB before launch; sampled minimum was 10,389,348,352 bytes.
Child and supervisor exited 0; stdin finished and both output EOFs arrived.
Tracked guest PID 649839 and slot holder 649821 were absent; the slot was
released and an immediate nonblocking lock probe succeeded. Board watcher
received SIGTERM. Frozen stdin was the only control endpoint and is permanently
closed. Existing optional ole32.dll warning appeared; no ordinal crash.
No source/host/media/previous-run edits, controller-mirroring tests, workers,
browser routes, performance measurements, remote boxes or public deployment.
Box ID/state/expiry/stop receipt are all null. Only this owned note is committed;
no code build is required. Evidence metadata is published last.

Automatic approval review rejected a combined documentation/publication shell
command because it included `rm -f` for an owned temporary board read. That
command did not execute. The deletion was not retried or reached another way;
`/tmp/lf2-lane-board-read.txt` remains. Rejection recorded in the evidence and
messageboard; authorized documentation/publication continued separately.
