# Caesar III performance preparation, 2026-12-20

Current performance and busy-city release readiness remain unproved. A fresh
original route earned a reusable early-city snapshot and paid housing; the
continued city reaches population 5. No optimization or emulator change was
made. Evidence: `scratch/runs/P1-caesar3-performance-20261220/`.

## Source and route

Published source `515f7b126dfb74ecf555d15f7c463b5d962556fe`, module SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
All 163 WAT input hashes and actual source-reader hashes match published
inputs; unrelated working-tree proposals are excluded. Later published
changes through `00c68d91b` affect documentation only. All 114 original
media files match the earlier public route's size and SHA-256 pins; no guest
binary or asset was changed.

The original `caesar3_demo` follows the previously tested ordinary name/menu/
briefing/city route, then places housing. The reviewed screenshot at batch
4200 shows treasury 1990, population 0 and the city. The save at batch 4300
contains 8123 pages, two cooperative instances and 21 host parts. Its original
SHA-256 is `5056fa92569da94d834b70e72460efd9b1584f478d29efecbfce4876e2d4078e`.
The continued batch-4400 image shows population 5. This is an early city,
not a busy-city performance scenario.

`save-args.json` preserves the full route and the 4300+200 save bound.
The native save scope exits 0 without leaks. Its separate outer tool session
returns 143, sender unknown; that discrepancy is retained. An intentional
snapshot-save exit is not an original guest Quit test. Ordinary original
Quit was established separately in the public regression report.

## Restore check and caller correction

The production file-only inspector authenticates the saved base-module
identity, format, host schema, instance/global matrix and memory payload.
It requires Node 24 for this zstd save. Its module argument is the base
module; the separately prepared replay snapshot twin has a different hash.
Neither caller correction changes saved bytes or emulator behavior.

The first execution verifier resumes 100 batches. A and C match full memory,
all globals of both instances, all host parts, crossing counters and PNG.
The continued image shows population growth from 0 to 5. Nevertheless, its
full verdict is **FAIL**: the round trip differs in `HOST/run-loop`.

Read-only comparison of the saved and round-trip host parts identifies exactly
one changed field: `inputArg` is the original route in the save and null in
the caller. The verifier command had omitted `--input`. The corrected fresh
`verify2` invocation retains the exact original input schedule, with the old
failed result preserved. It passes the complete verifier: full continued
memory, 5160 globals per instance, all host parts, crossing counters, PNG and
the saved-state round trip. Native exit is 0 with no leaked processes.
The bounded standard CLI recording requested batches 4300..4500 from the
earned city snapshot. It stopped at batch 4326 after the unchanged 300-second
limit; the recorder reports `window final batch 4500 never reached`. Native
exit is 1, no signal and no leaked processes. The partial file is unqualified:
no END, replay pass, measurement recipe or CPU sample is claimed. The
requested workload was not shortened to admit that partial result.
No host-state masking or production repair is justified by this caller error.

## Original timers

Read-only executable inspection resolves `timeGetTime` through IAT `0x86a84c`.
The update admission at `0x4acb3b` uses
`20 * trunc((100 - speed) / 10) + 2` milliseconds, with setting at `0x57eb34`.
The secondary timer at `0x4acc1d` uses `12 * trunc((100 - speed) / 10) + 2`,
with setting at `0x57eb38`. The actual batch-4200 read gives 90 and 70:
22 ms and 38 ms respectively. These speed-dependent update admissions do
not establish a universal rendering or presentation cap.

## Browser city check: incomplete

A separate fresh default-Worker browser check uses ordinary title/menu/name/
briefing/city input and the same published module. Its empty-city window
contains 187 canonical DirectDraw slot-1 notifications in 10.04503 seconds:
18.616 guest presentations/s, with median interval 53.375 ms. Slotless wrapper
notifications are excluded. This shared-host observation is an empty city at
population zero, not busy-city performance or fixed-work CPU evidence.

Paid housing lowers treasury from 2000 to 1990. The original First Fire
tutorial modal then intervenes. Later attempted placement clicks do not prove
additional houses. The entire subsequent 20-second sample, misleadingly
named measurement-17-populated-city.json, is excluded because it crosses
that modal; no occupied-city cadence is claimed.

Escape reaches the original Quit confirmation over the tutorial modal, but
the coordinator lets the unchanged 480-second control deadline expire before
Yes and the promotional pages. The scope fails with “control scope ended
without verified natural exit”; native and wrapper exit are 1, signal null,
with no leaked processes. Commands attempted after closure are rejected
locally before writing to the command endpoint. No normal Quit or new
nonzero-audio proof is claimed for this browser scope. The earlier public
regression's successful Quit remains separate. Closed evidence is preserved;
a fresh P1 worker owns First Fire through occupied-city play and normal Quit.

Raw results are browser-city-analysis.json, browser measurements and
browser-busy-native/receipt.json. The snapshot verification above passes;
the recorder and browser busy-city attempts remain failed/incomplete.

No shared-host wall time, headless batch rate or historical laptop FPS is
reported as current CPU performance. No quiet benchmark box or deployment
was created. A current measurement recipe, completed replay, quiet CPU
measurements and busy-city cadence remain open.
