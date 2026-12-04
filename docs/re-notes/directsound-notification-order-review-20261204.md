# DirectSound notification ordering review — 2026-12-04

Existing coverage meets this bounded review's wrap/stop condition. No new controls,
matrix, source changes, or tests were needed. This concerns the guest Windows audio
API for original games inside the emulator.

`test/test-directsound-notify-host.js:67` registers offsets/handles
`0:10, 25:11, 25:12, 99:13, STOP:14` on a 100-byte ring. Lines 79–89 set
2000 bytes/s, seek to 70, advance 15 ms across wrap, and assert literal delivery
`[10,13]`, then explicit Stop `[14]`, then no further crossings. These assertions
cover **registration-array delivery order within a pump**: they do not prescribe
chronological order of crossed offsets (99 precedes 0 along this traversal).
Lines 95–99 separately assert position-before-natural-stop `[20,21]` for a
one-shot starting at 40 and ending at 100, followed by no repeated completion.
`test/test-directsound-notify.js:116` additionally covers the native COM path:
multiple laps yield `[101]`, followed by explicit Stop yielding `[101,102]`.
These are source assertions inspected here, not fresh execution results.

The actual path is in `src/09a8-handlers-directx.wat`, not the general audio WAT
fragment: `$dsnotify_set` gathers/validates the guest notification array and calls
`$host_voice_notify_set` (line 10025); the public Notify handler calls this helper.
Buffer Play (10388), live SetCurrentPosition (10453), and Stop (10607) reach
`voice_play_ring`/`voice_stop`. In `lib/host-audio.js:5068`, registration enters
`notifySet`, which copies entries in caller order. `playRing` calls `notifyStart`;
the completion pump (839), direct calls, and optional timer call `notifyPump`.
That pump (1433) visits ordinary entries in array order, coalesces repeated lap
crossings per entry, then emits natural STOP entries. `notifyStop` (1479) pumps
pending position crossings before explicit STOP and avoids duplicating natural
completion in that call. `_notifySignal` (1336) uses the final host `set_event`,
including the ThreadManager override when present.

For worklet playback, `lib/audio-voice-worklet.js:245` resets consumption on a
new seek epoch and publishes unwrapped consumed bytes under a seqlock (267).
`lib/audio-worklet-host.js:324` accepts only coherent current-epoch progress;
`notifyProgress` (host-audio line 1395) uses it instead of clock-derived progress.
The existing host test also covers worklet laps, refresh, epochs and suspension,
but its worklet cases do not independently assert two-offset wrap delivery order.

Adjacent circular-consumption, completion-cursor and seek-consumption tests cover
PCM regions, completed cursor/query order, and seek/Stop/Play consumption. They
are not additional notification-order evidence. They require guest/WASM execution
and were only read. The host notification test was also only read; it includes
a 512 MiB shared-memory broker and a native Worker, unnecessary for this review.

No concrete uncovered defect was established. Current-runtime success, audible
output, game behavior, Windows reference ordering, and any guarantee that a guest
waiter observes host SetEvent call order are **UNKNOWN**. No Node stub is used as
a Windows or audible reference. Per the task's early-stop rule, investigation
ended after establishing existing coverage.

Evidence: `scratch/runs/20261204-directsound-notification-order-review/` contains
the exact reviewed Git revision, source hashes, relevant foreign binary diff,
review record, and this note's recovery patch. Production/tests remained read-only,
including foreign host-audio changes. No runtime, build, download, media writes,
benchmark, Boat box, or workers. Disk and all box fields are null in the result;
free disk was checked separately against the 6 GiB floor.
