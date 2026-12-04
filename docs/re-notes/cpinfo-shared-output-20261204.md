# GetCPInfo CP1252 allocated shared output

Run: `20261204-refill-1016-cpinfo-shared` (emulator guest compatibility only).

The existing `test-cpinfo-output-mapping.cjs` exercises public x86 calls with
direct, sparse, alias and remapped destinations; it never creates a HEAP_SHARED
allocation. `test-get-cp-info-validation.js`, `test-codepage-big5.js` and
`test-delphi-corpus-apis.js` cover code-page policy through private test exports.
None supplies the allocated-shared contract added here.

`node test/test-cpinfo-shared-output.js [module.wasm]` loads a small PE fixture
and executes compiled x86 PUSH/CALL/RET sequences through public Kernel32
GetModuleHandleA/GetProcAddress exports. It creates a HEAP_SHARED heap with
HeapCreate(0x04000000), obtains a validated 96-byte HeapAlloc allocation and
queries GetCPInfo(1252) into that allocation and a normal guest allocation.

[CPINFO's documented fields](https://learn.microsoft.com/en-us/windows/win32/api/winnls/ns-winnls-cpinfo)
are UINT MaxCharSize at +0, BYTE DefaultChar[2] at +4 and BYTE LeadByte[12]
at +6. Their occupied length is 18 bytes; four-byte x86 alignment gives
sizeof(CPINFO) = 20. The configured CP1252 contract is independently literal:
MaxCharSize 1, DefaultChar `{0x3f, 0}`, and twelve zero lead-byte bytes.
The test checks all 18 field bytes and preserves/checks the two padding bytes,
16 prefix bytes and complete remaining allocation suffix, plus the other
allocation. Padding preservation is the existing emulator contract, not a
claim that Windows specifies padding contents.

Both destinations require nonzero BOOL, unchanged last error, exact stdcall
stack cleanup and full stack guards, preserved EBX/EBP/ESI/EDI, finite synchronous
return, and zero guest-span cursor/overflow. Finally blocks free the shared
allocation, destroy its heap, release all harness guest allocations and stop
host audio; GetModuleHandleA does not acquire a DLL reference.

Baseline module SHA-256 and source revision are retained in the run evidence.
The linear control passed, then allocated shared output threw
`ESHAREDHEAP_LINEAR_ACCESS` in the bulk guest_memset initialization; cleanup
completed. The repair changes only GetCPInfo's 18-byte initialization for
shared destinations to authority-aware gs8 stores. Ordinary initialization,
validation, supported-page availability, UTF branches and subsequent SBCS/DBCS
field stores retain their existing behavior. No generic memory helper changes.

The focused test passes 22 public x86 calls on the repaired module; the original
validation test passes, and the original mapping regression passes 371,457
queries with zero mapping or control failures. The first mandatory build scope
expired while waiting for the build lock (no build child started); its failed
receipt is retained separately from the fresh build attempt.
The fresh `flock /tmp/wine-build.lock bash tools/build.sh` passes, and the final
focused test passes against its unchanged `d8903d11bcaf420a` module.

Evidence includes finite native-supervise receipts, module hashes, focused and
original validation logs, mandatory locked build log, exact relevant Git diff
and new-file patches. Final verification/publication details live in the run's
`result.json`, written after the other artifacts.
