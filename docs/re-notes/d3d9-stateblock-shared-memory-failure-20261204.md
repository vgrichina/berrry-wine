# D3D9 viewport/stateblock shared-memory fixture failure, 2026-12-04

This task concerns Windows 98 emulator rendering compatibility. It investigates
one existing test failure, with no game run or production change.

The recorded `ESHAREDHEAP_LINEAR_ACCESS` reproduces once under a 120-second
guard and one emulator-slot lock. Despite the task's Apply description, the
stack's line 42 is `SetViewport(d,p)` in the invalid-pointer loop, before
`EndStateBlock` and the first `Apply`. The current stack matches the original
log in `20261204-d3d9-target-viewport-reset`.

The fixture incorrectly treated `0x80000000` as an ordinary unmapped pointer.
`$shared_heap_address` in `src/03-registers.wat` reserves a 16 MiB guest range
starting there for the system-heap authority. `$d3d9_viewport` calls
`$d3d9_state_bytes`, which calls `$g2w`; shared addresses explicitly reject
linear translation through host shared-heap operation 12. This is the intended
guard, not evidence that stateblock Apply accessed the shared heap. The fixture
neither allocates shared memory nor exercises authority scalar accessors.

Both invalid-pointer loops now share `[0,0xfffffff8,0x90000000]`: null,
overflowing span, and an unmapped guest address outside the authority range.
All original HRESULT and viewport/scissor state assertions remain. Guest data
still uses `guest_read32`/`guest_write32`. No guard or production API changes
are needed for this fixture's intended invalid-pointer coverage.

Evidence: `scratch/runs/20261204-d3d9-stateblock-shared-memory-failure/`.
The repaired original test passes its entire recording, immutable caller-byte,
Capture/Apply, empty-block, viewport/scissor isolation and invalid-range checks.
Focused checks cover `test-d3d9-stateblocks.js`, `test-d3d9-light-state.js`,
`test-d3d9-target-viewport-reset.js`, and `test-d3d9-viewport-triangle-pixels.js`;
the locked full build also passes (individual logs and exit codes retained).

This does not establish D3D9 support for real authority-backed shared-heap
viewport buffers. Such support is outside this bounded fixture correction.
Foreign DirectDraw, DirectSound, audio and other WIP remains untouched.
No browser, download, disassembly, input observer, Boat box or performance
measurement was used.
