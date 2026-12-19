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
