# Public DirectSound natural-stop completion

One regression in `test/test-directsound-public-natural-stop.js` links a
publicly registered `DSBPN_OFFSETSTOP` event to public `GetStatus` and final
`GetCurrentPosition` for one ordinary finite mono8 PCM buffer. This is Windows
game audio compatibility engineering inside the emulator. Production and
existing tests were read only; no defect or production repair was needed.

Existing coverage was inspected before writing the case:

- `test-directsound-notify.js` registers a stop sentinel, but delivers it via
  explicit Stop. Its later natural end registers only a positional event and
  does not assert public status or final cursor.
- `test-directsound-notify-host.js` asserts natural-stop delivery once through
  the host bridge, and has real processor controls for looping voices. It has
  no public x86 COM status/cursor queries.
- `test-directsound-completion-cursor.js` establishes completed play/write
  cursors 0/15 for a 64-byte buffer, with public status queries, but registers
  no notification event.
- `test-directsound-duplicate-sharing.js` provides public x86 COM and real
  processor integration patterns, but no combined natural-stop case.

The new case compiles the complete canonical module without test exports or
source transformations, executes authored x86 calls through the public factory
thunk and COM vtables, and uses the production single-thread event table for
public `CreateEventA`, zero-timeout `WaitForSingleObject`, and `CloseHandle`.
It restores production event imports that the render helper ordinarily stubs.
Observation wrappers forward voice and event calls unchanged.

The literal contract is one non-looping Play of 64 mono8 frames at 1000 Hz.
The registered auto-reset stop event is initially unsignaled, stays unsignaled
at Play and after 32 frames, and is delivered exactly once after all 64 frames.
The deterministic PCM tap independently verifies the two halves and complete
byte sequence 128..191. The stop signal is observed before any post-completion
status/cursor query. A public wait consumes it; a second wait and three further
pumps stay unsignaled. Public status changes from 1 to 0; final play/write
cursors are 0/15, matching the existing completion-cursor contract. Repeated
queries preserve those results. No public Stop is called, and an observation
wrapper independently asserts no host `voice_stop` occurs before release.

This uses the existing headless deterministic guest-clock/PCM-tap consumption
route. The emulator's compiled x86 execution, COM handlers, host voice manager,
notification pump and real process-local event table execute. No fake device
plumbing is needed; no AudioContext, WineVoiceProcessor, hardware output or
audibility is proved. There is no wall-clock timing assertion and no invented
native-Windows behavior. No game, download, browser, performance run, Boat box,
worker or Windows reference run was used.

Validation: focused test PASS (one case, 26 public x86 calls, 64 PCM bytes,
one stop signal); `flock /tmp/wine-build.lock bash tools/build.sh` PASS.
The same case also passed against the built module `356b5c1c…`; the default
compile helper produced `72a8bff2…`. Their non-custom sections are byte-identical
(the build adds metadata); both exact modules are retained.
Evidence and exact tested module: `scratch/runs/20261204-directsound-public-natural-stop/`.
The test accepts an optional raw/gzipped compiled module as its first argument;
without one it compiles canonical source. The run retains module hash, logs,
input hashes, relevant foreign working-tree binary diff and owned-file patches.
Recover source from the own-path main commit plus the retained production diff;
the fixture is the existing `test/binaries/calc.exe` (hash in evidence), used
only to initialize the process, never to execute the application.
