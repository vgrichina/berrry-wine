# CLI step settlement at the exclusive batch cap

Run: `scratch/runs/20261204-cli-step-exclusive-cap-contract/`.
Guest compatibility/control infrastructure only; no real-user input capture,
original LF2/game execution, disassembly, browser, download or benchmark.

The maintained frozen-stdin test steps a registered Minesweeper guest without
a batch cap. The server progress test uses synthetic promises, and the shared
control-session tests prove rejection on process close and final stdout drain.
None proves a completed step ACK when its final target equals the CLI cap.
See also [the LF2 ordering diagnosis](lf2-cap-and-retrieval-boundary-20261204.md).

`test/test-cli-step-exclusive-cap.js` generates a tiny PE containing only a
Sleep(0) loop. Before the fix, step(3) with cap 3 ran exactly three batches,
exited zero, emitted no step ACK, and the production client explicitly rejected
`exact-cap-1` on close. Thus the client did not leak a promise; the runner lost
the completed step's protocol settlement. This is separate from restored API
trace admission and proves nothing about LF2 guest message retrieval or action.

The runner normally calls `finishPreviousControlBatch()` at the following
loop top. Its exclusive `batch < MAX_BATCHES` condition excludes that top at
the cap. The new post-loop block accounts for the final credit there, publishes
the exclusive end batch, resolves a completed step, or rejects a step that
requires more credit. One event-loop turn admits ACK publication before
channel close. It runs no additional guest batch and leaves the cap exclusive.
Early interruption and async failures retain their existing teardown behavior;
this change settles the ordinary cap boundary only.

The authored regression checks the actual CLI and production control-session:

- cap 3 / step 3: one successful ACK, batch=3, ran=steps=3;
- cap 3 / steps 1 then 2: two successful ACKs, final batch=3, ran=steps=2;
- cap 3 / step 4: one error ACK naming cap 3 and 3 of 4 requested steps.

Every case requires exit zero and exactly three reported guest batches. The
test has a separate finite kill guard and closes failed scopes without further
commands. It needs no game assets and never reads retained run evidence.

Validation: authored regression PASS; shared control-session deadline/framing/
close suite PASS; control-server step-progress suite PASS; locked full
`tools/build.sh` PASS. A redundant attempted `tools/check-test-tiers.js` command
failed because that file does not exist; tier membership is handled by the
normal build gate. Evidence retains that diagnostic honestly.

Run the integration under a free emulator slot:

```sh
flock /tmp/wine-emu-slot-1.lock node test/test-cli-step-exclusive-cap.js
```

Only the post-loop settlement block is owned in `test/run.js`. Foreign runner
hunks, including the released restored API trace WIP, are preserved and are
excluded from this change's commit. The tests exercise the shared current
tree; its relevant foreign diff is retained without adoption. No box was
created: box ID/state/expiry/stop receipt are all null. Evidence `result.json`
is published last after Git publication and ownership release.
