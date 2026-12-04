# Valid PCM WAV layout through production MCI (2026-12-04)

Bounded result: no demonstrated defect in the selected valid PCM8/16 mono/stereo
layouts. Production source and maintained tests were read only. Evidence and the
reproducible JavaScript control are in `scratch/runs/20261204-mci-valid-wave-layout/`.

Reachability: `src/09a3-handlers-audio.wat` implements mciSendCommandA/W by
calling host `mci_open`/`mci_open_w`, recording the returned device, then forwarding
play/status through `mci_command`. `lib/host-imports.js` installs the actual
`createAudioHost` imports and supplies its VFS reader, preserving Uint8Array
subviews returned by `ctx.readFile`. In `lib/host-audio.js`, `_mciOpen` and string
open call `_parseWave`; MCI_PLAY calls `_waveSchedule`, `_waveStartSource`, then
`_decodeWave`. MCI_STATUS_LENGTH uses the parsed duration. This WAT path was
inspected, not executed.

Existing maintained coverage was located by content before choosing controls:

- `test/test-midi-mci.js:66` constructs a mono PCM16 WAV; its waveaudio block
  around line 359 checks wide open, 4000 frames at 8000 Hz, nonzero decoded
  samples, a 0.5-second buffer, the Wave mixer bus and 500-ms MCI length.
- `test/test-mci-compound-element.js:181` checks compound waveaudio string
  open and parsing, without exact channel sample expectations.
- `test/test-audio-mixer.js:124` checks literal stereo PCM16 channel order for
  waveOut, a different decoder entry from MCI RIFF/WAVE parsing.

Those tests were inspected and not rerun: the first two mix in MIDI and
lifecycle work outside this task. They do not completely cover the selected
MCI layouts, so four run-local controls filled that gap without adding tests
to the repository or exposing private parser functions.

Command: `timeout 15s node scratch/runs/20261204-mci-valid-wave-layout/check.cjs`.
All four fixtures passed. Each is a 62–72-byte valid PCM RIFF/WAVE image in a
Uint8Array subview at byte offset 7, with sentinel bytes outside the view and a
three-byte JUNK chunk plus its required zero pad. The chunk appears before fmt
or between fmt and data. Mono8 also has an odd five-byte data chunk with a pad.

| Fixture | Open route | Frames | Duration (seconds) | Literal channel expectations |
|---|---|---:|---:|---|
| PCM8 mono | narrow command | 5 | 0.000625 | `[-1,-.5,0,.5,.9921875]` |
| PCM8 stereo | wide command | 4 | 0.0005 | L `[-1,-.5,0,.9921875]`; R `[.9921875,.5,-1,-.5]` |
| PCM16 mono | string | 4 | 0.0005 | `[-1,-.5,.5,.999969482421875]` |
| PCM16 stereo | narrow command | 4 | 0.0005 | L `[-1,-.5,0,.999969482421875]`; R `[.999969482421875,.5,-1,-.5]` |

Actual `createHostImports` open/play/status calls reached the private parser and
decoder without replacing either. An inert context's createBuffer returned
Float32Array planes; every decoded sample, channel count, sample rate, frame
count and duration matched independently written literals. Exactly one buffer
and source were created per fixture and connected to the Wave bus. File bytes
and surrounding sentinels remained unchanged. Current host MCI millisecond
rounding returned 1 for each file; the string control also checked status text.
That records implementation behavior, not a claim about original Windows
submillisecond status semantics.

The graph has no audio device or rendering. Import success alone is not the
oracle: exact buffer contents and scheduling arguments were asserted. No
audibility, original-game compatibility, browser behavior, timing accuracy or
performance claim follows. No guest WASM, emulator, browser, game, capture,
download, disassembly, benchmark, Boat box or worker was used. No malformed or
modern-format matrix, PCM worklet/frequency test, MIDI test or lifecycle test
was run. Original Windows behavior remains unknown where not established.

Recovery: `initial.json` records the exact starting Git commit, Node version
and relevant file hashes; `foreign-before.patch` retains the relevant existing
binary diff. `check.cjs` is the sole fixture recipe and test input; `check.log`
retains observations. `own-recovery.patch` restores this note. Final scoped
checks compare relevant file hashes and foreign diff bytes. No production
repair or dependent WIP was authored. Fixtures exist only in process memory;
devices are closed and task audio stopped in finally blocks. The Node process
exited naturally; the board watcher was retired before final publication.
All box ID/state/expiry/create/stop-receipt fields are null.
