# GetTempFileNameA/W allocated HEAP_SHARED output (2026-12-04)

Run: `20261204-refill-1046-tempfilename-shared`.
This is Windows emulator temporary-file compatibility for games. No game
binary, native Wine reference, browser route or benchmark box was needed.

The new `test/test-temp-file-name-shared-output.js` loads an authored MiniPe
and executes public KERNEL32 IAT calls through compiled x86. It creates the
virtual directory `C:\TempSharedOwned`, then supplies `C:\TempSharedOwned\`,
prefix `WaS` and fixed nonzero `uUnique=0x1234`. The independent literal oracle
is `C:\TempSharedOwned\WaS1234.tmp`, in ANSI bytes or UTF-16LE, including NUL.
The existing emulator suffix spelling is preserved.

Each A/W variant has a linear control and a real 552-byte HEAP_SHARED
allocation, obtained using public HeapCreate/HeapAlloc and checked with
HeapSize/HeapValidate. Sixteen leading bytes and every byte after the NUL
must remain unchanged, as must the other allocation and both input strings.
The fixture checks the return value `0x1234`, exact stdcall stack restoration,
EBX/EBP/ESI/EDI preservation, synchronous bounded return and released spans.
GetFileAttributesA reports the named file absent before and after each query;
the entire VFS file/directory membership and generated-name counter remain
unchanged. This matches the documented fixed-nonzero no-file-creation contract:
[Microsoft GetTempFileNameA documentation](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-gettempfilenamea).
There are no random-name, zero-unique, long-prefix or invalid-buffer expectations.

Existing coverage was read first: `test-win16-temp-file.js` checks Win16
KERNEL.97/Pascal stack cleanup and a fixed name; `test-filesystem-output-boundaries.js`
checks noncontiguous sparse find-data/string output and notifications;
`test-vfs.js` checks filesystem contracts. None covered public A/W output
into allocated HEAP_SHARED memory.

Both baseline variants passed their linear control but threw
`ESHAREDHEAP_LINEAR_ACCESS` for shared output in `notifyGuestWrite`, reached
through `writeStrA`/`writeStrW`. Each failed scope completed cleanup. The
baseline module SHA-256 was
`fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`.
The narrow repair changes only the `fs_get_temp_file_name` host import:
when guest authority is available, write encoded bytes (including NUL)
through `guest_write8`, following the nearby directory helper. Lightweight
hosts retain the existing writer fallback. Name generation and WAT handlers
are unchanged. The repaired baseline module passes all four cases, 17 public
calls, with complete heap/directory/guest-allocation/host-handle cleanup.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh`, the
new regression, existing Win16 temp-file test, filesystem output-boundary
test and VFS suite (46 cases). Exact logs, supervision receipts, module and
fixture hashes, relevant Git diff, minimal implementation patch and owned
new-file patches are retained under the run directory. `result.json` records
the final build and resource closure.

The final locked-build module SHA-256 is
`e80c2ca515a2ecf437142ac789220224de5a4333fc9b77127072a86ccdda6ab5`;
its fresh regression also passes all 17 calls. Both retained baseline
failures, repaired-baseline success, original-test scope, build and final
scope have finite supervision receipts with `leaked:false`.

The filesystem source contains unrelated foreign edits. The narrow repair and
its dependent new regression remain tested, uncommitted WIP in the shared
tree; do not commit that mixed source file wholesale. Only this independent
note is published. The run's `implementation.patch` isolates the owned change
and passes `git apply --reverse --check` against the working tree.
