# MoveFile directory rename contract — 2026-12-04

Run: `20261204-refill-0933-win32-movefile-directory-contract`.
This is original-game save-directory compatibility engineering. The authored
PE executes the real public guest KERNEL32 exports; only its in-memory VFS
is mutated. No real host save data, game binaries or Windows/Wine reference
runs are involved.

## Contract and existing coverage

[Microsoft MoveFileA](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefilea)
documents moving directories with their children, requires a new destination,
and restricts directory moves to the same drive.
[Microsoft MoveFileExA](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexa)
also moves children and documents that REPLACE_EXISTING cannot replace an
existing directory. Neither page specifies the exact LastError for these
collision cases or promises a success LastError value. The fixture therefore
records exact values through public GetLastError, without inventing an oracle.

Tracked `test-vfs.js` and `test-file-byte-locks.js` cover file renames;
`test-shfileoperation.js` covers shell directory-tree movement. No equivalent
public MoveFileA/MoveFileExA directory fixture was found. The existing
untracked `test-movefileex-preserve-existing.cjs` covers file destinations and
has a separate foreign source dependency; this task does not adopt it.

## Demonstrated defect and narrow working-tree fix

Before the fix, MoveFileA and MoveFileExA with flags 0 and 1 all returned zero
for a same-volume directory rename to an absent destination. Their source
trees remained present. The production VirtualFS.moveFile implementation only
looked in the files map. Existing-directory collisions already returned zero
and preserved both complete trees.

An 18-line directory-only branch in `lib/filesystem.js` validates destination
absence, destination parent, same drive and absence of self-descendant moves
before relocating directory and file keys. File entries retain their identity
and bytes. It emits existing directory-name notifications. The ordinary file
branch and all unrelated create/remove-directory changes remain untouched.
The focused fixture does not establish additional cross-volume, notification,
persistence-overlay, open-handle or concurrency contracts.

`test/test-movefile-directory-contract.cjs` resolves public KERNEL32 export
JMPs and verifies production thunk identities before running them through the
x86 interpreter. Each of six fresh cases contains root and nested child files,
an empty nested directory and a similar-prefix sibling. Before/after snapshots
compare every VFS directory and every file's exact bytes, read through real
VFS handles. All handles and fixture guest allocations are closed/freed.
MoveFileA and MoveFileExA flags 0/1 each move to an absent destination and
reject a populated existing directory. Public SetLastError/GetLastError and
stdcall cleanup are exercised. Observed LastError after seeding 4660 is 4660
except MoveFileExA flags 0 collision, which reports 183 from a foreign existing
handler patch; this observation is not an exact Windows error guarantee.

The first baseline launch mistakenly treated fixture exit 1 like an occupied
flock and executed the same six-case fixture twice. Both failures are retained
in `before.log`; the scope closed and the launcher was corrected to use a
distinct lock-conflict exit 75 before further runs. No endpoint was reused.

## Validation and publication boundary

The baseline fails all three absent-destination cases. The patched and final
retained-artifact runs pass all six cases. The final run consumes the exact
retained `fixture.wasm` with checked compiler-input provenance in its adjacent
JSON. Existing VFS tests pass 46/46, shell operations pass 11/11, and the
mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes. These
results and finite supervisor receipts are retained in the run.

The production file already contains foreign uncommitted create/remove
directory changes, and MoveFileEx flags-0 collision behavior depends on a
foreign uncommitted handler. The independently publishable note is committed;
the source fix and dependent new test remain uncommitted as required by the
shared-tree policy. This is a validated working-tree fix, not a published
production fix. `own-source.patch` and `own-test.patch` preserve the changes;
the exact relevant combined Git diff and foreign baseline patch are retained
separately. Recover from the recorded Git identities and patches, not a source
tree archive. No source tree or media copy was made.

All work uses finite supervised scopes, weighted emulator locks and a sampled
6 GB /home free-space guard. No browser/game route, worker, deployment or Boat
box was created. Box ID/state/expiry/stop receipt are null.
