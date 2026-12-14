# Rollcage native brake/resume attempt (5596, 2026-12-14)

**UNKNOWN: the single launcher intent failed in the run helper before a guest
was created.** No controls screen, race, acceleration or brake input was reached.
No emulator defect or brake/deceleration response is established. Evidence:
`scratch/runs/rollcage-browser-brake-resume-20261214T5596/` (`result.json` last).

The planned native Windows 98 game task was one default race through Arcade →
Harpoon → Daytona → Jet → Begin, a stationary countdown check, one Up hold of at
most 650 ms, two neutral coast HUD captures about 250 ms apart, one documented
brake hold of at most 500 ms with Up released, one Up hold of at most 650 ms,
then an immediate neutral capture and Stop. No steering, binding changes,
joystick, AutoDrive, guest patches, clock/speed/audio overrides or extra race
were authorized. The fixed primary/cleanup limits were 180/30 seconds, without
extension or a second launch.

Before launch, the shipped README and retained 5320 native **Options →
Controllers → Configure P1** capture were reviewed. That capture says Accelerate
**Cursor Up**, Reverse **Cursor Down**, Brake **Space**, Joystick **None**.
The README contains no control bindings. A live controls review was required
before driving, but was never reached. No guessed alias or keyboard event was
sent. All HUD speeds, coast/brake/resume deltas and player-car continuity for
this attempt are unknown. There is no contact/confound adjudication to make
because no guest ran; 5320's earlier steering result remains separate.

The maintained `browser-launch-ui.cjs` was invoked exactly once after ordinary
ReadMe Close and wheel navigation to the visible, uncovered Rollcage icon.
Every browser connection used `defaultViewport: null`. The run-only server's
`bytes()` function called `sha`, while its hash function was named `hash`.
The pinned browser-manifest request consequently returned HTTP 404 with
`ReferenceError: sha is not defined`. The launcher reported readiness failure.
This specific launch failure, rather than a generic 404 or loading diagnostic,
closed the scope. The helper was retained as executed; it was neither repaired
in place nor rerun. There were zero guest hosts, game key edges and race entries.

Node 24.18.1 compiled immutable **LOCAL UNPUBLISHED** committed main
`01fb529023f95220a87fc683a8be442191ccec60` through a read-only Git-byte view.
All 160 WAT inputs, compiler/build fingerprints and canonical configuration
matched that commit. The prepared module SHA-256 is
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`;
it was **neither served nor loaded**. All 353 successful static responses
matched the pinned Git bytes. All eight 5320 original payload paths, sizes and
SHA-256 values, browser manifest, Direct3D EXE and QMixer matched before and
after. Candidate-manifest and declared archive URL/SHA-1 identity also matched;
the physical archive was not rehashed. No extraction, installer, terms,
configuration edit or save copy-back occurred. Foreign/frozen WIP was excluded
without changing it. This was a targeted canonical compile and notes-only task;
no full build, emulator repair or tracked test change was needed.

The native scope lasted **41.804 seconds**, exited **1**, and reported no leak
or forced termination. The exception path attempted normal owned-host Stop
before browser close and received an empty host list. There were no actual
guest Stop calls, allocated guest memory or render/audio endpoints, so this is
not a guest memory-release acknowledgment. The launcher mouse edges were
trusted and balanced; there were no guest key states or input queues. Chrome
exited 0, Chrome and actual outer output streams reached EOF, and actual
native/lock/outer waits were retained. All 81 outer-recorded PID/start identities
were independently absent; the server closed and owned profile was removed.
Admission RAM was 4,969,512 KiB, one nonblocking slot was acquired, and sampled
free `/home` stayed above 2.82 GB. No remote box was created (ID, state, expiry
and stop receipt all null).

No brake causality, resumed acceleration, lap/full-race, performance, physics,
audio quality or native Windows parity claim follows from this failed helper
scope. No further original was attempted.
