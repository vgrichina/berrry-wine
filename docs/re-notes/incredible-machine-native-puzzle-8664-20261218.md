# Original TIM native installer attempt, bounded8664 (2026-12-18)

**UNREADY: one original installer run, no installed game or puzzle progress.**
The run stopped at the task-local control review ceiling during an installer
hardware-detection wait. This is not a proved emulator blocker. No production
change or causal FAIL/PASS claim is justified, and the repair-only second original
was not used for a diagnostic retry.

Evidence: `scratch/runs/tim-native-puzzle-8664-20261218/`. See the
[8648 handoff](incredible-machine-original-puzzle-8648-20261218.md),
[floppy intake](incredible-machine-original-floppy-intake-20261113.md) and
[launch contract](incredible-machine-original-dos-launch-contract-20261113.md).
All guest inspection concerns original DOS emulator compatibility only.

## Inputs and native route

Main was pulled first, at `6d7d9ce304f014d3a6e8c5de4dbd5c1830f78b2c`.
The small existing 8648 `tim.7z` and `disk1.img` were reused read-only in place;
there was no media fetch, copy, extraction into an alternate launch tree or
Python invocation. The task-local JavaScript intake passed all 11 payload
hashes, exact 732298-byte payload total, 1435 allocated FAT clusters, archive and
image integrity, and independent 7-Zip byte comparisons. Archive SHA-256:
`bfd1ea462ca82384fc6dff49343aaf6c7a47df087b0eb3e79f1c8398c55d828c`;
image SHA-256:
`d0e78876d50609b254420cdf7c0724a117a8ed714ea7c683c19e0d2094ce0657`.
The image hash was unchanged after execution. These identities do not establish
publisher authenticity or licensing provenance; no access restriction or password
prompt was encountered in this run.

The existing native `runDos({initialFloppy, program:'A:/INSTALL.COM'})` route
provided its normal PSP, environment, IVT, read-only A: and independent writable
C: overlay. No seeded config, unpacked image, guest/register patch, browser,
Wine, desktop registry edit, deployment or new custody layer was used.
The source pins and relevant initial diff identify the ToyVM code actually used.

## Admission and execution

A new fixed 600-second queue began at 23:38:45.575Z; its first sample admitted
at 1917288448 bytes free and 5391376 KiB MemAvailable, above the task-specific
1900000000-byte and 2621440-KiB minima. All three existing emulator locks were
acquired in ascending order because free disk was below 2200000000 bytes.
The existing native supervisor enforced the unchanged 1750000000-byte runtime
guard, with a 180-second execution deadline and 15-second cleanup allowance.
No queue extension, peer abort, threshold waiver or foreign cleanup occurred.

Native scope: 23:38:45.612Z–23:39:00.035Z, exit 0, `leaked:false`, both output
pipes reached EOF through actual exec polling. The controlled adapter separately
had a 115-second deadline, 40-action and 1000-review ceilings. Supervisor disk
minimum was 1917157376 bytes; the guard did not trigger. No box was created:
ID/state/expiry/stop receipt are all null.

The original opened INSTALL.COM. It looked for VOLUME.001 and RESOURCE.CFG,
which were absent; those misses alone do not prove required files are missing.
It had not created any C: overlay file when stopped. Two actual screen captures,
`screen-1.png` and `terminal.png`, are blank text surfaces; neither is Smart
Start, a hardware/copy choice, a license prompt or gameplay.

The first review occurred at progress 21983. A human-reviewed input-free wait
was supplied, then the adapter allowed input-free ordinary steps while the
surface digest remained unchanged. This exhausted the existing 1000-review
ceiling and returned `STOPPED`, with no failure, no held inputs and zero actions.
The task-local driver's review pacing was too frequent for this wait. The guest
had not exited; native process exit 0 means only that the bounded driver closed.
No keyboard or mouse event was delivered.

## What the stopped address establishes

The returned CS:IP was `0110:4b36`. INSTALL.COM's initial segment normalization
makes this an original COM file offset, as described in the launch contract.
A retained static 16-bit slice (`installer-static.txt`) shows:

- `4b2a`: INT 21h/AH=2Ch, then save DH (seconds) and CL (minutes) in BX.
- `4b32`: read time again; form DX from those fields, subtract BX, and loop
  through `4b32` while the signed difference is at most one.
- `4b41`: continue with MIDI status port 331h, later writing reset byte FFh.

This explains why a blank unchanged surface can be legitimate at that point.
There is no retained sequence of returned clock values, guest-time total or
proof the time service is wrong; a clock fault, infinite guest loop and missing
runner support are **not established**. Static inspection did not run another
original or alter the guest. The known cause of this attempt's termination is
the task-local review ceiling, not the native deadline or disk guard.

Smart Start selection/copy, generated RESOURCE.CFG, installed tree, original
packed TIM.EXE execution, first puzzle selection/placement, simulation response
and normal game exit remain untested. No new runtime retry is authorized by
this note. A future owner-authorized attempt would need to account for ordinary
hardware-detection time before spending its finite reviewed-control budget.

## Corpus and validation

The owner EXE-CORPUS-OWNER-POST-20261113 milestone remains open. Foreign TODOS,
corpus manifests, work in progress, frozen actions, donors and recovery maps
were preserved. The task-local perf inventory contains one `game-preparation`,
zero measurements, and no earned snapshot/replay/CPU result. Validation passes
and measurement execution refuses the preparation as expected. No production
source was edited, so no production build or native regression run was claimed.
Host-only verification checks media identity, closed scope, blank captures,
review exhaustion and the declared output/image limits.
