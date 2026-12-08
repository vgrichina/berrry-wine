# Grand Theft Auto III (retail, candidate)

Two executables have been tried. The disc-free **portable-1.0** build (next
section) boots to the main menu and loads a new game through path-node
preparation and texture conversion, then deadlocks in its CD-stream sync. The original retail install (the sections after it) stops in
the SafeDisc 2 loader.

## portable-1.0 (disc-free 1.0 executable), 2026-12-08

Evidence `scratch/runs/20261208-gta3-gameplay/`. Not registered in
`lib/apps.js`; local candidate only.

- Tree: `test/binaries/candidates/gta3/portable-1.0/`, staged by another
  session (see the candidate README for its source).
- `gta3.exe`: 2,383,872 bytes, SHA-256
  `3b33e8248ca1d1ff0ea8e8d89f953e4b369ffc45968c51bf3489d42bfccc8f48`.
  Plain PE, entry `0x5c1e70`, no SafeDisc sections.
- `Mss32.dll`: SHA-256
  `d82c6770d80c04318cdba0a504443f233fb2347b428bc672adaa01f71f27b649`.
  It is loaded as a real PE at `0xa82000` (origBase `0x21100000`).
- `models/gta3.img`: 170,891,264 bytes, streamed with overlapped ReadFile.

Engine facts: RenderWare on D3D8, which runs on our D3D9 backend
(`--d3d9-gps=software`); DirectInput8 for keyboard and mouse; Miles for audio.
Four threads: main; T1 is the CD-streaming thread (waits at `0x40614f`); T2
and T3 belong to Miles.

### Headless commands

Run these from the repo root, with the CD audio mount explained below.

```sh
G=test/binaries/candidates/gta3/portable-1.0
MA=(); for f in $G/audio/*; do b=${f:t}; MA+=("--vfs-mount=$f=D:\\AUDIO\\${b:u}"); done   # zsh
node test/run.js --exe=$G/gta3.exe '--vfs-include=**/*' "${MA[@]}" \
  --d3d9-gps=software --quiet-api --quiet-blocks --no-close \
  --input=1000:keydown:13,1010:keyup:13,2000:keydown:13,2010:keyup:13,3000:keydown:13,3010:keyup:13,6400:png:menu.png \
  --max-seconds=170 --max-batches=7000
```

| Screen | Batch (uop on, default) | How |
|---|---|---|
| Logo movies | ~400-3000 | skipped with Enter at 1000/2000/3000 |
| Legal/title splash | ~3000-5500 | waits |
| Main menu | ~5500 (capture at 6400) | |
| New game, loading screen | from ~6800 | Enter at 6550 and 6750 ("Start game", then "New game") |
| Loading bar full; CPathFind preparation | ~62000-70000 | |
| "Converting textures to optimal format" | ~95000-165000 | |
| **Stop** (all threads blocked) | ~185000 | see "Current blocker" |

- Speed: about 110-150 batches/s with software D3D on the loaded laptop.
- Snapshots: save at the menu with `--snapshot-save=6500+300:F.wasnap`, and
  at the loading screen with `45000+1000`, then `--snapshot-load`. A snapshot
  holds game memory, so keep it in the scratchpad and never in evidence. It
  is bound to the module hash, so rebuild means re-save.
- `--no-uop` cannot load a uop-on snapshot (the run fingerprint differs).

#### Why each piece of the command is there

- **Logo movies:** there is no DirectShow, so
  `CoCreateInstance(CLSID_FilterGraph)` gets `REGDB_E_CLASSNOTREG`. The game
  then sits in GS_LOGO_MPEG until a key arrives; Enter skips each movie.
  The movies are not played; this is a gap, not a bug.
- **CD check:** the game polls `GetDriveTypeA` and `D:\AUDIO\HEAD.WAV` on
  the CD drive (D: is our empty DRIVE_CDROM). The portable tree carries the
  radio WAVs in `audio/`, so mounting them file by file as `D:\AUDIO\<NAME>`
  passes the check. No disc image exists.

### Blockers fixed (all on main, 2026-12-08)

| Commit | Blocker | Fix |
|---|---|---|
| `c38b978f0` | GetOverlappedResult unimplemented (batch 469, return `0x406084`): CD-stream thread reading gta3.img | Positioned overlapped ReadFile on a handle without a completion port completes synchronously: it fills Internal/InternalHigh and signals hEvent. GetOverlappedResult reports that, and gives ERROR_IO_INCOMPLETE for STATUS_PENDING with bWait=0 |
| `746d62d00` | "DirectX 8.1 required" (`0x581073`): GetDXVersion's LoadLibrary("dpnhpast.dll") failed | dpnhpast is a static system-module identity, with no COM class |
| `5447bd739` | RenderWare creates four ps.1.0 pixel shaders and quits if any fails | D3D8 CreatePixelShader takes ps.1.0-1.4. ps.1.0 is compiled as 1.1, and GetFunction returns the caller's bytes |
| `5e8984ac3` | Camera raster refused: client rect stayed 648x476 after fullscreen CreateDevice | Fullscreen CreateDevice/Reset run WM_NCCALCSIZE on the device window |
| `94646cffa` | CreateIndexBuffer(DYNAMIC\|DONOTCLIP\|WRITEONLY) refused | DONOTCLIP and POINTS are valid buffer usages |
| `94646cffa` | New game: Reset with the CreateDevice block (SwapEffect FLIP) refused, device left lost, game parked in WaitMessage | The D3D8 Reset adapter maps FLIP to DISCARD, the single-back-buffer model CreateDevice already uses |
| `8f87a4df1` | Loading hang: an infinite heap walk at `0x5bca50`, from a heap segment trailer overwritten with "t01\0" | See below |
| `c938ff5d2` | Crash at ~70055: car-path-link table overflow | D3D CreateDevice sets PC=24 and x87 add/sub/div/sqrt honor it; see below |

How the loading hang was found:
- `CreateFile("DATA\MAPS\generic.IDE ")` failed: gta3.dat paths keep a
  trailing blank, which Win32 strips.
- With no IDE loaded, every `CModelInfo::GetModelInfo` (`0x50b870`) missed,
  and `CDirectory::AddItem` (`0x473600`) overran the fixed extra-objects
  directory into the heap.
- The fix: the VFS drops trailing periods and spaces from the last path
  segment.

The [fs] trace now shows every IDE and COL opening. The remaining
CreateFile failures are expected: `gta3.set`, `playback.dat`, `record.dat`,
`c:\MP3\.`, and the Miles `*.asi/*.flt/*.m3d/*.mix` probes.

### Rendering

The title splash, main menu and loading screen render correctly in software
D3D. Captures: `menu-6400.png`, `menu-rebased-6400.png`, `ld2-45000.png`,
`ld3-70000.png`, `pc24-120k.png` (texture-conversion dialog). Headless GL
has not been tried yet. No 3D world has been reached.

### Fixed: CPathFind car-path-link overflow (batch ~70055), `c938ff5d2`

**Symptom.** The host aborted with `ESHAREDHEAP_ACCESS`: CPathFind::
PreparePathDataForType (`0x429c20`, `this` = ThePaths = `0x8f6754`) ran
`or word [ebp+edx*2+0x64], -1` at `0x429caa` with a float in `ebp`. The
CCarPathLink array (`+0x26840`, 24 bytes, 2076 slots, ending at
`m_mapObjects` `+0x32ae0`) held 2784 links, 717 of them exact duplicates,
and the extra ones had overwritten the map-object pointer table.

**Cause.** Links are deduplicated by bit-exact compares of pos.x/y and
dir.x/y. There are two dedupe loops:
- `0x42a447`: compares stored floats with temp-node floats (`fld m32` /
  `fcomp m32`). This one was always right (`--count` and a value probe show
  it finding every duplicate it sees).
- `0x42a8b0`: compares stored floats with **register-held** midpoints and
  directions (`fld m32` / `fcomp st(i)`), computed at `0x42a81e..`
  (`fadd`, `fmul 0.5`, `fdivr`). Its adds go through `0x42a930`.

The second one only matches when the arithmetic rounds to 24 bits. GTA
creates its device with BehaviorFlags 0x20 (no `D3DCREATE_FPU_PRESERVE`), so
real D3D8 has put the x87 in PC=24. We never touched `$fpu_cw`, and only
FMUL honored PC=24.

**Fix.** CreateDevice sets `cw & ~0xf3f | 0x3f` unless FPU_PRESERVE (Wine's
`setup_fpu`), and `$fpu_pc24` rounds FADD/FSUB/FDIV/FSQRT as well as FMUL.
The link count is now 2071 at batch 78000.

### Current blocker: CdStream sync race, main waits forever (~batch 185000)

After the path data, loading runs "Converting textures to optimal format
for your video card" (bar half full at 120000, full at 160000). Then the
picture freezes on the bare title (`pc24-190k.png`, `pc24-220k.png`), and the
guest clock races ahead because every thread is blocked:
- main: CdStreamSync (`0x406010`), in `WaitForSingleObject(channel
  semaphore 0xe0000, INFINITE)` from `0x40604a`;
- T1 (stream thread, `0x406140`): `WaitForSingleObject(gCdStreamSema
  0xe0005)`, idle, with an empty queue;
- channel 0 (`0xb0cd0c`, 0x30 bytes: +4 nSectorsToRead, +0xd bLocked,
  +0xe bInUse, +0x10 status, +0x14 semaphore): nSectorsToRead = 0,
  bLocked = 1.

The game's sync is racy:
- Main tests `nSectorsToRead != 0` (`0x40602c`) and only then sets bLocked
  (`0x406040`).
- The thread clears nSectorsToRead (`0x406245`) and then releases the
  channel semaphore only if bLocked (`0x40624c`).

If the thread's tail runs between main's test and its store, the release is
skipped and main waits forever. In the 160k-192k trace
(`run53-sema-tail.log`) there are 51 requests, 48 sync waits and only 47
channel releases; the last ReadFile completes before main's wait with no
release.

Why we hit it and Windows practically does not:
- Our positioned overlapped ReadFile completes synchronously (`c38b978f0`).
  The stream thread's whole tail therefore runs at the first switch after
  ReadFile, not milliseconds later.
- A cooperative thread switch can land between main's two instructions,
  which are in different blocks (the `jnz` at `0x406030` ends one).

**Next step options:**
1. Overlapped ReadFile returns ERROR_IO_PENDING and completes after a modeled
   transfer time. The thread would then block in GetOverlappedResult(bWait=1),
   and main reaches its wait first. This is the "truly pending" design. It
   needs a timed completion that sets Internal/InternalHigh and signals the
   file handle or hEvent (GTA's OVERLAPPED has no hEvent).
2. A Win98-faithful ReadFile, which refuses OVERLAPPED on disk files with
   ERROR_INVALID_PARAMETER. GTA then picks its non-overlapped CdStream mode
   (`[0x6212bc]` = 0). Check that mode's sync path (`0x406060`) first.

Snapshots for this point (scratchpad only, module `gta3-pc24.wasm` =
`c938ff5d2` build): 45k (loading), 85k (after path prep), 130k/160k
(texture conversion), 190k/220k (deadlocked).

## Retail install (SafeDisc 2)

Bring-up experiment, not in the owner's game tiers. First session 2026-12-08,
evidence `scratch/runs/20261208-gta3-bringup/`. Not registered in
`lib/apps.js`: it never gets past the copy-protection loader (see Blocker).

### Files on hand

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

### The executable is SafeDisc 2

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

### What the loader does here (headless, Win98 personality)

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

### Interpreter bugs found and fixed on the way (uncommitted)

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

### Blocker and options (owner decision)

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
