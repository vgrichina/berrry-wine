# Public shared GetTextMetrics output

Run: `20261204-refill-0958-gdi-textmetrics-shared`.

`test/test-gdi-textmetrics-shared.js` loads a minimal PE, resolves GDI32
exports through public LoadLibraryA/GetProcAddress, and executes x86 PUSH/CALL/RET
through the normal compiler and stdcall thunks. A memory DC selects ordinary
OEM_FIXED_FONT (stock index 10); bitmap-only harness configuration maps this to
the bundled ANAKRON Terminal 8x12 CP437 strike described in fonts/README.md.
No physical font or external Windows/Wine reference is used.

The four queries cover linear and allocated HEAP_SHARED TEXTMETRICA/W outputs.
All 56/60 struct bytes, including the emulator's three padding bytes, match the
corresponding linear control. All documented fields also agree across A/W after
accounting for widened character fields. Literal height 12, average and maximum
width 8, and OEM_CHARSET 255 come from the independent bundled font configuration;
other values are differential checks, not independently established Windows
metrics. Padding equality is an emulator contract, not a Windows padding promise.
Every query checks patterned guards before and immediately after its exact struct.

Public calls check BOOL, stdcall ESP, stack arguments and guards, EBX/ESI/EDI/EBP,
and span release. The fixture restores the stock selection, deletes the DC,
frees and destroys its shared heap, unloads GDI32 (servicing its unload yield),
and frees all owned guest scratch/code allocations. No production change needed.

Prior coverage inspected: test-gdi-straddled-out-structs.js directly calls the
private A handler with manually mapped pages, not public compiled x86 allocated
shared A/W output; test-font-indirect-mapping.cjs observes A/W metrics in linear
buffers while varying LOGFONT inputs. Neither is equivalent to this contract.

Validation: initial fixture PASS; mandatory locked build PASS; same fixture on
the resulting module PASS. Evidence logs, module hashes, finite supervisor
receipts, relevant source diffs and owned-file patches are retained under the run.
Scope excludes GetTextExtentPoint32, GetObject, selected-object implementation,
PolyPolygon and a broader GDI/font matrix.
