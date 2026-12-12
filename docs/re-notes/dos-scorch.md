# Scorched Earth 1.5 (shareware) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Headless numbers below come from `tools/toyvm/dos-app-run.js` at 10 guest MIPS on the
shared laptop. "Changed fps" counts distinct frames sampled at 70 Hz; it describes the
game, not the host.

- App id: `dos_scorch` (`lib/apps.js`), exe `SCORCH.EXE`, root `test/binaries/dos-games/scorch/game`.
- Source: https://archive.org/download/scorch15/scorch15.zip, SHA-256 `74cd3c4374fe9092484e8e5f9a55ecb863bae769c4f7a8714f4aa23239820969` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_scorch`.

## Findings

- Runs in mode X 360x480 (the canvas forces 4:3) and reaches a round: two players, aiming, firing, craters. Sound is PC speaker.
- Speed blocker, fixed: the main loop rewrites a few code bytes between a handful of values. That made its paragraph "volatile", and it was recompiled about 400,000 times in a few guest seconds. The volatile compile memo reuses a compile whose covered bytes still match: 403,486 of 403,490 reused, the frame hash unchanged, and wall time down from 9.1 s to 4.9 s.
- Still the slowest title (14-23 MIPS quiet, about 3 MIPS with the laptop at load 25). The menus poll INT 33h and INT 21h in a tight loop through Borland's `intr()`: a far call into `push bp; int nn; pop bp; retf`, rewritten per call at `5fca:26e0`/`26e8` (paragraph 6238h, volatile). Each poll left wasm about seven times: two entries into the stub paragraph, two returns to `110:371d` that missed the jump table (its slot held `4699:0d0f`), INT 33h AX=0Bh and INT 21h AH=0Bh serviced by the host, and one resume after the AX=3 that wasm had already answered.
- Fixed 2026-12-12 (dos-speed2, dos-on-desktop.md fix 17): the returns now hit (a cache hit rewrites its jump-table slot), and AH=0Bh / AX=0Bh are answered in wasm. Attract mode, 60M dispatches: 720,211 handbacks before, 413,599 after, same frame `a6e7823d`. The desktop page in Chrome on the bench box went from 8.0-8.6 MIPS achieved (13-14% headroom) to the full 10 (48-52%). What is left is two entries into the stub paragraph per poll ("early indirect" and "early int", about 204,000 each per 60M). They need volatile code that can be entered without a handback.
- Ruled out: an "erratic Enter" in the player-name dialog. Enter in the name field moves focus to Done (Done shows a cyan hotkey letter), and a second Enter presses it. A name typed while Done has focus is dropped, as on real DOS. So the route is: type the name, Enter, Enter.
- The mouse reads relative mickeys (INT 33h AX=0Bh) and sets no range, so absolute clicks landed offset. Fixed 2026-12-12 (dos-ptrlock): the entry has `mouse: 'lock'`, so a click captures the pointer (Pointer Lock; Esc frees it) and only motion is sent. Scorch moves its own cursor 0.25 px per mickey across and 0.5 down at its default Mouse Rate 0.5 (Hardware menu, 0.5-5, SCORCH.DOC). Measured headless: 71 mickeys across gave 18 px, 40 down gave 20 px. `mouseScale: 2` keeps the cursor under the hand: 40 host px gave 38 across and 40 down, and a scripted relative move plus click on Start opened the Player 1 dialog (evidence `scratch/runs/20261212T0420Z-dos-ptrlock/`). Keyboard still works (`s` starts; Space fires; arrows aim).

## Numbers

Menus: 70 changed fps (palette animation). Round: static between shots, and a shot animates at about 34. Host speed: 14-23 MIPS on a quiet laptop.

## Reaching gameplay headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_scorch --guest-seconds=38 \
  --input="5:png:title.png,9:key:s,12:type:al,14:key:Enter,16:key:Enter,20:type:bo,22:key:Enter,24:key:Enter,30:png:round.png,33:key:Space,37.8:png:gameplay.png"
```

Evidence: `scratch/runs/*-dos-scorch-dosdesk/` (2026-12-11).
