# CreateDirectory save-folder errors, 2026-12-04

This implements the guest Windows API inside Wine Assembly for original game
save-folder compatibility. No game, browser, Wine reference, download, benchmark,
worker or Boat box was used.

The first concrete defect was an existing regular file at the requested directory
path. `VirtualFS.createDirectory` checked only `dirs`, inserted a directory over
the file, and returned true. The actual `fs_create_directory` host import returned
1 for both encodings. Compiled production `CreateDirectoryA` and
`CreateDirectoryW` handlers consequently returned EAX=1 and LastError=0.

The minimal fix also checks `files` before inserting a directory. The host now
returns 0. Both existing WAT handlers already query attributes after failure and
set ERROR_ALREADY_EXISTS (183) for an existing object, so neither handler needs
editing. Host imports are supplied by `createFilesystemImports` in
`lib/filesystem.js`, merged into the production host in `lib/host-imports.js`.
The handlers live in `src/09a0b-handlers-base-late.wat` (A) and
`src/09a-handlers4-late.wat` (W).

`test/test-create-directory-last-error.js` previously asserted existing-directory
A failure (0/183), ordinary A creation (1/0), and GetFileAttributesA error
behavior. It now also calls the compiled production A/W handlers with the real
filesystem imports for regular-file collisions, asserts 0/183, and checks that
no directory appears and the same file entry and exact bytes survive. The new
assertion failed against the original production host (actual 1, expected 0)
and passes with the one-line fix. This is a handler/host boundary regression,
not a reimplementation of the algorithm.

The bounded investigation also executed a missing immediate parent and ordinary
creation through the actual host import and both compiled handlers. Before and
after this fix, a missing parent is automatically inserted and the guest returns
1/0; ordinary creation returns 1/0. Missing-parent behavior is a separate known
defect, deliberately left unchanged after fixing the first defect in this task.
It should fail with ERROR_PATH_NOT_FOUND (3); a future fix must also distinguish
that failure in the guest handler from its current generic access-denied
fallback. No regression asserting the incorrect success was added.

Microsoft documents zero on failure and creation of only the final directory:
[CreateDirectoryA](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createdirectorya).
[System error codes](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--0-499-)
defines ERROR_ALREADY_EXISTS as 183 and ERROR_PATH_NOT_FOUND as 3.

Validation: the focused compiled CreateDirectory test; `test-vfs.js`,
`test-vfs-slash-resolution.js`, `test-filesystem-output-boundaries.js`,
`test-filesystem-search-handle-isolation.js`, and `test-file-api-codepage.js`;
full `flock /tmp/wine-build.lock bash tools/build.sh`. Tiny guest runs take an
emulator slot lock. See `scratch/runs/20261204-save-directory-creation-errors/`
for before/after host and guest observations, baseline assertion failure, test
and build logs, source identities and recoverable diffs. Unrelated shared-tree
WIP remains outside this change. Runtime save-folder behavior in a particular
original game was not exercised.
