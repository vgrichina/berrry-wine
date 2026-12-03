# Keyboard extraction fixture dependency review (2026-12-03)

Reviewed `5eb293959a872f77ae9336d933001dd7ee6ba8a5` against current
production and related tests. Run:
`scratch/runs/20261203-keyboard-snapshot-fixture-dependency-code-review/`.
This concerns emulated Windows keyboard compatibility for original games.

## Finding: reset assertions miss two keyboard state words

`test/test-keyboard-state-snapshot-contract.cjs` extracts and exports
`input_sync_keyboard_reset` but never invokes it. The related
`test/test-keyboard-thread-toggle-state.cjs:104` resets after setting all 256
bytes to `0x81`, then checks only VK 20, 21, 144 and 145. Those occupy
`input_sync_keys0` and `input_sync_keys2`; no post-reset observation checks
words 1 or 3. Subsequent setter calls replace the table before later checks.

A finite JS probe executed that exact existing reset assertion body against
supplied API responses: a cleared table passed, and tables with stale down
bits at VK 65 or VK 193 also passed. A stale toggle at VK 20 failed as a
positive control. This reproduces assertion insensitivity, without executing
or modeling the WAT implementation. Removing either word-1 or word-3 clear
from production reset would therefore escape this reset check. That source
mutation and a complete suite run were **not** performed.

Production currently clears all four words and the toggle global correctly.
`init_thread` calls the reset for reused instances (`src/13-exports.wat`).
No production keyboard failure was reproduced. The minimal proposed test
repair is to check cleared non-mouse keyboard down bits across all four
words, including VK 65 and 193, after reset, and retain the other-instance
checks. The related toggle test is currently untracked in this checkout;
its exact hash is retained in `source-pins.json`. It was read only here.
The previously repaired toggle global/helper dependencies are not new findings.

## Other checks and limits

All 15 extracted functions match production verbatim. The six private
`input_sync_*` global declarations match production, and all 78 call/global
references resolve within the fixture or its declared seams. Host import
signatures come directly from the production header. Manual ABI inspection
agrees with register offsets and stdcall cleanup: Get/SetKeyboardState and
GetKeyState 8 bytes, ToAscii 24, ToAsciiEx/ToUnicode 28, ToUnicodeEx 32.

The snapshot fixture deliberately uses separate unshared memories, a fixed
register base, identity `g2w`, and fake allocation. The related toggle fixture
imports shared memory, relocates each instance's register base, and gives
each live stage a distinct span. The production mapping test separately
contains real allocator/sparse mapping, reentry and concurrent live-stage
coverage. None of those runtime checks were executed here. These fixtures
do not establish full `init_thread` reuse or host-RPC concurrency behavior.

The compilation assertion precedes Module construction and includes
`compiled.error`; the compiler returns the actual caught message there.
A stubbed compiler-failure contract preserves a unique missing-global cause
without reaching WebAssembly. The prior repair's 14 retained artifacts match
their manifest hashes, including its actual compiler diagnostic. No compiler
or WASM execution was needed for this review.

## Admission and disposition

The one fresh metadata-based build forecast was 91,868,516 bytes, charging
twice the current ordinary build outputs plus growth and evidence allowance.
With the task's separate 150,000,000-byte reserve and 6,000,000,000-byte floor,
admission required 6,241,868,516 bytes. Actual free space was 6,186,057,728:
short by 55,810,788 bytes. Admission failed; no polling or retry followed.

Only this review note is published. No production or tracked test change,
build, runtime suite, emulator, game, browser, replay, timing, download,
module/media copy, worker or Boat box was used. The reset coverage repair
remains unapplied and unvalidated under the failed admission. Foreign WIP is
preserved. Box ID, state, expiry and stop receipt are all null.
