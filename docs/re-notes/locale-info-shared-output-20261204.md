# GetLocaleInfoA/W scalar output in HEAP_SHARED

Run: `20261204-refill-1025-localeinfo-shared`. Emulator guest Windows
compatibility only; production files were read-only and locale policy was not
expanded.

Equivalent search found `test/test-locale-info-wat.js` and
`test/test-date-time-format.js`. Both call private WAT exports rather than
compiled x86 public exports, and neither allocates a HEAP_SHARED destination.

`test/test-locale-info-shared-output.js` loads an authored PE using the normal
compiled module. Its x86 calls resolve Kernel32 exports with GetProcAddress.
It configures one supported LCID (`0x0409`) and scalar (`LOCALE_SDECIMAL`,
`0x0e`) through public SetLocaleInfoA with the literal string `::`. Expected
outputs are independently authored bytes `3a 3a 00` and
`3a 00 3a 00 00 00`; the expected character count is literally three for both
spellings. Host locale and agreement between two output paths are not oracles.

Sixteen A/W queries cover ordinary and allocated HEAP_SHARED storage, exact
and larger capacities, an undersized buffer, and null-output size queries.
Every query checks both complete 96-byte allocations, including the unselected
allocation, spare capacity, all guards, and the complete configuration input.
All 33 public calls check exact stdcall cleanup, the full 4096-byte caller
stack, EBX/EBP/ESI/EDI, finite synchronous return, and zero active/overflow
guest spans. Shared allocation, heap and all guest allocations are released;
the fixture's registry is process-local and ends with its process.

The selected scalar output passes on the retained baseline module. The
mandatory locked build initially failed the callback-census gate for a foreign
edit to `lib/host-imports.js:host-file`; compilation was canceled. A retry
after that owner's repair reached the silent-stub inventory gate, which
another active owner's raster-status change had changed. Both failures are
retained without bypassing either gate. After both owners repaired their gates,
the final mandatory locked build passed, as did all sixteen queries on its
retained module. The relevant locale functions and registry backend
match committed source; unrelated edits in the shared checkout are preserved.
The test enters the default unit tier by filename convention.

An initial extra probe passed a non-null destination with zero capacity after
setting the override. It returned zero instead of the expected count of three;
the failure and clean process receipt are retained as `baseline.log` and
`baseline-scope/receipt.json`. The final test uses the conventional null-output
size query, which passes. This separate size-query edge remains unresolved;
no production repair or broader locale-policy claim is made here.

Reproduce: `node test/test-locale-info-shared-output.js [module.wasm]`, under a
free emulator slot and finite native supervision. The run directory retains
module identity, exact relevant Git diff, owned new-file patches, logs and
supervision receipts; `result.json` is written last.
