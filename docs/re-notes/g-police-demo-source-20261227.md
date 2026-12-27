# P4 G-Police: original demo documents and software-rendering lead

2026-12-27. DiscMaster item 41083 preserves a `GS1297.ISO/Demos/GPOLICE`
folder with an executable, two original documents and five opaque resource
containers. No matching game entry was found in the registry or notes.
`GPDEMO` search hits in World Circuit notes refer to the unrelated DOS
`F1GPDEMO.EXE`; no matching local G-Police filename was found. Differently
named copies have not been ruled out.
[Archive folder](https://discmaster.textfiles.com/browse/41083/GS1297.ISO/Demos/GPOLICE).

## Original demo behavior

`README.TXT` identifies an **Internet Version 1.0, September 1997** demo.
It requires DirectX 5 and a Pentium-class processor at 166 MHz or faster,
and offers a software option without a graphics accelerator. It describes
a specially designed demo level. Cursor keys control pitch and roll;
Escape opens the pause menu and Enter selects an item.

The demo intentionally does not retain changed options after Quit and lacks
full throttle support. Those limits must not be diagnosed as emulator bugs.
The document says to run SETUP from the CD despite its Internet-version
header; an exact installer path remains unresolved. OS and RAM requirements
were not established from the inspected document lines.
[Original demo readme](https://discmaster.textfiles.com/file/41083/GS1297.ISO/Demos/GPOLICE/README.TXT).

The companion `README3D.TXT`, labeled `v1.2.1` with literal date `9-10-97`,
explicitly offers an **8-bit software-rendered version** alongside supported
accelerators. This is a document version, not a verified executable version.
Do not substitute requirements from a later AGP-enhanced demo or modern port.
[Original graphics notes](https://discmaster.textfiles.com/file/41083/GS1297.ISO/Demos/GPOLICE/README3D.TXT).

## Package identity and remaining blockers

Archive metadata lists `GPOLICE.EXE` as 1,293,824 bytes with BLAKE3
`4a2fe27f2c7d5e635456c890f2addf2d5633870e3c9aa729d3da2cd8566592e3`.
This is the archive's whole-file claim, not a locally computed program hash.
Other archived demos and patches differ; their equivalence is unproved.

The folder also lists `RES.RDT`, `RES.RDA`, `RES.RDI`, `RES.RDR` and
`RES.RDX`. Their contents remain unclassified and were not fetched. A
complete nonmusic allowlist, original licence/subset terms and locally
verified package identity are required before preparing a corpus. No
redistribution permission was established from the inspected readmes.

Next, recover authorized original material and identify its executable APIs
and resource dependencies. The software option is a documented future route,
not evidence that this emulator renders or runs it. Gameplay, input, sound,
normal Quit and speed remain untested.

Only documents and archive metadata were requested. No game executable,
installer, resource or music payload, worker, runtime lease, emulator build,
remote box or manual cleanup was used. Evidence:
`scratch/runs/P4-g-police-original-docs-20261227/`.
