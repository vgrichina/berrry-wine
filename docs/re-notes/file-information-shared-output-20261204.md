# GetFileInformationByHandle: allocated HEAP_SHARED output

Run: `20261204-refill-1005-file-information-shared`.
Purpose: emulator guest save-file metadata compatibility, using one authored
13-byte VFS file and public compiled-x86 KERNEL32 IAT calls. No game binary,
host filesystem mount, Wine reference, browser route or worker was used.

## Coverage search and contract

`test/test-file-information-boundaries.js` already exercises the actual WAT
handler at all 51 sparse page crossings, including errors and output notices.
`test/test-duplicate-handle.js` covers identity through direct-handler wrappers;
`test/test-vfs-file-clock.js` covers VFS timestamps. None allocates a public
HEAP_SHARED output buffer and calls this API through compiled x86 imports.

The new `test/test-file-information-shared-output.js` imports CreateFileA,
WriteFile, SetFilePointer, GetFileInformationByHandle and cleanup/heap APIs.
It creates a normal file, writes 13 literal bytes, seeks to position 5, and
queries a linear PE-data buffer and an actual HeapCreate(HEAP_SHARED)/HeapAlloc
buffer. HeapSize and HeapValidate establish the live 68-byte allocation.

The [documented structure](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/ns-fileapi-by_handle_file_information)
contains 52 bytes: attributes at 0, three FILETIMEs at 4/12/20, volume serial at
28, size high/low at 32/36, link count at 40 and file index high/low at 44/48.
The test independently requires FILE_ATTRIBUTE_NORMAL (0x80), size high 0/low
13, and one link for this FAT-like VFS. It compares all time/serial/index bytes
between outputs without inventing exact timestamp or identity values.

Both destinations have distinct poison and eight-byte guards on each side.
All 52 result bytes must agree, the shared call must preserve the entire
independent linear buffer and guards, and file position must remain 5.
Every public call checks bounded synchronous return, stdcall stack cleanup,
EBX/EBP/ESI/EDI preservation and zero outstanding guest spans. Nested finally
blocks close the file, delete it, free the shared allocation, destroy its heap,
close disk handles and release guest stack/code allocations, including on failure.

## Defect and narrow repair

The baseline linear query passed, but the shared query threw
`ESHAREDHEAP_LINEAR_ACCESS` in invalidate_code_range, reached through
fs_file_information -> writeGuestBytes -> notifyGuestWrite. The generic writer
uses process-linear memory and cannot write authority-owned shared heap bytes.

The only production edit is a six-line branch inside
`lib/filesystem.js`'s `fs_file_information`: shared address class 0x80 writes
the existing 13 metadata DWORDs using guest_write32. Ordinary/sparse output
retains its existing scatter and single invalidation notification. Return
values, import signature and WAT handler are unchanged. Directory, fullpath,
currentdirectory and MoveFile edits belonging to other workers are preserved.

## Validation and publication scope

First repaired-test module SHA-256: `70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`.
Final module SHA-256: `25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`.
The first failing invocation did not pin its module hash; it remains unknown.

The repaired public test passes all 17 calls. The original metadata boundary
test and mandatory `flock /tmp/wine-build.lock bash tools/build.sh` pass.
Finite native supervision receipts, baseline failure, final logs, module
bytes, exact relevant Git diff and owned-file patches are retained under the
run directory. Emulator fixtures take one available weighted slot; the build
waits without an emulator slot. No benchmark box was created.

The source file also contains unrelated pending directory/path work. Under
the explicit own-path commit rule, the source fix and its dependent new test
stay uncommitted in the shared tree with a minimal repair patch in this run.
Only this independently useful note is published. This records a passing local
repair, not a claim that the source repair has reached origin/main.
