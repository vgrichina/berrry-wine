# Original TIM installer pacing, bounded8672 (2026-12-18)

**UNREADY; TIM lane stopped. Zero originals launched.** The required authored
startup/wait fixture did not prove the proposed task-local pacing correction.
No additional fixture diagnostics or original retry followed. No emulator defect
or causal production repair was established.

Evidence: `scratch/runs/tim-installer-pacing-8672-20261218/`. Read alongside the
[8664 result](incredible-machine-native-puzzle-8664-20261218.md),
[floppy intake](incredible-machine-original-floppy-intake-20261113.md), and
[launch contract](incredible-machine-original-dos-launch-contract-20261113.md).
All guest work here concerned DOS emulator compatibility only.

Main was pulled first at `265446a12fe30c80059fe2e4a061aa471d88fc66`.
The verified 8648 archive/image were reused in place, read-only, without another
download or media copy. The JavaScript intake passed all 11 payload identities,
732298 payload bytes, 1435 allocated FAT clusters, archive/image integrity and
independent 7-Zip byte comparisons. Hashes establish byte identity, not publisher
authenticity or licensing provenance. No access restriction was bypassed.

## Proposed correction and actual negative

The current `run-dos.js` contract permits input-free initialization before
`controlledInput.at`; an ordinary DOS keyboard wait can trigger review earlier.
Once reviews start, `wait:true` advances exactly one ordinary step and consumes
a review. This explains why 8664's early threshold was unsuitable for a timed
hardware probe without demonstrating a runner defect.

The task-local driver proposed changing only `at:100000` to `at:150000000`
(about 14.98 guest seconds at the unchanged default dispatch clock). The
1000-review cap, clocks, port results, MIDI detection, loader, read-only A: and
independent writable C: remained unchanged. No production source was edited.

Before permitting INSTALL.COM, `fixture.cjs` generated a small authored WAIT.COM:
read DOS time with INT 21h/AH=2Ch, loop until the seconds-byte difference reaches
two, print `WAIT FINISHED - INPUT READY`, then wait with INT 16h/AH=00h. Two
bounded cases used the same program, a 200-million-dispatch budget, 12-second
runner wall bound and 14-second control deadline. Neither case sent input.

The early case passed the assertions that it consumed 1000 reviews and had no
ready marker. The delayed case failed the next assertion:
`out[1].console.includes('INPUT READY')`. The fixture exited 1, so the sequential
admitted driver never spawned `original.cjs`. This is a failed pacing proof,
not an authored FAIL/PASS for a reusable runner defect.

Evidence limitation: the fixture wrote its detailed return records only after
all assertions, so the failure retained the exact assertion and authored bytes
but lost the two runtime return objects. The delayed case's dispatch total,
guest-time total, control status, stop address and wall-bound status are unknown.
Its absent marker therefore does not distinguish an insufficient wall bound,
fixture issue or emulator behavior. No claim of an emulator time fault or
another 1000-review termination is supported for that case. No rerun was used
to fill the gap, in accordance with the final bounded task's stop condition.

## Scope and closure

The fixed 600-second queue admitted at 1949007872 bytes free and 5378264 KiB
MemAvailable, acquiring all three existing emulator locks in ascending order.
Native scope ran 23:43:50.201Z–23:44:06.432Z, exit 1, `leaked:false`, with actual
exec polling to EOF. Its finite deadline was 280 seconds plus 15 seconds for
cleanup; the unchanged 1750000000-byte guard sampled a minimum of 1948708864
bytes and did not trigger. No queue extension, threshold waiver, peer abort,
foreign cleanup, browser, Wine, Python, test box or public deployment occurred.
Box ID/state/expiry/stop receipt are all null.

Smart Start installation/copy, generated RESOURCE.CFG and installed tree,
packed TIM.EXE execution, first puzzle interaction, simulation and normal exit
remain UNTESTED. The original quota was unused because its required precondition
failed; the repair-only second original was also unused. No screenshots were
produced. Foreign WIP, frozen actions, donors and recovery maps were preserved.

The task-local perf inventory is one honest `game-preparation`, zero
measurements. No installed gameplay recipe, snapshot, replay or CPU result was
earned. No production build was required or claimed for this notes-only change.
This closes the TIM lane without another qualification follow-up.
