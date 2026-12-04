# Main-module filename in allocated shared output

Run: `20261204-refill-0953-module-filename-shared-output`.

`test/test-module-filename-shared-output.js` establishes guest resource-location
compatibility through compiled x86 `CALL [IAT]` instructions and the ordinary
loader-patched public Kernel32 imports. Its tiny authored MiniPe fixture uses
launch metadata `Fixture\PathProbe.exe` on C:. The independent output oracle
is literally `C:\Fixture\PathProbe.exe`, NUL terminated, with return count 24
characters. Both A and W receive capacity 64 TCHARs, avoiding truncation and
Windows-version boundary behavior.

The four cases are A/W crossed with direct guest allocation and public
HeapCreate(HEAP_SHARED)/HeapAlloc allocation. HeapSize and HeapValidate confirm
the shared allocation. Guest byte accessors check all 160 allocation bytes,
including the leading guard, exact ANSI/UTF-16LE path and terminator, untouched
capacity, and trailing guard. Every public call checks the complete stack,
stdcall cleanup, EBX/ESI/EDI/EBP, bounded synchronous return and released spans.
Shared buffers are HeapFree'd, the heap is destroyed, and every direct guest
allocation is freed, including the generated call code and stack.

Inspection first covered `test-dynamic-module-filename.js`,
`test-exe-drive-path.js`, `test-kernel32-image.js`,
`test-loadlibrary-absolute-module-path.js`, and the repository-wide filename
call census. Those cover direct test exports, extracted handler fixtures,
dynamic modules, or other consumers; none supplies this allocated shared A/W
main-module literal output contract. The original dynamic-module test remains
unchanged. No dynamic-loading matrix, filesystem operation, game binary or
host mount is introduced.

All four cases passed against retained module SHA-256
`937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`.
No production defect was demonstrated and no production code was changed.
Evidence retains the exact tested module, relevant working-tree diff, owned
new-file patches, logs and finite native-supervisor receipts. Recover the
fixture from the tracked MiniPe recipe; no external binary download is needed.

Run the focused contract with `node test/test-module-filename-shared-output.js`
(optional first argument selects a retained WASM module), under a free emulator
slot. The mandatory locked build and unchanged dynamic-module regression are
recorded alongside the final focused run in the evidence directory.
