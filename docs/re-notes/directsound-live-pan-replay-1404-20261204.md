# DirectSound stopped pan and same-buffer replay, 2026-12-04

No production defect reproduced. The uncommitted test
`test/test-directsound-live-pan-replay-1404.js` exercises one public x86 COM
route through the compiled Windows 98 emulator and real headless host audio.
Production files were read only; foreign shared-tree work remains untouched.
Evidence: `scratch/runs/20261204-refill-1404-directsound-live-pan-replay/`.

The existing live-volume-pan note and `test-directsound-volume-pan.js` were
inspected first. They prove live stereo pan PCM and retain a mocked Stop/restart
state case, but do not change pan while stopped and render the replay. The
replay-playing, play-transitions, loop-replay-transition-1346 and
notify-stop-replay-1325 suites cover replay, cursors and events without that
pan change. Loop-refresh covers host-level pre-Play pan metadata. The
volume-pan-shared suite guards public scalar outputs. No equivalent joined
stopped setter/replay/PCM assertion was found; no duplicate matrix was added.

[Microsoft SetPan](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708938(v=vs.85))
specifies relative channel volume and the endpoints -10000 (left) and 10000
(right), with the opposite channel silent. This test uses endpoints only;
it does not certify intermediate centibel attenuation. Static inspection found
`dsbuf_set_control` stores the per-buffer pan and updates an existing voice even
while stopped. `dsbuf_ensure_voice` returns the existing voice on replay rather
than restoring an older setting. The test checks the resulting PCM, independently
of these internal implementation details.

The guest authors sixteen unsigned mono8 samples, all 160, at 1000 Hz, with
CTRLPAN and CTRLPOSITIONNOTIFY. Public Lock/Unlock supplies the PCM. Hard-left
looping Play emits eight frames, then Stop freezes cursor8. After 32 guest ms
of silence, public SetPan(10000) succeeds without starting playback, allocating
a voice, moving the cursor or signaling an event. Another 32 stopped guest ms
remains silent. Replaying the same buffer uses the same host voice and emits
two eight-frame chunks, crossing the ring boundary and position12 once.

The shipped CLI WAV mixer is evaluated unchanged with a test-local export, as
in the existing live-pan suite. Every byte of each of the three WAV outputs is
checked: complete PCM stereo16/44100 header, 352 frames of [8192,0] before Stop
or [0,8192] on replay, followed by its one silent rounding frame. Thus both
replay chunks exclude stale left pan. Raw PCM spans, format and gain metadata
are checked separately. Final Stop and three additional 64 ms guest advances
produce no new PCM or events. The entire event sequence is STOP, position12,
STOP; public zero-time waits verify auto-reset consumption and absent events.

Every public call checks HRESULT/return storage and its full perimeter, stdcall
stack cleanup, nonvolatile registers, finite guest return, distant stack
guards, unchanged guest code, and zero borrowed-span/overflow counters.
All scalar/Lock outputs and immutable format/descriptor/IID/notification inputs
have full byte guards. Authored PCM and its perimeter remain unchanged.
Public Release closes notification interface, buffer and root; CloseHandle
closes both events. Voice map, notification timer and live registration set
are empty. Finally always calls stopAudio; temporary WAV storage is removed.

The focused route passed (83 public calls, module SHA-256
`e5138d0a61259dc2fb3a7821563740397e24c429fa557e0b836d2c3ed557c7e3`), as did
the existing live-pan original. A negative oracle deliberately expects left PCM on the
first right replay chunk. The latter must fail the full mixed-PCM comparison;
it failed exactly there (exit1), without mutating production or the test.
Its finally block stops audio; its public Release assertions were not reached.
Initial `focused-1.log`
records invalid supervisor deadline arguments; no emulator ran in that scope.
The mandatory locked build never acquired the lock: its supervisor terminated
the flock waiter when shared free space reached 5,990,842,368 bytes, below the
6,000,000,000 floor. Its receipt records SIGTERM, disk low space and leaked:false.
This closes that scope; no build pass, post-build test or code commit is claimed.
The small literal input checks briefly added after the passing run were removed,
returning the test byte-for-byte to the passing version. The test stays persistent
uncommitted WIP, with its exact new-file patch in evidence. Only this independent
note is committed. No unrelated cleanup or build retry was performed.

Limits: headless guest-clock recording output only. No real Windows/Wine,
browser/WebAudio rendering, worklet DSP, device audio, game, performance or
intermediate-pan law claim. calc.exe initializes the process; none of its game
or audio behavior is the oracle. The compiler builds current shared source;
source pins and relevant binary Git diff record foreign WIP without adopting
it. No module, game media or source tree was copied. No Boat box was created:
box ID, state, expiry, creation and stop receipt are null. No workers launched.
