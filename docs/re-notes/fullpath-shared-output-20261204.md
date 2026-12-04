# Public GetFullPathName A/W shared output — 2026-12-04

Run: `20261204-refill-0949-fullpath-shared-output`.
Guest resource-path compatibility only; no game, host filesystem, browser,
Wine reference, worker or Boat box was used.

The earlier `fullpath-filepart-20261204.md` correctly limits
`test/test-full-path-name.js` to host-import coverage. Searching existing tests
found no equivalent compiled-x86 public export/shared-output contract.

Microsoft's [A documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfullpathnamea)
and [W documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-getfullpathnamew)
describe combining the process CWD with a relative name, successful lengths
excluding NUL, capacities in TCHARs, and an optional pointer cell receiving
the basename's address inside the output. Existence is not checked. This test
uses only those ordinary semantics; no short-buffer byte oracle or path matrix.

`test/test-fullpath-shared-output.js` loads the deterministic tiny PE and runs
authored x86 PUSH/CALL/RET instructions against public Kernel32 exports resolved
with GetModuleHandleA/GetProcAddress. Production handlers and imports are intact.
The fixture pins only its isolated VFS CWD to `c:\work\`, then restores it.
For `Chapter_Map.dat`, the literal result is `C:\work\Chapter_Map.dat`:
23 TCHARs, capacity exactly 24 including NUL, literal basename byte offsets
8 for A and 16 for W. Both APIs cover all four combinations of process-linear
or public HeapCreate(HEAP_SHARED)/HeapAlloc output and pointer-cell allocations.
The cell is a DWORD address, not a length count. Each result also dereferences
that returned guest pointer to verify the literal basename and terminator.

All 96 output-allocation bytes and 36 pointer-cell-allocation bytes are checked,
including guards. Every public call checks the complete 4096-byte stack with
literal pushed arguments and CALL return address, exact stdcall ESP, EBX/ESI/
EDI/EBP preservation, and released span state. Cleanup publicly frees both
shared allocations and destroys the heap; fixture allocations are also freed.
Cleanup is in finally blocks, including the observed failing baseline.

The initial fixture mistakenly queried guest_to_wasm on authority memory and
failed with ESHAREDHEAP_LINEAR_ACCESS before testing the target. That probe was
removed. A separate fresh scope then passed both linear A outputs (including
the shared pointer cell), but failed on A shared output in writeStrA's
notifyGuestWrite/invalidate_code_range. Both failed scopes closed without leaks;
their distinct logs and receipts are retained. This is a demonstrated output
writer defect, not evidence that the file-part DWORD writer is broken.

After claiming only fs_get_full_path_name's output span, the smallest repair
uses the existing guest_write8 authority for this import's result and NUL,
preserving ANSI encoding and UTF-16 byte order. Lightweight hosts retain their
existing writeStr path. The file-part writer already uses guest_write32 and
needed no change. Generic string helpers, path resolution, MoveFile, VFS and
game data were preserved.

Candidate and final fresh scopes both passed: 27 public calls and eight result
rows, exact guards/ABI/pointers/cleanup. The original host-import test passed;
the existing VFS test passed 46/46; the mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The tested normal module
SHA-256 was `937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`.
An additional host-only check compiled committed filesystem source in memory
with only the owned import replacement. Both A/W authority outputs, pointer
cells and guards passed, followed by the unchanged original host-import test.
This establishes that the import fix does not require the foreign VFS edits;
it supplements the public x86 test rather than replacing it.
All emulator scopes used one free weighted slot and finite native supervision;
no slot was held while waiting for the build lock.

Production and its dependent new test remain uncommitted because
`lib/filesystem.js` also contains foreign create/remove/MoveFile work: the
required explicit-path commit would include those other owners' changes.
Only this independently ready note is published. The shared tree retains the
tested fix and fixture. Evidence includes exact relevant Git diffs, the minimal
`fullpath-only.patch`, new-file patches, source/build hashes, logs, receipts,
and the tested module, allowing recovery without source-tree copies.

All owned processes and locks are closed, disk use is below 200 MiB with more
than 6 GiB free on /home, and no box was created (ID/state/expiry/stop receipt:
null). `result.json` is written last after publication and cleanup.
