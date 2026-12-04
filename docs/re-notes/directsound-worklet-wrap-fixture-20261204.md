# DirectSound production-worklet wrap fixture — 2026-12-04

Added one case to the existing `test/test-directsound-notify-host.js` worklet
branch. This tests the guest Windows DirectSound implementation for original-game
compatibility. The earlier notification-order review correctly identified that
this branch only asserted one registered position per pump.

The existing WorkletNode invokes the production WineVoiceProcessor, sharing its
descriptor/progress publication with the production worklet host. The fixture
registers `(offset, handle)` pairs `(10,50), (90,51), (0,52), (STOP,53)` on the
existing 100-byte PCM ring. It opens a 1000 Hz mono 8-bit voice at byte 40, seeks
live to 80, and asserts no notification before rendering. Rendering exactly 35
frames consumes 35 bytes, traversing offsets 90, 0, 10 across wrap. One production
completion pump must deliver the literal sequence `[50,51,52]`, distinguishing
registration order from traversal order `[51,52,50]`. No expected sequence is
computed from the production notification algorithm.

A pump without any new render must deliver `[]`. Explicit Stop must deliver
exactly `[53]`, with no position repeats. A subsequent pump must deliver `[]`,
with neither position nor Stop duplicates. The voice is closed and the idle
notification timer must be null. Existing clock-jump, seek epoch, stale-node,
source-clock, broker and blocked-native-Worker assertions are byte-identical
outside this insertion.

The focused command passed with normal exit under one global emulator resource
slot and a 30-second test timeout (45-second outer bound):

```
flock -w 10 /tmp/wine-emu-slot-1.lock timeout --signal=TERM --kill-after=3s 30s node test/test-directsound-notify-host.js
```

The existing finally block awaited Worker termination and called stopAudio; its
final null-timer assertion passed. Production source remained unchanged,
including the foreign `lib/host-audio.js` WIP. No concrete source defect was
exposed. The full `flock /tmp/wine-build.lock bash tools/build.sh` gate also
passed (bounded by a 240-second outer timeout). The global evidence checker
reported 176 errors in other retained records, 20,728 missing references and
524 invalid records; its full output is retained, with no foreign edits.
This establishes host SetEvent call order in this deterministic Node
fixture; Windows reference ordering, guest waiter observation order, audible
output and game/browser/WASM execution remain untested. No game binaries,
downloads, benchmarks, Boat boxes or additional workers were used beyond the
existing native test Worker. Box ID/state/expiry/stop receipt are all null.

Evidence is in `scratch/runs/20261204-directsound-worklet-wrap-fixture/`: focused
log, baseline revision/hashes, exact relevant foreign binary diff, preservation
checks, owned patches and publication receipt. Git holds the test and note;
ignored evidence holds no source-tree snapshots.
