# Playing DirectSound duplicate survives original Release — 2026-12-04

Extended only `test/test-directsound-duplicate-sharing.js`, in its existing
`liveSamples` fixture. Inspection found shared-allocation survival after source
slot reuse and real-processor consumption of edits by two playing voices, but
the latter stopped both buffers before Release. There was no exact public
Release-to-surviving-processor contract.

The fixture initializes the process with the existing `calc.exe` PE, runs no
application, and invokes the production DirectSound factory and published COM
vtables through x86 calls with stdcall stack checks. Existing mono16 literal
samples, public Lock/Unlock and ordinary looping Play feed the real host voice
manager, router and `WineVoiceProcessor`. Fake WebAudio nodes provide plumbing;
two-frame manual quanta execute the unchanged processor. No production, WAT,
host or router source was edited, and foreign WIP remains unadopted.

After the existing playing-edit checks, both public cursors are at byte zero.
Final original-buffer Release returns zero without Stop. The duplicate keeps
its node and router slot, emits literal stereo PCM `[-1, 0.5]` followed by
`[0.75, -0.5]` in each channel, advances its public byte cursor `0 -> 4 -> 8`,
and reports status 5 (PLAYING|LOOPING) throughout. No Play, seek or edit occurs
between original Release and these future samples. Observed real router release
calls retire only the original slot, then the duplicate's distinct slot exactly
once on its final public Release. Node disconnections, active-slot counts and
host teardown additionally check that the surviving node stays connected until
Release and that teardown does not return its slot or disconnect it twice.

Evidence: `scratch/runs/20261204-directsound-playing-duplicate-survival/`.
The focused `node test/test-directsound-duplicate-sharing.js --live-samples-only`
passed in emulator slot 1 (42 public calls). Its retained complete production
module SHA-256 is
`72a8bff257864ac03c354b5130f56c2c3dbd5e8b62215e735e172c4619bb8f70`.
The locked full `flock /tmp/wine-build.lock bash tools/build.sh` passed, then
`node test/test-directsound-duplicate-sharing.js build/wine-assembly.wasm`
passed in emulator slot 1: all 2,775 original sharing checks and the extended
42-call live fixture. The stamped build artifact SHA-256 is
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`;
the compile helper's artifact omits the build's region-layout custom section.
Both tested artifacts are retained. The source fingerprint comparison found
no changes in the recorded production/helper paths during validation.
Source recovery uses the recorded Git commit, binary production diff and owned
test/note patches; no source-tree copy is retained. The existing PE SHA-256 is
`cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.

This is emulated DirectSound compatibility coverage, with no browser/device
audibility, game, performance or Windows-reference claim. No Boat box was
created: box ID/state/expiry/stop receipt are all null.
