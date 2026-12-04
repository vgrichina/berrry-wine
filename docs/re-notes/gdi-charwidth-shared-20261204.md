# GetCharWidth32A/W allocated shared INT output

Run: `20261204-refill-1025-gdi-charwidth-shared`.

Emulator guest Windows compatibility only. Equivalent coverage was searched
first: `test-char-width-mapping.cjs` exercises direct/sparse INT arrays and
stock-font literals, `test-gdi-public-seven.js` uses handler wrappers, and
`test-wat-gdi-fixed-stock-font.js` establishes stock cell dimensions. None
combines public compiled-x86 GetCharWidth32A/W with an allocated HEAP_SHARED
output. Existing shared text-extent and text-metric fixtures cover other APIs.

The focused test loads an authored PE, resolves GDI exports using public
LoadLibraryA/GetProcAddress, and executes x86 PUSH/CALL/RET sequences. One
compatible DC selects OEM_FIXED_FONT (stock index 10); both APIs query only
ASCII `A` (65 through 65). Each writes one four-byte signed INT into separate
linear and allocated HEAP_SHARED buffers. The independent expected width is
literal 8, from the bundled Terminal 8x12 asset contract in `fonts/README.md`
and the existing fixed-stock-font test, without consulting queried metrics or
the width implementation. This is not a universal Windows device-font width.

All four outputs must equal the literal and the shared output must match its
linear control. Each 36-byte allocation checks all 16 bytes before and after
the INT. An unrelated allocation, selected font, BOOL 1, stdcall ESP, stack
arguments/guards, EBX/ESI/EDI/EBP and released spans are checked. Cleanup restores
the original font, deletes the DC, frees the shared allocation, destroys its
heap, unloads the DLL reference and frees every fixture allocation. The stock
font remains system-owned.

The retained baseline passes all four cases (35 public x86 calls), with no
defect. Production remains read-only. The two width handlers, width helper,
character-width helper and shared DWORD store match committed HEAD; relevant
foreign source edits are retained as evidence and preserved in the checkout.
The mandatory locked build and focused rerun are recorded in the run folder.

Command: `node test/test-gdi-charwidth-shared.js [module.wasm]`.
Evidence: `scratch/runs/20261204-refill-1025-gdi-charwidth-shared/`.
No Wine reference, game/browser route, worker or Boat box was used. Final box
ID, state, expiry and stop receipt are null.
