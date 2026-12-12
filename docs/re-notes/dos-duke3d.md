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

## Mouse (2026-12-12, dos-mouselock)

- **With the old seed it never touched the mouse**: `ControllerType = 0` (keyboard only) and the census showed no INT 33h call but DOS/4GW's AX=15h. The seed's `[Controls]` now carries what SETUP 1.3D writes for "Keyboard and Mouse" (`--exe=SETUP.EXE`, Controller Setup, Choose Controller Type, `--save-files`): `ControllerType = 1`, `MouseSensitivity = 32768`, buttons Fire / Strafe (double-click Open) / Move_Forward, axes `analog_turning` and `analog_moving` at scale 65536.
- Then it polls INT 33h AX=0Bh and AX=03h; no range (`--int-census=33`). Entry `mouse: 'lock'`.
- `ang` (0-2047) found with `tools/toyvm/mem-step-find.js` (linear `0x2b3100` in this build): 144 units per 128 mickeys, 1820 a turn. `mouseScale: 1.15`: a 400 px sweep of the 640-px window turned 504 units, 89 degrees. Mouse Y walks (SETUP's `analog_moving`).
- The left button fires (ammo 48 -> 47). Evidence `scratch/runs/20261212T0520Z-dos-mouselock/` (`duke-*.png`, `v-dos_duke3d-*.png`).

## Numbers

At 10 guest MIPS: E1L1 4-6 changed fps, menus over the demo 3-4. A 486DX2/66, roughly 40 MIPS, is the period machine; Duke ran about 15-20 fps there at 320x200.

**The entry is a 10 MIPS 486, and the 486 is required** (run `scratch/runs/20261212T0115Z-dos-speed2-mips`, dos-speed2, 2026-12-12). On the desktop's default 386 the game never leaves text mode: it prints "Loading palette/lookups." and sits there at about 1 host MIPS. Build executes 486-only instructions, and the decoder refuses those on a 386 (`decode.js` `cpuLevel < 486`). The evidence above was taken headless with `cpu` unset. `dos-app-run.js` then passed NaN, and `NaN < 486` is false, so those runs decoded as a 486 while the page ran a 386.

**The toy VM cannot hold even 10 MIPS here.** Quiet 4-vCPU x86-64 box, E1L1 window s63-81:

| machine | changed fps | host CPU per guest s | achieved |
|---|---|---|---|
| 10 MIPS 486, headless | 5.4 | 4.2 s | 2.4 host MIPS |
| 20 MIPS 486, headless | 14.3 | 10.0 s | 2.3 host MIPS |
| 10 MIPS 486, Chrome page | 0.9 | 919 ms per wall s | 2.9 MIPS |

Raising `mips` therefore only slows the guest clock. The cost is self-modifying code (the table is from before fix 26). `--exits-from=63` over E1L1 (`dos-app-run.js`): 136,609 handbacks in three guest seconds, one per 220 dispatches. 122,001 of them are "early edge", almost all at one site, `180:255490`, a span routine in a paragraph the cache has marked volatile. Each entry is an uncached compile: 127,384 of them, 113,287 reused from the memo. Plus 5,975 "smc2 flush". So the lever is volatile code that can be entered without a handback, for example a memo entry kept in the arena behind a byte guard checked in wasm. Scorched Earth's last two handbacks per poll are the same thing (dos-on-desktop.md fix 17).

**Fix 26 (dos-on-desktop.md) took the span routines off the handback path.** Volatile compiles now stay resident behind a byte guard in wasm. Patched immediates and displacements are reloaded from the guest bytes, so one compile serves every texture and step the engine patches in. Box, guest s63-66, 3 alternated reps, same frames as before at s62 and s66.5:

| | handbacks | uncached compiles | CPU per guest s (s63-66 / s64-66) |
|---|---|---|---|
| before | 197,759 | 185,594 | 3.17 / 3.60 s |
| after | 20,663 | 8,486 (254 new installs) | 2.91 / 3.29 s |
| after, operands compared (`TOYVM_VOL_OPERANDS=0`) | 34,041 | 20,014 installs | 2.76 s (2 reps) |

The CPU barely moved because handbacks were not most of it. In both arms the window compiles 3,953 cached programs, 37.3M words in all (9.3M words per guest second). That fills the 8 MB arena's recycle threshold 23 times in 4 guest seconds, and `compileProgram` + `decodeOne` are 54% of the window's CPU profile. That recompile churn is the next lever, and it is not self-modify handbacks. What is still left of those: 8,271 "smc2 flush" (stores into the span routines' own bytes, whose code bits are up while they run; `repairWhy` says "no cached program covers the range" for nearly all, so they drop nothing) and the misses that make a new variant (294).

Two things to know before touching it:
- Noting the C0/C1 shift count as an operand (`decode.js`) let more shift-count patches be repaired in place, and Duke's frames differed from guest s38 on, with resident compiles on and off alike. That change was dropped. Treat shift counts as opcode bytes until that is explained.
- The span routine `180:255490` alone took 457,474 of the old handbacks (pure, 140 bytes, 4,096 distinct variants in 16,738 compiles, every differing byte an imm32, a disp32 or a shift count).

Evidence: `scratch/runs/20261212T0410Z-dos-smc/` (`ab-rebased/` is the A/B, `prof/` is the CPU profile, `bracket/` is the s38 shift-count bisection).

**Fix 27 (dos-on-desktop.md) removed the recompile churn** (run `scratch/runs/20261212T0520Z-dos-churn/`, dos-churn, 2026-12-12). The census (`dos-app-run.js --compile-census=FILE`) showed why the window compiled 37.3M words. 82% were blocks another live program already held: each new entry (a return address, an indirect target) re-decoded its whole reachable subgraph in DUKE3D's flat 32-bit segment, with p90/p99 compiles of 44K/216K words. The other 18% were blocks lost to the arena recycles that this duplication caused. 3,679 of the window's 3,699 entry compiles were re-entries after a recycle. A compile now links its edges into blocks the cache already holds. Box, same route, 3 reps each, same frames (s62 `d07dfb4f`, s66.5 `b2d05d1e`) and the same 670,000,630 dispatches:

| | window compiles | words | arena recycles | handbacks | window CPU (s63-67) | whole run user CPU |
|---|---|---|---|---|---|---|
| before | 3,953 | 37,287,579 | 23 | 20,663 | 11.2 s | 41.9 s |
| after | 356 | 10,316 | 0 | 16,415 | 0.73 s | 14.9 s |

That is about 0.18 s of host CPU per guest second in E1L1 on that box, against about 2.8 s before. The headless 10 MIPS limit in the table above no longer holds. Chrome numbers still need a new browser measurement, and a `mips` raise waits on that.

**M1 laptop, desktop page (2026-12-12, m1-browser).** Run `scratch/runs/20261212T0120Z-m1-browser/dos/`, Chrome 158 headful, `/?app=dos_duke3d&perf`, E1L1 window guest s64-78.

- Main 0c176cae8 (includes fixes 26/27), 3 reps at load 1.3-3.9: 10.0 MIPS held, guest 275 ms + paint 16 ms per s, **71% headroom** [71-71], 5.4 changed frames/s, page host 36.4 MIPS.
- The game reached E1L1 with the HUD in every rep.
- On b71dc6c51, before fix 26 (`dos-b71/`), all 3 reps stalled at "Loading palette/lookups." at 0.5 MIPS, with 840 ms guest per s and 9% headroom.
- So in Chrome, 10 MIPS now leaves room on the M1. A `mips` raise could be measured next.

**Raised to 30 MIPS (2026-12-12, dos-polish).** Run `scratch/runs/20261212T1045Z-dos-polish/` (`page/` M1, `boxpage/` and `box/` bench box), same E1L1 window.

- M1 Chrome 158, new headless, 2 reps: 10 MIPS 201-213 + 13 ms (77-79%), 20: 359-464 + 13-17 (52-63%), 25: 512-521 + 14 (47%), **30: 623-667 + 14 (32-36%, worst second 711-799 ms)**, 22.4 changed fps against 5.4 at 10.
- Bench box Chrome 151: 10: 267 + 22 (71%), 20: 278 (71%), 25: 353 (63%), 30: 453 + 16 (53%). Headless box host CPU per guest s: 166 / 276 / 400 / 456 ms at 10 / 20 / 25 / 30.
- Game speed: Left arrow held from guest s64; `angle.js` reads the view angle (u16 at linear 2B3100h) in `mem:` dumps at s64.5 and s66.5: 1830 angle units turned in those 2 guest s at 10 MIPS, 1800 at 25 (`duke-speed.sh`). The Build clock is the PIT, so more MIPS only draws more frames.

## Reaching gameplay headless

Enter on the title skips to the demo; Enter every 3 s from 36 s walks New Game -> L.A. Meltdown -> Let's Rock and starts E1L1 (Hollywood Holocaust) at about 60 s.

```sh
node tools/toyvm/dos-app-run.js --app=dos_duke3d --mips=10 --guest-seconds=77 \
  --input="22:key:Enter,36:key:Enter,39:key:Enter,42:key:Enter,45:key:Enter,48:key:Enter,51:key:Enter,54:key:Enter,57:key:Enter,64:down:ArrowUp,70:up:ArrowUp,70.5:down:ArrowLeft,72:up:ArrowLeft,73:down:ControlLeft,74.5:up:ControlLeft,76:png:e1l1.png"
```

Evidence: `scratch/runs/20261211T1805Z-dos-duke3d-dosdesk/` (run7 = moving, turning, firing: ammo 48 -> 38).
