# Tyrian 2000 (DOS, freeware)

Run by the toy VM on the desktop: see [../dos-on-desktop.md](../dos-on-desktop.md).

- App id: `dos_tyrian2000` (`lib/apps.js`), exe `tyrian.exe`, root `test/binaries/dos-games/tyrian2000/game`.
- Source: https://archive.org/download/Tyrian2000/tyrian2000.zip, SHA-256
  `5f75b877b4a00fdfc7ba728fbaf7150b23508b58d714592e64e245a00cc58a2c`. Freeware since 2004.
- Not on the desktop list.

## Findings

- `tyrian.exe` is a launcher that runs `file0001.exe`, a Borland Pascal 16-bit
  protected-mode program running on `RTM.EXE` + `DPMI16BI.OVL` (Borland's own
  DPMI host, which runs on the emulated machine).
- It stops early with `protected transfer stopped: reason 8 cachedStack selector 24 cs 275 ... exception delivery not implemented`.
- Unhandled calls: INT 1Ah AH=04h (RTC date) and AH=12h, INT 2Fh AH=16h AL=FBh,
  INT 21h AH=2Bh (set date).
