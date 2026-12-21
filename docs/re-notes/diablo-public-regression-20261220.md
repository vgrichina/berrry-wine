# Diablo public regression, 2026-12-20

Evidence: `scratch/runs/P1-diablo-20261220/`. This task checks original game
Windows/DirectX compatibility; guest input and game-file inspection have no
real-system target. The two registered versions are distinct: the public
desktop icon is `diablo_shareware`, while `diablo_demo` is the August 1996
pre-release and owns the retained December perf-suite recipe.

## Runtime identity

The fresh canonical runtime was compiled with Node 24.18.1 from published
`d710699c4f4054391a470b24dd329a2a4d4ede56`, through the existing
`tools/h3-scoped-git-source.cjs` reader. All 163 compiler-input hashes match
that Git tree. Module SHA-256:
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`
(2,938,107 bytes). Runtime JS uses the same published source view. The 15
preserved P0 proposals are excluded. No old snapshot, save or module was
loaded. Published HEAD advanced to `47705911cb1623912ade2fe607c9d8e5112345a3`
during this task. All 163 compiler inputs and all 117 served browser source
files match that HEAD byte for byte; the intervening changes affect priorities
and the authored input probe, not the runtime exercised here. The exact
module served to Chrome matches the hash above.

## Pre-release result

The maintained cooperative, fixed-512-MiB, async-multimedia-timer route uses
200,000-block batches, batch clock 50 ms, repaint every 20. NEW GAME at 1500,
Warrior at 1730, separately balanced GAL characters and WM_CHAR Enter at
2031 reach Tristram at 3100. Personally reviewed captures show the cottage,
warrior and HUD, then camera/warrior movement toward the river after ground
click (450,230). The inventory button opens the equipment/backpack panel.

The first run selected in-game Quit and reached the closing advertisement,
then used controller quit; it does not prove guest exit. A separate fresh run
completed the route and selected Quit (320,320), pressed Enter on the
advertisement, and continued until **guest `[Exit] code=0` at batch 4575**.
No controller quit was sent in that completed run. The controller's outstanding
step rejected after guest exit; its delayed timer held its process briefly,
without further endpoint contact. This is a task-controller limitation, not
an emulator regression.

The existing CLI recorder captured 282 DirectSound chunks / 891,730 PCM bytes,
peak 0.2458948344, during a 6.3-second town movement segment. The selected
decoded stereo 44.1-kHz WAV has 554,773 nonzero samples. This proves generated
sound, not browser audibility or subjective audio quality. The separate
`--audio-out` WAV is empty because that option captures waveOut writes;
DirectSound recording uses the existing audio tap.

## Public Shareware browser result

The public desktop registry id is **diablo_shareware**, candidate
**diablo-shareware**. A fresh ordinary browser launch on the published source
and module used the normal Worker backend, Auto slice and app defaults.
Trusted pointer/keyboard events followed Single Player → Warrior → GAL → OK.
Personally reviewed captures
`browser-complete/browser-07-town.png`, `browser-08-walk.png` and
`browser-09-inventory.png` show Tristram, then warrior/camera displacement
from the cottage to the river after ground click (450,230), then the equipped
sword/shield and backpack panel after the Inventory button (590,373).

The running AudioContext advanced with gameplay. Its existing master analyser
sampled 256 actual output values at context time 51.885 s: peak
**0.2379760742**, RMS **0.1145647096**. This proves generated browser sound;
headless Chrome is muted, so speaker audibility and subjective quality were
not assessed. Escape opened the ordinary game menu, and clicking visible
**Quit Diablo** at (320,315) produced **ExitProcess code 0** and
**Program exited**, removed the game/Workers/windows and returned the shell
to Ready. Browser closure followed that observed guest exit; Stop All or host
stop was not the exit mechanism. Native supervisor receipt: exit 0, no signal,
no termination, no leaks; minimum free disk 13,060,468,736 bytes.

## Closed failures and environment correction

The first Chrome attempt retained the **15,000-ms** WS-startup bound and
failed before a Page, HTTP source request or guest launch. That scope was
closed and its later endpoint never contacted. Coordinator evidence in
`scratch/runs/P1-browser-startup-diagnostic-20261220/` subsequently isolated
an inherited DBUS_SESSION_BUS_ADDRESS delay. The new public browser scopes
omitted only that variable in the Chrome child environment, keeping the same
15-second startup bound and game settings; no global environment edit.

One public browser scope reached town but its controller/supervisor then
ended unexpectedly (outer session 143, absent receipt). Its orphan Chrome
was terminated by its verified owned process group; no stale endpoint was
contacted. It supplies no movement/audio/Quit verdict. The separate completed
scope above has its own profile, command history and clean receipt. One CLI
Shareware investigation also exceeded its bounded command wait while still
in menus; it used the prerelease experimental multimedia-timer flag rather
than the exact maintained Shareware CLI fixture. It was terminated and closed
with no leak. Neither harness failure establishes an emulator regression.

The source-pinned browser server logged an optional generated build-info.js
HTTP 500 because that file is absent from Git; local optional resource 404s
and late sliceDone diagnostic messages also remain in the console evidence.
They did not prevent the reviewed route or clean guest exit. No claim is made
that every optional asset or diagnostic is clean.

## Existing performance routes

The existing maintained recipe
`scratch/perf-suite/diablo_demo/tier-a-snapshots-6276-20261214/diablo_demo/recipe.json`
passes published `tools/perf-suite.js validate`: one measurement recipe,
zero preparations, no missing requested app, `targetMet:false`. Its original
module SHA-256 is `5321ca17c1ec9b6616f8af7ab1a835db6837503d59211ad6816bf11455e81bc8`;
its snapshot/replay were not applied to the new module. The recorded route
walks four destinations over batches 3100..3260 / 8,000 guest ms. This validates
the retained entry, not current performance. The public Shareware route is
also maintained as `tools/snapshot-corpus.js` entry `diablo`, and in
`test/test-diablo-shareware-gameplay.js` and the existing gameplay benchmark.
The pre-release perf recipe must not be relabelled as Shareware evidence.

No final CPU/FPS medians were measured on the ops host. No benchmark box or
deployment was created (box ID/state/expiry/stop receipt are all null).

## Checks and release boundary

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passes with
Node 24.18.1. That separate build sees the shared working tree, including
foreign WIP, and is not the module used for functional claims above. The
source-reader and Diablo CRT/ACM focused tests pass. No demonstrated emulator
regression required a production change. Busy-scene performance at the game's
cap, a current-module performance capture and a Shareware-specific perf-suite
measurement recipe remain release gaps; the existing prerelease recipe is
not Shareware performance proof. No public deployment was performed.
