# Keyboard snapshot extraction fixture repair (2026-12-03)

Run: `scratch/runs/20261203-keyboard-snapshot-fixture-global-fix/`.

The focused test reproduced the earlier `Unknown global '$input_sync_toggles'`
failure in extracted `input_sync_keyboard_reset`. This is a fixture dependency
gap, not evidence of a production keyboard defect. The maintained sync source
declares that global and the `input_sync_toggle_mask` / `input_sync_toggle_bit`
helpers used by GetKeyState, GetKeyboardState and SetKeyboardState. The fixture
now includes those three dependencies. Extracted functions remain verbatim.
Compilation failure now reports the compiler error before constructing a
WebAssembly.Module, avoiding the secondary buffer-source TypeError.

The original 29 queue/state, async isolation, sparse-page, ABI, allocation and
translation checks pass unchanged. The related thread-toggle suite passes all
71 checks, including independent toggle roundtrips and reset across instances
sharing memory. No duplicate toggle assertions or invented behavior were added.
Snapshot control configuration and session preflight also pass (45 Node test
results across the four files). Ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` passes. Tests used Node 20.20.2,
one available emulator slot and finite deadlines; the build lock was released.

Only this note and the previously released, untracked fixture are committed.
Foreign dirty production and test files are preserved; relevant production
diffs matched before and after validation. The retained baseline fixture patch
and final new-file patch distinguish the inherited fixture from this repair.
Evidence includes logs, source pins and relevant dirty diffs; no module copy.
No game/browser route, replay, performance measurement, download, worker or Boat
box was used. Gameplay and full-runtime keyboard behavior were not retested.
Box ID, state, expiry and stop receipt are all null.
