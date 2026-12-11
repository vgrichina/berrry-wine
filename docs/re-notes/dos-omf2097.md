# One Must Fall 2097 2.1 (DOS, freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).

- App id: `dos_omf2097` (`lib/apps.js`), exe `OMF.EXE`, root `test/binaries/dos-games/omf2097-21/game`.
- Source: https://www.omf2097.com/pub/files/omf/omf21cd.zip, SHA-256
  `567bee1b6a71477da6777a8dbdd32bd78833bcdd88242e3df0579c38db889dff`. This is Diversions
  Entertainment's freeware release (1999), from the official site.
- Not on the desktop list: it does not reach a fight.

## Findings

- `OMF.EXE` is a real-mode launcher. On the first run it opens the sound setup.
  The game itself is `FILE0001.EXE` under `DOS4GW.EXE`.
- Blocker, fixed: the setup's arrow keys did nothing. It reads keys with INT 21h AH=07/08,
  where an extended key is two reads: 00h, then the scan code. The toy VM
  returned the scan code's ASCII byte (00h) and dropped the scan code. Fixed in
  `dos.js` `dosConChar` (`dosExtScan`). AH=0Bh reports the pending scan code, and
  AH=0Ch clears it.
- With the fix, the setup can be navigated: Sound Blaster 16, then port 220h,
  IRQ 7 (two Downs), DMA 1 (one Down), quality, and then the launcher menu with
  "Regular Game".
- Not reached: a fight. After "Regular Game" the launcher fades and the screen
  returns to mode 3 with no further progress (re-checked 2026-12-11 after the
  8259 in-service-register fix that unblocked DOOM's DOS/4GW: same result, so
  this is a different blocker). Not investigated further; next step is
  `run-dos.js --report` on `OMF.EXE` past the launcher to see where the
  DOS/4GW game stops. The host was at load ~100 for that re-check (1.5 MIPS).
- `SETUP.INI` and `MDRVINFO.INT` are reported missing before the setup writes them. That is normal.

## Reaching the launcher headless

```sh
node tools/toyvm/dos-app-run.js --app=dos_omf2097 --guest-seconds=24
```

Then add `--input` with the arrow and Enter presses above.
