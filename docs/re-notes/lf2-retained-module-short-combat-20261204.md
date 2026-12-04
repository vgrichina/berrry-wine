# LF2 retained-module short continuation, 2026-12-04

**RESTORE_VERIFIED_VISUAL_CONTACT_GATE_STOP.** One frozen restore succeeded;
the initial occlusion observation exhausted its allowance without satisfying
contact, so no approach or attack was sent. Evidence:
`scratch/runs/20261204-lf2-retained-module-short-combat/`
(`admission.json`, `commands.ndjson`, `acks.ndjson`, `inspection.json`,
`runtime-verification.json`, `native/receipt.json`, `close.json`). This is
original Windows guest-game input/rendering compatibility inside the emulator.

The exact acquisition recipe supplied `base.wasm`, SHA-256
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`,
and `combat.wasnap` from `20261204-lf2-current-contact-checkpoint`.
The retained twin matched the production twin transformation of that base.
Checkpoint SHA-256 is
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`.
Batch 1131, schema `e3e00e329920801b`, all 19 parts, container/trailer,
517 media declarations, manifest/source pins, memory profile and execution
fingerprint matched. The actual production loader then accepted the restored
part digests. No force, override, metadata rewrite or substitute checkpoint.

The acquisition's exact source manifest, Git revision and patches remain
referenced and hashed in place as provenance. Current WAT equality was not
required: no compiler or mutable build output was used. The runtime command,
Node identity and current source patches were retained before launch.
An observation-only CommonJS preload hashed actual compiler input, checked it
against disk and prelaunch pins where available, and watched loaded files;
the external controller also sampled their hashes every 200 ms. There were
135 consumed CommonJS files and no observed change while the scope was live.
Changed consumed files relative to the acquisition manifest were `host.js`
(SHA-256 `bd4db45edd5a95c6a971c6c51b50a5c98a8ca9867e3f4bac9dda20d6b37ce715`)
and `lib/filesystem.js`; full identities are in `runtime-verification.json`.
The prelaunch inventory also discloses changes/new entries for
`lib/guest-thread-host.js`, `lib/snapshot/metadata.js` and
`test/runner-experiments.js`. Current runner right-button additions and their
helper were already present at acquisition; they are outside this released
observation/key-only route. No right-button command was used.

The first post-close verification initially failed its strict current-tree
equality assertion because H3's owned `host.js` had changed **after** the
03:42:33Z process closure (observed mtimes 03:43:20Z and later).
This is disclosed separately as a post-close change, not substituted into
the tested identity. The runtime recovery patch is the prelaunch
`runtime-current.patch`; `post-close-current.patch` is only a later observation.
No live change was observed, no endpoint was revisited and no retry ran.
File watching/sampling is not proof against an unobserved transient change.

I personally inspected both full 800×600 captures. `before.png` at 1131 is
byte-identical to acquisition `restore-before.png`: all three red HUD bars
are nonempty, P2 tag 2 is largely occluded in blue Com's contact cluster,
and tag 3 is tumbling to the left. The sole allowed released observation
advanced eight batches to 1139. In `occlusion-after.png`, P2/tag 2 is standing
with footpoint approximately (320,480), and the same blue sword-bearing
Com stands near (373,463). Separation is approximately **53 px horizontally
and 17 px vertically**, outside the 48/12 contact gate. P3/tag 3 is prone to
the left. Under the initial-occlusion rule, this ends the route immediately.

Exactly four matching successful ACKs cover before PNG, step 8, after PNG
and quit. Zero D/S pulses, zero key/button edges and eight fully released
guest batches; no balancing release was necessary. No attributable opponent
damage or attack effect was established. No Summary appeared: **P2 kill and
Com Lose (Dead) are UNKNOWN; no knockout claim**.

The 60-second active guard and independent native supervisor's 84-second
termination/90-second cleanup deadlines bounded the approximately 21.5-second
scope. It held one weighted 512 MiB slot, with no bigMemory; sampled free disk
stayed above 10.56 GB. Child and supervisor exited 0, stdin finished, both
output EOFs arrived, the tracked PID was absent and the slot was released.
The existing optional ole32.dll warning appeared; no ordinal crash occurred.
No build, fresh route, download, media/source edit, benchmark, remote box or
worker. Box ID/state/expiry/stop receipt are all null. Only this note is
committed; canonical LF2 notes and other owners' files remain untouched.
