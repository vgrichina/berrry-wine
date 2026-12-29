# Freedoom Phase 2 and FreeDM

Run `bash tools/install-freedoom.sh` from the checkout before serving or
staging the desktop. It downloads five SHA-256 pinned archives with curl
and extracts only the selected files using unzip. Generated assets stay
under `packages/freedoom/assets/` and out of git. The guest also uses
[the standard MSVCRT runtime](../../test/binaries/dlls/SOURCES.md).

Build with `bash tools/build.sh` and serve with
`node tools/dev-server.js --isolate`. Open [Phase 2](http://127.0.0.1:8080/?app=freedoom2)
or [FreeDM](http://127.0.0.1:8080/?app=freedm). Each entry mounts just
one IWAD. Both pass `+deathmatch 3`, which only presets the Create Server mode
(see the 2026-12-28 multiplayer finding); neither sets up a network session.

## Controls and saves

WASD or arrow keys move and strafe. Mouse aims, left fires, right selects
the best weapon, middle or Space uses, and wheel or brackets cycle weapons.
Autorun and sound effects are on. Music is disabled. The priority string
uses internal weapon IDs. From highest to lowest the order is BFG, plasma,
rockets, super shotgun, chaingun, shotgun, chainsaw, pistol and fists.
Only newly acquired higher-ranked weapons trigger a switch.

F2 opens Save Game. Leave DIR blank and select a slot for a default save.
For a named directory, choose it again under F3 → DIR after restart.
Legacy writes named saves alongside legacyhome, then searches inside it.
The restore hook exposes the directory name without copying or moving slots.
Each desktop ID has separate storage, independent of dropped ZIPs.

## Sources and verification

- [Freedoom 0.13.0](https://github.com/freedoom/freedoom/releases/tag/v0.13.0)
  supplies both IWADs, credits and notices.
- [Doom Legacy 1.48.18](https://sourceforge.net/projects/doomlegacy/files/1.48.18/)
  supplies the Windows SDL1 executable, SDL_mixer, legacy.wad and license.
  This directory also offers the matching source archive.
- [SDL 1.2.14](https://www.libsdl.org/release/) replaces the bundled SDL
  1.2.15. The newer DLL and the main EXE both request startup TLS callbacks,
  a combination rejected by the loader. Keep README-SDL.txt with the DLL.
- The Phase 2 icon is the 32px PrBoom 2.5.0 Windows icon. See the authors
  and license in packages/freedoom. The FreeDM icon was generated from
  a reference to the FreeDM lettering.

The doom-pr-01 run exercised both desktop entries in Chrome. Run
`node test/test-freedoom.js` for manifest and persistence checks and
`node test/test-cursor-icon-indirect.js` for the SDL cursor mask regression.

## 2026-12-22 gameplay and release verification

Evidence: `scratch/runs/20261222-freedoom/`. The earlier 200-batch blank
capture was still in startup, not a bad palette or renderer. With the
real MSVCRT and the frozen CLI at `--batch-size=20000
--cpu-blocks-per-second=500000`, Phase 2's title appears by batch 3000.
Both games enter MAP01 through New Game → Single Player → skill.
The subsequent black join screen and wipe also take guest work to finish.
Phase 2 at batch 5500 and FreeDM at batch 4660 show complete 640×480
world and HUD images. FreeDM starts its single-player deathmatch without
a second player or network connection.

Both accept forward movement, arrow movement, relative mouse aiming,
Control fire, weapon 1, right-click best weapon and wheel cycling. In
Phase 2 a middle-button message opens the first AGM door and left-click
attacks. In FreeDM, moving picks up armor; the middle-button message was
delivered but there was no nearby usable object to observe. The 22,050 Hz
stereo 16-bit PCM captures contain nonzero samples during the firing
interval in both games (82,624 nonzero samples in the 2,204,800-byte
neighborhood). Chrome was muted per the shared-browser policy.

The Chrome runs on port 8896 used the real desktop direct-launch route.
Each game saved a TEAM directory and a TEST slot, then reopened in the
same isolated browser profile. F3 → DIR → TEAM exposed TEST, and loading
returned to the saved viewpoint with 49 rounds. This exercises the actual
IndexedDB journal and `afterRestore` path, including the Legacy directory
alias. A separate Phase 2 CLI save wrote 5,854 bytes to
`c:\legacyhometeam\doomsav1.dsg` and read the file back during Load Game.

Normal Quit initially trapped in the browser after repeated
`ShowWindow(hwnd, SW_MINIMIZE)` calls. SDL reissues minimize while processing
the synchronous WA_INACTIVE notification, before USER publishes its active
window successor. The nested ShowWindow used to initiate a second
deactivation and recurse. Commit `42fe096d1` retains the in-flight window
generation across its notification and lets the owning transition select
the successor. The ShowWindow public API batch regression fails on the
unmodified source (28,254 pass, four fail); the corrected build passes
28,258 checks. The final Chrome runs for both restored saves close the
audio voice and report `ExitProcess` code 0 and `Program exited`, without
the previous trap. The thread host logs a late `sliceDone` after exit.

The fixed-work performance sample uses the pre-Quit-fix gameplay module
from `a429be428`, with snapshot replay fully hash-verified over Phase 2
batches 5500–5520 and FreeDM batches 5461–5481. Five fresh Node/V8 runs
measured median process CPU between the first and last replay MARKs of
282.0 ms (272.3–289.7) and 269.6 ms (262.2–276.8), respectively. This
includes tier-up CPU inside the window. The GDI upload counts are two and
one, and the maintained logical/presentation frame counters are zero, so
these short samples do not establish a physical FPS figure or sustained
30 FPS. The Phase 2 100-batch CPU profile finds GDI raster BitBlt (35.4%)
and the uop interpreter fast path (32.1%) as the largest sampled self-time
costs. See `fixed-work-cpu.json`, `freedoom2-profile.cpuprofile` and the
recording reports in OUT. No performance optimization was attempted.

The release changes add both app pages, controls and audio FAQs, exact
upstream source links for Doom Legacy 1.48.18, SDL 1.2.14 and SDL_mixer
1.2.11 (the version in the DLL resource), compatibility evidence and
reviewed gameplay screenshots. The existing desktop icons and registry
entries are retained. The deploy regression checks the union of 13
mounted files under `packages/freedoom/`, including the two IWADs and
license notices, while excluding unmounted payloads. Full-level
completion and multiplayer were outside this short play check. No push
or public deployment was performed.

## 2026-12-22 virtual LAN multiplayer

Evidence: `scratch/runs/20261222-doom-vlan/`. The original Doom Legacy
1.48.18 engine uses UDP port 5029 for its server and client by default.
The command-line `-server -warp 1` starts an immediate map, and FreeDM's
standalone launch uses `-deathmatch`. A client uses
`-connect 10.0.0.1`. Both app IDs now have distinct virtual LAN room
keys so that their different IWADs cannot be joined accidentally.

The headless regression `node test/test-freedoom-vlan-gameplay.js` runs
both games as independent processes over ProcessHub, with real ticks
and a deadline. It starts the host through the native Create Server
menu's Wait Players screen and launches the joiner with `-connect`.
This avoids the immediate in-level join and state repair required by
`-server -warp 1`, which also proved sensitive to guest startup delays
in the headless Phase 2 run. In each match, the host and client read each other's
UDP packets and their original engine's `playeringame` array
(COFF symbol at guest VA 0x72a1a0, one byte per player) reports
0x00000101. The test requires both players to remain active for ten
seconds and both engines' `gametic` (0x72a1c8) to advance. No Winsock,
timing or other emulator API change was required.

The browser's host probe reads the engine's three dword flags
`server` (0x510750), `serverrunning` (0x5e4628) and `netgame`
(0x72d9b0) at the existing room probe cadence. This distinguishes a
network host from a solo server or a remote client. Chrome tests using
separate browser contexts and the local signaling server found each
host in the Join card, clicked Join and launched the client with its
native connect argument. The respective seats report 10.0.0.1 and
10.0.0.2, both with two players. The admitted client flags are
[0,0,1], so only the host advertises serving. Initial join screenshots
capture the native black transition screen even with both players
admitted.

The longer browser check initially revealed a real FreeDM disconnect.
With the standalone `-deathmatch` argument still present on the joining
client, its engine diverged from the server's player spawn/random state
and the host logged a consistency failure followed by Kick player 1.
Native Start Server's two-player waiting screen alone did not fix this.
Removing the client's `-deathmatch` argument lets the server negotiate
the game mode. The corrected native menu match retained both players
for 30 seconds, with the last host/client game tics 1668/1672 and no
consistency repairs or kicks in their stderr files. The final ordinary
Join card test reproduced this with game tics 1652/1660. The Join card
therefore drops `-deathmatch` while keeping the FreeDM standalone
launch default. Use New Game → Multiplayer → Create Server → Start
with the default Wait Players 2 to start a FreeDM match together.

The final native-menu headless gate passed for both IWADs. Over the
ten-second observation interval, host/client game tics advanced by
346/371 in Phase 2 and 283/312 in FreeDM, with two players throughout
and fully rendered distinct world views on all four seats.

## 2026-12-22 indexed software presentation

Evidence: `scratch/runs/20261222-doom-blt8/`. The default 8-bit SDL software
mode changes the window surface to 8bpp. Its realized device palette differs
from the 8bpp DIB section's palette. In FreeDM MAP01 at 640×480, the
batch 5500–5550 decline census found five SRCCOPY BitBlts, all declined at
the destination-depth gate, accounting for 1,536,000 pixels. The existing
8-to-32-bit fast path already accepts a complete indexed palette.

The fast rasterizer now also handles separate 8bpp backing surfaces for
SRCCOPY with a simple clip. It resolves bounds once, preserves source
indices when the palettes match, and resolves differing palettes through
the existing nearest-index cache. The exact-colour cache hit uses the
resolved destination table directly. Cache misses retain the original
nearest-colour selection, including duplicate palette entries. The logical
DIB palette tag, overlapping backing ranges, other ROPs and unsupported
clips retain their existing paths. The differential test compares whole
destination backing bytes for odd widths, both orientations, matching and
differing palettes, and partially clipped rectangles.

The fixed 50-batch FreeDM window retires 4,000,000 main-instance guest
blocks and presents five 640×480 BitBlts. The candidate census records
five fast BitBlts and zero declined pixels.
After discarding an initial set of overlapping measurements, six fresh
Node runs alternated baseline/candidate three times with all other jobs
from this investigation finished. The one-minute host load averaged
102.2–102.7 at the boundaries. Window process CPU (user + system) was
944 ms median (936–970 ms) before and 807 ms (805–810 ms) after, a
14.5% reduction. CPU per BitBlt in the measured window fell from 188.8
to 161.4 ms, including guest simulation and host work. Each repetition
recorded uptime before and after.
All six FreeDM end PNGs have the same SHA-256, and the Phase 2
batch-5500 gameplay PNGs are also byte-identical.

Independent snapshots at batches 5500 and 5550 compare all 512 MiB
of linear memory byte by byte. The only difference at either boundary
is one byte in the private BitBlt decline counter. All differing mutable
globals are GDI clip-cache state or counters. The guest-memory SHA-256
at batch 5550, with the private counter and normal replay-private regions
masked, is `a286b0f7f504a3157bc296cf8aef202a57416afa2eec5f75368122791d9c320d`
in both builds. The cross-build replay's first divergent export
(`get_eax`, event 661, after batch 5500) also diverges when replaying the
unchanged baseline against itself in cross-build mode, which flushes
decoded and compiled code at SNAP. The separately recorded baseline
and candidate 5500–5503 replays each pass their own full-memory hash
three times with the same export and import counts. Their post-SNAP
event streams are byte-identical except for the two final hash values,
which include the private decline counter in both hash modes.
Independent batch-5503 snapshots likewise differ by just one byte in
the decline counter, with no guest-register differences. Hashing all
linear memory with only that 64-byte counter region zeroed gives
`34bdffb8d3648ff6bf897bbbd01945a7f3e44d333b7c0c83c205c6d3c60e563d`
at batch 5503 and
`a0f5d397ea2bd25f9ccb32a9a55b62d2be9361eda0df8e25cc61cba573509377`
at batch 5550 in both builds.

ARM64 native captures of the same function use V8 15.4.49 TurboFan
(14,112 to 14,816 bytes) and SpiderMonkey 155.0 Ion (4,716 to 5,796
bytes). Both contain the indexed byte-load/store loop and a
nearest-index call on cache misses. Both retain helper calls and
stack spills in the indexed loop, so the measurements include that
remaining overhead. The artifacts include the exact modules, build facts,
native listings and census and CPU-window logs.

## 2026-12-22 OpenGL projection

Selecting OpenGL in Legacy's video menu activates the hardware renderer,
as confirmed by the user who encountered the Safari trap. The equivalent
explicit launch option is `-opengl`. The missing GLU32 import was
`gluProject`, now implemented in double precision with column-major model
and projection matrices, homogeneous division, and viewport mapping.
The call is guest-memory math and does not require a current GL context.

The bounded FreeDM `-opengl -warp 01` run with the software GL stream
executor reached MAP01 and presented 182 frames, with a visible textured
world, weapon and HUD. Evidence is in
`scratch/runs/20261222-doom-gl/`. The known-answer projection test covers
identity, matrix order, viewport origin, perspective division and zero
homogeneous w.

The initial native and Chrome GL captures reproduced diagonal holes through
walls where the sky was visible. The GPU dump (`full-scene.gps`) identifies
the actual cause: a depth-only sky wall triangle at sequence 197315 covers
pixel (100,178) at depth 0.992951, preventing the ordinary wall at sequence
197329 (depth 0.993865) from drawing. Its erroneous clipped vertex lands at
the screen's vertical centre. Legacy submits very distant sky vertices.
Computing their clipping intersection as `a + (b-a)*t` loses the small
endpoint contribution when the float32 ratio rounds to one. Independent
double-precision distance weights preserve both contributions; the
`test-gl-extreme-clip.js` known-answer depth regression fails before the fix
and passes on both the direct raster and GPU-stream software executor after
it. Matched native `before.png` and `after.png` show the holes removed.
Chrome FreeDM's fixed capture shows the same corrected walls.

The rebased FreeDM MAP01 640×480 CPU windows use the saved starting
viewpoint, the same 50-batch budget and actual GPU execution for GL.
Native GL used 2,140 ms user + 126 ms system CPU for 56 presents
(40.46 ms/present). Legacy software used 893 ms user + 28 ms system CPU
for five full-screen uploads (184.2 ms/present). The counters independently
match the SwapBuffers and BitBlt call counts in
`scratch/runs/20261222-doom-gl-prof/{gl,sw}-count.log`. These are loaded
laptop samples of process CPU per submitted frame, excluding GPU execution
time, rather than energy or physical display FPS measurements. The shorter
native GL recording captured on real WebGL verifies full hash
[3459473261,808858458] in Node/V8 and SpiderMonkey. The earlier software
recording verified [1954852746,1920981227] in both engines on the pre-clipping
module. The longer native recording hit the bounded recorder deadline.

GL is preferred in the browser because it costs less host CPU per
submitted frame in the measured scene. Legacy's software 8-bit mode
(`-bpp 8`) is selected when the WebGL probe fails or a software renderer
is selected. Normal CLI args retain the original software default.
Explicit browser app-args continue to support comparisons. Native LAN
room and join configuration are retained.

Chrome with WebGL disabled confirmed that an explicit `-opengl` launch
falls back to `-bpp 8`, enters MAP01 and accepts movement and firing.
The fallback before/after screenshots and launch log are in the same
run directory (`freedm-browser-no-webgl-*`).

The final clipping-fixed module's software replay also verified the full
hash [1451135464,2216608899] in Node and SpiderMonkey over the retained
17-batch window (5500–5517). The recording stopped at its hard deadline
before the originally requested 20 batches. These verification windows
are separate from the 50-batch live process-CPU measurements above.

The owner-requested resolution matrix is recorded in
`scratch/runs/20261222-doom-gl/fps-matrix.md` and `fps-matrix.json`.
Each supported cell has three ten-second browser samples and three
50-batch native snapshot CPU windows. These are medians on a laptop
under varying load, with the full spread and per-run uptime in the raw
results. CPU excludes GPU execution time.

| IWAD / resolution | Software fps | GL fps | Software CPU ms/present | GL CPU ms/present |
|---|---:|---:|---:|---:|
| FreeDM 320×200 | 18.77 | unavailable | 61.64 | unavailable |
| FreeDM 640×480 | 7.19 | 35.14 | 192.40 | 46.18 |
| FreeDM 800×600 | 4.80 | 34.99 | 258.67 | 33.71 |
| FreeDM 1024×768 | 3.90 | 35.09 | 257.67 | 25.80 |
| Phase 2 640×480 | 10.69 | 35.09 | 77.17 | 23.23 |

The requested GL 320×200 mode selects 640×480 during level initialization
in both fullscreen and windowed launches. Six browser attempts and a
native snapshot confirm the actual guest dimensions; these are excluded
from the 320×200 row. The matrix runtime predates the independently
implemented indexed software BitBlt optimization on main. Its separate
640×480 measurement gives 161.4 ms/present for software, still substantially
above the measured native GL CPU cost. The measurements support the browser
GL preference, with software fallback where WebGL is unavailable.

## 2026-12-28 two-player drops: two engine races

Evidence: `scratch/runs/20261228-freedm-drop/`. Every examined drop is the
server kicking the joiner: `Consistency failure ... Kick player 1` in the
host's `stderr.txt`. No datagram was lost, reordered or duplicated in the
matches with wire logs. Both causes are in Doom Legacy 1.48.18 itself.

**1. Mode change after the map load (fixed in our launch arguments).**
`-deathmatch` is a temporary setting; `_CV_Restore_User_Settings` at the
title discards it, so the host sits at deathmatch 0. Create Server > Start
runs `deathmatch 3` and then `map`. The first is a network command stored
for tic `maketic` (0x5ec1b0); `_SV_SpawnServer` (0x4d8600) then resets
`maketic` to `gametic+1` before the map command is stored. If `maketic`
had run ahead, the map loads one or more tics before the mode changes. The
joiner already has mode 3 from the server configuration, so the two seats
pick different player starts and a different P_Random index. Wire signature:
the first SERVERTICS (type 8) is 49 bytes rather than 46. With the old
arguments, all five captured FreeDM matches with that signature diverged at
map load and the three without it did not. Freedoom 2 has the same race and
dropped once.

Both apps now pass `+deathmatch 3`, the menu's own default. It is a user
setting, so it survives the title and the late command changes nothing: two
matches with the 49-byte order passed, one compared over 282 tics without a
difference. Solo
New Game still sets deathmatch 0. A host who picks another mode in the menu,
or hosts after a solo game in the same session, can still meet the race.

**2. Lost half of a fragmented update (open, not fixed).** One SERVERTICS
fragment holds 45 commands, so with two players a resend of 23 or more tics
is split. The client (0x4d4be0..0x4d6892) decides an update is complete by
the fragment mask of its *first* tic. If it already holds that tic, fragment
0 alone completes the update, fragment 1 is rejected, and the overrunning
copy loop at 0x4d4de0 leaves stale buffer bytes as commands. It needs a
client over 22 tics (0.65 s) behind that acknowledges before draining its
queue, typically right after its map load. `overlap.js` in the evidence
directory replays this rule over a wire log; it flags exactly the two
matches that diverged this way, at the exact tic and player. `-packetsize`
is not a clean cure, because text commands then fragment instead. A cure
needs a patched client, for example completing an update only when the
masks of all its new tics are full.

Real Chrome with the new arguments, host and invite link on one busy laptop:
five of five FreeDM matches kept both players for 25 s after admission. Solo
save, page reload and load from the title work in both games, and the loaded
game reads deathmatch 0. Browser matches on the old arguments were not run.

`test-freedoom-vlan-gameplay.js` now saves each engine's stderr and prints
the kick reason.
