# Deferred velocity failure: retained module versus shared repair

Run: `20261204-refill-1235-ds3d-deferred-velocity-regression`.

This is Windows 98 emulator guest API compatibility work. No Play, audio
clock, game, browser, Wine reference, or real-user input capture was used.
Production remained read-only; no oracle or foreign WIP was changed.

The previous immediate-velocity worker tested retained committed module
`a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`.
Its original deferred-velocity log records deferred `[4,5,-6]` replacing
committed `[1.25,-2.5,3.75]` before commit, with one premature host update.
That module predates the shared, still-uncommitted repair. This is a genuine
deferred-setter defect in that older module, not an immediate-getter failure.

The existing repair is already present in
`$handle_IDirectSound3DBuffer_SetVelocity` and `_voices.setSpatial`:
deferred bridge opcode 18 queues `pendingSpatialVelocity`; listener commit
transfers and deletes it before refreshing the voice. Immediate opcode 3
clears the pending vector and applies immediately. This follows deferred
position's queue/commit mechanism. Their getter contracts in the existing
tests differ: position returns pending coordinates, while velocity requires
committed readback. Neither oracle was changed to conceal that difference.

Equivalent regression coverage already exists in
`test/test-directsound3d-deferred-velocity.js`: pending state, latest value,
one commit refresh, empty commit, immediate supersession, released voice,
stdcall and nonvolatile registers. The existing immediate fixture
`test/test-ds3d-velocity-shared-output.js` supplies full allocation, inactive
output, input, stack and caller-code guards, actual shared heap allocation,
span checks and COM/heap/DLL/guest cleanup. No duplicate test was authored.

The earlier repair run `20261204-refill-directsound3d-deferred-velocity`
retains its 28-call passing original log and candidate module SHA-256
`7677437e9caf1d27a09ed8bc58559f134ed886723eb71ff3d0b1807f0471b6ac`.
Its velocity-only patch reverse-checks successfully against the current tree.
That is historical evidence, not a fresh runtime or build pass here.

Fresh prerequisites were unavailable. The reproduction wrapper exited 75
because all three emulator slots were occupied; the test never started.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` began running
gates but was terminated by the disk guard at 6,439,038,976 free bytes,
below the required 6 GiB. Its tracked descendants closed without leaks.
No fresh original, immediate or position pass is claimed, and no retry was
made. Shared activity violated the free-space floor; no unrelated cleanup
was attempted. All owned evidence remains far below 8 MiB.

The run retains exact input hashes, relevant source diff, the existing
minimal repair patch with a reverse-check receipt, native process receipts,
and the owned note patch. Existing modules are referenced without copies.
The mixed foreign-dependent repair and tests remain uncommitted. Only this
independent investigation note is published. No production function claim
was needed because no production edit was made. No boxes were created:
ID, state, expiry, create time and stop receipt are null.
