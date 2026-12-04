# Ordinary save-file SetEndOfFile contract (2026-12-04)

Run: `scratch/runs/20261204-save-file-end-of-file-contract/`.
This implements the guest Windows API for original game save compatibility.
No production defect was demonstrated; only one small maintained assertion
sequence was added to `test/test-duplicate-handle.js`.

## Inspection before execution

The existing public EOF-rights fixture in that test calls the real compiled
`$handle_SetEndOfFile`, checking rights, sizes, cursor preservation and errors
at positions 8, 3 and 0. Its opens/seeks use VFS methods directly, and successful
byte contents were not asserted. `test/test-vfs.js` checks zero-filled extension
after truncation at the VFS layer. `test/test-vfs-legacy-hfile.js` checks literal
legacy-handle truncation/extension. `test/test-win16-lwrite-truncate.js` checks
Win16 zero-byte writes via `$win16_file_write`; that is related coverage, not
proof of the public Win32 SetEndOfFile boundary. The generated sparse-save
fixture covers provider/overlay files and x86 IAT calls, a different boundary
from this small ordinary byte-backed file. These controls did not already
prove the entire requested sequence, so the public-handler fixture was extended.

## Executed proof

`timeout 300 flock /tmp/wine-emu-slot-1.lock node test/test-duplicate-handle.js`
passed, including the new ordinary-save sequence and all existing assertions.
`timeout 300 flock /tmp/wine-build.lock bash tools/build.sh` passed.
Logs are `focused.log` and `build.log` in the run directory.

The harness compiles the production source closure with added test exports.
Its public wrappers call production CreateFileA, SetFilePointer, SetEndOfFile,
GetFileSize, ReadFile and CloseHandle WAT handlers, using real filesystem host
imports. The only host override in this fixture is thread duplication; none of
the file operations is mocked. Existing wrappers also check stdcall cleanup.

The test mounts literal bytes `[11,22,33,44,55]` in `c:\eof-save.bin`, opens
with GENERIC_READ|GENERIC_WRITE and OPEN_EXISTING, then:

1. Public FILE_BEGIN seek to 3, public SetEndOfFile succeeds, public
   FILE_CURRENT+0 returns 3, public GetFileSize returns 3, and both backing bytes
   and a public ReadFile requesting 8 bytes equal exactly `[11,22,33]`, count 3.
2. On that same open file, public FILE_BEGIN seek to 7, public SetEndOfFile
   succeeds, public FILE_CURRENT+0 returns 7, public GetFileSize returns 7,
   and backing bytes and public ReadFile equal `[11,22,33,0,0,0,0]`, count 7.
3. Public CloseHandle succeeds.

## Source-only explanation and limits

`src/09a7d-handlers-shell-file.wat` implements the public seek and EOF handlers.
Seek calls `fs_seek_result`, writing the returned position to EAX and status to
last_error. EOF calls `fs_set_end_of_file_result`, returning BOOL and setting
last_error on failure. `lib/filesystem.js` supplies these imports through
`setFilePointerResult` and `setEndOfFileResult`. Ordinary EOF changes the logical
data subarray without assigning `fh.pos`; extension explicitly fills the range
from old EOF to new EOF with zero, including reused backing capacity. The new
sequence therefore also checks that truncated bytes 44 and 55 do not reappear.
Zero fill is this implementation's documented ordinary VFS gap policy. This
test establishes no Windows zero-fill guarantee and uses no reference Wine run.

Executed scope is direct compiled public handlers plus production host imports,
not an x86 CALL/IAT/name-dispatch exercise, real game, browser, disk persistence,
snapshot, sparse/provider backend, concurrency, 64-bit seek, allocation failure,
or real Windows comparison. Initial mounting and backing-byte inspection are
host-side fixture setup/observation; open, seek, EOF and readback use handlers.
The previously maintained Win16 and other VFS tests above were inspected only,
not separately executed in this assignment. The built shipping module is a
build check; runtime used the harness module with test exports, not that binary.

Foreign CreateDirectory/RemoveDirectory and all other production WIP were left
untouched and uncommitted. The run retains the starting Git identity, relevant
binary diff, source pins, own test patch and preservation checks. No game,
browser, download, performance, worker or Boat run occurred. Box ID, state,
expiry and stop receipt are all null.
