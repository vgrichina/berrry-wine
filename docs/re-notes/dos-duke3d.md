# Duke Nukem 3D (shareware 1.3d) (DOS)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).
Numbers come from `tools/toyvm/dos-app-run.js` on the shared laptop at load ~200, so
host MIPS here are a floor, not a measurement. "Changed fps" counts distinct frames
sampled at 70 Hz.

- App id: `dos_duke3d` (`lib/apps.js`), exe `DUKE3D.EXE` (Build engine, DOS/4GW), root `test/binaries/dos-games/duke3d/game`.
- Source: https://archive.org/download/duke-3d-sw/duke-3d-sw.zip, SHA-256 `e59596f32aad78f1e4e78966148de488f429d4ec6540a4cd2788c75ce43ef0f6` (see `test/binaries/SOURCES.md`).
- Desktop: `http://127.0.0.1:8080/?app=dos_duke3d`.

## Findings

- No toy VM change was needed. DOS/4GW, mode 13h ("Screen Buffered", ScreenMode 2), SB16 digital (FX) and OPL music all work: hundreds of SB IRQs and thousands of OPL key-ons per run.
- **The seeded `DUKE3D.CFG` must carry `[KeyDefinitions]`.** The game maps no key that section does not name: with only `[Screen Setup]`/`[Sound Setup]` the menus answered Enter (menu code reads scancodes directly) but in the level nothing moved or fired. The registry seed now includes SETUP 1.3D's own default key section verbatim; it was taken from what `SETUP.EXE` writes on a fresh install (`dos-app-run.js --root=binaries/dos-games/duke3d/game --exe=SETUP.EXE`, Escape, Enter, `--save-files`). Fresh SETUP defaults to no sound (`FXDevice = 13`), so the sound lines are the SB16 220h/IRQ 7/DMA 1/5 a user would pick.
- The VESA 2.0 mode (ScreenMode 1) is not used: it needs a linear frame buffer, and the toy VM's VBE is 1.2.
- `tiles0NN.art`, `palette.dat`, `tables.dat` and `lookup.dat` "missed" are normal: Build tries a loose file before `DUKE3D.GRP`.
- Unhandled at startup, no visible effect: INT 15h AH=BFh x3 (DOS/4GW probe), INT 21h AH=38h x1 (country info), INT 2Fh AH=16h x1 (Windows check).
- Loading is long: about 24 guest seconds between the title and the attract demo at 10 MIPS. Keys pressed during "LOADING..." are lost, so a script must press after the menu is drawn.

## Numbers

At 10 guest MIPS: E1L1 4-6 changed fps, menus over the demo 3-4. A 486DX2/66, roughly 40 MIPS, is the period machine; Duke ran about 15-20 fps there at 320x200.

**The entry is a 10 MIPS 486, and the 486 is required** (run `scratch/runs/20261212T0115Z-dos-speed2-mips`, dos-speed2, 2026-12-12). On the desktop's default 386 the game never leaves text mode: it prints "Loading palette/lookups." and sits there at about 1 host MIPS. Build executes 486-only instructions, and the decoder refuses those on a 386 (`decode.js` `cpuLevel < 486`). The evidence above was taken headless with `cpu` unset. `dos-app-run.js` then passed NaN, and `NaN < 486` is false, so those runs decoded as a 486 while the page ran a 386.

**The toy VM cannot hold even 10 MIPS here.** Quiet 4-vCPU x86-64 box, E1L1 window s63-81:

| machine | changed fps | host CPU per guest s | achieved |
|---|---|---|---|
| 10 MIPS 486, headless | 5.4 | 4.2 s | 2.4 host MIPS |
| 20 MIPS 486, headless | 14.3 | 10.0 s | 2.3 host MIPS |
| 10 MIPS 486, Chrome page | 0.9 | 919 ms per wall s | 2.9 MIPS |

Raising `mips` therefore only slows the guest clock. The cost is self-modifying code. `--exits-from=63` over E1L1 (`dos-app-run.js`): 136,609 handbacks in three guest seconds, one per 220 dispatches. 122,001 of them are "early edge", almost all at one site, `180:255490`, a span routine in a paragraph the cache has marked volatile. Each entry is an uncached compile: 127,384 of them, 113,287 reused from the memo. Plus 5,975 "smc2 flush". So the lever is volatile code that can be entered without a handback, for example a memo entry kept in the arena behind a byte guard checked in wasm. Scorched Earth's last two handbacks per poll are the same thing (dos-on-desktop.md fix 17).

## Reaching gameplay headless

Enter on the title skips to the demo; Enter every 3 s from 36 s walks New Game -> L.A. Meltdown -> Let's Rock and starts E1L1 (Hollywood Holocaust) at about 60 s.

```sh
node tools/toyvm/dos-app-run.js --app=dos_duke3d --mips=10 --guest-seconds=77 \
  --input="22:key:Enter,36:key:Enter,39:key:Enter,42:key:Enter,45:key:Enter,48:key:Enter,51:key:Enter,54:key:Enter,57:key:Enter,64:down:ArrowUp,70:up:ArrowUp,70.5:down:ArrowLeft,72:up:ArrowLeft,73:down:ControlLeft,74.5:up:ControlLeft,76:png:e1l1.png"
```

Evidence: `scratch/runs/20261211T1805Z-dos-duke3d-dosdesk/` (run7 = moving, turning, firing: ammo 48 -> 38).
