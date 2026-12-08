# Grand Theft Auto III (retail, candidate)

Bring-up experiment, not in the owner's game tiers. First session 2026-12-08,
evidence `scratch/runs/20261208-gta3-bringup/`. Not registered in
`lib/apps.js`: it never gets past the copy-protection loader (see Blocker).

## Files on hand

`test/binaries/candidates/gta3/` (copied from the ops box, ~614 MB):

- `install-disc/`: the InstallShield install disc (`Setup.ini`, `data1.hdr`,
  `data1.cab` 2c4853fd..., `data2.cab`). 22 languages.
- `unpacked/`: the cab components already extracted. The game tree is
  `unpacked/App_Executables/` (gta3.exe, gta3.ini, Mss32.dll, drvmgt.dll, mss/,
  models/ 197 MB, anim/, audio/ with only `sfx.RAW`/`sfx.SDT`, data/, txd/,
  movies/, TEXT/).
- `discs/Grand Theft Auto III/`: **empty**. There is no Play disc and no disc
  image, so the radio streams (`audio\*.wav` on the Play CD) are missing
  and there is nothing a CD check could find.

Hashes: `gta3.exe` 3,382,235 bytes, SHA-256
`2893825da5c2c85a846c30a36f17608149af419085defcffd834d4135d41cfad`;
`drvmgt.dll` `45783ad8760d2b7ebf63dcd2856bdfe8e9d7454d00505f83e9832038c828cd9f`.

## The executable is SafeDisc 2

- Sections `stxt774` / `stxt371` after `.reloc`; entry point `0x983056` sits in
  `stxt371`, not in `.text`. Image base `0x400000`, size `0x587000`.
- The import table is a stub: one or two names per DLL (KERNEL32
  GetModuleHandleA/GetProcAddress/GlobalAlloc/GlobalFree/ExitProcess, USER32
  MessageBoxA, DDRAW DirectDrawCreateEx, DINPUT8 DirectInput8Create, WINMM
  timeGetDevCaps, d3d8 Direct3DCreate8, mss32 `_AIL_enumerate_3D_providers@12`,
  ole32 CoInitialize, WSOCK32 nothing). The real IAT is rebuilt by the loader.
- `drvmgt.dll` names `SECDRV.SYS` (the NT-family driver path).
- Real game code (`.text`) is encrypted until the loader decrypts it, so static
  disassembly of the game itself is not possible from this file.

## What the loader does here (headless, Win98 personality)

Command (no app entry; ad hoc manifest of the exe directory's DLLs/INI):

    node test/run.js --no-build \
      --exe=test/binaries/candidates/gta3/unpacked/App_Executables/gta3.exe \
      --vfs-include='*.dll' --vfs-include='*.ini' \
      --max-seconds=90 --max-batches=400000 --trace-api --stuck-after=0

1. `mss32.dll` loads at `0xa87000` (origBase `0x21100000`) and its DllMain
   returns 1.
2. The stub resolves ~33 KERNEL32 names with GetProcAddress, probes
   `C:\WINDOWS\TEMP` (creates/removes `a`), creates `C:\WINDOWS\TEMP\~ef1db7\`,
   reads the overlay of `C:\gta3.exe` (0x121-byte headers at 0x24c000,
   0x2852f7, ...) and writes `~ef1db7\~df394b.tmp` (and further files) with
   ReadFile/WriteFile pairs.
3. It LoadLibrary's `~df394b.tmp` (the SafeDisc unpacker DLL, image around
   `0xbe3000`; module-relative addresses print as `~df394b+0x1000xxxx`),
   calls its export `Ox12121212`, which resolves ReadProcessMemory /
   WriteProcessMemory / VirtualProtect, makes its own sections writable and
   calls GetVersionExA. CreateProcessA appears once in the census.
4. **Stop:** at `0xbeab03` it executes `SIDT [ebp-0x24]`, adds an offset to the
   IDT base, saves an 8-byte gate, `CLI`, overwrites the gate with its own,
   `STI`. That is the Win9x ring-0 trick (user code patching the IDT, then
   `INT n` into its own ring-0 code) SafeDisc uses on Windows 9x in place of
   `secdrv.sys`. The emulator traps on SIDT through `$th_bad_opcode`
   (log `0xBADC0DE0 0x00beab03 0xdc4d010f`).

No window, DirectDraw or D3D8 call is ever reached, so there is no screen to
capture.

## Interpreter bugs found and fixed on the way (uncommitted)

Both were decode-time traps in `src/07-decoder.wat` that fired on code that is
never executed. `$decode_run` decodes a Jcc's not-taken side speculatively, and
SafeDisc hides real code behind always-taken `js`/`jns` (`jb`/`jnb`) pairs with
junk bytes on the fall-through:

- `gta3.exe 0x984be9`: junk reads as `ENTER 0xfffe,0xff` at `0x984bf3`; the
  decoder trapped with `0xCA165E0C` (ENTER with nesting level).
- `~df394b 0xc006c4`: junk reads as a segmented opcode (RETF/CALL FAR); the
  decoder trapped in `$win16_only` with `0xCA165E00`.

Both refusals now emit `$th_bad_opcode` (op 361) at the instruction's start and
end the block, exactly like an unrecognized opcode: executing the instruction
still traps loudly, decoding it no longer does. `$win16_only` now returns a flag
instead of trapping. Regression test: `test/test-speculative-junk-decode.js`
(five junk forms; fails on the old module with `RuntimeError: unreachable`).

## Blocker and options (owner decision)

Getting past this point means emulating SafeDisc 2: ring-0 IDT gates and the
code they run on Win9x, or `secdrv.sys` IOCTLs on the NT path, plus the CD
authentication reads against a physical disc's signature. There is no disc
image at all (`discs/` is empty). This is copy-protection emulation; not
attempted. Ways forward, none taken:

1. An unprotected `gta3.exe` from a source the owner has rights to (e.g. a
   later digital-distribution build), run against these same data files.
2. Owner-approved SafeDisc work (large, and needs the Play disc image anyway).
3. Drop the candidate.

Even with an unprotected executable, the Play disc is still needed for the
music streams and for the game's own "insert Play CD" check; plan on mounting
its image with `cdAudio`/`--iso` (as Morrowind and Myth do) with the volume
label the game expects.
