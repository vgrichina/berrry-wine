# UT348: grounded short strafe and normal S1530 checkpoint

Run `scratch/runs/ut348-interior-turn-supported-passage-20261206T041627/`
made ordinary visible movement and saved a settled normal checkpoint before
ordinary Quit. This is original game input/rendering compatibility engineering
inside the Windows emulator. No guest writes, binary inspection or combat occurred.

The single combined `relmousemove:-1400:0:1` changed rooted yaw from -25462
to -34197 (about 48 degrees), matching the predecessor's first -400 turn,
**not** its accumulated 168-degree interior orientation. The cause was not
established. We did not repeat the four-turn exploration or claim arrival at
the crate/sloped passage. After 35 neutral advances the fresh production view
showed continuous foreground floor, HUD100, and the rooted pawn stationary
with Walking physics. An orientation checkpoint completed DONE at S1504.

One numeric37 left strafe, held for three advances then released, moved the
player from `(716.0213623046875,-724.1277465820312,1963.800048828125)` to
`(739.6976318359375,-552.7571411132812,1963.800048828125)`, approximately
173 units horizontally. At S1509 Velocity was `(4.447021484375,32.18994140625,0)`;
after 20 neutral advances it was zero. Physics remained 1 (Walking), Base
496315648 and CollisionHeight39 were unchanged, and the fresh view showed the
shifted foreground and wall. HUD health remained100. Native Health and Floor
offsets remain unknown. No bot encounter, damage, fall or traversable onward
passage is claimed.

## Restore, fixture and checkpoint

The ONE original restored S1468 using `restoreArgs` verbatim from
`ut348-supported-turn-opponent-approach-20261206T033307/checkpoint-verification.json`.
Its SHA256 remains `0714b149465959ce8fdc275ea134dfdb746e08e27fff8aeebce423eb4351794c`.
Strict full512MiB memory comparison, all4411 saved globals in four actual
instances and production equality of all19 host parts passed. Historical
`--save-vfs` spelling was retained; both original files were preserved and
their bytes/hash inventory restored after Quit. Attempt logs remain local.

The exact rooted query syntax was compiled before transport and concretely
executed on an isolated host ArrayBuffer in the harmless emulator fixture.
Numeric37/38 with held/released advances, combined -1400 look, balanced mouse,
snapshot read, save/status DONE and ordinary Quit all passed there. The original
gate awaited fixture PASS and its clean native receipt. Both runs acquired two
weighted slots (1 and2), then readiness, before requests. The unchanged55s reply
deadline was separate from admission. Every immutable request used at most five
TOTAL advances; all requests and raw replies matched. No UNKNOWN, resend, stale
contact or second original occurred.

Normal movement checkpoint `forward-safe.wasnap` completed DONE at S1530.
SHA256: `22acbfccfe016ccd4da6ea2aba5bac63846f15b647cf6cb54414acc0374c5091`.
`checkpoint-verification.json` verifies every chunk hash/trailer, full512MiB,
four sets of4411 globals,19 host parts and selected rooted location/velocity/
Physics bytes offline. It contains the **exact recovery `restoreArgs`**, with
only `--snapshot-load` changed to this run's checkpoint. No second restore was
used to verify it. Use absolute `/home/user/.nvm/versions/node/v24.18.1/bin/node`
with that array, from `/home/user/wine-assembly`; preserve historical VFS bytes
around recovery as in `historical-vfs-before.json`.

The retained module/facts/INI and their hashes and source recovery references
are in `retained-references.json`; no module or media was copied. Before any
transport,405 source pins covered runtime/input/MIDI/compiler closure,153
compiler inputs and all seven build files, including watx-facts and
build-compile-wat. All158 fixture and180 original load records matched their
pins, with zero final drift. Absolute Node24.18.1 executable SHA256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd were asserted. Runtime source Git and binary diffs are retained.

## Closure

The original used62 advances and two gameplay choices (look and strafe),25
matched requests,66 raw sends/ACKs. Fixture:8 advances,12 requests,46 sends/ACKs.
Both ordinary Quit exits were0 with both EOFs. All six runtime/launcher PIDs,
the owned board watcher and inherited slot holders are absent. No incoming
supervisor signal occurred; historical sender attribution remains UNKNOWN and
belongs to the separate Diablo investigation. The original's minimum sampled
home free space was2373955584bytes. The predecessor's rejected cleanup was
not retried and its temporary read files were untouched.

No maintained code changed or emulator defect was proven; this is documentation
and bounded gameplay evidence. No build was needed for a code change. No workers,
WARP, full dumps, boxes, media copies or public deployment occurred. Box ID,
state, expiry and stop receipt are null.
