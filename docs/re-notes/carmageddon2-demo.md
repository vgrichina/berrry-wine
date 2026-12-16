# Carmageddon II: Carpocalypse Now demo (SCi / Stainless, 1998)

## October 31 bounded startup sweep

Run `20261031T0353Z-carma2-race` replays the registered original app using
the cooperative CLI scheduler and the documented 50,000-block batch size.
The 60-second guard stops it at batch 1,086 (59.906 seconds, 236,615 API
calls), before the planned clock change at 2,250 and keypad input at
2,700/3,200. Those inputs were **not delivered**. The inspected final frame
is uniformly pale; it does not show the title, controls screen, or race.
No trap was observed, and no rendering defect or gameplay acceptance is
established by this short run.

Before/after hashes of the installed manifest inputs and local runtime
files are retained in the run. Module `7f9da4e9da5183e9f7f061d2356cd34626fe74bdbaf7da0345f6693dd81152be`
has unknown compiled source identity. The runner exited normally; no
browser, server, or Boat was created. A longer route belongs on a separate
Boat; preserve this result rather than repeating an unreachable batch schedule.

`lib/apps.js` id **`carmageddon2_demo`** (localhost-only), exe
`test/binaries/win98-games-a-d/Carmageddon2Demo-D3D-Glide/installed/carma2_d3d.exe`
with `smackw32.dll`. Argonaut BRender 1.3 engine; Direct3D (IDirect3DDevice2 +
viewport Clear/Begin/EndScene), DirectInput keyboard, Smacker intro.

## Getting the files (InstallShield 3)

The package is InstallShield 3 media (`SETUP.EXE` 16-bit bootstrap, `data.z`).
`installed\` is what the demo's own installer wrote inside the emulator:

```sh
# 1. the 16-bit bootstrap extracts _ins0432._mp and launches it; capture that
node test/run.js --exe='<pkg>/SETUP.EXE' --vfs-include='**/*' --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=100 --max-batches=400 --no-close --capture-launch=<cap>
# 2. run the engine with the launch.json args, press Next through every page
node test/run.js --exe=<cap>/windows/temp/_ins0432._mp --exe-guest-path='c:\windows\temp\_ins0432._mp' \
  --args='-fC:\SETUP.INS  -z1 -cx -xC:\WINDOWS\TEMP\' --vfs-tree=<cap> --cwd='C:\' --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=100 --max-batches=25000 --no-close --save-vfs=<out> \
  --input='620:dlg-click:1,740:dlg-click:1,860:dlg-click:1,980:dlg-click:1,1100:dlg-click:1,1220:dlg-click:1,9010:dlg-click:1'
```

"Setup is complete" by ~9000; copy `<out>/program files/interplay/carmageddon ii demo`
to `installed\` (46 MB, 1606 files).

## Executables

- `carma2.exe` is a launcher (dialog 101): probes DirectDraw/Direct3D
  (`IDirect3D2::FindDevice`) and `glide2x.dll`, then launches
  `carma2_d3d.exe`/`carma2_3dfx.exe`/`carma2_ddraw.exe` (the last is not in the
  demo). Headless it reports "Invalid Option" after its countdown, so the
  registry runs `carma2_d3d.exe` directly. Not investigated further.
- BRender loads its renderer drivers (`*.bdd`, no PE import directory) and
  resolves their imports by name with `GetProcAddress(exe module, name)`.
  It refuses the driver on the first name it cannot resolve
  ("BRender error detected: Could not resolve imported symbol KERNEL32:X (N)"):
  that was `DebugBreak` and `FatalAppExitA`, both added in 5e42bda1.
  `IsTNT` (a DOS-extender probe) failing is expected.
- The game reads `C:\DATA\...` relative to its directory, so the tree mounts at
  `c:\`. The `Evalu01`/`outro6` lookups in `32X20X8\`, `TIFFX\`, `PIX8\` are the
  engine trying resolutions and formats in turn.

## Route

```sh
node test/run.js --app=carmageddon2_demo --quiet-api --batch-size=50000 --max-batches=3201 --no-close \
  --input='2250:tick-ms:10,2700:keydown:104,3200:keyup:104,3200:png:/tmp/carma.png'
```

Smacker intro (~800), LOADING title (~1500), the Controls screen (~2200), then
the race on its own: grid flyby, 3-2-1, go. Keypad 8 accelerates (VK 0x68),
keypad 2 brakes/reverses, keypad 4/6 steer. Switch to `tick-ms:10` before the
race: at 200 ms/batch the demo's race timer runs out in a few hundred batches
and it plays its outro "sell" screens and exits (ExitProcess(0) after writing
`OPTIONS.TXT`) — that exit is the demo ending, not a crash.

## December 1 scene-gated original: race rendered, controls unproved

Run `20261201-carma2-present-inputs-driving` used ONE fresh registered
original with the accepted `baseline.wasm`
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
(published provenance `6a22dc4d449`, current source **DIVERGES**), `--no-build`,
fixed 512 MiB, 50,000 blocks/batch and **10 ms/batch from startup**. The
absolute Node was `/home/user/.nvm/versions/node/v24.18.1/bin/node` throughout.
All 1,605 registered manifest entries passed physical preflight; no acquisition,
installation, media copy, configuration edit or guest state write was used.

The selected full captures establish new visible race progress:

- `06-scene-4152.png`: LOADING screen. `07-scene-4920.png` and
  `08-race-gate-5688.png`: Controls, explicitly listing keypad 8/2/4/6.
- Escape at batch 3104 skipped the observed intro. Enter at batch 5688
  dismissed the observed Controls screen; both had independent physical UP.
- `10-world-gate-6992.png`: actual red player car on the city grid, opponents,
  countdown **1**, speed **000**, **1:00**, **5000 credits**, CP **1/8**,
  lap **1/2**, wasted **0/7**, kills **0/315**.
- `11-go-before-input.png`, batch 7248: race timer **58**, speed **025**
  before ANY driving input, with another vehicle overlapping the player's
  rear/camera view. This autonomous/contact motion is not acceleration proof.
- `12-accel-first-released.png`, batch 7272: **028** after one keypad-8
  gesture. `13-brake-first-released.png`, batch 7296: **031** after keypad 2;
  braking is not established. `14-left-first-released.png`, batch 7320:
  **033** after keypad 4, without a clear attributable turn.
- `15-accel-nine-released.png`, batch 7512: **054**, timer **56**, after nine
  total keypad-8 gestures. `16-right-four-released.png`, batch 7608:
  **063**, timer **55**, after four keypad-6 gestures. The street/opponents
  advance, but contact and continued motion prevent a clean control-response
  attribution. Credits remain **5000** and the displayed objective counts
  remain unchanged. No durable steering, braking or reverse consequence is
  proved. These are released checkpoints, not held-key screenshots.

Each gesture was separately requested: keydown, 8 batches, independent
physical keyup after a finite 700 ms wall timer, then 16 batches. Every request
had at most 32 aggregate batches including UP. All 256 requests have exact
ordered replies and caller ACKs within matching immutable expiries; all 17
gestures released independently. The final physical mask was 0 and all
physical keys were false; the guest post queue remains unknown.

At `05:59:03.490Z` the supervisor received unexpected SIGTERM. Its sender and
external cause are **UNKNOWN**. No more request was published: a subsequent
caller refused `TERMINAL actual-wait.json` before touching the channel.
No restart, alternate original or endpoint continuation occurred. Actual
outer wait exited 1; runtime exited 0 with both EOFs during signal cleanup,
release received SIGTERM, driver/supervisor exited 1, watcher exited 0,
`leaked=false`, all 39 recorded PID rows are absent, and owned TMP was removed.
The scope lasted 445.948 seconds including closure. This is failure cleanup,
not an ordinary successful quit or completed driving acceptance.

Changed game-specific plans passed the actual production parser/evaluator,
renderer.canvas, PNG and schema fixture before launch. The unchanged
expiry-safe caller, launcher, release and related helpers reused their exact
passing receipts. `REPORT.md`, `input-audit.json`, `closure.json`, pins,
relevant Git diffs and owned-helper recovery patch retain the details. Frozen
GetCaps WIP, current module and AoW work were untouched; no tracked code/build
change was made. Box ID/expiry/stop receipt are null; no box was created.

## Compatibility list screenshot (2026-12-15)

This edition still has no picture in the compatibility list. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.
