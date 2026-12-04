# DirectSound duplicate edited samples, 2026-12-04

One tiny ordinary mono16 fixture now joins public x86 COM calls to the real
production host voice manager, worklet router, processor and recording mixer.
It verifies Windows game sound-effect compatibility inside the emulator.
No production defect was demonstrated; no production source changed.

Inspected first, without executing their broader matrices:

- `test/test-directsound-duplicate-sharing.js` already checks published COM
  vtables, bidirectional public Lock/Unlock edits, independent public cursors,
  shared allocation lifetime and literal bytes at the real voice bridge.
  Its bridge capture does not render those samples through a processor.
- `test/test-directsound-play-transitions.js:165` checks public x86 COM
  duplication, independent positions/rates and edited literal bytes at the
  real headless host tap. It does not execute the worklet processor.
- `test/test-directsound-volume-pan.js` checks duplicate controls with mocked
  imports. Its separate live pan fixture executes real routing, processor PCM
  and recording mixing for one stereo16 buffer, without duplication.
- Maintained processor/router tests exercise literal PCM and cursor continuity
  separately from public DirectSound duplication. These separate assertions
  did not supply the requested continuous public duplicate-to-output proof.

The added fixture is in `test/test-directsound-duplicate-sharing.js`, selected by
`--live-samples-only` and also included in its ordinary invocation. It compiles
the complete production module without test exports or handler extraction.
`calc.exe` initializes the process only; no application is run. The public
factory thunk and published COM vtables are called by bounded x86 instructions,
with HRESULT and stdcall stack checks on all 20 calls.

An eight-frame, 44100 Hz mono16 secondary buffer initially contains zeroes.
After public DuplicateSoundBuffer, public Lock/Unlock through the original
replaces its samples with
`[-32768,16384,24576,-16384,8192,-8192,12288,-24576]`.
Both buffers then Play looping, starting at independently set byte offsets0
and8. The real processors emit original `[-1,.5]` and duplicate `[.25,-.25]`
in both output channels. Public GetCurrentPosition reports4 and12.
Processing only the original again emits `[.75,-.5]`; its public cursor moves
to8 while the duplicate stays12. Public Stop/Release returns both router slots.
The oracle is literal output plus public positions, not shared-pointer equality
or private descriptors.

The real host recording tap supplies both voices to the unchanged production
`lib/cli-recorder.js` WAV writer, exposed through a test-local export. Its
literal stereo16 mix is `[-17377,-17377,5792,5792]`, including neutral pan's
equal-power gains. The temporary WAV is removed after checking these samples.

Proof boundaries: this edit occurs **after duplication and before playback**.
It does not establish a mid-play edit/refresh contract. WebAudio context/nodes
are plumbing adapters; the real router and WineVoiceProcessor execute manually
with two-frame quanta. Recording mixing executes separately from processor
output. Browser scheduling, WebAudio device mixing, physical speakers and
audibility are untested. No game, browser, download, performance, Boat or worker
run occurred; box ID/state/expiry/stop receipt are null.

Evidence: `scratch/runs/20261204-directsound-duplicate-live-samples/`.
`focused.log` passes this single fixture; `build.log` records the successful
locked full build. The exact focused module is retained as `tested.wasm.gz`,
SHA-256 `72a8bff257864ac03c354b5130f56c2c3dbd5e8b62215e735e172c4619bb8f70`
after decompression. Review pins and the relevant foreign binary Git diff
preserve the existing audio/WAT/census WIP without adopting it. Only this note
and the owned test are committed. Existing broader format/lifecycle matrices
were not rerun. No owned emulator process, lock or temporary directory remains.
`pin-verification.json` separately records the canonical build artifact hash;
it differs from the focused compiler-helper module and is not substituted for
the tested module's identity. The repository-wide evidence checker reports
pre-existing foreign run errors; its complete output is retained.
