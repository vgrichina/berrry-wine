# MCI length string into allocated HEAP_SHARED (2026-12-04)

Stopped before runtime: actual /home available space fell to 6,428,069,888 bytes,
below the required 6 GiB (6,442,450,944 bytes). No original test, guest fixture,
or build was executed. There is no reproduced defect and no production edit.
Shared activity caused the observed floor breach; no foreign files were cleaned.

Inspected first: `mci-valid-wave-layout-20261204.md`, the WAVE fixture and length
checks in `test-midi-mci.js`, `test-mci-compound-element.js`, and
`test-mci-status-options.js`. The valid-layout investigation checks parser and
sample layouts with host imports, not a public allocated shared output.
`test-wide-api.js` checks ANSI/wide string mapping, character capacity and zero
capacity, substituting a host parser response. The status-options test checks
actual host length strings, truncation, terminators, unchanged surrounding memory
and return zero. No equivalent allocated HEAP_SHARED length-string case was found
in the inspected tests. This is inspection, not a fresh passing test result.

The new `test/test-mci-length-shared-output.js` is uncommitted, syntax checked only.
It prepares one authored silent mono PCM16 RIFF/WAVE: 1000 frames at 8000 Hz,
2044 file bytes. Its intended oracle is independent literal bytes `31 32 35 00`
(125 milliseconds and NUL), capacity four including NUL, MCIERR zero rather than
a returned character count. It uses public compiled x86 calls, HeapCreate with
HEAP_SHARED and HeapAlloc, a linear control, full allocation/inactive/unrelated
buffer guards, stack guards, stdcall/nonvolatile checks, span checks and finally
cleanup. It requests `set tiny125 time format milliseconds`; source inspection
shows the string parser processes that setting only for CD audio, while waveaudio
already defaults to milliseconds. The unrun fixture does not establish that an
explicit waveaudio format change is implemented. No playback is requested.

Production `mci_send_string` in `src/09a7-handlers-dispatch.wat` translates the
ANSI output through g2w before calling the host parser. Host `_writeStrA` limits
characters to capacity minus one and appends NUL. These source observations do
not prove allocated shared output or ABI correctness. No output handler ownership
was claimed, and no handler was changed.

Evidence: `scratch/runs/20261204-refill-1239-mci-length-shared/` contains the exact
initial Git identity, relevant source/test hashes and binary diff, the unrun module
reference/hash, and reverse-checked patches of the two owned new files. No module
copy was made and no tested module is claimed. The test stays uncommitted because
runtime and mandatory build checks were unavailable. This independent note records
the limitation. Foreign WIP remains in place. No emulator slot, browser, game,
worker, Wine reference, host clock experiment or Boat box was used. All box fields
are null. No compatibility or performance conclusion follows from this stop.
