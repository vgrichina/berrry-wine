# Original Civ II Win16: Move Pieces observation blocked by disk forecast

Run `20261203-civ2-win16-visible-move-pieces-consequence`, 2026-12-03 UTC.
**Preparation completed; no build or browser was launched.** The one fresh
post-preparation admission check at 05:53:06.248Z found 6,071,955,456 bytes
available on `/home`. The required 6,000,000,000-byte floor plus 150,000,000
build reserve and 50,000,000 browser/temp/evidence reserve totals
6,200,000,000 bytes. Shortfall: **128,044,544 bytes**. Subtracting the reserve
would leave 5,871,955,456 bytes, below the floor. The earlier failed coordinator
admission was not bypassed. There was no repeated polling or source reanalysis.

This is preparation for ordinary guest Windows input compatibility engineering
on the original Win16 game, not security work. No new View menu state,
Move Pieces consequence, active unit, Skip Turn or end-turn prompt was observed.
No emulator defect or turn advancement is established. The prior
[readiness analysis](civ2-win16-viewing-pieces-readiness-static-20261203.md)
and [successful short-temp route](civ2-win16-shorttmp-browser-turn-20261203.md)
remain the evidence for the proposed continuation; their captures are historical.

## Prepared route and stopping boundary

The owned run contains only small helper copies (`launch.cjs`, `send.cjs`,
`observe.js`, `readout.js`) and twelve request templates in
`prefix-prepared.json`. All output paths refer to this run; `/tmp/c2x-` replaces
the old temporary prefix. No prior controller or watcher was executed, no
request was queued, and no temporary directory was created. Helpers are
preparation templates, not a bypass for admission or required preflight.

The prefix preserves English, heralds off, ordinary Escape down/up, Load Game,
TUTORIAL.SAV, Chieftain/Abe Lincoln, advice, Orders → Build New City,
Washington, advice, Barracks and city Exit. Each live step requires screenshot
inspection. The sole keyboard pair in the prepared prefix is Escape down/up;
there is no Enter. The continuation must inspect View, select one visibly
enabled Move Pieces entry, then inspect the consequence. Stop at an end-turn
prompt without Enter. An active unit name plus Moves permits inspection of
Orders and one visibly enabled Skip Turn, stopping at the prompt or next unit.
Persistent Viewing Pieces permits at most two captures within five seconds,
then stop. No repeated toggle, key fallback, blind Enter, synthetic guest
message, private handler, guest write, forced call or patch is authorized.

A future authorized launch still requires a fresh actual reserve forecast,
full ordinary `flock /tmp/wine-build.lock bash tools/build.sh`, and maintained
browser input, selector, control and range tests named in
`preparation-checks.json`. The build lock must be released before taking the
required weighted emulator slots. The proposed launcher uses installed absolute
Node 24.18.1, maintained `tools/web-input-probe.js`, 1000×800 viewport,
`--disable-dev-shm-usage`, native 540-second/cleanup 565-second bounds,
60-second startup, 30-second launcher/protocol bounds, 45-second per-action ACK,
and the probe's 420-second continuation bound. Its copied native guard was
raised to a 6,020,000,000-byte stop threshold sampled every 100 ms, leaving
20 MB before the floor. No such process group or monitor ran in this task.
Evidence remains capped at 30 MB; no module, media or snapshot copy is present.

## Validation, provenance and closure

Preparation passes syntax checks for all four copied helpers, exact prefix
Escape pair/no-Enter checks and prior-output-prefix exclusion. `read-pins.json`
records the exact original helpers and request files, guidance, maintained
probe/native/test dependencies, local module and original EXE/TUTORIAL.SAV in
place. These are preparation pins, not proof of a tested or browser-loaded
build. `started.json` identifies Git HEAD; `relevant.diff.gz` records relevant
shared uncommitted changes. No foreign WIP was changed. No runtime/focused
browser tests or full build were run because admission failed; no code was
changed. Only this note is committed, with immediate strict-SSH pull/push.

Actual input, ACKs, quit, EOF and native game status are all **not attempted**;
none may be reported as balanced or successful runtime evidence. There was no
browser/server, emulator slot, build lock, task temporary directory, game
process, download, WARP, performance run, Boat box or worker. Box ID/state,
expiry, creation/deletion and stop receipt are null. The board watcher is
stopped before closure. No automatic-review rejection occurred. The owned note
patch and publication receipt preserve recovery; artifact hashes are checked
before `result.json` is written last. Ownership is released and this task stops.
