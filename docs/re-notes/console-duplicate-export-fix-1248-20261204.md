# Console input fixture duplicate export (2026-12-04)

This task fixes an authored test fixture for emulated Windows guest input
compatibility; it never captures real-user input. Production was read-only.

`test/render-helper.js` compiles the canonical runtime through
`test/render-artifact.js`, `test/compile-src.js` and `tools/watx-closure.js`.
The fixture appends its extra WAT to `13-exports.wat`. The current generated
`09b2-dispatch-table.generated.wat` already exports `test_call_CloseHandle`.
`tools/protected-writer-entries.js` rejects a repeated export name while
protecting the closure, before host setup, WebAssembly memory creation or
runtime assertions. One bounded reproduction exited 1 with exactly
`duplicate protected export test_call_CloseHandle`.

Only the console fixture's wrapper export is renamed to
`test_close_console_alias`, with its two calls updated. Its one-i32-argument,
one-i32-result signature, six-argument handler invocation, saved/restored ESP
and EAX return are unchanged. The production export, compiler protection and
all assertions remain unchanged. The fixture still closes both independently
duplicated stdin aliases and verifies stale aliases cannot flush input while
the second alias and original stdin remain usable.

Existing input validation, record/count boundary and lifecycle tests supply
coverage; no duplicate test matrix is added. Record boundary tests compare the
full 60-byte payload (preserving INPUT_RECORD padding), both adjacent guards,
and an unrelated 4096-byte page across sparse mappings. Count boundary tests
compare the entire DWORD and adjacent guards. Those tests and input validation
check stdcall stack effects; the renamed wrapper intentionally restores ESP
and does not itself assert the handler's stack effect. The original queue test
checks selected record fields, not every output byte. The alias handles are
explicitly closed; harness heap/window state lasts until process exit. There
is no additional heap-leak or real Windows reference claim.

Evidence: `scratch/runs/20261204-refill-1248-console-duplicate-export-fix/`.
Finite test and locked-build results, exact limitations, source changes and
publication receipts are recorded there, with `result.json` written last.

Validation passed: `test-console-input.js`, `test-console-input-validation.js`,
`test-console-record-boundaries.js`, `test-console-count-boundaries.js`,
`test-console-lifecycle-ctrl.js`, `test-free-console.js` and
`test-console-cp-attachment.js` (all under `test/`, each bounded to 75 seconds,
one emulator slot at a time). The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed under a 240-second
outer bound after all emulator slots were released. These results cover the
shared current tree, including foreign production WIP; only the fixture rename
and this note belong to this change. No game route or browser capture was run.
