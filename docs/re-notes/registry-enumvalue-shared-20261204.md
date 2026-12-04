# RegEnumValueA/W shared name and cells

Run: `20261204-refill-0954-registry-enumvalue-shared`.

This is emulator guest registry compatibility. Existing
`test/test-storage-registry.js` calls the host import with linear outputs;
the other registry WAT tests cover query/set/key enumeration, with no
equivalent public compiled-x86 allocated HEAP_SHARED value enumeration.

`test/test-registry-enumvalue-shared.js` loads the deterministic native PE
fixture and resolves public Advapi32 exports with guest GetProcAddress calls.
It creates one task-owned HKCU key and one ordinary `REG_SZ` named `MapName`
containing `Cove`, including its stored terminator. Four successful index-zero
enumerations cover A/W with linear name/cells, then A/W with allocated
HEAP_SHARED name/cells. The data output remains linear. This is deliberately
limited to successful enumeration; it adds no registry error/ordering matrix.

The literal oracle checks name length 7 characters excluding NUL, type 1,
and data byte counts 5 (A) / 10 (W). Entire guarded 64-byte allocations must
match, including all unused bytes. Every actual x86 CALL checks stdcall ESP,
the entire guarded stack and exact return address, EBX/ESI/EDI/EBP, and zero
outstanding/overflowed guest spans. Cleanup publicly deletes the value,
closes and deletes the key, frees shared allocations, destroys the shared
heap, and frees every test-owned guest allocation. Module handles are borrowed
with GetModuleHandleA and do not acquire a LoadLibrary reference.

The successful contract comes from Microsoft's
[RegEnumValueA documentation](https://learn.microsoft.com/en-us/windows/win32/api/winreg/nf-winreg-regenumvaluea):
name capacity uses characters, returned name length excludes the terminator,
data length uses bytes, and successful enumeration returns ERROR_SUCCESS.
Only ASCII text is used, avoiding encoding policy questions.

Baseline module SHA-256:
`937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`.
Both linear controls passed, but A/shared returned 234 despite capacity 8.
`lib/storage.js` used linear translation for the name-length cell, incorrectly
reading zero from the sparse address. Its `reg_enum_value` import now uses
existing guest read/write exports for the name and size/type cells, retaining
the previous host-only fallback. Generic helpers and other imports are untouched.
Shared data buffers are outside this task's coverage and fix.

The corrected fixture passes all four cases (34 public x86 calls including
setup/resolution/cleanup). The original storage registry test also passes.
The mandatory locked full build passes. The first build stopped at the
storage-file callback census hash; the accompanying feature review records
that the new scalar memory helpers are synchronous and retain no pointer or
callback. A fresh full build and public fixture both pass, with final module
SHA-256 `1fa3f6f662a7b6e8eb39efd6f349dbbac92159ab40045667630edfdc86c48cd1`.
The first exploratory run had a cleanup lookup error: RegDeleteKeyA was
requested from Kernel32. The fixture now resolves registry exports through
Advapi32; a separate fresh baseline reproduced the defect with cleanup intact.
Both failures and finite supervisor receipts remain in the run folder.

Evidence includes the exact relevant Git diff, owned new-file patches, logs,
module identity, resource receipts, and final build/publication results.
No games, browser route, Windows/Wine reference run, worker or Boat box is used.
