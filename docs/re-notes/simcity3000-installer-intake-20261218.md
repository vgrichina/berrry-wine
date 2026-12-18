# SimCity 3000 demo: unpacked distribution identified

2026-12-18, coordinator preparation for the original Tier C game-support task.
Evidence: `scratch/runs/coordinator-sc3000-installer-intake-20261218T1810Z/`.
No emulator, game, installer, registration, snapshot or performance run occurred.

The [previous source lead](simcity3000-demo-source-20261202.md) now has checked
archive contents. The same [RGB ZIP](https://www.classicdosgames.com/files/games/maxis/sc3000_demo.zip)
returns HEAD 200 and length **123,939,643 bytes**. Bounded HTTP 206 requests
checked exact Content-Range and response length. The complete central directory
contains **1,123 entries**, totaling **170,635,876 uncompressed bytes**, under
`SC3/`. There is one EXE, `SC3/sc3demo.exe`; no setup/installer EXE is listed.
This is an unpacked game distribution, rather than an InstallShield package.
The full ZIP was not downloaded; its whole-file MD5/SHA-256 and equivalence to
the period `sc3000.zip` remain unverified. The older mirror-published MD5 is
not a computed checksum from this investigation.

## Checked executable and companions

Only the selected compressed executable member was fetched. Local ZIP header,
name, compression method, exact expanded length and CRC32 **6addcdb0** agree
with the central directory. The executable was inflated in memory for static
inspection; no raw executable was persisted or executed. Retained compressed
range bytes and `executable.cjs` recover that exact inspected member.

- Size: **1,139,712 bytes**; PE32/i386, image base `0x400000`.
- SHA-256: `eafc6ef62a3b2e78ec00f580a8b66f2ae28c85aff0ecfd818afef2ffff61d07f`.
- Fixed version: **1.0.553.0**, product **1.0.0.0**. Resource strings name
  Maxis, SimCity 3000, original filename `SC3.EXE`, and file version `1.0.553`.
- Embedded strings separately identify `SimCity 3000 Demo`, `SC3Demo.exe`,
  `sc3demo.sc3`, `sc3demo.ini` and
  `Software\Maxis\SimCity 3000 Demo`.
- Imports: SMACKW32, KERNEL32, USER32, GDI32, WINMM, VERSION, ADVAPI32,
  MSVCIRT, MSVCRT, DDRAW and DSOUND. The ZIP lists original SMACKW32,
  MSVCIRT and MSVCRT companions beside the EXE, plus the Sim*.DLL family.

These observations support the demo identity; they are not a publisher
signature or a comparison against an independently recovered period package.
Resource copyright years do not establish the build or release date.

The original `README.txt` is **4,786 bytes**, CRC32 **e4832aa8**, SHA-256
`d02d7e9a4728a1d710762b85e8cd4cd0c6d6c0181461383def58d422b946d708`.
Its checked content names SimCity 3000, the official simcity.com site and EA
technical support, and discusses ordinary Windows graphics/sound settings.
It does not specify the demo's gameplay limit or grant public redistribution.

The checked **43-byte** `sc3demo.ini` contains only a Navigation section and
`ScrollMarginFactor=0.008333`; it is not an installation-path or registry seed.
The checked **95-byte** `MAXIS.URL` points to `http://www.maxis.com`.
Both members passed local-header/length/CRC checks. Original notices and bytes
must be retained. No public game-asset deployment is authorized.

## Next bounded game assignment

1. Reuse this exact ZIP source. Acquire the whole archive once with a finite
   deadline and size cap, compute MD5/SHA-256, compare the published mirror
   MD5 from the earlier note, and verify all members before registration.
   Preserve the distinction between mirror identity and publisher equivalence.
2. Mount the original `SC3/` tree intact, preferably through the existing lazy
   ZIP service to avoid another 170 MB host expansion. Launch its original
   `sc3demo.exe` with that directory as cwd. Confirm actual startup requirements;
   no installer exists in this checked directory to bypass. Do not invent
   registry values, command-line flags or game state.
3. Use current main, normal clocks/Workers, weighted emulator locks and the
   unchanged disk floor. Reach an owned city action and simulation consequence,
   then normal Quit, or diagnose the first real compatibility blocker.
4. The same worker tests/builds/publishes any repair and records a perf-suite
   entry honestly UNREADY until verified gameplay snapshot/WARP evidence exists.

No runtime, renderer, input, audio, FPS or playability result follows from this
static preparation. Existing Settlers III, Myst and Zeus workers were not
interrupted, and no additional worker or benchmark box was created.

## Whole package acquired and checked, later on December 18

The acquisition prerequisite above is now satisfied for the mirror package.
Evidence: `scratch/runs/coordinator-sc3000-package-20261218T1814Z/`.
The single retained `sc3000_demo.zip` is **123,939,643 bytes**:

- Computed MD5 **b5fe863a81c03ff3ff3247106dbd1d47**, matching the earlier
  mirror-published checksum.
- Computed SHA-256
  **3d8f1e949a171487b4827d18c723c5ab37b7084cda81cd33f886a7b1496928be**.

The finite 180-second acquisition completed in 4.861 seconds, fsynced the
archive, and observed at least **1,860,472,832 free bytes**. This elapsed time
is a download observation, not a game-performance measurement.

Independent `7z t` reports success: **50 directories, 1,073 files**. The
existing `lib/zip-mount.js` parser/extractor also checked every member CRC and
expanded length in memory and recorded every file's SHA-256 in `files.json`.
All 1,123 central-directory rows match the earlier ranged directory exactly;
the executable hash also matches the independently fetched member. No expanded
game files were written to disk. Publisher-to-period-package byte equivalence
remains unverified; mirror identity is now verified.

**Launch detail:** current `test/run.js --zip-exe` writes *every* member to a
temporary host directory, despite lazy guest reads. It would add the full
170 MB expansion. For this unpacked distribution, use `--exe` with the exact
original executable and adjacent original DLLs staged for the host PE loader,
plus `--zip=<retained archive> --zip-root=<guest directory>` and the matching
guest executable path/cwd. Alternatively use the existing browser HTTP ZIP
view. Preserve the complete archive-backed guest tree. This stages original
loader inputs from a distribution without an installer; it must not create
synthetic installation state or skip guest startup checks. Runtime behavior
and actual required dependencies still need the gameplay worker's test.

No emulator or game ran during acquisition or full integrity checking. Reuse
the retained archive rather than downloading another copy.
