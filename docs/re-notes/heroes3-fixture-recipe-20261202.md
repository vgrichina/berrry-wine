# Heroes III demo fixture recovery, 2026-12-02

Task T-12552c6e. `tools/fetch-fixture.js heroes3_demo --plan` and
`heroes3_demo_installer --plan` now describe manual recovery of the original
March 1999 demo. Evidence: `scratch/runs/20261202-heroes3-fixture-recipe/`.
This is emulator compatibility preparation; no installer or game was executed.

The candidate manifest records the original distribution at
https://archive.org/download/HeroesOfMightAndMagicIiiTheRestorationOfErathia/h3demo.exe
with SHA-1 `8d44f794a3fe80bea524f90b38fed3325ca3d1cb`. Neither a package
size nor SHA-256 is recorded there. `sources.md` has no Heroes III distribution
pin; `test/binaries/SOURCES.md` delegates candidate provenance to the manifest.
Original installation history is in [heroes3-demo.md](heroes3-demo.md): the
outer InstallShield wrapper, extracted setup engine and Disk1 cabinets, and
completed installer copying the full game tree. These are three separate
recovery stages. The outer and installed executables share a basename but are
different files.

There is no complete installed or extracted-setup SHA-256 pinset in those
source records. Earlier runtime inventory hashes and this task's read-only
observations are not promoted to distribution or installed-file provenance.
The tool therefore never downloads or extracts Heroes III, and never reports
either registered app ready based on file presence or wrapper verification.
The existing ZIP reader does not support this InstallShield chain.

The plan lists every exact registered destination: 24 unique game files under
`test/binaries/candidates/heroes-3-demo-installer/installed-extracted/Program_Files/`
and 20 setup files under `installer-engine/` and `installer-files/Disk1/` in
the same candidate directory. Sync a retained unchanged original installation
and extracted setup to those paths, preserving partial laptop sync. If only
the wrapper survives, arrange manual preparation using the original notes:
Welcome, License, System Requirements, default destination
`C:\Program Files\3DO\Heroes III Demo`, copy, final shortcut/readme page.
The tool does not execute this recipe. Absent files are missing after loss;
historical acquisition is recorded, so they are not labelled never acquired.

Focused synthetic fixtures cover loss, corrupt wrapper, complete-looking and
partial syncs, separate wrapper verification, changed provenance/dependencies,
and symlinks. Existing Cave Story, Elasto Mania, Claw and LF2 cases remain in
the same suite. Full build and exact read-only original-file observations are
recorded in the run evidence. No download, game, browser, engine, Boat box,
media/module copy, public deployment or worker was used.
