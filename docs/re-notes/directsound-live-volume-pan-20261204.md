# DirectSound live volume/pan boundary, 2026-12-04

One ordinary secondary stereo16 PCM buffer now has a maintained neutral-to-full-right
live pan control in `test/test-directsound-volume-pan.js`. It passes through compiled
public API dispatch, the production host voice manager, real worklet router and
`WineVoiceProcessor`, without another Play, Stop, seek or buffer replacement.
No production defect was demonstrated; only the test and this note change.
This is Windows game audio compatibility inside the emulator.

Evidence: `scratch/runs/20261204-directsound-live-volume-pan/`. The focused test
passed (`focused-4.log`); the locked full build also passed (`build-final.log`).
Earlier focused logs retain three fixture failures: an unbounded shared-arena
descriptor copy, expecting the router to normalize its exact-end cursor, and
registering the recording pump after host construction. Each process exited;
these were test mistakes, not demonstrated emulator defects. No game, browser,
device audio, download, performance, Boat or worker run occurred.

Maintained assertions were inspected first:

- `test-directsound-volume-pan.js` already dispatched actual public handlers,
  checked stored controls, validation and host-import events after Play. Its
  voice imports were mocks: these events proved neither real host updates nor PCM.
- `test-volume-control-audio.js` exercises SndVol32 sliders, mixer logs and meter
  pixels with injected peaks. It proves neither secondary-buffer pan nor rendered
  audio. It was inspected, not executed.
- `test-audio-mixer.js` checks real host graph routing against fake WebAudio nodes,
  decoded scheduled waveOut PCM, bus gain values and peaks. Its fake nodes do not
  render gain/pan into output samples. It was inspected, not executed.
- `test-audio-worklet-routing.js` checks routing, node lifetimes and fallback
  against fake nodes. `test-audio-voice-worklet.js` runs the real processor with
  literal PCM and cursor/epoch expectations, but has no live pan assertion.
- `test-directsound-loop-refresh.js` separately checks recording-tap gains after
  host volume/pan changes **before** Play, including hard-right pan without an
  AudioContext. `test-cli-frozen-recording.js` checks production recording mixed
  samples with authored gain metadata. Neither joins public live pan to output.

The minimum added control uses public CreateSoundBuffer, Lock/Unlock and Play on
one four-frame, 22050 Hz stereo16 buffer. Independent left/right source samples are
`[8192,16384,24576,-16384]` and `[-16384,-8192,8192,16384]`. At 44100 Hz the actual
processor's first four samples are left `[.25,.375,.5,.625]`, right
`[-.5,-.375,-.25,0]`, cursor8. Public SetPan(10000) succeeds at this boundary. The
next four pre-gain samples are left `[.75,.125,-.5,-.125]`, right
`[.25,.375,.5,0]`. The descriptor is unchanged immediately after the setter,
including epoch/cursor/playing bits; the processor keeps the same phase object
and node. Exactly one worklet node exists. The router reaches byte16 at the exact
ring end; public GetCurrentPosition normalizes it to0, and public GetStatus is5
(PLAYING|LOOPING). Stop/Release then return the slot.

Output proof boundaries are deliberately separate:

1. **Executed adapter proof:** real `voice_set_pan` converts10000 to1 and updates
   the existing fake StereoPannerNode's parameter. Worklet→gain→pan connections
   remain in place, with gain1. Actual browser WebAudio mixing is not executed.
2. **Executed processor proof:** the real processor emits the literal pre-gain
   samples above and continues its cursor/phase. Pan is downstream of this node;
   these samples must remain unchanged by pan.
3. **Executed recording mixer proof:** the real host tap supplies two chunks to
   the shipped `lib/cli-recorder.js` WAV writer. The test exposes that private
   function through a test-local module export; decoding/resampling/mixing code
   is unchanged. Literal interleaved output is
   `[5792,-11585,8689,-8689,11585,-5792,11585,-5792,
   0,8192,0,12288,0,16384,0,16384]`.
   This proves production recording PCM changes to right-only at the boundary.
   The recording writer holds each chunk's last sample during interpolation;
   its output is distinct from the continuously interpolating worklet output.

Static trace: `src/09a8-handlers-directx.wat` public SetVolume/SetPan call
`dsbuf_set_control`, validate capabilities/ranges, store buffer state and call
`host_voice_set_volume_db`/`host_voice_set_pan` for an existing voice. Imports in
`src/01-header.wat` are supplied by `lib/host-imports.js` through
`lib/host-audio.js`. Volume uses `10^(centibels/2000)`; pan uses
`centibels/10000`. VoiceManager changes existing gain/pan values without routing,
seeking, recreating the node or changing playback flags. The worklet router
connects its node to the existing gain chain. The processor renders pre-gain PCM;
the recording tap separately supplies gains to the production recording mixer.

The added live transition is **pan only**. Existing public volume assertions
remain; no new live attenuation-output proof is claimed. Public dispatch is
called by a tiny WAT test export, not by original game code or an x86 COM thunk.
Module loading and WebAudio nodes are adapters; scheduling, browser stereo-pan
semantics, hardware output and real-time quantum timing remain untested. The
four-sample quantum is an explicit manual processor invocation. The host clock
and recording pump advance deterministically at that boundary.

Only the owned test and note are committed. Source pins and binary Git diffs
retain relevant foreign WIP without adopting it. The harness compiles its own
extra-WAT modules; no hash of an exported runtime module is available, and the
build artifact is not substituted for that identity. No owned emulator process,
slot or temporary directory remains. Box ID/state/expiry/stop receipt are null.
