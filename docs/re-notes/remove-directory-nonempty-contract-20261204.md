# RemoveDirectory nonempty save-folder contract — 2026-12-04

This is guest Windows API compatibility work for original games' save folders.
No game, browser, download, reference Wine run, benchmark or Boat box was used.

Microsoft documents [RemoveDirectoryA](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-removedirectorya)
as requiring an empty directory and returning zero on failure, with extended
information from GetLastError. The official
[system error list](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--0-499-)
defines ERROR_DIR_NOT_EMPTY as 145.

The existing removal import called VirtualFS.removeDirectory, which deleted
the directory's Set entry without checking its contents. Both public compiled
handlers returned success and left LastError unchanged. Existing directory,
overlay and shell tests did not assert this nonempty public A/W boundary.

`test/test-remove-directory-nonempty.js` exercises the real host import and
the actual compiled RemoveDirectoryA/W handlers (no import replacement). Each
boundary/encoding has a separate ordinary directory containing a literal
SAVE01.DAT with bytes `53 41 56 45 00 ff`, a direct-child-directory case to
exercise the directory Set, and an empty-directory control. Guest wrappers
also assert stdcall stack cleanup. The baseline runtime records all 12 cases:
nonempty removal incorrectly returns 1, drops the parent entry, and guest
LastError remains the seeded 123. File bytes themselves survive even in the
broken baseline, leaving an orphaned save file.

The narrow candidate checks normalized directory contents before deleting or
notifying. A separate error-query import preserves the existing boolean
removal ABI used by CRT/shell callers. On this demonstrated refusal, the A/W
handlers report zero and ERROR_DIR_NOT_EMPTY. Other removal failure error
classification, path semantics, read-only policy and successful LastError
behavior are outside this change. No filesystem redesign is included.

Validation: the new regression passes all 12 cases, preserving all file and
directory entries plus literal save bytes on refusal; empty removal succeeds.
`node test/test-vfs.js` passes 46 tests;
`node test/test-vfs-slash-resolution.js` passes; and
`flock /tmp/wine-build.lock bash tools/build.sh` passes. The first harness
attempt had a malformed WAT `unreachable` form, corrected before the actual
baseline and candidate executions. A guessed `test-vfs-paths.js` command named
a nonexistent test; the real slash-resolution test above was then run.

Evidence: `scratch/runs/20261204-remove-directory-nonempty-contract/` contains
the baseline/candidate logs, full build log, base Git commit, relevant binary
diff, separate `own-source.patch` and `own-test.patch`, and a preservation check
proving all preexisting foreign hunks in the four shared source/generated
paths remain identical after subtracting the owned changes. Recover the
candidate from the recorded Git commit, `tested-tree.patch` and the owned test
patch. Run artifacts are ignored and are not committed.

Publication is note-only. The CreateDirectory owner released its validated
changes as uncommitted WIP, and other foreign header changes also remain.
Committing any whole shared source path would adopt foreign hunks. Per the
task's explicit rule, the validated RemoveDirectory source and dependent test
remain uncommitted/unpublished in the shared tree with recoverable patches.
No claim of a published production fix or original-game runtime is made.
