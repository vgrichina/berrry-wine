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

## Fresh original continuation and RegGetValueA repair — 9768, 2026-12-19

Evidence: `scratch/runs/rival-install-after-headroom-9768-20261219/`.
The earlier **9704 scope remains UNRUN**. Independent metadata-only storage
recovery made this separately authorized original run possible; no historical
endpoint was contacted or failed scope retried.

Published `e8f08bd219f55e66c60d5ea0d65fd98bdf609eeb` and all 163 compiler
inputs were verified before launch, with the original published normal module
`27b91cf0...` and compatibility module `0500e4f2...`. Foreign WIP was excluded
using Git-pinned source reads. The earlier 60-file VFS plus registry generation
was inventoried before launch; all writable paths had private inodes.

The unchanged publisher installer followed ordinary default Welcome, licence,
components, install location and Start Menu/Install clicks. It passed
InitializeSListHead and reached the genuine unsupported **RegGetValueA** at
EIP `0xb19fc5`, in the initializer for module `0xa95000`. That failed process
closed with exit 1 and both output EOFs. The controller stopped without further
endpoint contact. Its prearmed save-VFS/registry exports did not complete;
the earlier generation remained byte- and mtime-identical.

Append-only API 5054 implements seven-argument stdcall RegGetValueA by composing
the existing registry open/query/close and guest environment expansion helpers.
It performs real subkey/value lookup, type filtering, size reporting, buffer
checks, expansion unless RRF_NOEXPAND is requested, and RRF_ZEROONFAILURE using
the original caller capacity. Temporary guest allocations and opened handles
are released. Existing registry/environment behavior is otherwise unchanged;
the regression covers REG_SZ, REG_EXPAND_SZ, DWORD and binary values, without
claiming broader registry-type coverage. The existing native export census also
requires the name in the KERNEL32 image, alongside existing registry exports:
ordinal 666 is appended and the established image generator updates only its
generated loader section. No unknown export fallback is added.

The authored `test/test-reg-get-value-a.js` reproduces the exact missing API
against the published baseline. Both final built modules pass public guest
import/native GetProcAddress calls, real ADVAPI32/KERNEL32 DLL initializer
queries, data/type/size/flag/error assertions, expansion, byte canaries,
nonvolatile registers and seven-argument stack cleanup. Registry shared-output,
InitializeSListHead and KERNEL32 import/export neighbors also pass on both
modules. The new test is discovered in the unit tier. The complete locked
build passes with only the documented optional combined-text output disabled.
Earlier build setup failures and the corrected test expectation (Win98 has
`windir`, not a default `SystemRoot`) remain in the run logs.

A separate fresh original process with this repair again used only default
wizard clicks and prearmed exports. It passed RegGetValueA and reached the
next genuine blocker: **audiow32.dll ordinal 102**, EIP `0xb2f676`, return
address `0xac8171`, still inside the module `0xa95000` initializer. The
publisher's manifest contains `audiow32.dll` (81,920 bytes); no ordinal alias,
audio bypass or speculative implementation was added. This second scope also
closed with exit 1, both output EOFs and no tracked leak or disk-guard trigger.

**Installation remains incomplete.** Neither run produced a completed final
VFS/registry export: the retained 61-path manifest is still the earlier 9560
generation. First board, player controls and guest Quit were not reached.
The new advance is past SList and the tested RegGetValueA repair to the exact
audio ordinal blocker. Both run receipts retain the 20-million-batch/600-second
and native 610/630-second bounds, canonical build/read and emulator-slot-1
flocks, source identities and sampled free-space minima above 1.5 GB.

Git plus the owned patch is the source archive; no source tree, game asset or
module copies were made. The four protected UT proof paths and their recovery
map/private-copy helper remain untouched. No workers, downloads, Wine oracle,
guest patch, new custody/qualification tool, resource cleanup/settings change,
external box or deployment was used. Box ID/state/expiry/stop receipt are null.
Final publication, exact build hashes and verification are in the run receipts;
result.json is written last after Telegram delivery and ownership release.
