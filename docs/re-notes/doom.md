# Freedoom Phase 2 and FreeDM

Run `bash tools/install-freedoom.sh` from the checkout before serving or
staging the desktop. It downloads five SHA-256 pinned archives with curl
and extracts only the selected files using unzip. Generated assets stay
under `packages/freedoom/assets/` and out of git. The guest also uses
[the standard MSVCRT runtime](../../test/binaries/dlls/SOURCES.md).

Build with `bash tools/build.sh` and serve with
`node tools/dev-server.js --isolate`. Open [Phase 2](http://127.0.0.1:8080/?app=freedoom2)
or [FreeDM](http://127.0.0.1:8080/?app=freedm). Each entry mounts just
one IWAD. FreeDM passes `-deathmatch` and does not set up a network session.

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
