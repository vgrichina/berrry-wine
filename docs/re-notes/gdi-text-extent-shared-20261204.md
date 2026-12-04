# GetTextExtentPoint32A/W shared SIZE output

Run: `20261204-refill-0954-gdi-text-extent-shared`.

This is emulator guest Win32 text-layout compatibility. Existing coverage was
inspected first: `test-wide-text-extent.js`, `test-wat-text-draw-extent.js`,
`test-gdi-text-measure-spacing.cjs`, font-input mapping tests and selected-font
lifetime coverage. None supplies equivalent public compiled-x86 A/W calls with
an allocated HEAP_SHARED SIZE output.

The focused fixture loads a tiny authored PE, resolves GDI exports publicly,
and executes x86 PUSH/CALL/RET sequences. It selects only OEM_FIXED_FONT and
measures the literal `Hi`, without rendering glyphs. Both encodings have a
process-linear control and an allocated HEAP_SHARED output. Each 40-byte buffer
has 16 guarded bytes before the eight-byte SIZE and 16 after it. Inputs,
selected font, stack arguments/guards, stdcall ESP and EBX/ESI/EDI/EBP are checked.
Negative-count calls also check failure return, unchanged shared output and
released spans. The selected stock font is restored; the DC, shared allocation,
heap, DLL reference and fixture allocations are released.

[Microsoft documents](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-gettextextentpoint32a)
a BOOL return, dimensions in SIZE, and use of the selected font. The independent
literal 16×12 expectation comes from two characters in the bundled Terminal
8×12 fixed cell documented in `fonts/README.md`; it is an emulator asset
contract, not a claim that every Windows OEM device font has these dimensions.
[OEM_FIXED_FONT is device dependent](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getstockobject).
No Wine reference or Windows VM measurement was used.

Baseline module `937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`
passes each encoding's linear control at 16×12, then throws
`ESHAREDHEAP_LINEAR_ACCESS` for its shared output. Separate finite baseline
scopes retain the A-first and W-first failures. The first baseline fixture
predated the finally cleanup; its process scope was closed. The final fixture
performs cleanup through finally, including on the W-first baseline failure.

Only `handle_GetTextExtentPoint32A` and `handle_GetTextExtentPoint32W` output
marshalling changes: gather eight bytes with `guest_span_in`, pass that span to
the existing measurement helper, write back on success, release on failure.
Text input, font measurement, selected-object guards and other handlers are
unchanged. All four success cases and two failure cases pass, including zero
span cursor/overflow. A second module compiled from committed WAT plus only
these two handler edits also passes. Existing public selected-font and
selected-bitmap lifetime tests pass against the candidate module.

The mandatory locked build initially failed the foreign storage callback-census
hash gate; its owner repaired that gate. Evidence retains the failed attempt
and the subsequent full build result. Production handler and dependent test
remain uncommitted because the handler file contains foreign uncommitted work;
the exact two-handler patch and new-test patch are retained in the run folder.
This independent note is the only published path. Reapply the handler patch
and add the test together when the shared handler work can be committed safely.
The handler-only patch uses zero context; apply it with `git apply --unidiff-zero`.
The full locked rebuild and final fixture both passed after the gate repair.

Command: `node test/test-gdi-text-extent-shared.js [module.wasm]`.
Evidence, module hashes, source diffs, supervisor receipts and final outcome
are in `scratch/runs/20261204-refill-0954-gdi-text-extent-shared/`.
No Boat box was created; box ID/state/expiry/stop receipt are null.
