# Host-file census build repair, 2026-12-04

This is emulated Windows filesystem compatibility, with no real input capture.
The mandatory build rejected `lib/host-imports.js:host-file` after the released
shared-input volume-label repair. The producer stays read-only here: its mixed
uncommitted source changes belong to other tasks.

The census documentation requires inspecting the complete changed host-file
lifetime and updating only the corresponding record; a dump is not approval.
The current file SHA-256 is
`1729870b22187b5d62ca1a2742d538714733b2345e90f4049c0f90976971bacb`.
Replacing only the new `fs_set_volume_label` byte-reader block in memory with
its old block reproduces the preceding effective review hash exactly:
`eb12e265f1d1f5eccc4595e38e42404789627df3a05a92fcab2f4fb296bc3953`.
Thus the PIT mode-4 and `fs_volume_label` output changes visible against HEAD
were already covered; this review neither republishes nor refreshes them.

The sole new review artifact chains that preceding hash to the current file.
It records a substantive lifetime analysis and leaves ownership pending.
The base census, other reviews, scanner, gate and production files are untouched.

`SetVolumeLabelA` bounds the ANSI label to eleven FAT characters in WAT and
calls the host import synchronously. Its scanner uses `gl8` for shared input
and retains the ordinary page-access probe otherwise. The decoder resolves
the existing context exports (or instance exports), then calls
`e.guest_read8(address)` with the export receiver intact. That export calls
`gl8`: shared addresses reach `host_shared_heap` operation 10; ordinary addresses
use translated byte loads. This is data access, with no guest instruction
execution, callback, EIP change, invocation identity operation, suspension,
timer, saved frame or register restoration. The bootstrap path still uses
the original translation and bounds checks.

The bytes, export reference and partial string exist only during the import.
Only the completed copied string enters `vfs.volumeLabels`. An authority read
exception propagates before publication; drive/media/length errors still precede
reads. No handle or guest allocation is acquired by this decoder. The existing
host/process lifetime and broader pending callback ownership are unchanged.
No concrete lifecycle defect requiring a production edit was found.

The small new decoder regression evaluates the exact production assignment
and checks both export placements, receiver binding, immediate exception
propagation, unchanged Map on a mid-copy failure, bounded successful reads,
complete linear-memory guards and synchronous scalar return. It is host-side
failure coverage, not a second public-API output matrix or a Windows oracle.
The existing `test-volume-label-shared-input-1258.js` supplies the public compiled
x86 setter/readback sequence, actual allocated HEAP_SHARED input, full input,
output, code and stack guards, stdcall and nonvolatile checks, zero retained
spans, original-label/LastError restoration and heap/DLL/allocation cleanup.

Evidence: `scratch/runs/20261204-refill-1305-host-file-build-gate/`.
The decoder regression and existing census mutation suite passed. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed without gate changes.
The rebuilt-module public regression passed 55 calls and eight label queries,
including restoration and cleanup; module SHA-256:
`687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`.
These are shared-current-tree results, not a clean-checkout build claim.
No game/media/module copies, Wine reference, deployment, workers or boxes are
used. Invalid/freed shared pointers, concurrent mutation, non-ASCII labels and
native Win98 W behavior remain outside this task. The source repair and its
existing regression remain foreign uncommitted WIP; this commit archives only
the census review, complementary decoder test and this explanation.
