# GetLogicalDriveStrings shared-output prerequisite check (2026-12-04)

Stopped before authoring `test/test-logical-drives-shared-output.js`: the
requested existing C-only VFS membership control is absent. Production remained
read-only; no drive-string function was claimed or changed.

`src/kernel32-exports.json` declares GetLogicalDriveStringsA/W; the API table
declares two-argument stdcall entries 1224 and 2962. This was static inspection,
not runtime GetProcAddress resolution. Existing allocated shared-output examples
include `test/test-volume-info-shared-output.js` and
`test/test-short-path-shared-output.js`, with actual HeapCreate(HEAP_SHARED),
HeapAlloc, validation and compiled x86 public calls. Existing drive tests are
`test/test-wat-drive-types.js` and `test/test-logical-drive-strings-mapping.cjs`;
neither supplies equivalent actual allocated HEAP_SHARED drive-string coverage.

The host `fs_logical_drive_mask` in `lib/host-imports.js` initializes its mask to
`0x0c` (C: and D:) and only adds letters from `vfs.driveTypes`. The existing
drive fixtures consequently use C:/D: as their baseline. Repository searches
found no separate explicit-membership fixture control that suppresses D:.

A finite host-only probe used the existing VirtualFS and createHostImports:
empty files, only directory `c:\`, cwd `c:\`, and driveTypes `[['c', 3]]`.
The actual mask was 12, rather than the requested 4. Guest-memory access was
configured to throw, and no emulator was instantiated. The probe passed its
assertion that this prerequisite is unavailable. It is not a failing
GetLogicalDriveStrings output or shared-memory reproduction.

The requested independent oracle would have been `C:\` followed by two NUL
characters: five TCHARs required, successful return four, five ANSI bytes or
ten UTF-16LE bytes. It was not substituted with a C:/D: oracle, and no host
mask override was invented. The current `$logical_drive_strings` helper already
uses gs8/gs16 stores; static inspection alone does not establish that allocated
shared output, guards, ABI, span lifetime or cleanup pass.

Evidence: `scratch/runs/20261204-refill-1150-logical-drives-shared/` contains the
probe, its log and finite supervisor receipt, inspected-module hash and retained
bytes, relevant source hashes/diffs, and this note's creation patch. No full
build or emulator tests ran because the task's prerequisite stop condition
applied before code authoring. No test file was created, no runtime output
claim was made, and foreign WIP was preserved. No Boat box was created; box ID,
state, expiry and stop receipt are null.
