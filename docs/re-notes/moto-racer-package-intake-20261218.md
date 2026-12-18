# Moto Racer: BMG demo package inspected

2026-12-18, preparation for the original Tier C game-support request.
Evidence: `scratch/runs/coordinator-motoracer-intake-20261218T1825Z/`.
No emulator, installer, game, registration or performance run occurred.

The [December 2 source lead](moto-racer-demo-source-20261202.md) is now acquired:
[MOTORACE.rar](https://archive.org/download/MOTORACE/MOTORACE.rar),
**20,090,906 bytes**. Computed MD5 **b6dc81c3845cc98171085e7e787deede** and
SHA-1 **84d38bd53f996700989d02a16c8bc861d278f3ef** match Archive metadata.
Computed SHA-256:
**1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33**.
One copy is retained; acquisition fsynced it and used a 120-second deadline
and exact size cap. Observed free space stayed above **1,721,114,624 bytes**.

## The package identifies a different demo

The embedded README identifies a Delphine/BMG interactive demo with **Speed
Bay and Dirt Arena**, two bikes and solo/network modes. It distinguishes its
restricted demo content from retail. This is different from the later EA
invitation's **Fun Fair and Sea of Sand** and `PlayDemo.exe`. Do not describe
the retained RAR as that later `motodemo.zip`, or as byte-equivalent to it.
The checked README contains original Delphine/BMG notices; no public asset
deployment is authorized by this preparation.

The README is **4,216 bytes**, SHA-256
`f646a998e04f0506f91f9d9e8da642fed99a61a964c49a5c8fc942cdeb493c7d`.
It specifies Windows 95, 16 MB RAM and DirectX 3, and documents ordinary race
controls, camera keys and keyboard mode. It calls its launch icon `Mracer.exe`;
the actual package's script names `DEMO.EXE`. Preserve this difference rather
than invent a renamed executable.

The payload `DEMO.EXE` is PE32/i386, **1,057,792 bytes**, SHA-256
`8262db5c905810d424007cc6683efb93fcafee5f44d7afe2aa3079be938271b0`.
Its resource company is Delphine Software Int.; fixed file/product versions
are **1.0.0.1**, while the file-version string is **2.35**, product string
**1.0**, original filename `moto.exe`. Embedded strings name the interactive
demo, its BMG demo scripts and the `CurrentDemo` registry namespace. These
are independent demo-content observations, not a publisher signature or an
authenticated untouched-wrapper history.

## Original installer and integrity

The RAR contains **16 members / 21,031,020 expanded bytes**. `lsar -t -j`
reports **all 16 CRC tests OK**. The installed 7-Zip lists the archive but
cannot decode 14 members' RAR compression method; its failure is retained in
`test.txt`. This is a local decoder limitation, not evidence of corruption.
Use the available `unar`/`lsar` recovery route, not a modified archive.

`SETUP.EXE` is a **47,616-byte NE executable**, SHA-256
`321f5230b44b427cf691254f16e8b96c9828c39b016d94ee8084b8bdadb8c723`.
Original companions include `_INST16.EX_`, `_SETUP.DLL`, `_SETUP.LIB`,
`SETUP.INS`, `SETUP.INI` and `DATA.Z`. The INI names Moto Racer GP.
`SETUP.INS` strings identify BMG, Moto Racer GP, `DEMO.EXE`, the program
group/icon, real copying, completion and uninstall paths; this is static
inspection, not proof the installer executes those paths correctly.

`DATA.Z` is an InstallShield 3 archive, **20,401,061 bytes**. Existing
`tools/is3-extract.js` parsed **27 files / 34,304,512 expanded bytes**.
Every inner stream was decompressed in memory with its declared length checked
and SHA-256 recorded in `files.json`. Files include the executable, README,
FAQ and complete DATA subdirectories. The selected outer members were also
checked against their RAR CRCs. No expanded game or installer tree was written.

There is a packaging inconsistency: `SETUP.PKG` contains `FALLDEMO.EXE` and
`FALLDEMO.DAT` names absent from the actual Moto Racer DATA.Z. In contrast,
SETUP.INS names Moto Racer and its real payload. Whether that PKG is unused
template material or affects setup is untested. Do not silently replace it,
manufacture a corrected manifest, or bypass a resulting installer error.

## Next game-support assignment

Reuse this retained RAR and its recovery scripts. Validate paths and CRCs,
stage only the original installer members as needed, and run the actual
SETUP.EXE with normal clocks/Workers and original choices. A lazy source view
should avoid an extra expanded payload copy. Follow the installer-created
launch icon and verify installed files against the recorded payload hashes.
Test solo race steering/acceleration and a visible race consequence, then
normal Quit; otherwise record the first real compatibility or packaging
blocker. Do not substitute the later EA tracks, retail files, guessed registry
state or a direct extracted-game launch for this installer test.

Keep the normal disk floor and emulator slots. The same worker handles any
focused tests, locked build, original rerun and publication, with an honest
perf-suite entry. Startup, installer success, gameplay, audio, FPS, snapshots
and WARP remain untested. No additional worker or benchmark box was created
during this preparation.
