# ReadConsoleOutputCharacterA/W shared outputs — 2026-12-04

Incomplete: the prerequisite run was terminated by the required disk guard.
No defect, pass, or equivalent allocated-HEAP_SHARED coverage is established.
Production stayed read-only, and the proposed new test was not authored.

This task concerns Windows 98 emulator game/API compatibility. Console input
in these fixtures is emulated guest input, never real-user capture; the planned
`Az7_qP` screen-buffer fixture needed no terminal input.

## Existing coverage inspected first

- `test/test-console-output-character-read.js`: A/W character reads into
  process-linear guest allocations; row wrapping, narrowing/UTF-16, clipping,
  private-buffer selection, invalid arguments, and ESP cleanup.
- `test/test-console-text-boundaries.js`: sparse A/W ReadConsole/WriteConsole
  text spans, including queue and CRLF behavior; different APIs from this task.
- `test/test-console-count-boundaries.js`: split-page count outputs for its
  enumerated APIs; ReadConsoleOutputCharacterA/W are absent from that list.

No equivalent test using actual HeapCreate(HEAP_SHARED)/HeapAlloc character
and count allocations was found in the inspected shared-output tests. Static
inspection found guest stores (`gs8`, `gs16`, `gs32`) in the shared character
read implementation; this is not a runtime correctness result.

## Attempt and stopping limit

Run: `scratch/runs/20261204-refill-1235-console-read-characters-shared/`.
The originals were queued in the order above inside one finite
`tools/native-supervise.cjs` scope, acquiring any free emulator slot by flock.
At 2026-12-04T12:36:54.433Z the supervisor sampled 6,441,742,336 free bytes on
`/home`, below the required 6 GiB (6,442,450,944 bytes). It terminated the
scope with SIGTERM; the receipt reports `leaked: false`. The output log was
empty, and no compiled-module receipt was produced. None of the three tests
is claimed to have passed or reached its assertions. The exact executed
emulator module is therefore unknown; no module copy was made.

The scope was closed without retry, and this one task stopped for an
unavailable prerequisite. No build was attempted and no code is committed.
Only this independently reviewable documentation is published. Foreign WIP
is preserved. The run retains the supervisor receipt, literal launcher,
relevant source/host diffs, and this new-file patch; result.json is written
last. No workers, game/browser route, Wine reference, deployment, or benchmark
box was used. Box ID/state/expiry/create/stop receipt are all null.
