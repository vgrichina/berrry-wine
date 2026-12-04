# Interrupted PCM stream resume compatibility (2026-12-04)

Wine Assembly emulates Windows 98 game audio. A paused waveOut stream owns its
queued PCM across host context suspension or interruption. Restart must recover
the retained partial tail once the context runs, without replaying consumed
bytes, losing later submissions, or resurrecting a stopped voice.

This feature publishes the released stream and snapshot lifecycle changes
together. `writeStream` observes a frozen context even when it cannot schedule
a source. Restart retains pause ownership while wake/resync runs, waits for a
running context after asynchronous or rejected resume, and checks both voice
and context identity before scheduling. Pause, stop and close cancel the
pending restart. Explicit suspended permission rejection permits a later retry;
an interrupted context waits for recovery without repeated resume requests.

One nonenumerable context watch shares transition ownership between promise
reactions and statechange. It prevents duplicate resync, detaches retired
listeners, preserves explicitly paused tails, and prunes the final consumer.
The host wake callback carries its captured context. Snapshot restore cannot
serialize a listener record without its cleanup closure. Completion bookkeeping
does not reacquire a watch after its last consumer closes.

Ownership was coordinated with snapshot-resume-complete-2305, which released its
hunks at 23:12:17 UTC. The coordinator explicitly authorized the cohesive scope
at 23:12:57. Foreign ring queue retirement, decode tokens, MCI and DS3D changes
remain independently owned.

Evidence: `scratch/runs/20261204-stream-complete-resume-2310/`. Against exact
HEAD `f110f01f2` plus this complete feature, unchanged controls pass:

- Original `test-host-stream-resume-rate.js`: 111 assertions.
- Interrupted resume: 17 cases, including last-close listener retirement,
  rejected resume, repeated restart, literal PCM and cancellation.
- Idle/restart: 7 cases with synchronous, deferred and promise resume.
- Suspend backlog: 19 checks.
- Unpaused interruption: six recovery/context-lifetime controls.
- Snapshot audio graph: original PCM/MIDI/timer/done-poll assertions plus
  listener and repeated restore controls.

The separate ring suite fails at line 119 on both HEAD and the feature
projection: expected silence before fresh Unlock, actual stale `[0.5]`.
The independently owned pending-span retirement patch makes the shared-tree
suite pass, but is excluded from this publication. No ring assertion changed.

An additional projected WASM paused-context test failed before guest execution:
the shared compiled module requires `fs_file_attributes_ex`, which the unrelated
tracked HEAD host-imports does not provide. That process scope was closed and
not retried. The same test passed in the shared tree; this is not claimed as
exact-projection WASM acceptance. Two initial WASM test invocations mistakenly
omitted emulator slot wrappers; both exited and retained leak-free receipts.
Subsequent emulator runs require weighted flock admission.

All tests use controlled Web Audio; no browser audibility, Windows reference,
gameplay or performance result is claimed. Original assertions and fixtures are
preserved. The final result records build, callback review, publication and
resource receipts.

After MCI prerequisite publication `c65a68d5b`, the six host suites above pass
again against that exact HEAD plus the cohesive feature. The owned callback
producer shapes are unchanged, the exact tracked predecessor chain matches the
projected hashes, and the original 111-assertion test is byte-identical to HEAD.
The worker's fresh locked `tools/build.sh` passes with 480 callback boundaries,
pending ownership and disabled nonlocal APIs unchanged; native supervision
reports exit 0, no leaks and minimum free disk 7,444,594,688 bytes. Unrelated
subsequent documentation publications do not alter the tested feature blobs.
