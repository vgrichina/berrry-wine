# DirectSound duplicate cursor independence review, 2026-12-04

Stopped on equivalent maintained coverage. This is Windows 98 emulator game
sound compatibility work. Production files remained read-only; no defect was
reproduced, test added, emulator run, or runtime PASS claimed.

Inspected duplicate/live-edit and seek suites first. The exact requested tiny
guest-clock contract already exists in
`test/test-directsound-duplicate-initial-state.js`:

- Public factory thunk and published x86 COM vtables create a 16-byte, 1000 Hz
  mono8 secondary buffer and duplicate it. Source explicitly seeks to byte 4;
  duplicate explicitly seeks to byte 8. Initial duplicate state is observed
  only, never treated as a native Windows oracle.
- Public Lock/Unlock through the duplicate replaces shared byte 8 with 201;
  Lock through the source checks the entire literal 16-byte changed payload.
- With the source playing, advancing the injected guest audio clock 2 ms and
  pumping the real host tap yields literal PCM chunks `[132,133]` and
  `[201,137]`. Public cursor/status pairs then are source `(6,1)` and duplicate
  `(10,1)`. With the source stopped, only `[201,137]` is emitted, source stays
  `(4,0)`, and duplicate reaches `(10,1)`.
- Duplicate Stop and seek separately leave the source state intact. Cleanup
  Stops/Releases each duplicate, Stops the source, then Releases source/root;
  it asserts the host voice map is empty and calls stopAudio in finally.

`test/test-directsound-play-transitions.js` additionally checks shared PCM,
explicit seeks 8/32, guest-clock advancement, independent rates and both play
and write cursors through public COM (direct and sparse RPC). Its duplicate
emits literal `[201,202,203,204,164,165,166,167]` while the source stays at 16.
`test/test-directsound-duplicate-sharing.js` has public bidirectional edits,
independent controls/lifetime and an eight-frame mono16 live-samples fixture
with real router/processor PCM, different seek offsets 0/8 and independent
cursor advancement. `test/test-directsound-seek-consumption.js` and the
playing-seek review cover separate single-buffer live-seek output contracts.
No additional matrix was justified.

Microsoft's [DuplicateSoundBuffer contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708944(v=vs.85))
specifies shared sample memory, independently changeable parameters, independent
Play/Stop and last-reference sample lifetime. Its
[SetCurrentPosition contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708935(v=vs.85))
uses byte positions in secondary buffers and continues playback after a live
seek. Reviewed production handlers retain shared sample allocation but separate
object state/voice handles; SetCurrentPosition changes only the selected
object's stored position and, if playing, its host ring start. GetCurrentPosition
reads that object's cursor and writes through guest memory helpers.

ABI/guard limits were inspected explicitly: the equivalent tiny fixture checks
every HRESULT/final Release, bounded x86 return, stdcall stack restoration and
16-byte outer guards around its 16-byte output arena. It does not guard every
unused byte inside that arena, assert the write cursor, or check nonvolatile
register/code/stack sentinels. Other suites' Lock guards do not establish full
output guarding for this fixture. These limits are recorded, not claimed as
passes or expanded into another test. Its PCM oracle is the real headless host
tap, not physical speakers or a continuous COM-to-worklet render. No browser,
game, native Windows, Wine reference, device audio or performance run occurred.

Evidence: `scratch/runs/20261204-refill-1355-directsound-duplicate-cursor-independence/`.
Reviewed Git/hash pins and relevant foreign binary diffs identify the inspected
shared WIP without adopting it. Only this note is committed. Focused tests and
the locked full build were intentionally not run: no code changed and the task
requires stopping on equivalent coverage. The proposed new test path remains
absent. No source/module/media copies were made. No workers, emulator slots or
Boat boxes were used; box ID/state/expiry/create/stop receipt are null.
