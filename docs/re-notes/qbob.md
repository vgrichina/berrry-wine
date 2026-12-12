# QBob 1.3, original QBOB3213 package

## Exact local fixture

Candidate/app ID: `qbob`. The source and package pin are recorded in
`test/candidate-corpus/manifest.json`:

- Source: <https://archive.org/download/QBOB3213/QBOB3213.zip>
- Archive SHA-1: `9712440c7fdd5a77f70941eb05cf1b9b73c8ebd7`.
- Original files: `QBob.exe`, `qbob.dll`, `highscore.dll`, `qbob.hlp`,
  `legal.txt`, `order.wri`.
- Registered entry: `lib/apps.js`, `qbob`; original EXE plus the local browser
  manifest, with no clock, capacity, audio or renderer override.

On 2026-12-12 all six files were missing. The pinned ZIP was downloaded,
SHA-1 checked, and extracted into a task-owned disk-backed temporary directory.
Only missing originals were recovered; no surviving originals were overwritten.
`fixture-before.json` in the run below records each original's size and SHA-256
and the browser manifest. Extraction is not proof of running a native installer.
No installer or QBob executable was run, and no generated game state was written
to the candidate directory or the size census.

## License boundary — no gameplay claim

Run: `scratch/runs/qbob-browser-first-control-runtime-fix-20261212T4040/`.

The newly encountered `legal.txt`, section I, says loading/running or copying
the game constitutes agreement to its Limited Use Software License Agreement.
Owner approval to accept these newly encountered terms was not established.
The task explicitly requires approval before accepting a new EULA, so dependent
execution stopped before launching QBob. Approval was requested in the task chat;
no acceptance click or bypass was performed. The shareware/full-version
registration mechanism was left untouched. This fixture remains local.

The existing `test/test-qbob-candidate.js` explicitly clicks license control
32877, then starts gameplay. It was read but **not run**, since its automatic
acceptance exceeds this task's authorization. Its earlier route is not proof
that the terms have been accepted for this run.

No browser/Worker QBob startup, title, first playable screen, movement, release,
audio or runtime defect was established here. There is no emulator fix and no
baseline RED/candidate GREEN claim. The first-control goal remains unverified.

## Original manual, read before controls

`qbob.hlp` was decoded as documentation only, through the published emulator's
existing WinHelp parser; no game PE was loaded. The pinned published source was
`dfb9fb34594f2b31897a2309a5cff3c637bedf1f`; its compiled module SHA-256 is
`15e402e167df8ecada420eb8470e6733d8790f7cd0b5da3752a8f9bdddf005b3`.
`manual-decoded.json` and `manual-decoded.txt` retain ten decoded topic records.
The legacy JS `HlpParser` produced garbled text (retained as `manual-topics.json`)
and was not used as the control authority.

- Topic 3, Menu Items: Game → New selects the player count. The manual describes
  F1–F4 for one through four players. The registry comment instead mentions F2;
  that discrepancy was not resolved by guessing or changing the registry.
- Topic 3: Options → Player displays each direction's assigned key and allows
  remapping. Read the actual default assignments after approval; do not remap.
- Topic 3: for enabled mouse control, left click jumps in the direction shown
  by the on-screen arrows, and right click performs the action. Direction and
  enabled state require observation before any movement.
- Topics 2 and 5: jumping marks cubes; one hop may inherently change one tile.
  The Big Red Button, launchpad and later asteroids extend beyond the assigned
  one-hop route. No such input was sent.

## Validation and recovery

Node 24.18.1, locked `tools/build.sh`, focused input/dialog/key-name/lifecycle/audio
regressions, and `tools/check-load-pe-callers.js` were checked separately from
QBob execution; receipts and exact statuses are in the run. The shared-tree build
includes the other worker's KeyName4036 WIP, recorded separately from the pinned
published module used only for reading the manual. No protected files were edited.

Recover originals from the exact URL above, verify SHA-1 before extraction,
extract to a fresh temporary directory, compare survivors by hash, and copy only
missing original files. The run's `prepare.cjs` and `fixture-before.json` record
the procedure and expected hashes. Use a fresh run-only profile/VFS/registry for
any later approved browser execution; preserve originals and registration/trial
terms. No test box was created.
