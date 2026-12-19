# Win16 DOS filesystem services, bounded8992 — 2026-12-19

Implemented real AH=3Ah empty-directory removal and the supported existing-VFS
portion of AX=7160h/CL=2 long-path conversion. **CL=0/1 remain explicitly
unsupported.** This is Windows 98 emulator filesystem compatibility work;
there is no original-installer repair or gameplay claim.

## Documented contract and namespace boundary

Read the primary RBIL entries before implementing semantics:
[AH=3Ah](https://www.delorie.com/djgpp/doc/rbinter/id/87/27.html),
[7160/CL=0](https://www.delorie.com/djgpp/doc/rbinter/id/19/32.html),
[CL=1](https://www.delorie.com/djgpp/doc/rbinter/id/20/32.html), and
[CL=2](https://www.delorie.com/djgpp/doc/rbinter/id/21/32.html).
The requested Microsoft Windows 95 Programmer's Guide PDF open failed without
a PDF body; it was **not read** and supplies no claimed corroboration.

AH=3Ah reads DS:DX, resolves through the existing capacity-checked Win32/VFS
full-path provider, checks the mounted drive and actual directory attributes,
protects roots and cwd, enumerates actual children, then invokes the existing
RemoveDirectory helper. It removes an empty directory only. Missing/non-directory
paths return AX=3, nonempty/root/access failures AX=5, and cwd AX=16, with CF
set; success clears CF. AX is destroyed on success (chosen value zero).
The caller's files, cwd and DTA are untouched; find handles are closed.

7160/CL=2 reads DS:SI and writes ES:DI including NUL, using the existing canonical
path provider and per-component VFS find metadata. It handles existing long
names and literal 8.3 names, absolute/relative/root-relative/drive-relative
paths, case-insensitive lookup and CH=00h/80h. The existing VFS keeps directory
keys lowercase and file display spelling in entry.name; those are the namespace
semantics used here. Invalid paths/drives return AX=3; drive-only input or a
missing/non-directory intermediate component returns AX=2. Canonical output
above 255 characters returns AX=3 as documented for Windows 95. Error paths
leave the entire destination unchanged. The documented caller capacity is 261
bytes; successful writes use exactly the returned path plus NUL.

The VFS's GetShortPathName provider currently copies its input; it does not
provide a generated, collision-aware 8.3 alias namespace. Using it for CL=0/1
would fabricate DOS semantics, so those calls retain the unsupported-service
trap. Missing final components, unresolved short aliases, UNC and inconsistent
metadata also remain explicit unsupported cases. This is a partial 7160
implementation, not a complete LFN namespace implementation. A real Windows VM
reference is needed for essential missing-final-component and alias/native
edges before extending those contracts. No Wine oracle or compatibility shim
was used. Unrelated unsupported DOS services still trap.

Both services preserve the high half of EAX, all other registers and segments,
and flags other than CF. Private scratch is released on ordinary return.
Selector descriptors and full segment spans are checked; byte-wise guest
access handles nonadjacent backing pages. Output is preflighted before writes.
The changed dispatcher has an explicit callback ownership review. Five existing
GDI union-gate line anchors moved mechanically by 209 lines; GDI behavior did
not change.

## Authored public-call proof

`test/test-win16-dos-filesystem.js` is a discovered **unit** test, independent of
scratch evidence. Authored NE instructions call both x86 INT21 and imported
KERNEL.102 DOS3Call, then execute a guest continuation. They do not invoke the
DOS core directly. Trace marker CA16D021 establishes actual authored service
entry; the retained baseline trace also shows the unsupported marker.

The canonical origin39c90eb25 baseline full build passed. Its retained module
fails all four independent positive controls: AH=3Ah and 7160/CL=2 through each
public route, with actual unsupported-service traps. The fixed source passes
**92** calls: real VFS removal/nonmutation, full input/output and guard bytes,
errors leaving output unchanged, roots/cwd/nonempty children, missing paths,
relative/drive/case/long/literal-8.3 names, unsupported controls, selector
mapping, nonadjacent page crossings, descriptor-limit and 64-KiB bounds,
AX/CF/full flags, registers, segments and stack. The exact production module
passes the 84 cases that do not need the test-only descriptor-setup export.

Neighbors pass: DOS directory/attributes, boot drive, seek, shared short-path
input (80 calls), shared short-path output (41 calls), generated API stack
wrappers (1,376 calls), and union-gate positive/negative controls (38 checks).
Initial fixture-development runs exposed harness mistakes (reloading a live NE
and stale completion markers), corrected by one process with authored code
installed through ordinary guest writes. No production workaround was added.
The first exploratory small harness runs lacked the emulator slot locks;
subsequent baseline, authored and neighbor runs used the resource queue and all
three existing locks. Those early queued runs checked admission only; the final
complete suite was repeated with all three locks and a continuous 250-ms disk
monitor enforcing the 1.75-GB runtime floor. Earlier omissions are disclosed,
not represented as compliant.

## Build and provenance

Initial strict pull refused because foreign 07d/07e WIP would be overwritten;
the exact error is retained and those files were not edited, staged or adopted.
The coordinator subsequently synchronized main with owner authorization.
The final build uses published **cce0855d55c9bb4ca648a9180c1002926403c8b4**
plus only owned source/gate/review/test overlays, with canonical Git reads and
source/review directory views. Other foreign WIP remains preserved.

Node **24.18.1** full `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Module, map, compiler facts and their provenance verification were captured
inside that lock; **163** compiler inputs verified. Module SHA-256:
`c76d9c9b05b41f13baa221800ddae04e9b6d66fe0803655d8ec469ba4212ed03`.
Map SHA-256:
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
Facts SHA-256 (uncompressed):
`009ec9adc7a7dc317cc6d2b5051fed849ea5bfe540c49370e9a769cfa2e03848`.
Earlier candidate builds correctly failed the callback review, duplicate-helper
and shifted union-site gates; each was repaired before the passing build.

Evidence is `scratch/runs/win16-installer-dos-filesystem-8992-20261219/`.
Facts/source-read manifests are gzip-compressed; source-reads.json.gz retains
per-process read membership and deduplicated path/hash/source records. The
build helper records exact recovery inputs. Git contains the source change;
publication.json records the actual commit and strict pull/push outcome.

## Original installer eligibility and performance preparation

Read both [HyperBall8968](hyperball-installer-first-board-8968-20261219.md) and
[LaserAge8976](laserage-installer-first-level-8976-20261219.md). The retained
register values AX=3a8f/7160 do **not** prove those installers called either
service. No original was rerun merely to diagnose registers. Zero original,
browser or native scopes were started, and no existing media was changed or
redownloaded. No licence/author UI was reached in this task. A real Windows VM
run through the exact original's normal destination/licence route, and actual
service tracing when an eligible repaired original is tried, remain necessary.
No disassembly, guest dump, patch, extracted-game bypass, settings/registry/
clock/audio/renderer change, desktop/public assets or deployment occurred.

Performance preparation is **UNREADY**: no eligible gameplay, snapshot, WARP,
recipe, CPU/FPS measurement or improvement claim. No benchmark box was created;
box ID, state, expiry and stop receipt are all null. All task-owned runtime
processes terminate within finite scopes; peer runs and frozen recovery
artifacts were preserved. Exact final publication and terminal evidence are
in the ignored run's publication.json and result.json (written last).
