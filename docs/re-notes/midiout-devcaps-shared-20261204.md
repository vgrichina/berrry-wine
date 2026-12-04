# MIDI output caps in an allocated shared heap

Run: `20261204-refill-1054-midiout-devcaps-shared`.

This is Windows 98 emulator game-audio compatibility work. The fixture executes
authored x86 calls through the public WinMM and Kernel32 exports. No game media,
Wine reference, Windows oracle, browser route or benchmark box is involved.

## Existing coverage and actual API surface

`test/test-midi-caps-output-mapping.cjs` covers `midiOutGetDevCapsA` with synthetic
VirtualAlloc mappings, page phases, aliases, sizes and direct dispatcher calls.
It does not allocate a `HEAP_SHARED` heap or execute the caller through x86.
There was no equivalent allocated shared-heap regression.

Header member order was checked against Microsoft's
[MIDIOUTCAPSA](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-midioutcapsa)
and [MIDIOUTCAPSW](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/ns-mmeapi-midioutcapsw)
declarations. The 32-element name uses CHAR for A and WCHAR for W; this gives
52-byte and 84-byte structures under the Win32 ABI. These are layout references,
not an observed Windows run or a source for the emulator's device values.

The actual host's `midi_num_devs` reports one device. The A handler's current
52-byte MIDIOUTCAPSA record contains manufacturer and product WORDs 1, driver
version 0, an empty 32-byte name, technology WORD 1 (`MOD_MIDIPORT`), and zero
voices, notes, channel mask, padding and support. These are literal emulator
values, not a claim about a Windows synthesizer's capabilities. In particular,
the host synthesizes MIDI, but the existing caps record advertises MIDIPORT.

The public `GetProcAddress(winmm, "midiOutGetDevCapsW")` probe returns NULL.
There is no W handler/table entry and no configurable device-name import in
`lib/host-audio.js`. Thus this task cannot truthfully claim W output coverage or
nonempty configured A/W name bytes. An 84-byte MIDIOUTCAPSW oracle is not
fabricated, and W is never redirected to A. Those API gaps remain unresolved.

## Demonstrated defect and narrow repair

The retained baseline module SHA-256 is
`b756ec346c13568a3c4af1a51b6785660f23aac5e3e4e29030494003fc6cd48d`.
Its public compiled-x86 A call passes with a linear output; the same call on
an actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` buffer throws
`ESHAREDHEAP_LINEAR_ACCESS`. The original clear calls `guest_memset`, whose
linear translation is forbidden for authority-owned shared-heap bytes. The
failure scope still frees both allocations, destroys the heap, releases WinMM,
frees fixture allocations and exits without tracked process leaks.

The repair changes only `handle_midiOutGetDevCapsA`: shared-heap output is
cleared with the existing authority-aware `gs8` stores. Other destinations keep
the existing clear. The subsequent three WORD stores, device selection,
MMRESULT, clear length and existing short-buffer policy stay intact. No host
audio import or generic memory helper changes are needed.

The source file contains unrelated foreign mmio and palette WIP. The source
repair and its dependent new test remain **uncommitted**, with the narrow
reverse-checked `implementation.patch` and new-file patch retained in the run.
Only this independently reviewable note is published. Do not treat publication
of this note as publication of the implementation.

## Regression contract

`test/test-midiout-devcaps-shared.js` loads the deterministic PE fixture and
resolves exports through compiled x86 `GetProcAddress` calls. It uses the real
host device-count import. Device 0, MIDI_MAPPER and invalid device 1 are checked
with two poison patterns, exact 52-byte and larger 64-byte capacities, linear
and actual allocated shared outputs, and independent null-output controls.

Every call checks the full 4096-byte stack frame, stdcall ESP cleanup,
nonvolatile registers and zero outstanding guest spans. Every output query
compares the complete 160-byte allocation, all output bytes and surrounding
guards, the inactive output allocation, and an unrelated 73-byte shared
allocation. HeapSize/HeapValidate establish allocation identity, and final
cleanup frees allocations, destroys the heap and releases WinMM.

Validation results and exact build identity are recorded with the retained
logs, supervisor receipts, compiler facts and `result.json` in the run folder.

- Repaired fixture: **PASS**, 27 queries / 52 public x86 calls including
  cleanup. Retained module SHA-256:
  `b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`.
  All 152 captured compiler input hashes match the checked working tree.
- Original mapping fixture: **PASS**, 210100 queries / 210112 calls,
  zero mapping or control failures. Preparation and execution were separate;
  the initial preparation used an invalid relative artifact path and failed
  before instantiation. Corrected preparation and the actual test passed.
- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: **PASS**;
  test-tier membership check: **PASS**. The build's wall-time warning was
  nonfatal; no budget or policy ratchets were changed.
- Seven finite supervisor scopes closed with `leaked:false`. The baseline
  reproduction and first preparation exited 1; the other five exited 0.
  The sampled minimum free space across these scopes exceeded 6 GiB.
  Evidence stays below the 200 MiB reservation. No Boat box was created.
- The repository-wide evidence checker reports 176 pre-existing errors in
  other runs; none belongs to this run. This fixture has no corpus candidate
  and is not attached to an unrelated game's dashboard entry.

Recovery: the recorded base commit plus `relevant.diff` describes the tested
dirty source, `test.patch` retains the new fixture, and `implementation.patch`
isolates this task's handler change from foreign source WIP. The baseline and
repaired modules, their binary diff, original mapping artifact and metadata,
compiler facts, logs and receipts are retained under the run ID. No source
tree or game media was copied.
