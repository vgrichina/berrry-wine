# GetSystemDirectory A/W allocated shared output — 2026-12-04

Run: `20261204-refill-1046-systemdirectory-shared`.

This is emulator resource-path compatibility. No production defect reproduced;
no production files were changed by this task.

`test/test-system-directory-mapping.cjs` was inspected first. It allocates
VirtualAlloc mappings, page aliases and a guest-linear control, but never calls
HeapCreate or HeapAlloc and does not exercise allocated HEAP_SHARED authority.

The new `test/test-system-directory-shared-output.js` loads an authored PE,
resolves KERNEL32 exports with public GetProcAddress, verifies each tested
SystemDirectory address against the module's named PE export and thunk ID, then
executes authored x86 PUSH/CALL/RET code through the normal interpreter.
HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate establish real
allocated shared destinations and an unrelated shared decoy. A separate
guest-linear allocation is the control.

The independent literal oracle is `C:\WINDOWS\SYSTEM` including its A/W NUL:
18 ANSI bytes or 36 UTF-16LE bytes. Each API/destination combination tests exact
18-TCHAR capacity, larger 32-TCHAR capacity and every short capacity 0 through
17. Success returns 17 TCHARs; short queries return 18. The fixture compares
the entire 128-byte destination, including all bytes before/after the string,
the other destination and the entire 80-byte unrelated shared allocation.

[Microsoft's GetSystemDirectoryW contract](https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/nf-sysinfoapi-getsystemdirectoryw)
documents TCHAR capacities, success counts excluding NUL and insufficient-size
counts including NUL. The existing emulator's additional short-buffer no-write
policy is pinned explicitly; the Microsoft page does not specify short-buffer
contents. This test makes no claim to a real Windows reference run.

Every public call checks bounded return, exact stdcall ESP cleanup, the entire
4096-byte stack with arguments/return address, EBX/ESI/EDI/EBP preservation,
and zero outstanding/overflowed guest spans. Cleanup validates and frees both
shared allocations, destroys the shared heap, and frees every guest allocation.
Both finite supervised executions exited zero without tracked leaks.

Results: **80 queries, 101 public compiled-x86 calls PASS** on baseline and final
module SHA-256 `fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`.
`flock /tmp/wine-build.lock bash tools/build.sh` passed; test-tier validation
passed. The final fixture adds explicit named-export/thunk checks after the
initial baseline pass. All 14 relevant WAT function pins match HEAD, including
the exact SystemDirectory helpers, guest byte/word authority stores and heap
handlers. Concurrent foreign source changes were preserved.

The SystemDirectory handlers call `$get_fixed_windows_directory` directly,
which uses `$gs8`/`$gs16`; these dispatch shared addresses to host shared-heap
authority. `lib/filesystem.js` has `fs_get_current_directory`, but no associated
GetSystemDirectory import on this route. No filesystem repair is needed.

Reproduce after building:

```sh
node test/test-system-directory-shared-output.js
```

Runtime verification used one free weighted emulator flock and a finite native
supervisor per execution. The mandatory build ran outside the emulator slot.
Evidence, exact relevant Git diffs, new-file patches, source pins, receipts and
tested modules are retained under the run directory. No game/browser route,
Wine, worker, benchmark box or deployment was used. Box ID/state/expiry and
stop receipt are all null.
