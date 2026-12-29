# Hexen II Demo (Raven Software / Activision, 1997)

App `hexen2_demo` (candidate `hexen-2-demo`), demo 1.11. On the public
desktop since 2026-11-13 by the owner's decision (`test/binaries/SOURCES.md`).
Starts with Quake-style controls: `lib/hexen2-modern-controls.ini` mounts as
`data1\config.cfg` and `lib/hexen2-autoexec.ini` (`+mlook`) as `autoexec.cfg`.
Registered 75a71cc30. Quake-engine game: data in `data1/pak0.pak` and
`progs.dat`.

**The bundled sublicence forbids reverse engineering**: debug it from traces
and runtime behaviour only.

## Source

- archive.org **`HexenII_1020` is mislabelled**: its `h2demo.zip` is the
  *Heroes of Might and Magic II* demo (`H2DEMOW.EXE`). Not used.
- The real one is a member of `win-98-games-e-j.-7z`, served directly as
  `.../Win98_Games-E-J.7z/Hexen2%20demo-SW-OpenGL.exe` (15334912 bytes,
  SHA-1 `dcb5ab7c…`): a collector's WinZip SFX holding the InstallShield
  setup plus an already installed `Install/Hexen2/` tree. The fetcher copies
  that tree to `installed/`.
- `HEXEN II SUBLICENSE.doc`: Activision, personal use of one copy, no
  copies, distribution or reverse engineering. It was localOnly for that
  reason until the owner chose to publish it anyway (2026-11-13).

## Two executables

- **`GLRoot/glh2.exe`** (OpenGL) is the registered route. It sits in
  `GLRoot\` next to a bundled `opengl32.dll` that is a **3Dfx Voodoo MiniGL**.
  The fetcher copies `glh2.exe` beside `data1\` *without* that DLL, so
  `LoadLibrary("opengl32.dll")` reaches our GL. (Like Heretic II and Kingpin,
  that load answers `0x00400000`, the exe's own handle; harmless so far.)
  It opens with an informational OK box ("GLHexen is a special, accelerated
  version…") only while `HKLM\Software\Hexen2` `Flag` (REG_BINARY) is
  absent, writing it as it shows; the registry seeds `Flag` so it never shows.
- **`h2.exe`** (software) loads SciTech WinDirect / PM Pro (`wdir32.dll`,
  `pmpro32.dll`, with 16-bit partners `wdir16.dll`/`pmpro16.dll`); both
  stop with MessageBox "Unable to link to KERNEL32.DLL!", presumably the
  16-bit thunk entry points. Not pursued.

## Route (headless, `--batch-size=50000`, `--headless-gl`)

No notice since the seeded `Flag`; the main menu is up by about b600. Enter at
900/1000/1100/1200/1300 goes Single Player → New Mission → class (Paladin) →
difficulty. Send each Enter as a `keydown:13` / `keyup:13` pair 20 batches
apart: bare keydowns open Single Player and then stall (2026-11-13). Gameplay
is up by b8100; `scratch/runs/20261113-hexen2-site-shot/` is the site shot. The first load then shows "Meshing models/…" until about b7500:
GLQuake-style triangle-strip building for every model, very slow under
emulation (its `.ms2` cache would make later loads faster if it persisted).
First person as the Paladin by b8000; Right turns, Up walks. Evidence:
`scratch/runs/20261011T0830Z-hexen2_demo-gameplay-claude1863`.

`-width 1024` (via `?app-args=-width%201024`), 2026-11-13: the CLI and a
headful Chrome on the real GPU both reach the title menu at 1024x768. Headless
Chrome with `--gpu` (SwiftShader) loses the whole tab ("Target closed", no JS
error) within about 1,400 slices of the 1024x768 canvas resize, in any
viewport; the same probe at 640 runs. Without `--gpu` there is no WebGL and
the game stops at "wglCreateContext failed", as at any size. So it is the
software GPU giving out at 1024, not the emulator; untested on a machine whose
Chrome falls back to SwiftShader. Evidence: `scratch/runs/20261113-hexen2-1024/`.

Not looked at: the browser, combat, sound, the software build, why meshing
is so slow (worth a profile; Kingpin's level load has the same shape).

GPU stream v2 (2026-11-16): the menu and world use GL_CLAMP + GL_LINEAR,
which the gps producer lowers to BORDER + linear (`$glg_addr`). The WebGL
executor had no linear-filtered border, so every frame declined with reason
10 and went to the CPU. It now filters BORDER samplers in the shader
(`_filteredTex` in `lib/gpu-stream-webgl.js`); at 1950 batches the CLI run
shows 222 gpu frames, 0 declines. Evidence `scratch/runs/20261116-gps-edges/`.

## Fresh registered startup and first movement (2026-12-12)

**Already works** on main `38f8654454d527e4b22a7125a00183df04616677`
(current at launch), module SHA-256
`e5548911c3122fdd5792ade72d2db3abdc5d0da557c48e7e2f2105cbc6091c27`.
A fresh browser profile reached Single Player → New Mission → Paladin →
default Apprentice with four balanced Enter presses. First-load model meshing
finished normally. Two stationary views showed the first world, statue and
Paladin HUD (80 health). One trusted, balanced W press, measured at 603.610 ms,
moved forward to the statue pedestal. Two views after release retained that
displacement; the run then stopped. No further gameplay was attempted and no
emulator repair or RED/GREEN regression was needed.

The registered modern controls, autoexec, arguments, Flag registry seed,
audio, thread and clock settings were preserved. The actual GL GPS renderer
was WebGL1 on ANGLE/Intel Mesa, with no context loss or GL error. The default
guest Worker and deadline clock were active. Audio initialization remained
enabled; audible correctness was not independently assessed. No guest reverse
engineering, dumps, patches, snapshots or historical qualification artifacts
were used. A missing optional `stdole32.tlb` warning remained nonfatal.

Recovery fetched only the recorded 15,334,912-byte member, verifying full
SHA-1 `dcb5ab7c92352a8af4975151bd089354723d9417` and SHA-256
`b349824ba09ddf0e95ca8a0f1783640d745c560b67da20a9cc31d1e816e63ab8`.
The Install/Hexen2 tree plus GLRoot/glh2.exe root-copy recipe restored twelve
missing files, preserving three original payloads and the existing manifest.
All fifteen payload pins and fourteen manifest entries passed. The bundled
MiniGL stayed in GLRoot, absent beside the registered executable. This was
extracted recovery; native installer acceptance remains untested. Fixtures
and sublicence remain local and ignored; no deployment was performed.

Node 24.18.1 locked full build passed with all 157 canonical compiler inputs
verified. Seven focused GL, input, clock and lifetime checks passed. The
additional headless WebGL border-linear test skipped because its optional
native dependencies were absent; the original game's actual WebGL route was
validated separately above.
Normal stop released guest memory; browser exit was zero with both output
pipes closed, and the local server/profile closed. Native supervision reported
no tracked leaks. Main advanced to `45cc99b8e` during the run (Sacrifice
registration only); the runtime qualification above names the actual loaded
build. Evidence, original pins, input timing and closure receipts:
`scratch/runs/hexen2-current-first-movement-runtime-fix-20261212T3784/`.

## 2026-12-28 blocking-hook startup crash

The browser desktop entry crashed at startup, on the live site too, with
`UNIMPLEMENTED API: WSOCK32.dll.#00109` at EIP 0x44d822. Once
`gethostname` succeeds, GLHexen's address lookup at 0x42b639 calls
`WSASetBlockingHook(0x42b3b0)` (ordinal 109), `gethostbyname`, then
`WSAUnhookBlockingHook` (ordinal 110). The hook only cancels a lookup that
takes too long. Both calls now keep the hook per thread and require
`WSAStartup`. Our lookup answers at once, so the hook is never called.

## First-level load time, 2026-12-28

Run `20261228-hexen2-load` (headless null-gpu, instructions retired from game
start to the `puzzles.txt` read, about 167 G): models and meshing 46%, `.spr`
effect sprites 33%, map models, sounds and the rest 22%. Every slice spent its
budget; there is no waiting headless.

- In the last phase the engine redraws the LOADING plaque in the front buffer
  for each file: 1,214 times, seven primitives each. The GL producer PRESENTed
  after every primitive, 8,491 times. On headless Chrome's SwiftShader the page
  sat in `getError` waiting for that backlog, 68% of a 76 s profile. Front
  drawing is now presented once per glFlush/glFinish or `$run` slice
  (`$glg_front_settle`, src/09a8gt-gl-gps.wat). On a real GPU (M1, Metal) the
  old build did not have the long stall: one run each, both were in the level
  30 s after the last Enter, the new one further along at 15 s. The plaque
  still shows and fills, and Threads on loads too.
- The engine caches meshes as `C:\data1\glhexen\*.ms2` (181 files, 371 KB). The
  VFS keeps them for the session only. With them present the same milestone
  costs about 21 G less, 13%. `persistFiles` does not list them: they would
  share localStorage's quota, and a tab closed mid-write could keep a cut file.
- Real GPU breakdown (Chrome, M1 Metal, last Enter to steady level frames,
  wall clock on a loaded laptop; run `20261228-hexen2-load-realgpu`): 17.3 s
  before the present fix (one run, 15% of it in `getError`), 13.5-14.8 s after
  (six runs). Of the new load about 60% is the µop loop, 21% other wasm with no
  function above 2.3%, and about 1.3 s is the game polling
  QueryPerformanceCounter (return 0x439736) late in the load. That wait is the
  game's own: `?spin-park=0` turns our clock-spin park off and the load is no
  shorter (13.9 and 14.8 s against 13.9 and 13.6 s). File reads do not show.
