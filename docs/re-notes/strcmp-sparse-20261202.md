# strcmp across sparse guest pages

2026-12-02; evidence: `scratch/runs/20261202-strcmp-sparse/`.
This task concerns guest runtime CRT comparison semantics in the Windows 98
emulator. It makes no game-progress or FPS claim.

The independently authored `test/test-strcmp-sparse.cjs` first ran on fresh
current source, before changing `handle_strcmp`. It resolves `strcmp` through
public GetProcAddress, verifies the registered thunk identity, and executes an
actual x86 caller: PUSH arguments, CALL the thunk, observe ESP, clean up the
cdecl arguments, and RET. Test-only WAT exports perform setup; none calls the
comparison handler.

Each operand has two separately committed adjacent guest pages, interleaved
with unrelated, nonzero physical pages. The fixture proves host adjacency
points into those unrelated pages. Its independent equal-string example is
`ABC\0` starting two bytes before the left page boundary, versus a string
wholly inside the right first page. Fresh old source returns **24**, instead
of zero: the wrong physical neighbor starts with `0x5b`, versus `C` (`0x43`).
The direct contiguous baseline returns zero. Register, stack and memory
preservation assertions pass before the failing equality assertion. This
establishes a strcmp defect separately from the prior strncmp/game evidence.
The expected assertion failure exits 1 and its native supervisor reports no
leaks. The closed failing runtime was not reused.

Only `handle_strcmp` changes: retain guest pointers and advance a byte index,
loading unsigned bytes with `$gl8` for each operand. The existing first
mismatch/NUL termination, byte-difference return and cdecl epilogue remain.
No strncmp, locale or other CRT implementation changes.

The unchanged test then passes **77 public x86 cdecl calls** on the fresh
repair. Coverage includes either or both operands crossing, equal and
unequal boundary strings, empty/prefix strings, NUL followed by differing
bytes, unsigned high-byte ordering, and direct contiguous comparisons.
Every call checks all six non-EAX/non-ESP registers, ESP both immediately
after the thunk and after caller cleanup, the actual CALL return address,
argument slots, stack guards, operand pages, unrelated physical neighbors,
direct data and caller machine code. Stack writes are confined to the twelve
bytes that PUSH/PUSH/CALL must write.

The final cases end at the last byte of a committed page. Both following
guest pages are inaccessible: production strict-unmapped mode 2 is enabled,
and deliberate guest-read negative controls trap for both pages. Comparisons
stop at NUL or a first mismatch without those traps. The two expected negative
controls account for exactly the two logged unmapped reads. Poisoned physical
neighbors additionally distinguish guest adjacency from host adjacency.

The fresh sealed old/new harness manifests contain 165 source/compiler/helper
inputs and identical setup-WAT identities; their only changed input is
`src/09a6-handlers-crt.wat`. The harness compiles from sealed input buffers and
verifies the manifest again before execution, including the module hash.
Old module SHA-256:
`24efa9527b67e7a1b501829688ced90e607da014d249156918910fe3c54936e9`.
New module SHA-256:
`3df01d6194d4fa7912c315b4514354d450217d241aeb9a4763d2ffa0aa947372`.
These are task-generated harness modules, not historical modules. Git plus
`before.patch`, the final relevant binary diff and owned new-file patches
preserve source recovery; no source-tree copy is retained.

Validation: new strcmp regression, existing `test/test-strncmp-sparse.cjs`
(67 calls), `test/test-crt-stricmp-mapping.cjs`, and
`test/test-crt-wcsncmp.js`, plus the full build under
`flock /tmp/wine-build.lock bash tools/build.sh`. Native receipts, compiler
facts, exact module/test/fixture hashes and publication receipts are retained
in the run directory; `result.json` is written last after publication and
closure. Every finite fixture runtime holds one global emulator slot.
All owned native scopes finish and are reaped without leaks.

No game media, downloads, snapshots, recordings, workers, Wine reference,
remote boxes or public deployment are involved. No automatic-review rejection
occurred. Box ID/state/expiry/create/delete/stop receipt are all null.
