# TranslateCharsetInfo complete output mapping (2026-12-13)

Guest GDI/text compatibility engineering for the Windows 98 emulator. Evidence:
`scratch/runs/translatecharsetinfo-whole-output-mapping-20261213T5108/`.
The authored PE calls the public GDI import through its stdcall thunk and x86
interpreter. There is no original-game, browser, performance, native Windows,
Wine, Boat, deployment or CI-success claim.

The original module (`2de18837ae83f90e4d33b257f5a1bb319ebd051475db98d41107b08e4c14c4f0`)
zeros all 32 CHARSETINFO bytes correctly, but its subsequent four-byte shared
heap accesses require each DWORD to fit within one allocation. Six concrete
valid-RW cases fail: allocation cuts 1/2/3 inside ciCharset and 5/6/7 inside
ciACP. Every output byte and its guards is successfully written and read before
the API; all 32 zero writes complete before the failing overwrite. The cut
between fields, cuts 8/9/17/31 at or within the signature, ordinary output and
contained shared output pass. Discontinuous sparse backing already passes on
the original; this is a shared-allocation admission fix.

Only the two calls in `handle_TranslateCharsetInfo` change from `gs32` to the
unchanged `getcursorpos_store_long`. For shared scalars it checks four individual
bytes before writing any; ordinary/sparse outputs retain `gs32`. The existing
32-byte `gs8` zero loop remains byte-for-byte unchanged, followed by ciCharset,
then ciACP. NULL policy, source/flags handling, Western provider (charset 0,
ACP 1252 and zero signature), BOOL, LastError and stack cleanup are unchanged.
Neither GetTextCharsetInfo nor a global memory, allocator or font provider is
modified. The CP932 fixture repairs from f3379cee0 remain intact.

`test/test-translatecharset-whole-output-mapping.js` covers the full literal
32-byte structure with surrounding sentinels. It uses real HeapCreate/HeapAlloc
and VirtualAlloc operations, independent adjacent shared allocations, cuts
inside both DWORDs/between fields/within the signature, ordinary contiguous
page seams at the same cuts, and nonadjacent sparse
backing with all backing bytes and a physical-neighbor decoy checked. Actual
TIDs 1..16 run in two independent 512 MiB process memories, with two receiver
rejoins and eleven cross-process shared-output cases. Independent pairs hold
two emulator slots together. NULL and nine current source/flag controls preserve
LastError, the source and output guards.

The 20-process default suite separately exercises four missing shared-byte
prefixes, four injected scalar preflight refusals and pool-boundary cases.
The faulting scalar has no stores after a failed preflight; already completed
byte zeroing and earlier scalar operations remain. Since ciCharset is zero,
its completed prefix is additionally established by exact authority order.
This does **not** make the earlier byte loop DWORD-atomic. Its first missing
shared byte still faults after the preceding zero bytes, before any scalar
preflight. Read-only, unowned, missing sparse suffix, pool boundary and wrapping
outputs are separate emulator-policy controls, not positive RW or Windows
parity claims. In particular, zeroing can leave the shared pool through the
ordinary sentinel before a later shared scalar refuses its missing suffix.

Final validation uses Node v24.18.1, the locked full build, this complete suite
(127 counted cases and eleven ordered terminal modes), and thirteen focused
charset/GDI/font regressions plus the checked-load-PE gate. Candidate SHA-256:
`e329abd771c0bc07b62be0dd7441d671cae32e4e47506b7eeb2b80e235f5b93a`. Exact
reversion reproduces the original module byte-for-byte and its split failure.
Four selected mutants independently restore each old scalar, shorten zeroing
to eight bytes, or reverse scalar order; all fail their intended assertions.
Compiler inputs and the binary diff are reconciled: only this handler's code
body changes, and every non-code section is identical. The run contains exact
Git recovery patches, compiler facts, modules, native-supervisor receipts and
logs. Preliminary fixture expectation/preparation failures are retained and
disclosed separately from the final passing suite. CI remains unverified.
