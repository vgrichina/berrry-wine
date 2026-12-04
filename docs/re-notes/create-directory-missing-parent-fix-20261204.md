# CreateDirectory missing immediate parent, 2026-12-04

This implements the guest Windows API within Wine Assembly for original Windows
game save-folder compatibility. Scope is the confirmed missing-immediate-parent
defect left by `733b5fc5f` and documented in
`save-directory-creation-errors-20261204.md`. No game, browser, download, Wine
reference, benchmark, worker or Boat box was used.

Microsoft's [CreateDirectoryA documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createdirectorya)
specifies failure with ERROR_PATH_NOT_FOUND when intermediate directories do not
exist; only the final directory is created.

The before observation reproduced incorrect success in the actual production
`fs_create_directory` host import and compiled public CreateDirectoryA/W handlers:
both the missing immediate parent and requested child appeared, and the guest
returned EAX=1/LastError=0. Existing-file collision still correctly failed with
0/183, and an existing-parent control succeeded.

`VirtualFS.createDirectory` now checks its resolved immediate parent before
insertion and no longer inserts a parent implicitly. The creation host import
keeps its boolean contract for other Win32, CRT and shell callers. A separate
side-effect-free `fs_create_directory_error` import classifies a failed creation:
existing target remains 183, missing immediate parent is 3, and the existing
access-denied fallback remains 5. The public A/W handlers query this import only
after failure. Its declaration and generated Worker signature table are updated.
No filesystem redesign or broad error matrix is included.

The maintained `test/test-create-directory-last-error.js` now checks both actual
host and compiled guest boundaries for A/W. A missing-parent failure leaves the
entire directory set unchanged; the guest reports 0/3. Creating the parent and
then the same child through each boundary succeeds (guest 1/0). The prior
regular-file regression still checks 0/183 and preserves the exact file entry
and bytes. The separate before/after observation has 12 rows per execution and
confirms these three cases through both boundaries and encodings.

Validation passed: the maintained compiled CreateDirectory regression,
`test-vfs.js`, `test-vfs-slash-resolution.js`,
`test-filesystem-output-boundaries.js`,
`test-filesystem-search-handle-isolation.js`, `test-file-api-codepage.js`, and
`flock /tmp/wine-build.lock bash tools/build.sh`. Tiny guest runs held emulator
slot 1, all exited, and free space remained above 6 GiB.

The source and dependent test changes remain validated, uncommitted WIP.
`src/01-header.wat` contains a foreign quit-exit-code hunk, and
`src/09a-handlers4-late.wat` contains foreign visibility and sparse-memory hunks.
The required explicit whole-path code commit would adopt these unrelated
changes. No partial implementation was committed. This note alone is published;
the complete fix is available in the shared tree and as `own-source-test.patch`
in `scratch/runs/20261204-create-directory-missing-parent-fix/`.

Recovery: use `base-commit.txt` plus `foreign-before.patch` for the relevant
starting state, then `own-source-test.patch` for this change. `tested-commit.txt`
plus `tested.diff` records the wider compiled source/library changes;
`validated.json` records exact owned-path and module hashes. `preserve.cjs`
verified every initial foreign hunk remains byte-for-byte unchanged and that the
owned patch reverse-checks against the tested working tree. Apply the owned
patch only if the shared tree does not already contain it. No original-game
runtime compatibility claim is made. Box ID/state/expiry/stop receipt are null.
