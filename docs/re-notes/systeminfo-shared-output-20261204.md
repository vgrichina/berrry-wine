# GetSystemInfo allocated HEAP_SHARED output

Run: `20261204-refill-1010-systeminfo-shared`.

This is emulator guest initialization compatibility. The existing
`test/test-system-info-mapping.cjs` exercises direct/sparse page layouts and
`test/test-get-native-system-info.js` exercises dynamic resolution and the native
alias. Neither allocates a public `HEAP_SHARED` output. The new focused
`test/test-systeminfo-shared-output.js` supplies that missing contract, with
production source left read-only.

The test loads the authored x86 PE from `tools/kernel32-native-fixture.js` into
the shipped module, resolves actual public Kernel32 exports with guest
GetProcAddress calls, and executes compiled x86 PUSH/CALL/RET sequences. It
creates a shared heap with `HeapCreate(HEAP_SHARED, ...)`, allocates 96 bytes,
and checks HeapSize and HeapValidate. An ordinary allocation is the control.

The [documented SYSTEM_INFO layout](https://learn.microsoft.com/windows/win32/api/sysinfoapi/ns-sysinfoapi-system_info)
occupies 36 bytes on x86: a four-byte union, seven DWORD-sized fields (including
32-bit pointers and mask), then two WORDs. The destination starts 16 bytes into
each allocation. Two different initial byte patterns per allocation ensure all
36 bytes are written, including reserved bytes and the final revision WORD;
every surrounding byte is checked. Architecture is independently constrained
to INTEL (0), matching the fixture's I386 machine and this emulator's x86 model.
Page size is 4096, matching the independently documented guest page-table and
VirtualAlloc commitment unit in `docs/memory-map.md`. Other fields must agree
across control/repeat/shared outputs; they are not asserted to describe the
physical host CPU or copied from handler packing code.

Each public call checks the full caller stack, exact stdcall cleanup, EBX/EBP/
ESI/EDI preservation, bounded synchronous return and zero outstanding spans.
GetSystemInfo additionally preserves a seeded EAX (its return is void, not a
BOOL/HRESULT) and a seeded last error. Cleanup frees shared storage, destroys
the heap, frees every direct allocation and stops host audio if present.

The initial retained module passed 28 public x86 calls, including four complete
SYSTEM_INFO queries, with SHA-256
`25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`.
No production change is needed. The run folder retains the tested module,
focused/build logs, supervision receipts, source identity/diff and owned-file
patches. The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed,
and the focused test passed again against the resulting identical module.
Run locally after building with:

```sh
node test/test-systeminfo-shared-output.js
```

No game/browser route, Windows/Wine reference, benchmark box or deployment was
used. Runs take one free emulator slot with finite native supervision and a
6 GiB free-disk guard. Evidence stays below the 200 MiB reservation.
