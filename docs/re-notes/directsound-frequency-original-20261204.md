# DirectSound original-frequency live PCM contract

Run: `20261204-refill-0944-directsound-frequency-original`.

Coverage inspection found separate public-dispatch frequency state tests in
`test/test-directsound-frequency.js` (mocked voice imports), production-host
recording/cursor tests, and router-only live frequency PCM tests in
`test/test-audio-voice-worklet.js`. None joined public COM reset/readback with
actual production processor output. The new
`test/test-directsound-frequency-original.js` supplies that one contract.

Microsoft's [SetFrequency documentation](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708937(v=vs.85))
specifies that DSBFREQUENCY_ORIGINAL restores the default rate from the
buffer's current format and leaves the format unchanged.
[GetFrequency](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708927(v=vs.85))
reports the playback frequency in samples per second. Cursor continuity is
checked here as an emulator regression property: resetting the rate must not
restart playback. No Windows reference capture was used.

The fixture initializes the process with existing `calc.exe` loader bytes,
without executing the application. Synthetic x86 calls published COM vtables
against the normal built module and unchanged production audio imports,
router and `WineVoiceProcessor`. An inert AudioContext adapter supplies an
8000 Hz output rate; both supplied clocks stay at zero. The only secondary
buffer contains eight mono16 frames (16 bytes), with samples
`[0,.125,.25,.375,.5,.625,.75,.875]`. There is one looping Play and three
manual processor calls, emitting just five output frames:

| Boundary | Public frequency | Output PCM, both channels | Public byte cursor |
| --- | ---: | --- | ---: |
| Initial quantum | 8000 | `[0]` | 2 |
| Live SetFrequency(16000) | 16000 | no quantum yet | 2 |
| Double-rate quantum | 16000 | `[.125,.375]` | 10 |
| SetFrequency(0) | 8000 | no quantum yet | 10 |
| Restored-rate quantum | 8000 | `[.625,.75]` | 14 |

The literal double-rate output is the positive rate-control observation.
Keeping that rate would end with `.875`; restarting would begin with `0`.
The actual final pair proves the original rate resumes at source frame 5.
GetStatus remains playing/looping, GetFormat and PCM bytes remain unchanged,
and the worklet node, epoch and cursor survive the reset. Descriptor changes
are confined to frequency and its publication sequence.

Every public call checks HRESULT/refcount, stdcall stack cleanup, stack guard,
EBX/EBP/ESI/EDI preservation and released guest spans. Output buffers have
prefix/suffix guards. Finally blocks Stop/Release both COM objects, verify
zero voices/worklet slots, free all fixture allocations, stop audio resources
and restore globals. The fixture takes one globally weighted emulator slot
under finite native supervision. The full build waits without a slot.

The baseline passes; no production defect or production edit is claimed.
The focused original frequency test and mandatory locked full build also pass.
A read-only loader control also passes using committed `HEAD:lib/host-audio.js`
in place of its foreign worktree version. Foreign DirectSound3D, MCI and
other shared edits are preserved. Initial fixture failures (wrong getter
slot and omitted descriptor publication-sequence allowance) are retained as
fixture failures in the run evidence, not reported as emulator defects.

This establishes one integer-rate, mono16, looping, worklet contract. It
does not establish device audibility, clock timing, fallback playback,
fractional rates, other formats or driver-wide conformance.

Run locally with `node test/test-directsound-frequency-original.js` after the
normal build, inside a free emulator slot. The optional first argument selects
an explicitly retained module. Evidence includes exact relevant diffs,
owned new-file patches, logs and finite-scope receipts under the run folder.
