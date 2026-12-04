# Valid MIDI score timing, 2026-12-04

Production MCI discarded authored trailing rests. A valid format-0 score at
96 ticks/quarter with note-on at 0, note-off at 96 and end-of-track (EOT) at
192 returned duration 0.5 s and MCI_STATUS_LENGTH 500 ms instead of 1 s and
1000 ms. The minimal `_parseSmf` repair retains the maximum final track tick
and includes its conversion through the existing merged tempo timeline in
duration. It changes no event/note timestamps or synth implementation.

## Reachability and supported scope

`src/09a3-handlers-audio.wat` mciSendCommandA/W open handlers call
`host_mci_open`/`host_mci_open_w`; `lib/host-imports.js` exposes the audio
imports from `createAudioHost`. In `lib/host-audio.js`, `_mciOpen` reads the
explicit VFS file and calls `_parseSmf` for sequencer devices. The string
open path `_mciStringCommand` and asynchronous `_mciFetchLate` also call that
same parser. `_extractSmfBytes` accepts raw SMF and RIFF/RMID data chunks.
`_mciLengthMs` feeds command/string length status and the existing playback
clock. `_midiSchedule` consumes the parsed events for TinySynth or paired
notes for the oscillator backend. This is the ordinary original-game music
path, not the separate MIDI stream callback implementation.

The parser resets delta accumulation per track, merges events and tempos by
tick, and converts PPQN ticks to seconds. The reviewed supported score scope
is synchronous SMF types 0 and 1. The format field itself is not inspected;
this is not evidence that type 2 has correct semantics. Zero and SMPTE
division are explicitly refused. No unsupported formats were authored here.
DirectMusic has separate parsing/scheduling coverage; its tempo test does
not establish this MCI parser's behavior.

## Finite checks and independent expectations

Four unique tiny valid authored scores total, including the initial isolated
reproducer. The maintained `test/test-midi-valid-score-timing.cjs` uses three
scores, each through both production MCI command-open and string-open. It
uses ArrayBuffer memory, no guest module, audio device, synth or playback
timer. Its builder only encodes SMF bytes; expected tick/time/note arrays are
literal hand calculations, not a second parser or tempo integrator.

| Score | Independent timeline | Expected result |
| --- | --- | --- |
| Initial format 0 reproducer | PPQN 96, default 500000 us/qn; note 0..96, EOT 192 | note .5 s; score 1 s; MCI 1000 ms |
| Format 0 channels | Same pitch on channels 0 and 1 at 0; channel 1 velocity-zero off at 24 via running status; tempo 250000 at 48; channel 0 explicit off/EOT at 96 | channel 1 .125 s; channel 0 .375 s; score .375 s |
| Format 1 merged | Conductor tempos at 0/96/192: 500000/250000/1000000; EOT 288. Second track note 48..240, EOT 384. Third track note 0..144, EOT 192 | starts .25/0; durations 1/.625 s; EOT max 384 gives 2.75 s, MCI 2750 ms |
| Format 0 rest | Only EOT at 192, default tempo | no events/notes; score 1 s; MCI 1000 ms |

The format-1 times follow 0..96=.5 s, 96..192=.25 s,
192..240=.5 s and 192..384=2 s. The latest EOT is deliberately not in the
last parsed track. Both note pairing and mid-note tempo integration passed
before the duration repair. After correcting an initial test-only assumption
about ordering simultaneous notes (the test now compares by start/channel),
baseline was 2/6 score/caller checks passing: the merged score was 1.25 s
and the rest-only score was 0 s. After repair all 6/6 pass, including command
and string length status; the initial reproducer also passes.

Related maintained Node checks `test/test-midi-mci.js` and
`test/test-debug-midi.js` pass. They use JS/fake audio objects (the former
allocates WebAssembly.Memory as a buffer but executes no WASM module).
The first full locked build stopped at the whole-file callback census hash.
A feature-owned review anchored to the exact foreign preimage records that
the parser adds only synchronous duration data, with no callback lifetime
change. The subsequent full locked build passes; its log is retained in the run.
No MIDI stream lifetime, timing-marker or stop suites were repeated.

## Publication, recovery and limits

The parser/test/feature-review changes remain uncommitted in the shared tree:
their whole-file census predecessor is foreign, untracked audio lifecycle WIP
(`~zzzz-audio-resume-lifecycle-20261203.json`, itself following the unpublished
`~merge-box-sync-20261202.json`). Publishing that dependency is outside this
assignment. This note is the only published path; the task-owned recovery
patch includes the minimal parser hunks, new maintained test and review.
Foreign audio hunks were preserved byte-for-byte, checked by reversing only
the own substitutions in memory against the initial SHA-256. No foreign
source or review was edited, staged or committed.

Evidence: `scratch/runs/20261204-midi-valid-score-timing/`. It retains the
initial Git revision, input hashes, relevant foreign binary diff and review
patches, own recovery patch, baseline/candidate logs, full build logs, scoped
recovery verification and `result.json` written last. No source-tree copy is
needed: recover from the pinned Git revision plus these diffs. The first
test ordering error is retained explicitly in `maintained-before.log`.

This establishes only the selected valid-score parse data and MCI length
behavior. Real browser sound, hardware timing, original-game playback and
Windows reference behavior remain UNKNOWN. No emulator/game/browser,
download, benchmark, Boat box or worker was used. No vendor synth changes.
Existing oscillator minimum note length and more general SMF semantics were
not qualified by these scores. All box ID/state/expiry/create/stop-receipt
fields are null; there are no fixture processes or playback timers to retire.
