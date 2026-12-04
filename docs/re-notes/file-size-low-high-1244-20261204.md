# GetFileSize optional high DWORD, 2026-12-04

Bounded Windows 98 emulator compatibility check using an authored 13-byte VFS
file. Production files remained read-only; no defect was reproduced.

Existing coverage was inspected first: `test-duplicate-handle.js` covers
optional high DWORDs and sentinel sizes through handler wrappers;
`test-file-information-boundaries.js` covers sparse output boundaries;
`test-win32-file-seek-write-gap.js` covers public IAT calls with linear high
output. `test-file-size-ex-shared-output.js` exercises allocated shared output
for the distinct GetFileSizeEx API. None combines public GetFileSize with an
allocated HEAP_SHARED output and the requested cursor/size controls.

The [public contract](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfilesize)
returns the low DWORD and optionally writes the high DWORD. Its current
documentation is not a real Windows 98 reference run. The independent small
file oracle here is low 13, high 0, with cursor deliberately at 5.

`test/test-file-size-low-high-1244.js` builds an original small PE in memory,
loads its KERNEL32 IAT, and calls CreateFileA/WriteFile/SetFilePointer before
GetFileSize. It checks linear and actual HeapCreate(HEAP_SHARED)/HeapAlloc
outputs, HeapSize/HeapValidate authority, all 24 output bytes (only four may
change), the inactive output, guarded write count, unchanged payload, NULL
optional output, and cursor 5 before/after queries. Every public call checks
bounded synchronous return, stdcall ESP cleanup, EBX/EBP/ESI/EDI preservation,
and zero outstanding guest spans. Cleanup closes/deletes the file, frees and
destroys the shared heap, frees guest code/stack, and stops host audio.

Evidence: `scratch/runs/20261204-refill-1244-file-size-low-high/`.
The existing public seek/write test passed (18 calls). The new test passed
(19 calls), using module SHA-256
`c1abf93ab10944755006926280aa768c1badbd80369b5682df1f55ef56a321d6`.
The preexisting module's exact source provenance is unknown; relevant foreign
production WIP is recorded as a patch and was preserved. No module was copied.
Build and publication receipts are recorded separately in the evidence.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed; the
post-build focused rerun also passed with the same module hash. The build
scope's minimum sampled free disk was 6300635136 bytes, above the decimal floor.

No large files, game media, Windows/Wine reference execution, benchmarks,
browser route, worker, remote box, or deployment was used. Box id/state/expiry
and create/stop receipts are null. Disk floor is decimal 6000000000 bytes;
the finite scopes sample free disk and terminate on a breach. One weighted
emulator lock is held only during each emulator scope, never while building.
