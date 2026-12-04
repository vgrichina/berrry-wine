# RegEnumKeyEx shared output prerequisite — 2026-12-04

Wine Assembly Windows 98 emulator API compatibility investigation. Production
was read only; active registry/profile writer work was preserved.

The requested bounded fixture was one unique temporary parent with exactly one
child `Az7_qP`, comparing actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` name
and count allocations against linear allocations through public compiled x86
`RegEnumKeyExA/W` calls. The intended oracle was literal name bytes, terminating
NUL and count 6, with optional class/time outputs NULL.

Inspection found a missing prerequisite: `RegEnumKeyExW` has no API-table entry,
public export or handler. `RegEnumKeyExA` exists in `src/api_table.json`,
`src/kernel32-exports.json` and `src/09a1-comctl-handlers.wat`. The existing
`RegEnumKeyW` in `src/09a7d-handlers-shell-file.wat` takes a scalar capacity,
not the required count pointer, and cannot substitute for the requested API.
No broad API was implemented.

Equivalent tests were inspected before deciding against authoring a fixture:
`test/test-reg-enum-key-ex-wat.js` covers ANSI enumeration and metadata using
injected WAT wrappers and linear buffers. It does not cover public x86 calls,
actual shared allocations or the wide Ex API. The allocated shared-output
fixtures `test/test-registry-enumvalue-shared.js` and
`test/test-registry-queryvalue-shared.js`, plus the backend enumeration in
`test/test-storage-registry.js`, were also inspected. The backend
`lib/storage.js` `reg_enum_key` uses the actively edited common string writers;
this investigation makes no claim about their shared-output behavior.

Per the unsupported-prerequisite stop condition, no new test file, temporary
registry keys, heap allocations, DLL references or guest runtime were created.
There is no reproduced enumkey output defect and no production helper claim or
repair. Allocation/inactive-buffer/stack guards, ABI, span and resource cleanup
are unverified at runtime; no cleanup was needed for this static inspection.
Full build and runtime tests were not run because this is an independent
documentation-only finding, with the requested runtime scope stopped before
fixture creation. No code commit is made.

Evidence: `scratch/runs/20261204-refill-1200-registry-enumkey-shared/` contains
the exact inspected Git identity, relevant source diff, inspected-file hashes
and API-table assertions in `inspection.json`, and this new-file patch.
The tested module is NULL. No Boat box was created; box ID, state, expiry,
create time and stop receipt are NULL.
