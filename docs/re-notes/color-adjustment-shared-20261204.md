# GetColorAdjustment: actual allocated shared output, 2026-12-04

Run: `20261204-refill-1125-color-adjustment-shared`.

Added `test/test-color-adjustment-shared-output.js` for Windows 98 game
rendering/API compatibility. Production stayed read-only; no defect reproduced.
Guest instructions and API calls are emulated, with no real-user input capture.

Existing `test-wat-gdi-callback-state.js` uses handler wrappers.
`test-color-adjustment-mapping.cjs` exercises dispatch wrappers and synthetic
virtual mappings, not compiled x86 with actual HeapCreate/HeapAlloc HEAP_SHARED.
Neither supplies equivalent coverage, so the narrow new fixture was warranted.

The test loads the existing minimal PE fixture, resolves public GDI32 exports
through GetProcAddress, and executes compiled x86 PUSH/CALL/RET sequences.
HeapCreate uses HEAP_SHARED (0x04000000); HeapAlloc creates an 88-byte destination
and a separate 73-byte decoy. Public HeapSize/HeapValidate check both allocations.
The output starts 32 bytes into the destination, leaving 64 guard bytes in total.
A separately allocated 88-byte linear destination provides the control.

One literal full 24-byte COLORADJUSTMENT is authored in documented field order:
size 24, flags 0, illuminant D65 (6), red/green/blue gamma 2500/12345/64882,
reference black/white 1337/8363, contrast -99, brightness 83, colorfulness -43,
red-green tint 19. Its bytes are
`180000000600c409393072fd3905ab209dff5300d5ff1300`.
The independent expected bytes are checked for each destination before checking
agreement. This is one value, not a validation or mapping matrix.

Contract sources: Microsoft documents the [structure and member ranges](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-coloradjustment),
[setter](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setcoloradjustment),
and [getter](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcoloradjustment).
The current pages list Windows 2000 minimum support; this fixture tests Wine
Assembly's intended compatibility and makes no Windows 98 reference-run claim.

Both literal readbacks passed. The complete active/inactive allocations, setter
input, unrelated shared allocation and original-state buffer were checked.
Each public call checks the full stack outside its permitted argument/return
slots, argument preservation, stdcall ESP, EBX/ESI/EDI/EBP and released spans.
SaveDC/RestoreDC restores the original adjustment, verified by public readback.
Finally closes the owned DC, both heap allocations, heap, DLL reference and all
55 guest allocations, including generated code. Final span cursor and overflow
count are zero. There were 36 public calls including cleanup.

Validation: `node --check test/test-color-adjustment-shared-output.js`, test-tier
membership, the focused fixture, and mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The fixture used one
free weighted emulator flock under finite native supervision. Both native scopes
exited zero with `leaked:false`; no emulator slot was held while waiting to build.

Tested module SHA-256:
`830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`.
The evidence retains the exact module, compiler facts, relevant working-tree
binary diff, owned new-file patches, logs and process receipts. Of 152 compiler
inputs, 151 still matched at capture: another worker changed
`09a4-handlers-gdi.wat` after compilation while repairing GetFontData. Relevant
color, DC, heap and span functions were compared individually with HEAD; see
`target-function-comparison.json`. Foreign WIP was preserved. The complete
mixed-tree patch is capture-time provenance, not an assertion that the changed
unrelated file matches the tested module. No source tree was copied.

Limits: no Windows VM/Wine reference, browser/game route, image adjustment
rendering, performance result, alternate struct values, shared setter input,
invalid handles, or boundary-crossing output acceptance is claimed. No Boat box
was created; box ID/state/expiry/create/stop receipt are all null. Evidence stays
under the task's 64 MiB reservation and sampled /home free space exceeded 6 GiB.
