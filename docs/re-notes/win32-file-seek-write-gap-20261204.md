# Public Win32 seek then write contract

Run: `20261204-refill-0944-win32-file-seek-write-gap`.
Fixture: `node test/test-win32-file-seek-write-gap.js [module.wasm]`.

This is Windows 98 emulator compatibility coverage for game save file I/O.
The original tiny PE calls loaded KERNEL32 IAT entries using guest x86; no
host files, overlay, game binaries or Windows/Wine reference execution.

## Contract

Create a new task-owned VFS file through CreateFileA, write seven asymmetric
bytes (including NUL), and verify cursor/size seven. SetFilePointer FILE_BEGIN
to 19 succeeds and leaves GetFileSize at seven. WriteFile of four asymmetric
bytes succeeds with count four; FILE_CURRENT reports 23 and GetFileSize
reports 23. Seek to zero and request 32 bytes: ReadFile returns 23, preserves
the entire original seven-byte prefix, and returns the exact four-byte suffix
at offset 19. A subsequent one-byte read returns success/count zero and leaves
the position at 23. Size queries and seeks check guarded high DWORD output;
read/write counts, read destination storage and write input have guards.
Every API call checks stdcall ESP, EBX/EBP/ESI/EDI preservation, bounded return
and zero outstanding guest spans. CloseHandle and DeleteFileA clean the file;
guest allocations, disk handles and audio context are also retired in finally.

## Gap semantics (separate from the asserted contract)

The twelve bytes at offsets [7,19) have **no byte-value oracle in this test**.
The current VFS implementation explicitly fills this gap with zero; that is
an implementation observation, not a measured Windows 98 reference result.
Current Microsoft [SetFilePointer documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-setfilepointer)
describes zero initialization. Historical descriptions vary (for example,
Microsoft's [Windows CE 3.0 page](https://learn.microsoft.com/en-us/previous-versions/ms961487(v=msdn.10))
describes intervening bytes as uninitialized); CE is not a Windows 98 oracle.
This bounded contract neither invents values for unspecified bytes nor claims
that the modern documented zero-fill guarantee is universally undefined.
The [file pointer documentation](https://learn.microsoft.com/en-us/windows/win32/fileio/file-pointers)
supports count-based cursor advance and successful zero-byte reads at EOF.

## Coverage inspection and result

Inspected existing tests first. `test-duplicate-handle.js` covers seek errors,
large/high-word cursor behavior and seeking without growth, but does not
perform this write/readback sequence. `test-generated-sparse-save.js` covers
public x86 sparse provider/overlay persistence, including extension and hole
reads, but also calls SetEndOfFile and does not establish this immediate
GetFileSize/FILE_CURRENT contract on a tiny in-memory file. Metadata-boundary,
CRT and ReadFile shared-count fixtures are complementary.

Both shipped modules pass: 18 public calls each, exact prefix/suffix,
position 23, size 23, guarded counts/outputs and cleanup. No production defect
was demonstrated; no production files were changed. Evidence, exact relevant
working-tree diffs, new-file patches and finite supervisor receipts live in the
run directory. The mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed; the focused fixture also passed on both retained rebuilt modules.
