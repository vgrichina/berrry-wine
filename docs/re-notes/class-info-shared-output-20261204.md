# GetClassInfoA/W into allocated HEAP_SHARED WNDCLASS

Run: `20261204-refill-1104-classinfo-shared`.

This is emulator game window-class compatibility. The fixture executes authored
x86 against the compiled emulator and resolves public USER32 exports. It uses no
Wine or Windows reference run, game binary, real-user input, or external box.

`test/test-class-info-mapping.cjs` and `test/test-class-info-atom.cjs` were inspected
first. They test synthetic sparse mappings through dispatch wrappers, including
all structure splits, A/W and atom/name lookup. Neither allocates HEAP_SHARED or
calls the exports through compiled guest x86. No equivalent allocated shared-heap
coverage was found, so `test/test-class-info-shared-output.js` adds that regression.

The new fixture registers authored ANSI and Unicode classes. Each supplies style
`0x23`, 24 class-extra bytes, 48 window-extra bytes, the independently obtained EXE
instance `0x400000`, icon/cursor/brush metadata tokens `0x11223344`, `0x55667788`,
`0x99aabbcc`, and integer menu resource 71. Resource validity is outside this
round-trip test. No opaque pointer is invented: the procedure points to owned
`mov eax,0x12345678; ret 16` code, separately executed before registration, and the
class strings have independently authored literal bytes including their NULs.
Returned pointer identity and referent bytes are checked before the complete
40-byte output is compared with the literal structure.

Each registration is queried twice through both A/W exports, by corresponding
name and returned atom, into linear and actual `HeapCreate(HEAP_SHARED)` /
`HeapAlloc` output. `HeapSize` and `HeapValidate` verify allocation membership.
All 104 allocation bytes are compared, including 32 bytes on either side of the
40-byte WNDCLASS; the inactive output and an unrelated 73-byte shared allocation
must remain unchanged. Authored input structures, strings, and procedure code
also remain unchanged. Missing names and retired atoms return FALSE without
writing output. Outputs share the same saved metadata across A/W, name/atom,
repeat, and linear/shared cases. Saved string encoding follows the registration;
this test does not claim that cross-encoding queries transcode returned strings.

There are 48 queries and 79 authored x86 invocations: 78 public-export calls plus
the independent procedure check. Every invocation verifies exact stdcall cleanup,
EBX/EBP/ESI/EDI preservation, all 4096 stack bytes, and released guest spans.
Classes are unregistered, shared allocations freed, the heap destroyed, USER32
released with its unload yield serviced, guest allocations freed, and host audio
stopped. Cleanup also runs on assertion failure.

Initial result: PASS on module
`813c0710b2d7f53fc2eac136f0af3205d943bcd5dfba96faf73693932a1c098b`.
No class-info handler defect was found and production handlers remained read-only.
The two exact handlers, registration/unregistration and class-lookup helpers,
and scalar access helpers (19 functions total), plus the shared-heap host import,
were compared with HEAD and were identical. Unrelated shared-tree changes were
preserved.

The first existing-regression attempt and mandatory build failed during another
worker's active `GetScrollInfo` edit: undefined WAT function `guest_read32`.
That owner was notified on the board; this task did not edit their handler.
Two subsequent existing-regression compilations refused changed inputs during
compilation; one had already completed the mapping test successfully. The second
mandatory build failed the other worker's temporary `GetMenuStringA/W` census
drift. Both owners corrected their edits. These closed scopes and failure logs
are retained separately in the run.

Final verification: the mapping regression passed 6,423 calls (21,672 split and
22,872 control checks), and the atom regression passed 8,552 calls (33,024 split
and 34,608 control checks). The mandatory locked build passed. Its retained module
is `5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`;
all 152 compiler-input hashes matched the checkout when retained. The new fixture
also passed all 48 queries against this exact module. Publication and resource
closure receipts are recorded in the run's `result.json`.

Run the new regression with:

```sh
node test/test-class-info-shared-output.js
```

An optional first argument selects a retained compiled module. The tracked test
does not read run directories. Recovery uses the published Git commit, exact
relevant working-tree diff, compiler-input facts, and retained module in the run;
there are no source-tree copies or game-media bundles.
