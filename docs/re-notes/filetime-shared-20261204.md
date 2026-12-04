# GetFileTime allocated shared outputs — 2026-12-04

Run: `20261204-refill-1125-filetime-shared`.

This is Windows 98 game save/resource API compatibility work. All guest input
is emulated; this fixture captures no real-user input and uses no game binary,
Wine reference, host filesystem mount, browser, or remote box.

Existing `test-file-times.js` checks the host bridge and direct WAT handlers;
`test-file-information-boundaries.js` checks sparse split-page FILETIMEs.
Neither exercises public compiled x86 with actual HeapCreate/HeapAlloc
HEAP_SHARED GetFileTime outputs. No equivalent fixture was found before work.

`test/test-filetime-shared-output.js` loads an authored PE, resolves Kernel32
exports with public LoadLibraryA/GetProcAddress, and calls them through compiled
x86. One private VFS file contains the literal 13 bytes
`810037fe52a9169300e74a21bc`, with cursor 5. Public SetFileTime authors these
three distinct little-endian FILETIMEs:

- Creation: `44332211e053bf01`.
- Access: `88776655e153bf01`.
- Write: `ccbbaa99e253bf01`.

Four GetFileTime calls use all-linear outputs, then creation, access, and write
individually in one real shared allocation. Each output occupies bytes 16..23
of a 40-byte allocation. Assertions cover every byte of three independent
linear allocations, the shared allocation, an unrelated 73-byte shared
allocation, and the complete 4096-byte call stack. Each public call checks
stdcall cleanup, EBX/EBP/ESI/EDI, span cursor and overflow. The fixture checks
literal source timestamps, file bytes and handle cursor after every query.
Cleanup closes the handle, deletes the file including its stored timestamps,
frees both shared allocations, destroys the heap, releases the DLL reference,
and frees all guest allocations. Cleanup continues through individual errors.

The initial all-linear call passed. Creation in actual allocated shared memory
threw `ESHAREDHEAP_LINEAR_ACCESS` in `notifyGuestWrite`/`invalidate_code_range`
after `writeGuestBytes`; the failed scope closed with cleanup PASS and no
tracked leaks. No later placements are claimed for that baseline failure.

After an exact disjoint board claim, only `lib/filesystem.js`'s
`fs_file_time.writeTime` changed: add a HEAP_SHARED-only branch using the
existing `gs32` writer for each FILETIME DWORD. Production `guest_write32`
routes these writes to system authority. The ordinary eight-byte output path,
GetFileTime/SetFileTime WAT handlers, and timestamp semantics are unchanged.
The repair passes all four queries and 41 public calls.

An initial unconditional `gs32` version passed the new fixture but failed the
existing sparse-boundary assertion requiring an eight-byte invalidation
notification. That version was superseded by the shared-only branch; both
the failed test and superseded patch are retained in the evidence.

A separate check loads committed HEAD's filesystem source plus only this
repair in memory. Its first instantiation failed because the mixed-tree Wasm
requires unrelated imports absent from HEAD. A fresh check supplies throwing
test-only placeholders for `fs_file_attributes_ex`,
`fs_create_directory_error`, and `fs_remove_directory_error`; none is called,
and all four queries/41 calls pass. This isolates the filesystem repair from
foreign filesystem WIP, but is not a clean-HEAD Wasm build or Windows reference.

The filesystem has extensive unrelated uncommitted work. Preserve it: the
repair and its dependent new fixture stay uncommitted, with exact owned
patches in the run folder. Only this independent investigation note is eligible
for publication.

Final focused current-tree and isolated-filesystem checks both pass all four
placements/41 calls. Original `test-file-times.js` passes; the final original
`test-file-information-boundaries.js` passes its metadata, timestamp, calendar,
size/seek and sparse-boundary checks. An intervening boundary run stopped at
`render artifact inputs changed during compilation` while another owner edited
the shared tree; that compile failure is retained and is not a runtime pass.
Syntax and test-tier registry checks pass. No broad game/rendering or performance
claim follows from this bounded API fixture.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes (wall-time
warning only). The retained final module SHA-256 is
`ce878dd0e692855a29dc94c06741457324d3709169fa6802e8d550551b7aea42`;
the new fixture passes again against that exact module. All 152 compiler input
hashes matched the working tree when checked after the build. Host filesystem
code is loaded separately from the module; the isolated check above is the
evidence for the narrow host repair.

Evidence includes initial/final relevant Git diffs, the minimal reverse-checked
repair patch, new-file patches, retained tested modules and their binary diff,
compiler facts, finite process receipts and logs. All task scopes closed with
`leaked:false`; this covers tracked process identities under the supervisor's
documented limits. Task storage remains below 64 MiB and sampled `/home` free
space stays above 6 GiB. Remote box ID, state, expiry, creation and stop receipt
are all null: no box was created.
