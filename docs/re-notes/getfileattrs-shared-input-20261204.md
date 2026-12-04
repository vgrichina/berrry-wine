# GetFileAttributesA/W shared pathname, 2026-12-04

This is Windows 98 emulator resource/save-path compatibility work. Pathname
input belongs to the emulated guest; no real user input is captured.

The bounded fixture uses one private VFS directory, `c:\attrs-owned`, and one
one-byte file, `c:\attrs-owned\one.dat`, with explicitly authored `attrs: 0x80`.
The independently specified expected results are literal DIRECTORY `0x10` and
configured NORMAL `0x80`. GetFileAttributes returns attributes in EAX and has
no output pointer. It receives exactly the same pathname bytes through linear
storage and through actual public HeapCreate(HEAP_SHARED)/HeapAlloc storage.

Before writing the fixture, reviewed `test-file-attributes-ex-shared-output.js`,
`test-short-path-shared-output.js`, `test-create-directory-last-error.js`, and
the directory-attribute tests. These cover Ex output storage or linear pathname
controls, not the exact allocated shared pathname case.

Both separately bounded original A and W executions returned DIRECTORY for the
linear pathname and threw `ESHAREDHEAP_LINEAR_ACCESS` for the shared pathname.
Cleanup passed in each failed process. No stale process scope was resumed.

The only production changes are within `handle_GetFileAttributesA` in
`src/09a0b-handlers-base-late.wat` and `handle_GetFileAttributesW` in
`src/09a-handlers4-late.wat`. They read at most the host's existing 260-character
limit through guest authority operations, gather the pathname including its NUL
into a read-only guest span, invoke the existing lookup, and release the span.
The actual import here is named `fs_get_file_attributes`; there is no plain
`fs_file_attributes` import. Ex, SetFileAttributes, VFS attribute policy, and
neighboring operations are outside this repair.

The new test checks all 96 bytes of both active/inactive pathname allocations,
an unrelated 73-byte shared allocation, all 4096 stack bytes and 128 code bytes,
stdcall and nonvolatile registers, zero retained/overflowed spans, unchanged
VFS file identity/data/attributes, and heap/DLL/guest cleanup. Success preserves
the caller's last error. This is one directory/file case, not an API matrix.

Evidence: `scratch/runs/20261204-refill-1212-getfileattrs-shared-input/`.
The two source files already contain foreign changes, so the repair and its
dependent regression stay uncommitted. `handler-only.patch` records exactly
the two owned functions and passes `git apply --reverse --check`. Initial
zero-context and function-relative patch checks failed; these drafts and the
corrected absolute contextual patch are retained. The independent note is the only publishable path.

Validation: mandatory locked build passed, with all 152 compiler-input hashes
matching the retained source and the captured canonical module hash. Canonical
and compatibility modules each pass eight queries and 51 compiled x86 calls,
including full cleanup. The existing short-path test passes four queries and
41 calls on the exact retained repaired canonical module. The first 60-second
build-lock wait expired before build execution; the longer bounded scope
completed successfully. Before-module facts were copied separately, so their
association is explicitly unverified rather than asserted. The exact before
module is retained. Initial runner exit forwarding used the wrong receipt
property; receipt exits and failure logs remain authoritative, and forwarding
was corrected before the successful checks.

A separately compiled HEAD WAT closure with only these two exact handler
substitutions also passes eight queries and 51 calls. This isolates the WAT
repair from foreign WAT changes; it still uses the current runtime host JS.
No game, browser, audio, Windows reference, deployment, or remote box was used.
Box ID, state, expiry, creation time, and stop receipt are all null. All finite
execution receipts report no tracked leaks. Evidence stays below 24 MiB; the
refill aggregate stays below 240 MiB, and sampled /home free space exceeds 6 GiB.
