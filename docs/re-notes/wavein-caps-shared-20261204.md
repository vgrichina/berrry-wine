# waveIn capability shared-output inspection — 2026-12-04

Run: `scratch/runs/20261204-refill-1239-wavein-caps-shared/`.
Outcome: resource prerequisite unavailable; runtime verification unperformed.

This is Windows 98 emulator game/API compatibility work. Production remained
read-only. No device was opened, and no microphone, capture, playback, host
audio clock, game, or browser route was used.

Inspected before authoring: `test/test-wavein-audio.js`,
`test/test-wavein-format-input-mapping.cjs`,
`test/test-wavein-header-flags-mapping.cjs`,
`test/test-wavein-header-pipeline-mapping.cjs`,
`test/test-wave-in-dev-caps.js`, `test/test-wave-caps-bounds.js`, and
`test/test-waveout-devcaps-shared.js`; also the relevant audio handlers,
API table, harness, and `docs/review-wave-caps-bounds.md`.

The original waveIn caps tests cover W fields and A/W bounded prefixes in
linear and fragmented sparse memory. They do not allocate a waveIn caps
output with HeapCreate(HEAP_SHARED)/HeapAlloc. The waveOut shared-output test
does allocate that heap, but exercises output-device caps. These are related
coverage, not equivalent verification of the requested capture-device buffer.

Static source inspection finds waveInGetNumDevs returning one and both
three-argument stdcall exports registered. The input caps selector accepts
device zero and calls the common bounded span writer. The source uses 48/80
bytes for A/W input structures, with dwFormats at 40/72 and wChannels at
44/76. Its advertised format mask and channel count are emulator defaults;
this inspection establishes no hardware capability or native Windows result.
Opaque manufacturer, product, driver-version and name values would be
agreement-only checks in the requested fixture, not independent guarantees.

The initial /home available-space sample was 6,535,192,576 bytes. A later
pre-fixture sample fell to 6,432,100,352 bytes, below the required 6 GiB
(6,442,450,944 bytes). Shared activity changed free space; no foreign files
were removed. The task stopped at that prerequisite failure even though a
later sample recovered. No new test was authored, no tests or build were run,
no emulator slots were taken, and no defect was reproduced. Therefore no
caps handler ownership or production edit was justified. The ABI, allocation
guards, span closure and resource cleanup requested for the runtime fixture
remain unverified in this task.

Only this independent inspection note is suitable for commit. Evidence
records the inspected source hashes and relevant dirty source diff, plus
this new-file patch. There is no tested module; any recorded current module
hash is explicitly an untested observation. No boxes were created: box ID,
state, expiry, creation time, stop time and stop receipt are all null.
