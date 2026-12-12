# Soldier of Fortune demo (`sof_demo`)

Raven Software / Activision, January 2000. Quake II engine, OpenGL through
`ref_gl.dll`. Candidate `soldier-of-fortune-demo` (archive.org
`SoldierOfFortuneDemo`, `sof.exe`, SHA-1 `ebb946d7…2395`).

**Licence:** the setup's `License.txt` (inside `_user1.cab`) is Activision's
software licence: personal use, no copying or distribution, **no reverse
engineering, decompiling or disassembly**. Local only, never deployed, and
investigated with runtime traces only -- nothing below comes from reading the
game's code.

## Install layout

`sof.exe` is a WinZip SFX holding an InstallShield 5 set. `data1.cab` is a
ready install tree (`SoF.exe`, `ref_gl.dll`, `base\gamex86.dll`,
`base\player.dll`, `base\pak0.pak` 140 MB); the manifest unpacks it with
`tools/is5-extract.js`. `tools/is-cab.js` also reads it since it learned the
version-5 descriptor layout (data offset at 0x26, MD5 at 0x2a).

## Runtime facts

- `defsnd.dll` (the sound driver, LoadLibrary'd at boot) **imports 20
  functions from `SoF.exe`**. The LoadLibrary dependency walk now counts the
  EXE as loaded (`loadedModuleNames()` includes its export name); before, it
  mapped a second copy of the EXE as a DLL and the game crashed at batch 60.
- `ref_gl` calls `glIsTexture` during the level load and draws its lightmap
  pass with `glMultiTexCoord2fvARB` (asked for by `wglGetProcAddress`, after
  `glClientActiveTextureARB`, `glActiveTextureARB`); both are GPU ops 116/117.
- Default keys (`base\pak0.pak` `default_keys.cfg`): arrows forward/back,
  left/right TURN, `,`/`.` strafe, MOUSE1 attack, `d` or `/` jump, `c` crouch,
  SPACE use, `o` next weapon. The touch layout uses exactly these.

## Current original route: 2026-12-12

**Already works; no emulator repair.** Fresh published main
`f0cbf47e374e0c9ddb08a2d55eb8d5abed5b9781`, freshly built with Node
24.18.1 under `/tmp/wine-build.lock`, reached the original menu and first
controllable world through **Game → Start Game → Easy**. Escape opened the
menu after the startup screens. The in-engine introduction completed normally;
two observations then showed the stationary first-person tiled corridor/HUD.
One trusted ArrowUp down/up pair, **603.355 ms**, moved forward. The ceiling
light enlarged and moved upward, and corridor geometry remained displaced in
two observations after release. Stopped there, with no further gameplay input.

The registered arguments, Worker/threads, clock, audio, settings and renderer
selection were preserved. No appended map/cvars, software override, seeded
save, snapshot, cooperation override or CPU-capacity change. Actual renderer:
`gl-gps`, WebGL1, ANGLE Intel UHD Graphics 620/Mesa, context loss false and GL
error zero. Audio was active. This is a startup/first-movement qualification,
with no combat, weapon interaction, mission progression, performance or exact
capture claim.

Recovered only the missing original payload and manifest. The recorded
`sof.exe` URL returned HTTP 200: 99,667,968 bytes, SHA-1
`ebb946d7a7e2ba489ba909f9e609c40a314d2395`, SHA-256
`06ab180bfe0cc12c10e2b40208d87d3a56e243127f9425c62a25f935b74e3309`.
Original WinZip SFX → `data1.cab` → `tools/is5-extract.js` restored 26 files
(145,112,308 bytes) into the existing empty directory tree; the matching corpus
manifest has 25 entries. All payload hashes and 202 served responses were
verified. Redundant package/extraction copies were removed. **Extracted recovery
does not establish native installer acceptance; no native installer was run.**

Full build and seven focused checks passed: OpenGL client attributes, GPU
stream decoder, physical keyboard buffer, service-clock WAT ticks, CLI clock
input source, host stop and render Worker lifetime. Module SHA-256
`cb0a9d491e4f5f63e71b0b0b77d7643c7cdfaeb80950c3283d4c52ba2f0ff3f1`;
157 compiler inputs match published main. No RED/GREEN is claimed because no
emulator blocker was found.

Menu automation initially mispositioned the pointer through interpolated
pointer-lock moves and clicked before motion settled. Single trusted moves,
observed before clicking, completed the ordinary menu route. A helper briefly
resized the viewport; it was restored to 1024×768 before selecting the route.
These are harness limitations, not emulator regressions. Optional TLB/A3D and
local metadata fetch failures remain in the log; they did not block this route.
Browser and supervised target exited 0, both browser pipes reached EOF, memory
was released without pinning, and server/profile were removed. The enclosing
tool reported 143 with attribution UNKNOWN; it is distinct from native exit 0.
All 18 supervised scopes closed without tracked leaks; 58 tracked PID
observations were absent afterward. Only ordinary UI and host API/renderer
observations were used, with no guest-code inspection, dumps or patches.

Evidence: `scratch/runs/sof-current-first-movement-runtime-fix-20261212T3768/`.

## Historical route (not current launch instructions)

`+map tsr1` (appended to the registry args) loads the first demo map. The
level opens with an in-engine intro (an alley seen from above, then the subway
hostage scene with subtitles); control starts in a tiled subway corridor.

- CLI: `node test/run.js --app=sof_demo --gl-renderer=software
  --batch-size=50000 --args="+set vid_ref gl +set gl_driver opengl32 +set
  cl_timeout 100000 +set timeout 100000 +map tsr1"` -- intro from ~batch
  7500, first person by ~batch 21000; holding Up (vk 38) walks forward.
- Browser (phone emulation, `--gpu --touch`): first person ~5 minutes after
  launch.

Demo maps in `pak0.pak`: `tsr1`, `tsr2` (the mission), `tut1`, `trn1`,
`dm/nycdm1`, `dm/nycdm2`.
