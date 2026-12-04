# DirectSound playing seek contract review, 2026-12-04

No demonstrated defect in the requested ordinary secondary PCM ring contract.
Maintained assertions already cover the bounded behavior; stopped after reading
them and the actual implementation, without redundant execution or source/test
changes. This concerns Windows game sound compatibility inside the emulator.

Evidence: `scratch/runs/20261204-directsound-playing-seek-contract/`.
`review-pins.json` records the reviewed commit and nine file hashes;
`relevant-foreign.patch` preserves the relevant existing host-audio WIP.
No game, browser, device audio, download, emulator, benchmark or Boat run occurred.

The maintained assertions are:

- `test/test-directsound-set-current-position.js`: actual compiled public
  handler with real host voice manager, 64-byte mono8 secondary buffer. Partial
  looping playback reaches byte35; SetCurrentPosition(48) immediately reports48,
  then20ms advances to4 through the whole ring. Live one-shot seek24 is separate
  from Stop freezing30 and later Play. This fixture uses handler exports and
  clock-derived host positions, not a worklet output tap.
- `test/test-directsound-play-transitions.js`: actual x86 COM calls and real
  host PCM tap. After partial one-shot playback, seek56 produces literal bytes
  `[184,185,186,187,188,189,190,191]` on the next pump. Its earlier Stop/Play
  control separately freezes40 and resumes with `[168..175]`. It also checks
  public status flags and distinct re-Play behavior. Direct/sparse RPC coverage
  already exists; no expansion was needed here.
- `test/test-audio-voice-worklet.js:183`: actual WineVoiceProcessor consumes
  eight frames, publishes cursor8/ACK_EPOCH1, then START_BYTE4/EPOCH2 yields
  first sample4/128 and ACK_EPOCH2. Descriptor PLAYING remains set during seek;
  clearing PLAYING is a separate control.
- The same file's router/processor lifecycle regression uses the actual router
  and registered processor, not a copied renderer. Its tiny stereo16 ring seeks
  to aligned byte12, with next samples left `[-1,.5,.25]`, right
  `[.5,-.5,-.25]`, alive=true, cursor8 and new consumption12 bytes.
- Its maintained `seek-refresh-frequency-stereo16` sequence separately checks
  byte12 seek with next left samples `[.75,.375,0,.125,.25,.375,.5,.625,.75]`,
  cursor12 and reset consumption18. Existing fractional-timeline assertions
  cover phase continuity. No new frequency or wrap/notification matrix added.
- `test/test-directsound-replay-playing.js` distinguishes unchanged looping
  Play (no host restart) from changing flags and Stop/Play. The ring-wrap test
  checks the complete ring rather than a truncated tail and continued playing.

Implementation inspection connects these controls: the public
`$handle_IDirectSoundBuffer_SetCurrentPosition` in
`src/09a8-handlers-directx.wat` validates the secondary buffer and range, stores
the target byte, and calls `host_voice_play_ring` with the full buffer and
existing loop flag only when playing. It does not clear the playing flags or
call Stop. `lib/host-audio.js` forwards the new offset to router.route without
refresh=true. `lib/audio-worklet-host.js` therefore publishes START_BYTE and
increments EPOCH while retaining the existing node and playing flag. In
`lib/audio-voice-worklet.js`, the next process call observes the epoch, sets
cursor to target/frameBytes, clears ended, consumption and cached phase, then
renders and publishes its cursor/acknowledgement. This phase-reset conclusion
is static inspection; no new fractional-preseek runtime proof is claimed.

The public-handler/host-tap and actual router/processor assertions are separate
maintained controls. They do not prove one continuous public COM-to-worklet
execution, real AudioWorklet scheduling, device output or original game audio.
No runtime PASS is claimed by this review. Semantics were sufficiently clear
from the maintained contract and implementation; no reference run or Wine
ground truth was used.

Only this note is committed. Focused tests and the locked full build were not
run because no code changed and the task explicitly says to stop on sufficient
maintained assertions. Foreign WIP remains unmodified and unadopted. No owned
emulator process or slot exists; box ID/state/expiry/stop receipt are all null.
