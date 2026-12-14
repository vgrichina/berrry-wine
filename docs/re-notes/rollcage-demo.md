# Rollcage demo (Psygnosis/Attention to Detail, 1999, Direct3D)

App id `rollcage_demo`, candidate `rollcage-demo` (registered 2026-10-11, w5).

## Source and licence

- archive.org item `RollcageDemo`, `RollcageDemo.zip`: 25,918,163 bytes, SHA-1
  `3e95613233ac21d2543d999c5f86fb5d98ea8f45`.
- It is a demo CD. `DISK1/ROLLCAGE/` holds the game loose, already laid out as
  installed:
  - a launcher `ROLLCAGE.EXE` (40 KB);
  - `DIRECT3D/ROLLCAGE.EXE` (786 KB) and `QMIXER.DLL`;
  - `GLIDE/ROLLCAGE.EXE` and `QMIXER.DLL`;
  - `IDXDATA/ROLLCAGE.IDX` and `ROLLCAGE.IMG` (20 MB).
- `DATA1.CAB` (InstallShield 5) only lists those same files.
- **No licence grant.** `README.TXT` says "© 1999 Psygnosis Ltd/Attention To
  Detail ... All rights reserved". The setup script names a `license.txt` that
  exists neither on the disc nor in the cab. The candidate is `localOnly`.

## Launch

- `DIRECT3D\ROLLCAGE.EXE` opens its data as `..\IDXData\rollcage.img`, so it
  must start in `C:\Rollcage\Direct3D`.
  - Started from `C:\Rollcage`, the setup dialog came up with blank buttons
    and an empty Device/Resolution list, because the per-language
    `PC_INFORMATION_MESSAGES` strings and the mode list never loaded.
- Static imports include `QMIXER.dll` (QSound) from its own directory and
  DINPUT/DSOUND/DPLAYX.
- **ATD "GFX chaining".** The first process is only the setup dialog (dialog
  129, DlgProc `0x43838a`).
  - Play creates event `ATDGFXCHAINING`, runs `CreateProcessA("Rollcage.exe",
    "\"Rollcage.exe\" /FRONTEND")`, waits 100 ms and exits.
  - The menus, attract mode and races all run in that `/FRONTEND` child.
  - After an idle attract cycle the front end relaunches itself (another
    `/FRONTEND`) and exits.
  - So the app needs `spawnProcesses: true`.
  - Since the CLI fix, a spawned child inherits the parent's DLL seeds; before
    it, the child crashed on the unresolved `QSWaveMixInitEx`.
- Input is DirectInput only: `GetDeviceState` on the keyboard (256 bytes,
  buffer at `0x4e0200`). Use `di-keydown`/`di-keyup`; `WM_KEYDOWN` does nothing.

## Route (CLI, `--batch-size=200000`)

```
node test/run.js --app=rollcage_demo --no-build --quiet-api --quiet-blocks \
  --batch-size=200000 --max-batches=1400 --input=250:click:451:121 \
  --pipe-child-args="--batch-size=200000 --input=160:di-keydown:13,162:di-keyup:13,200:di-keydown:13,202:di-keyup:13,240:di-keydown:13,242:di-keyup:13,280:di-keydown:13,282:di-keyup:13,400:di-keydown:38,450:png:race.png,600:png:race2.png"
```

- Parent batch 250: click Play at (451,121).
- Child batch 150: main menu (League / Arcade / ... / Quit Game).
- The Enter presses go through Arcade, then the car screen, then the track list
  (Daytona highlighted, "Harpoon Islands"), then the start.
- By child batch 450 the race has started: LAP 00 OF 03, 5th place, 53 km/h.
- Holding Up (VK 38): by batch 600 the player is on lap 1 at 349 km/h, driving
  along a tunnel wall.

Spawned children are full 512 MB guests. An earlier attempt let the
`/FRONTEND` relaunch chain nest several deep and wedged an 8 GB boat. Run
under a watchdog that caps the number of spawned children.

Evidence: `scratch/runs/20261011T0650Z-rollcage_demo-race-w5`.

## Current browser fixture recovery (2026-12-12)

Run `scratch/runs/rollcage-current-browser-runtime-blocker-fix-20261212T3836/`
found only the `installed/rollcage` directories on this box: all eight loose
original files and the browser manifest were absent, with no zero-byte files
or surviving file metadata to replace. The source ZIP matched the exact byte
count and SHA-1 above. Only its eight `DISK1/ROLLCAGE/` file members were
restored, preserving their original names and directory layout; the absent
manifest was reconstructed using the registered `browser.fileRoot: installed`
mapping. The Direct3D executable SHA-256 is
`4a19c989f222d2414c19d08ad84d21efcb67ea1280c6aec108fe0fb70d84d0c6`;
its original QMixer SHA-256 is
`0d3784fad66e05de38253861efcdfda200da4eb60c154ce23955b4a2945b110e`.
All eight source-member pins and the recovery recipe are retained in the run.
This is loose-CD fixture recovery, not native installer acceptance. The
all-rights-reserved/local-only restriction still applies.

## Current default-browser route remains unproven (2026-12-12)

The same run freshly built published main
`6ead666f47811020f240f469aa5e8022258b5cdf` with Node 24.18.1. All 157
compiler-input hashes matched that commit; an isolated read-only Git view
excluded the concurrent, uncommitted DirectInput granularity work without
rewriting the shared checkout. The module SHA-256 was
`a0911f0d94162e81c1ddb4a64417306b3a13f5405395fefa323903ae122fad50`.
Both fresh browser scopes verified that compiled module and the original
Direct3D/QMixer/data pins.

The registered app started with its normal working directory, original DLL
seed and `spawnProcesses: true`. Default Worker execution, deadline clock,
audio, renderer and setup choices were preserved. A trusted mouse click on
the visible **Play** button advanced through the logo to the main menu with
**Arcade** highlighted. The default D3DIM renderer used WebGL 1 on ANGLE/Intel
without a lost context or GL error; audio ran at 44,100 Hz.

However, both scopes retained just the original 512 MiB process. Neither
recorded a child launch. A separate fresh scope forwarding bounded public
API observations unchanged recorded `EndDialog(hDlg, 0)` on Play, but no
`CreateProcessA`, `process_spawn` or `ATDGFXCHAINING` operation. Its
startup named synchronization operation was a mutex `ATDGFXRUNNING`. This
does **not** establish the historical CLI child route above, and visible
Arcade alone must not be reported as a genuine `/FRONTEND` child. The reason
for the different route is unresolved; these observations do not demonstrate
a generic emulator defect or justify a repair. No emulator code changed.

No menu or driving keys were sent, no race was earned, and acceleration and
post-release persistence were not tested. No direct child launch, synthetic
event, registry result, guest inspection, patch, backend override or snapshot
was used to force the route. Further work needs a permitted public API/UI
explanation of the route discrepancy; a claim about original Windows behavior
would require a real Windows VM reference.

The Node 24 locked full build, ten focused checks (including actual Worker
DLL I/O/PCM, DirectInput including RPC/physical delivery, child DLL identity,
heap, clock and shutdown) and the LoadPE caller gate passed. An earlier build
failed because its main-only host view was mixed with a concurrently changed
callback-review census; the later exact published-main build passed. That
preparation failure is retained, not counted as a game failure.

Both game scopes were stopped normally, released guest memory, closed the
browser with both output streams at EOF and removed their servers/profiles.
Their native supervisors reported exit 0 and no leaks. The first scope's broad
error matcher flagged callback-retirement messages during requested shutdown;
its failed marker is retained and is not evidence of a pre-stop runtime defect.
Detached outer launcher wait statuses remain unknown; supervisor receipts and
independent PID absence establish closure instead.

## Current default-browser first driving response (2026-12-12)

Fresh run `scratch/runs/rollcage-menu-first-driving-runtime-fix-20261212T3848/`
continued the ordinary root-process menu and reached the first actual race.
The historical `/FRONTEND` child discrepancy above remains unresolved, but
does not prevent using the observed original UI. This run observed one
512 MiB process, `spawnProcesses: true`, and no child launch; it does not
establish the historical child route or original Windows behavior.

Node 24.18.1 freshly built published main
`7ba708fe1aa0ff5e8cd761690a18117c550d6857`; all 157 compiler inputs matched
that commit. The tested module SHA-256 was
`e267d568ef1f80801981c0ae21b180e66c8b4889f5cc5a72784dfd45a2ad53cd`.
A read-only Git source view excluded concurrent SetCursorPos WIP without
changing the shared files. The eight restored original members and browser
manifest matched their predecessor pins before and after the run. There was
no download, reinstall or fixture rewrite.

With the registered working directory and original QMixer seed, a trusted
click on default **Play** reached **Arcade**. Four separately inspected Enter
presses accepted **Harpoon**, **Daytona**, the default **Jet** driver/car,
and the race. The observed selection order was region, track, then driver.
The race HUD showed lap 00/03, sixth place and 0 KPH after the countdown.
Exactly one trusted Up down/up pair was then sent: requested 700 ms,
705.53 ms between recorded DOM edges. The first capture after release showed
14 KPH. The later no-input capture showed 0 KPH with a displaced road,
checkered start marking and tunnel scene; the car had not returned to its
starting position. This demonstrates a short driving response and retained
world displacement after release, not sustained speed after release.
The run stopped immediately after that check, still on lap 00/03.

Default Worker execution, deadline clock, audio and rendering were retained.
Audio ran at 44,100 Hz; the D3DIM GPS renderer used WebGL 1 on ANGLE/Intel
with no observed GL error or lost context. No generic compatibility blocker
was demonstrated and no emulator repair was made. No additional driving,
lap completion, performance or audio-quality result is claimed.

The game stopped normally, released its guest memory, and closed the browser
with exit 0 and both streams at EOF. The server and owned temporary profile
were removed; the native supervisor returned exit 0 with no leaks. The
harness classifies known callback-retirement diagnostics only after a requested
stop, preserving the pre-stop failure checks. One premature control request
was refused before the harness was ready and contacted no browser endpoint.
The evidence retains selected screenshots, the trusted input journal, exact
served source/media/module identities and closure receipts.
The locked full build, ten focused checks (including actual Worker DLL I/O,
PCM, DirectInput/RPC/physical input, child DLL identity, heap, deadline clock
and shutdown), and the LoadPE caller gate passed on the pinned main source.

## Bounded default-browser causal steering (2026-12-13, 5320)

Run `scratch/runs/rollcage-browser-causal-steering-20261213T5320/` used one
original browser scope, lasting 262.534 seconds under a fixed 720-second
primary deadline plus 30 seconds for cleanup. All eight original members and
the manifest matched 3848 before and after. Node 24.18.1 compiled published
main `82396156344437261b7595083c92e492abfee769` through a read-only Git view;
all 160 compiler inputs and compiler/build fingerprints matched that commit.
The actually loaded module SHA-256 was
`b292ae80adaf3cd0b9e5cbc54beaec4b0091696273847b86e177b52b2e43b76e`.
Concurrent frozen/foreign WIP was excluded without modifying it. All 273
served response hashes were checked. This was a targeted canonical compile
and notes-only investigation, not a new full-build qualification.

The supplied README contains no controls. Before any driving input, the
original **Options → Controllers → Configure P1** screen showed **Left:
Cursor Left**, **Right: Cursor Right**, **Accelerate: Cursor Up**, and
**Joystick: None**. No binding was edited. Initial menu navigation entered
Harpoon before returning to inspect those controls; the same process then
returned to **Arcade → Harpoon → Daytona → Jet → Begin**. There was no second
original launch or race retry. The registered directory, original QMixer seed,
private VFS, one 512 MiB root process, Worker execution, deadline clock, audio
and rendering defaults were retained. Every CDP connection used
`defaultViewport: null`; no viewport override was applied. No child launched,
so this does not repair or establish the historical `/FRONTEND` route.

After the countdown, two neutral captures showed 0 KPH, the stationary player
and the fixed road/tunnel aligned; opponents departed before the check. Exactly
two acceleration holds and one overlapping left hold followed, each requested
for 650 ms. Trusted DOM edges measured the first Up hold at **652.02 ms**, the
second Up at **655.78 ms**, and Left at **652.97 ms**. The first release showed
**169 KPH**: the chase camera had pulled back, but the car axis and tunnel
remained aligned forward. After Up+Left, **159 KPH** and a diagonally oriented
car facing the bank replaced that alignment. The fixed road/tunnel turned out
of view; no opponent was present in these captures. Neutral observation then
showed **91 KPH**, bank contact and the original **Wrong Way** indicator.
The final queue was empty and physical keys were released.

The added Left input, changed car/road relationship and game-provided course
direction feedback establish a bounded steering response beyond camera motion
or opponent movement. Absolute heading and steering angle were not measured;
the last pose also includes coast/contact, and there is no matched no-steer
trajectory. The HUD changed from 00/03 to 01/03 near the start line; no completed
lap, lap farming, sustained driving, full playability, performance, native
Windows behavior or audio fidelity is claimed. No weapon/combat input or guest
patch was used. The run stopped immediately after the neutral observation.

An authored fixture first checked the same finite custody path. Both it and
the original returned native/browser/actual outer lock-wait exit 0, with both
browser streams at EOF, Stop memory release and server/profile closure. All
62 recorded PIDs were independently absent afterward. Original admission RAM
exceeded 2500 MiB and sampled free disk stayed above 4.7 GB. The LoadPE caller
gate passed. One pre-ready fixture sender refusal contacted no endpoint;
offline verifier preparation mistakes and a pending release-keyup observation
are retained explicitly. No emulator defect was demonstrated, no emulator
source changed, and no extra original was spent.

## Bounded native brake/resume attempt (2026-12-14, 5596)

[5596: launcher-helper failure before guest creation; UNKNOWN, no driving
inputs](rollcage-native-brake-resume-5596-20261214.md). One launch intent closed
through exception cleanup; no controls screen or race was reached.
