# GetFileSizeEx allocated shared output

Run: `20261204-refill-0955-file-size-ex-shared`.

This is emulator guest save/resource compatibility. Inspection found only the
private WAT-handler test in `test/test-delphi-corpus-apis.js` (300-byte file,
linear LARGE_INTEGER) and an export census; neither exercises public compiled
x86 with allocated HEAP_SHARED output.

`node test/test-file-size-ex-shared-output.js [module.wasm]` loads a tiny authored
PE and runs x86 calls through its loader-patched public KERNEL32 IAT. It creates
one task-owned VFS file with 13 literal bytes using CREATE_NEW and WriteFile,
sets its cursor to 5, and checks GetFileSizeEx against the literal eight bytes
`0d 00 00 00 00 00 00 00`. One linear control and one 24-byte allocation from
HeapCreate(HEAP_SHARED)/HeapAlloc each surround the output with eight guard bytes
on both sides. Both complete buffers must match; FILE_CURRENT queries before
and after each call must still return 5. All public calls check BOOL/results,
stdcall stack cleanup, EBX/EBP/ESI/EDI preservation, bounded synchronous return,
and zero outstanding guest spans. HeapSize/HeapValidate establish the allocated
shared authority. Finally blocks close/delete the file, free/destroy the shared
heap, and free the authored code and stack guest allocations.

The initial module SHA-256
`937fa105a1ec9daccb7b1db0d95e88de37e9eb00c454bdf16f58e4889057069a`
passes all 17 public calls. No GetFileSizeEx defect was demonstrated and no
production code was edited. This deliberately does not assert large-file,
invalid-handle, cross-page, or broad filesystem behavior.

Evidence retains finite native-supervisor receipts, test/build logs, the tested
module, exact relevant working-tree diff, and new-file patches. An optional
committed-filesystem-only probe failed to instantiate before guest execution:
that version lacks `fs_create_directory_error`, required by the current module.
It supplies no runtime result. An initial evidence launcher path typo was fixed
before it started any subprocess. The first mandatory locked build stopped at
the foreign storage callback-census gate before compilation; its failure is
retained separately from successful checks.

After the storage owner repaired its census review, the mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The focused test passed
again on the rebuilt module
`1fa3f6f662a7b6e8eb39efd6f349dbbac92159ab40045667630edfdc86c48cd1`;
`node test/test-delphi-corpus-apis.js` also passed. All six native scopes closed
with `leaked:false` (including the failed build and pre-execution probe), disk
samples stayed above 6 GiB, and no Boat box was created. The global evidence
checker reports historical unrelated bundles; this run's artifacts are local.
