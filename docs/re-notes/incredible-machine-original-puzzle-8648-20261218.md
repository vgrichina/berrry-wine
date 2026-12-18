# Original TIM floppy installation attempt, bounded8648 (2026-12-18)

Scope: original The Incredible Machine version 1.0, DOS COM/MZ through the
existing ToyVM. Guest inspection and ordinary input are exclusively emulator
compatibility work. This is separate from later Windows TIM puzzle results.

Evidence: `scratch/runs/tim-original-puzzle-8648-20261218/`.
The existing [intake](incredible-machine-original-floppy-intake-20261113.md)
and [launch contract](incredible-machine-original-dos-launch-contract-20261113.md)
remain the media identity and install requirements. This run recovered only the
small exact floppy archive, without CD/full-corpus acquisition or another release.
Publisher authenticity and licensing provenance remain unestablished by hashes.
No access restriction was encountered on the successful single bounded fetch.

## Recovery and closure

The historical retained intake directories were absent, and no matching media
was found in the disk-backed paths searched. One ordinary bounded recovery from
`https://archive.org/download/000821-TheIncredibleMachine/000821_the_incredible_machine.7z`
succeeded: 429273 bytes, SHA-256
`bfd1ea462ca82384fc6dff49343aaf6c7a47df087b0eb3e79f1c8398c55d828c`.
The sole ordinary member `000821_the_incredible_machine/disk1.img` is 1474560
bytes, SHA-256
`d0e78876d50609b254420cdf7c0724a117a8ed714ea7c683c19e0d2094ce0657`.

The JavaScript inspector retained as `intake.cjs` verifies the archive and image
identities, all 11 paths/sizes/SHA-256 values against the intake table, both FATs,
cluster bounds, cycles/crosslinks, exact chain lengths and every allocated
cluster. Independent `7z x -so` comparisons match every payload byte; `7z t`
passes for both archive and disk. Total payload: 732298 bytes; allocated data
clusters: 1435. `intake.json` records the full closure. Original packed TIM.EXE
is 111951 bytes, SHA-256
`34c844ba4586f27c817442ac5ed2f5b76e35d0c6521a9a9d4e7db66404e7c51c`;
INSTALL.COM is 30830 bytes, SHA-256
`a2a609fa8aab61e950c00e3b59f98edf03a26ff183665eb813a3a60b94cfa531`.
No Python, RAM scratch, host mount, unpacked launch image or handmade config.

To recover again, use the exact URL above once with curl `--fail --location
--max-redirs 5 --retry 0 --connect-timeout 15 --max-time 60 --max-filesize
429273`, writing into a new disk-backed owned run directory. Verify archive
identity before `7z x -so ARCHIVE 000821_the_incredible_machine/disk1.img`;
verify disk identity and run the retained JS inspector (its repository-relative
imports expect a run directory under scratch/runs). Do not use the historical
Python recovery commands. Retain the single verified archive and image as unique
inputs; do not copy source trees or game media into further evidence bundles.

## Existing runner

Current `tools/toyvm/run-dos.js` already implements `initialFloppy` and `program`
with ordinary Machine/loadExe startup, PSP/environment, arena and IVT. It mounts
read-only A:, selects A: and its working directory, and leaves C: an independent
writable overlay when fileRoot is omitted. Thus the old launch note's missing
CLI option is historical, not a current proved blocker. The intended entry is
`runDos({initialFloppy: imagePath, program:'A:/INSTALL.COM', ...})`.
`test/toyvm-initial-floppy.test.js` contains generated COM/MZ, EXEC, environment,
read-only disk and separate C: controls; these were inspected, not run here.
No runner or emulator change has been justified by a guest failure.

## Outcome

The fixed 600-second queue began 2026-12-18T23:25:07.734Z and expired at
2026-12-18T23:35:07.734Z. The start threshold was
1950000000 bytes; the required complete lock set was never obtained: sampled free-space range
1807794176–1952083968 bytes. RAM remained sufficient
(minimum 4067904 KiB available, requirement 2621440 KiB).
At the brief above-threshold samples, nonblocking ascending lock probes failed;
any partial acquisition was fully released by flock process exit. No complete
lock set, original, native scope, browser or test box started.
The queue process was actually polled to exit 0. No deadline extension, threshold
waiver, peer abort or foreign cleanup occurred. The runtime 1750000000-byte guard
and absolute owner 1500000000-byte floor were not exercised.

**Host-capacity blocker; no emulator blocker demonstrated.** Genuine Smart Start
choices/copy, generated RESOURCE.CFG and installed tree, packed TIM execution,
first puzzle, selected/placed part, simulation consequence and normal exit are
all UNTESTED. No original quota was spent, no guest/config writes or input were
made, and no causal repair or FAIL/PASS claim is justified. No code change was
made; no build or native fixture was run below capacity. Focused validation was
the complete media inspector plus perf preparation validation and expected
measurement refusal. TODOS.md and existing corpus manifests were preserved.

The task-local perf-suite entry is one preparation, zero runnable measurements:
`scratch/perf-suite/tim-original-puzzle-8648/incredible_machine_original/recipe.json`.
The original corpus milestone remains open. Box ID/state/expiry/stop receipt:
**null/null/null/null** (none created).
