# GetCurrentDirectory A/W shared output

Run: `20261204-refill-0954-current-directory-shared`.

This is guest filesystem compatibility in the Windows emulator. Existing
`test/test-filesystem-output-boundaries.js` exercises sparse output through
the host import directly, without compiled x86 public calls or allocated
HEAP_SHARED memory. No equivalent public sparse coverage was found.

`test/test-current-directory-shared-output.js` resolves the public Kernel32
exports and executes literal x86 PUSH/CALL/RET sequences. One task-local
in-memory guest CWD is `c:\taskcwd\`; the independent output oracle is
`c:\taskcwd`, ten TCHARs plus NUL, with capacity eleven. A/W linear controls
precede allocated HEAP_SHARED output. Every call checks the full guarded stack,
stdcall cleanup, EBX/ESI/EDI/EBP and released guest spans. Both output allocations
are checked byte for byte, including prefix, terminator and unused capacity.
HeapAlloc/HeapSize/HeapValidate establish the shared allocation; HeapFree,
HeapDestroy and guest_free release owned allocations, and finally restores the
isolated guest CWD. No host directory change, game, path matrix or Wine reference
is involved. These APIs return DWORD character counts, not HRESULTs.

The baseline passed both linear calls, then public shared A threw
`ESHAREDHEAP_LINEAR_ACCESS` in `notifyGuestWrite` via `writeStrA`. The minimum
repair changes only `lib/filesystem.js`'s `fs_get_current_directory` import:
write through the existing `guest_write8` authority when available, preserving
the prior writer fallback, A codepage encoding, UTF-16 units and count. It follows
the adjacent GetFullPathName output repair without changing that worker's code
or generic string helpers. Buffer sizing semantics beyond this sufficient-buffer
case are outside this task.

The repaired public test passes four literal output cases, nineteen public calls,
guards, ABI, span and resource checks. The original filesystem boundary test and
all 46 VFS tests pass. A separate committed-filesystem isolation attempt failed
before execution: the current Wasm requires foreign `fs_create_directory_error`,
absent from that committed filesystem. That scope was closed and retained; it
does not establish independent runtime validation against committed production.
The mandatory locked full build also passed.

Production and its dependent new test remain uncommitted because filesystem.js
contains foreign create/remove/MoveFile/fullpath changes and explicit-path commits
must preserve their ownership. The standalone note is independently publishable.
The run retains the exact filesystem Git diff, the import-only patch, owned
new-file patches, baseline module/hash, finite supervision receipts and logs.
No Boat box was created; box ID, state, expiry and stop receipt are null.
