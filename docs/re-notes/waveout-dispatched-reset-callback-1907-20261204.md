# Dispatched waveOut completion after Reset

This change implements Windows 98 guest game audio compatibility inside the
emulator. A host timeout already dispatched before `waveOutReset` can run after
the guest requeues the same header. `_armWaveDonePoll` must verify both timer
ownership and poll-record identity before releasing PCM or polling again.

The existing guard and regression fixture remain unchanged from the released
201906 evidence. The fixture invokes the retired callback after Reset and
same-header requeue, checks replacement PCM, timers and notifications, then
checks ordinary completion of both replacement headers.

Fresh validation in the 225529 assignment passed the unchanged focused fixture
and four adjacent tests: `test-waveout-audio.js`, `test-wave-callback-queue.js`,
`test-snapshot-audio-graph.js` and `test-midi-retired-timer-callback.js`.
Each ran once under `tools/native-supervise.cjs` with an emulator slot lock and
the 6,000,000,000-byte disk guard. These are fresh results, not historical PASS.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` then failed at
`callback-census`: `changed producer lib/host-audio.js:host-file (sha256); review
its lifetime`. The compiler did not run; 47 build steps were not started. This
was a gate failure, not lock contention. The assignment stopped without retries,
gate changes, staging, commit or publication. All supervised scopes closed with
`leaked: false`; disk remained above the required floor.

The 225529 fetched origin/main and local HEAD were `941a3678a`; no newer publication
of this fixture was found in that assignment.
Exact repair/test/note patches, fresh validation log, supervisor receipts and
preservation metadata are in
`scratch/runs/20261204-refill-20261204T225529-wave-cancelled-completion/`.

The author resumed in
`20261204-next-20261204T225756-wave-callback-build-repair` after the released
225529 scope. The complete actual host-audio diff and surrounding callback
retirement paths were reviewed before adding an anchored feature review.
The mixed-tree companion anchors the released MCI alias lifetime predecessor
and covers current shared audio bytes for local build validation. Publication
uses a separate review anchored to the tracked HEAD chain and exactly HEAD
plus this timer/poll guard; foreign audio hunks are excluded. The census code,
producer shapes and pending ownership assertions are unchanged.

The original regression is byte-identical to the released fixture. Fresh
validation and the publication receipt are retained in the new run directory,
including the mandatory locked build, the focused fixture and its four
adjacent suites, and an in-memory HEAD-plus-guard execution of the unchanged
focused fixture. A negative control uses HEAD without the guard and must fail
the replacement-PCM assertion. These host fixtures exercise production emulator
audio handling; they make no browser, audible-output or Windows-reference claim.
