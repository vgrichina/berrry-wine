# DOOM 1.9 shareware (DOS, DOS/4GW)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).

- App id: `dos_doom` (`lib/apps.js`), exe `DOOM.EXE`, root `test/binaries/dos-games/doom/game/DOOMS`
  (unpacked from the shareware installer's DOOMS_19.1/.2 volumes).
- Source: https://archive.org/download/doom19s_202607/doom19s.zip, SHA-256
  `cacf0142b31ca1af00796b4a0339e07992ac5f21bc3f81e7532fe1b5e1b486e6`.
- Desktop: `http://127.0.0.1:8080/?app=dos_doom`.
- The title text overprinting the console rows at startup is cosmetic: DOOM writes
  its title bar directly with the cursor off.

Files: `binaries/dos-games/doom/game/DOOMS/DOOM.EXE` + `DOOM1.WAD`. Run from the
worktree, never from inside the download directory:

    node tools/toyvm/run-dos.js binaries/dos-games/doom/game/DOOMS/DOOM.EXE \
      --file-root=binaries/dos-games/doom/game/DOOMS --guest-seconds=16 --pit-clock \
      --checkpoint=50m --checkpoint=60m --checkpoint=70m --checkpoint=80m \
      --checkpoint-keys=enter --checkpoint-keys=enter --checkpoint-keys=enter \
      --checkpoint-keys=enter --png=OUT.png

Four Enters (open menu, New Game, episode, skill) reach E1M1 by ~90M
dispatches; the attract demo is running by 8 guest seconds.

## Layout (raw-mode DOS/4GW, its own GDT at linear 0x110010)

- `70` kernel code, base 0x12e030 (16-bit). `80` kernel code, base 0x114820.
  `a0` kernel data/stack. `170`/`178` DOOM flat code/data, base 0.
- IDT gate 8 -> `70:42d1`: `push cx; mov cx,0x148; call 70:5220`.
- `70:5220`: for vectors 8..0Fh it sends OCW3 0Bh to port 20h, reads the ISR
  and tests the line's bit (`test ch,al`). Bit set = hardware IRQ path;
  clear = CPU exception path, which treats the frame as having an error code.
- `80:430..` is a table of `int 0FCh; call 80:6d8; db vec` stubs; `80:580`
  saves the frame (`pop [si+0x2e..0x3a]` = err/eip/cs/eflags), `80:e6a` builds
  the frame for the user handler from `[si+0x3a]` as EFLAGS.

## Ruled out / fixed

- 2026-12-11: "stuck at 80:11d8 ... virtual-8086" right after `calling
  DMX_Init` was not an IRET/PUSHF VM-bit leak in the CPU. The PIC's command
  port read 0 for the ISR, so DMX's first IRQ0 went down the #DF path; the
  extra dword (`0x226024`, a stack address) was used as EFLAGS, and with bit 17
  set the kernel's IRETD at `70:5364` entered V86 at `80:580`. Fixed by
  modelling the 8259 in-service register (dos.js `picDeliver`/EOI/OCW3).
- Unhandled calls int 15h AH=BF, int 21h AH=38, int 2Fh AH=16, int 33h AH=53
  are probes DOOM survives; none was on the failing path.

## Mouse (2026-12-12, dos-mouselock)

- `I_ReadMouse` polls INT 33h AX=0Bh (and AX=03h for buttons) once a tic, about 35 a second; no range, no AX=04h (`--int-census=33`). Entry `mouse: 'lock'`.
- The seeded `DEFAULT.CFG` leaves `mouse_sensitivity` at its default 5, where a mickey is `angleturn` 8 of 65536: 8192 mickeys a turn. Measured: 8192 sent as a sweep gave the starting frame back exactly, 2048 turned 90 degrees. `mouseScale: 5` makes 400 px of the 640-px window 88 degrees.
- Vertical motion moves forward and back (DOOM's own mouse Y), five times as fast as at scale 1.
- The left button fires (ammo 50 -> 49). Evidence `scratch/runs/20261212T0520Z-dos-mouselock/` (`doom-*.png`, `v-dos_doom-*.png`).

## Sound (2026-12-11)

Without a `DEFAULT.CFG` DOOM uses its built-in defaults, which select no sound
device, and never touches the sound ports; a `BLASTER=` variable does not
change that (DMX reads the config, not the environment). The registry entry
seeds the lines SETUP.EXE writes for "Sound Blaster" (`dos.config` in
`lib/apps.js`): `snd_sfxdevice 3`, `snd_musicdevice 3`, `snd_sbport 544`
(220h), `snd_sbirq 7`, `snd_sbdma 1`. DOOM overrides only the lines present.
IRQ 7, not SETUP's usual 5, because that is the line the toy VM's card raises
(`SB_IRQ_VEC`). Result: 285 SB IRQs and 348 OPL key-ons in a 17 s route to
E1M1, peak 0.34 (run `20261211T123134Z-dos-doom-dosdesk`). No game file changed.

## Speed (2026-12-11, doom-speed)

"Pretty slow" (11-16 fps) was two things, the first a host bug:

- **Code-arena thrash.** At 10 MIPS the attract demo ran 2.5-3.5 effective
  MIPS headless: `compileProgram` was 41% of host time, wasm 13%. Each
  `entryFor` miss compiles the entry's reachable subgraph (~12 KB of words a
  program here), the per-frame working set is a few MB, and the 1 MB arena
  (`isa.THREAD_SIZE`) was recycled 40-50 times a guest second, each recycle
  recompiling the frame loop. 8 MB: zero recycles in 30 guest s (~5.6 MB
  held), gameplay host cost per guest second 2.8-4.1 s -> 0.22-0.33 s.
  Commit 16f6a4bc6. Probe: count `cache.arenaResets` per guest second.
- **Machine speed.** DOOM's game logic runs on 35 Hz tics off the PIT, so
  MIPS only decides how many tics get drawn: changed fps in E1M1 13 at 10
  MIPS, 25.5 at 20, 31 at 30 (quiet x86-64 box). The entry now asks for a
  20 MIPS 486 (`mips: 20, cpu: 486`; 486 costs the host the same as 386).
  The desktop page in Chrome on that box holds 20.1 MIPS with 317 ms guest +
  23 ms paint per second, 66% headroom; 30 would cost 0.56 s of CPU per guest
  s headless, and a host that falls behind slows the guest clock and the
  sound, not just the picture. Table for every DOS title:
  docs/dos-on-desktop.md "Machine speed per title".
- What stays: the column drawers patch their own immediates, ~9000 SMC
  breaks a guest second, all repaired in place by remembered plans
  (`fastRepairs`); each is still a handback. No faster tier helps (300M
  dispatches of attract mode, box wall s): threaded 7.8, +tree fold 12.3,
  +region JIT 8.6 (declines: "a block of this region has no covered span"),
  +µop 10.7 (12 heads, 30% of steps, same frame), µop-only 57.5 and a
  different frame.

## M1 laptop, desktop page (2026-12-12, m1-browser)

Run `scratch/runs/20261212T0120Z-m1-browser/dos/` (route `scripts/routes-m1.json`, measured over E1M1 guest s12-18). Chrome 158 headful on the M1, `/?app=dos_doom&perf`, main 0c176cae8. 3 reps, load 1.3-3.9: 20.0 MIPS achieved, guest 372 ms + paint 24 ms per s, **60% headroom** [60-60], 28.7 changed frames/s, page host 53.7 MIPS. Main b71dc6c51 (`dos-b71/`) gave the same result: 20.05 MIPS, guest 388 ms, 59% headroom.
