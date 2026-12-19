# Rival original continuation — 9704, 2026-12-19

Evidence: `scratch/runs/rival-installed-gameplay-9704-20261219/`.
Published SList repair and original recovery route:
[InitializeSListHead](rival-slist-initialize-9640-20261219.md) and
[CRT exports / original 9624](rival-crt-pointer-exports-9600-20261219.md).

**The original installer was not launched. No next API blocker was observed.**
InitializeSListHead remains unproved on this original package; its published
authored regression and native export tests do not establish original progress.
Installation, first board, normal game controls and guest Quit remain untested.

9696 explicitly handed off all canonical ownership after publishing
`928b1f5e9b63b3132f4fcb70eae04b5215c400bd`. Under the build lock,
all 163 compiler inputs match that Git revision and all four build artifacts
match its retained passing full-build receipt. Normal module SHA-256 is
`27b91cf081f4d6ab30f536595cb9f403e032123cc7109b7f3490e392fe91ee81`;
compatibility module SHA-256 is
`0500e4f253bce48eff6b080047c94005c619b756c8763bfcb9d6d3d188a4a74b`.
The existing SList authored public regression passes on both current modules,
including nine import/native-export calls and a real DLL initializer. These
small checks use Git-pinned source reads and nonblocking build/emulator flocks;
they do not execute the original publisher installer or prove its completion.

The task first requested explicit canonical build/Git/emulator handoff from
9696, which was publishing clipboard compatibility work. Before any launch,
the existing 60-file VFS and registry were inventoried by path, size, SHA-256,
mtime and link count. All 61 paths have private inodes. The final inventory
is identical: these remain the earlier 9560 baseline generation, not a
completed installation or a new successful export. The retained publisher,
41-member manifest, README and licence remain at their original paths.

The initial approximately 23.6 MB disk headroom appeared sufficient. After
9696's publication, the actual free-space assessment left approximately
13.1 MB above the mandatory 1,500,000,000-byte floor. The publisher members
alone require up to 13,636,416 additional bytes; with 1 MiB bounded outputs,
the complete original runtime requires 14,684,992 bytes. It cannot fit.
The exact sample and projected peak are in `runtime-peak-assessment.json`.
Git's index/objects peak is assessed separately for this documentation change.
There was no installer launch, partial-output gamble, resource queue, cleanup,
filesystem adjustment or guard retry.

The retained unexecuted `original.cjs` / `drive.cjs` recipes arm maintained
save-VFS and registry export before launching the genuine publisher installer,
reuse the existing export paths, pin runtime source reads to published Git,
and use ordinary default wizard clicks. They retain the 20-million-batch /
600-second CLI bounds, native 610/630-second deadlines and nonblocking build
and emulator-slot-1 flocks. Any future attempt needs fresh canonical ownership,
complete runtime headroom and an updated baseline-generation inventory first.
These recipes are not execution evidence.

All inspection serves Win98 emulator compatibility. No guest patch, synthetic
message, bypass, download, duplicate asset, module copy, Wine reference,
worker, deployment or new custody tool was used. No external box was created;
box ID, state, expiry and stop receipt are null. Result metadata is written last.
