# Midtown Madness Trial (Angel Studios / Microsoft, 1999)

App id `midtown_madness_trial`; candidate `midtown-madness-trial` in
`test/candidate-corpus/manifest.json`. Direct3D (IDirect3D3/Device3) city
racer, trial build with one Chicago race.

## Licence

The Microsoft trial EULA (`EULA.RTF`, inside the package) allows
non-commercial redistribution of complete copies, with notices and the EULA
attached. It is still registered `localOnly` until someone decides on
deployment.

## Install layout

`MMDemo.zip` (archive.org `MidtownMadness_1020`) holds `MMDemo.exe`, a
self-extractor whose `.rsrc/CABFILE` is an MSZIP/LZX CAB. `7z x MMDemo.exe`
unpacks it directly into `MIDTRIAL.EXE`, `MIDTRIAL.AR` (85 MB data archive),
`EULA.RTF`, the DirectX setup DLLs and `UNINSTAL.EXE`. The manifest's single
`extractArchive` step does exactly that. The game reads the registry key
`Software\Microsoft\Microsoft Games\Midtown Madness\1.0` but runs without it.

## Startup route (headless, `--batch-size=50000`, default 200 ms/batch clock)

1. First-run MessageBox "Click OK to have Midtown Madness detect the presence
   of a hardware accelerator card": `keydown:13` at batch 20.
2. Device probe: three 640×480 windows, then `IDirect3D3::EnumDevices`. The
   callback at `0x517010` keeps the device whose **name** matches the string
   that `[obj+0x1c]` selects (bits 0x400/0x800/0x1000/0x2000 → "Ramp
   Emulation"/"RGB Emulation"/"Direct3D HAL"/"MMX Emulation"; detection picks
   HAL here, `0x1032`). With no match the UI never starts: "FATAL ERROR:
   Can't start UI, this should never happen." (check at `0x40190b`). Fixed
   2026-10-11 by enumerating the Windows names and descriptions.
3. Main menu by ~b260. It is keyboard- and mouse-driven: Enter at b280 takes
   Quick Race to the Vehicles screen (Ford Mustang GT).
4. The menu cursor comes from an **absolute-axis** DirectInput mouse
   (`SetProperty(DIPROP_AXISMODE, DIPROPAXISMODE_ABS=0)`, GetDeviceState
   16 bytes into `0x713af0`). `relmousemove` moves it 1:1 from about
   (330,250). "Go Drive!" is reached with `relmousemove:240:175:8` and then
   `di-mousedown:1`/`di-mouseup:1`.
5. Loading screen with a progress bar (reading `MIDTRIAL.AR`); the countdown
   and race start at ~b1400.
6. **The default controller is the Mouse**: Throttle = left button, Brakes =
   right button, steer with mouse X (Options → Control Options). Holding
   `di-mousedown:1` from b1420 drives; checkpoint 1 is reached by ~b1640.
   Keyboard keys are camera/HUD keys (W = wide angle, C = camera, Tab = map).

## Emulator fixes this app needed (2026-10-11)

- D3D1-7 `EnumDevices` passed names "hal"/"rgb"/"ramp" with short
  descriptions. Windows passes "Direct3D HAL"/"RGB Emulation"/"Ramp
  Emulation" with "Microsoft Direct3D ..." descriptions.
- `DIPROP_AXISMODE` was stored inverted, and absolute mode was ignored.
  Absolute mice now report accumulated position in GetDeviceState and in
  buffered X/Y events.
- `IDirectInput::CreateDevice` succeeded with an inert device for any GUID.
  The game creates a "joystick" from an EnumDevices buffer that nothing
  filled, so unknown GUIDs now return `DIERR_DEVICENOTREG`.
- `Acquire` required `SetCooperativeLevel`. The game never sets one on its
  keyboard, so the keyboard was never acquired. The default level is
  background non-exclusive.

The keyboard table poll is at `0x545610` (it returns `0x713b00`). Its retry
path re-acquires the mouse device `[0x713c54]`, not the keyboard
`[0x713c58]`.

## Fresh browser first throttle, 2026-12-12

Evidence: `scratch/runs/midtown-current-first-driving-runtime-fix-20261212T3924/`.
Published main `8b745dc22573c1b11d327ced4759fae346885d07` (including
`080885dd9` uop/Delphi changes) was freshly compiled and actually loaded as
SHA-256 `b72c4f488833c7660d76c315e75cc2ef1cc4ed14ff4d5bb2f16565d864895809`.
All 157 compiler inputs match that commit. Committed source was read from Git
in memory and served with hash checks; foreign queue-status and thread-lifecycle
WIP was excluded without changing the shared checkout. This is not the older
`a3bf` module.

The pinned MMDemo.zip SHA-1 matched the corpus manifest. Both surviving DLLs
matched; six missing files were recovered, giving eight unchanged originals.
Extraction used an owned temporary directory, with missing-only copies into
`installed/`. Browser mapping metadata stayed in the run directory. There was
no installer execution, candidate configuration write or substituted media.

Fresh Chrome, default Worker/audio/deadline clock/renderer and run-only writable
VFS/registry reached Quick Race → Vehicles/default yellow Ford Mustang GT →
Go Drive → the original Chicago race. The routine hardware-detection warning
was visually checked and acknowledged; no new legal agreement appeared.
Enter selected Quick Race. A normal click acquired pointer lock, ordinary
relative mouse movement reached Go Drive, then a roughly 350 ms physical click
started loading. Pre-capture absolute mouse movement was intentionally ignored
by the existing production relative-input path; no DI/WM duplicate injection
was used.

Exactly one gameplay left-button pulse, approximately one second, produced
tire smoke and forward street/banner movement from a stationary baseline.
Renderer buttons were `0 → 1 → 0`; the released queue drained to zero.
An immediately preceding screenshot showed the same stationary scene as the
earlier neutral observation. Forward travel continued for approximately
2.739 seconds after the released-state observation: this is coasting, not a
held accelerator or an instant stop. The controller then stopped the game;
there was no second pulse, steering experiment or checkpoint progression.

Limits: the brief countdown/GO overlay was missed. The image named
`countdown-check.png` actually shows opponent position labels, not countdown
digits. The default chase view exposed no numeric speed readout; zero speed
is inferred from the unchanged road scene, not a measured speedometer value.
Audio context was running; audibility was not separately checked. No gameplay
blocker or production fix was demonstrated, so no RED/GREEN claim is made.

The first scope ended on an incoming SIGTERM of unknown origin before any
gameplay pulse (native 143, browser SIGKILL, memory retirement unknown). A
separate fresh scope supplied the driving evidence and released guest memory,
closed the browser with both EOFs, and removed its profile/server. After the
explicit stop it retained the already separately owned callback-retirement/
null-buffer diagnostics. A redundant harness observation after stop then hit
TargetCloseError, leaving that native scope exit 1 despite browser exit 0 and
the successful memory-release acknowledgement. No stale endpoint was contacted
after that failure, and no shutdown repair or further game run was attempted.

Node 24 full locked published-main build, DirectInput granularity,
terminal-stop, forced-retirement and LoadPE caller checks passed. The initial
plain shared-tree build failed the other agents' in-progress callback census;
that failure is retained separately from the published runtime identity.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses an earlier reviewed picture. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.
