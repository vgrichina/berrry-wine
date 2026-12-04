# GetNumberFormatA explicit format and allocated shared output

Run: `20261204-refill-1139-number-format-shared`.

This is Windows 98 game rendering/API compatibility work on the emulator.
All inputs are authored guest data; there is no real-user input capture.

The requested successful shared-output comparison cannot yet be established.
The public compiled-x86 calls return zero and `ERROR_CALL_NOT_IMPLEMENTED`
(120) for **both** the process-linear control and the actual allocated
`HEAP_SHARED` output. Neither output changes. This is a formatter prerequisite,
not evidence of an address-translation defect. Production remains read-only;
there is no handler claim or repair. Implementing custom formatting would go
beyond a narrow shared-buffer repair.

The existing `test/test-get-number-format.js` was inspected first. It invokes a
test-only WAT export directly, checks the default spelling `2.00`, and expects
custom formatting to fail with error 120. It does not create or allocate a
shared heap. The repository search found no equivalent public compiled-x86
`HeapCreate`/`HeapAlloc(HEAP_SHARED)` number-format coverage.

`test/test-number-format-shared-output.js` is one new regression fixture,
intentionally **uncommitted and failing** until the formatter prerequisite is
implemented. It uses the public `kernel32.dll` export obtained with
`LoadLibraryA`/`GetProcAddress` and real decoded x86 `CALL` instructions. It
calls `HeapCreate(0x04000000, 4096, 0)` and `HeapAlloc` for the shared output
and an unrelated shared allocation, checking their size and validity.

The sole numeric input is positive ASCII `1234.5`. LCID is fixed at `0x0409`,
flags are zero, and every 32-bit `NUMBERFMTA` member is initialized:

| Member | Value |
| --- | --- |
| NumDigits | 2 |
| LeadingZero | 1 |
| Grouping | 3 |
| lpDecimalSep | Authored `.` followed by NUL |
| lpThousandSep | Authored `,` followed by NUL |
| NegativeOrder | 1 (valid, irrelevant to the positive input) |

The independent oracle is ASCII `1,234.50` plus NUL and return count 9.
There are exactly two format calls, one per output class, with capacity 13
at offset 24 in distinct 64-byte allocations. No default locale, host
`Intl`, or output-derived oracle is used. See Microsoft's
[NUMBERFMTA definition](https://learn.microsoft.com/en-us/windows/win32/api/winnls/ns-winnls-numberfmta)
and [GetNumberFormatA contract](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getnumberformata).
These documents support the explicit format and flags; they are not a real
Windows 98 execution reference. No Wine reference was used.

Each call verifies the complete active allocation, complete inactive output,
all 73 unrelated shared bytes, all guarded source/separator/structure bytes,
the complete 4096-byte stack, exact stdcall cleanup, EBX/EBP/ESI/EDI, and zero
span cursor/overflow. Both failing calls run before the regression assertion
so their error codes can be compared. A `finally` block frees every shared
allocation, destroys the heap, releases the acquired DLL reference, restores
last error, frees guest allocations, and stops harness audio.

Evidence lives in `scratch/runs/20261204-refill-1139-number-format-shared/`:
the exact retained module and compiler facts, relevant Git diffs, new fixture
patch, logs and finite native-supervisor receipts. Reproduce the fixture with
`node test/test-number-format-shared-output.js` against the normal build, or
pass the retained module as its only argument. Take one free emulator slot
before running it. The fixture does not read the evidence directory itself.

Validation:

- The new fixture fails on both the retained initial module and the final
  build, with the same two zero/error-120 results. The final execution made
  32 public compiled-x86 calls including cleanup. All guard, stdcall,
  nonvolatile, span and resource checks passed; the expected formatting did
  not. This is not a successful output-comparison result.
- The unchanged original `node test/test-get-number-format.js` passes its
  existing default-copy and explicitly unsupported-format expectations.
- `flock /tmp/wine-build.lock bash tools/build.sh` passes. Its wall-time
  warning is informational. The final retained module SHA-256 is
  `5213f20195b3f8f0caa955d405f53d2286785d4262947a22d6b72ed7733a2b91`;
  all 152 compiler input hashes matched the checkout when retained. The
  number-format handler matches HEAD; other workers' changes are present
  elsewhere and remain untouched. Initial module provenance has two
  later-changed input files, recorded in `baseline-provenance.json`.
- Four finite native-supervised scopes close without tracked process leaks:
  initial fixture exit 1, original test exit 0, build exit 0, final fixture
  exit 1. Each fixture holds one free weighted emulator slot, and none is
  held while waiting for the build lock. A runner setup failed before any
  scope launched because its supervisor import had one excess parent
  directory; the path was corrected before the initial fixture.

Only this independently ready note is committed and published. The failing
test remains persistent uncommitted WIP, with its exact new-file patch in the
run. No custom formatter, fallback oracle, locale-default substitution, or
literal-special-case production implementation was added.

No game/browser route, worker, external box, performance measurement or
deployment is part of this task. All box ID/state/expiry/create/stop-receipt
fields are null. Evidence remains under the task's 64 MiB reservation and
sampled free space remains above 6 GiB. Resource receipts, final publication
identity and containment checks are recorded in the run's `result.json`.
