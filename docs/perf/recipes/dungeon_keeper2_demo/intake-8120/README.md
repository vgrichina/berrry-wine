# Dungeon Keeper II original demo recovery

Read [the dated investigation](../../../../re-notes/dungeon-keeper2-demo-8120-20261218.md).
Evidence/controllers: `scratch/runs/dk2-8120-20261218/`.

Recover only the original `DungeonKeeper2Demo.exe` from
`https://archive.org/download/DungeonKeeper2Demo/DungeonKeeper2Demo.exe`.
Require 47,272,475 bytes and SHA-256
`2df9b9ed07dd630f76c64e65ad90aaf86ebeb22b1636e4644aad69129b844264`.
Recheck Archive metadata and retain the original terms. Matching mirror
hashes does not authenticate publisher equivalence.

`7z x` recovers the 15 unchanged outer cabinet members into a new owned
directory. Launch its original `disk1/SETUP.EXE` with all sibling members
mounted, `--spawn-processes --child-transport=memory`, and save the VFS and
registry only after the actual InstallShield child has exited and merged.
The first failed scope is terminal and must never be reused. Retarget the
retained controller's paths, port and finite deadlines for each new run.
Use the existing emulator locks, RAM admission and disk guard. The original
426-member game data cabinet is about 54 MB expanded.

The successful original installation is `setup2`: Welcome → Next → default
components/destination → Next → default program folder → Next → file copy →
Setup Complete. Physically uncheck Play Game; leave View Readme checked.
Finish runs the missing optional Notepad through the repaired ordinary failure
path, then the actual InstallShield child exits 0 and merges 438 written
files and its registry. The bootstrap is closed with control Quit, exit 0.

`setup2-vfs` and `setup2-registry.json` retain that installed guest state.
The game directory has 428 files, 54,309,028 bytes, including setup-created
uninstall information; individual hashes are in `installed-inventory.json`.
The original executable must hash to
`856c8f441d5599a0103971d5847f1ed1db99347a956079cb606279382c49343c`.
Mount the complete saved VFS with `--vfs-tree=.../setup2-vfs`, import its
registry with `--reg-import=.../setup2-registry.json`, and launch the original
`DK2Demo.exe` at setup's guest destination
`C:\Program Files\Bullfrog\Dungeon Keeper 2 Demo`.
The retained game controllers record exact ordinary CLI vectors and inputs.
No app/DESKTOP_APPS registration was added.

Runtime source is Git `e58ecff1f9dab77b8bf8136b753648322cd41c0f` plus
the published missing-optional-child fix `6ad4330a7`. The retained source-view
preload excludes foreign WIP. Locked build output `control.wasm` SHA-256 is
`83122f21321bec7ae46fccbb69bb08eb2be0a47228383092cad6d9698b70cd04`.
Rebuild that Git source with the owned patch through the locked build; compare
the module digest. Do not copy the shared dirty tree as a recovery source.

The final fresh canonical route is `game8`, pinned entirely to Git
`6ad4330a797f962a50bfdc63b00c972f39a86884`: original main menu rendered, but
absolute/relative/DirectInput/keyboard input did not visibly navigate it.
Host pointer state changed; the keeper hand/selection did not. No local
host/map, keeper action or normal in-game Quit is verified. Do not infer a
live-service requirement: Choose Service was never reached. Its acknowledged
control Quit gives native/child exit 0, EOF both, fsynced logs and no leaks;
this is harness closure. Earlier failed/UNKNOWN scopes are terminal.
Retarget `game8-driver.cjs`, queue names, source-log prefix and watchdogs into
a fresh owned run before further ordinary API/input diagnosis. The real-ticks
configuration is not snapshot eligible; no refusal was bypassed.

This is **UNREADY for performance**: no earned gameplay WASNAP/WARP,
restore verification or CPU timings. No benchmark box was created; box
ID/state/expiry/stop receipt are null.
