# Heroes III: ordinary day 6, sailing and Sea Chest reward from S1453

This is Windows 98 emulator input/rendering compatibility engineering. The
original game receives ordinary mouse and keyboard events; no guest state,
memory or binary is patched.

Evidence: `scratch/runs/heroes3-map-focus-end-turn-sailing-20261206T002831/`.
The single original strictly restores the normal S1453 checkpoint with exact
predecessor arguments, Node24.18.1, fixed512MiB, module0408 SHA-256
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`,
authentic GM1, 800x600, batch200000, tick100 and strict namespace/fingerprint.
Immediate entire512MiB and all4410 saved globals in each of8instances match;
production restore checks19host parts. The restored PNG equals the original
after-save1453 PNG byte for byte. There is no second restore.

## Personally inspected route

1. Restored1453 shows day5, gold23000, Orrin aboard ship near the obelisk.
   Move to(326,307), settle15, left-down4batches, left-up25batches. This
   ordinary map interaction finishes1497.
2. Numeric69(E) down1497, step3, up1500, settle25+150. At1675 the actual UI
   has entered the blue opponent turn: banner/hourglass, moved camera and
   opponent hero. Existing bounded input tracing independently records
   WM_KEYDOWN69 dispatched1499 and WM_KEYUP69 dispatched1501 to0x10001.
   ACK alone is not the event-consumption evidence.
3. Personally inspect subsequent150/200batch intervals:1825 blue hero moves,
   2025 green opponent,2225/2425 changed map positions. At2425 public state
   reports main focus, inputs up, no native modal/dialog and no queued input.
   At2625 day6 and the ordinary six-days-left-to-capture-a-town warning appear.
   Confirm its visible check button(400,414), finishing2669.
4. Two ordinary Sea Chest clicks(240,315), each move15/down4/up25. At2713
   the first plots the route. After the second and100settled batches,2857
   shows the Sea Chest dialog explicitly awarding1500gold.
5. Click its visible check button(400,446), finishing2901. The chest has
   disappeared, the ship has changed position, day6 remains, and gold24500
   is visible: a verified1500gold increase.

One end-turn attempt, two sailing/chest orders and one reward interaction
suffice; the separate ordinary warning receives one confirmation. No visible
end-turn-button fallback or further attempt is needed. The map-before-E route
works here, but this does not establish why predecessor immediate-E failed;
no emulator defect or code fix is inferred.

## Inspection error and closure

After the final verified capture, a read-only request first obtains public
snapshot/input-state replies, then an authored namespace expression fails
with `vfs is not defined`. The controller closes the scope immediately and
sends child SIGTERM through its existing error cleanup. The guest closes
code0 with both pipes EOF; controller/native exit1, no leak or supervisor
deadline/disk termination. This is **not** an ordinary original quit. The
failed request has no completed aggregate reply; its individual successful
observations and explicit error remain in the wire log. It is never resent,
and no closed endpoint is contacted. No optional new checkpoint is made.

The harmless numeric39/balanced-mouse fixture consumes and dispatches both
edges and quits ordinarily, native0/bothEOF, before the original. Refreshed
transitive pins include MIDIhelper, dynamic facts and four compiler stages;
actual loaded paths, input hashes, protected predecessor artifacts, source
diffs, command ledgers and cleanup checks are retained. Requests have an
immutable process nonce, sequence/digest checks and at most5TOTAL batches.
Admission180s/native600s, weighted emulator slots and the1.5GB home floor
remain enforced. Own processes/watchers close and slots release.

No maintained code change, build, WARP/CPU work, guest patch, media/module
copy, worker, deployment or Boat box occurs. Box id/state/expiry/create/delete/
stop receipt are null. Exact resume recipe remains the original S1453 recipe;
the new day6/reward state is captured evidence, not a retained checkpoint.
