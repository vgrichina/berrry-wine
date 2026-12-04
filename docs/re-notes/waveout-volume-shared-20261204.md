# waveOutGetVolume allocated shared output, 2026-12-04

No defect reproduced; production remained read-only. The existing
`test/test-volume-control-audio.js` tests mixer UI activity and slider/mute
behavior, not this mapped DWORD output. The mapped-output tests and Win16
MMSYSTEM frame test did not cover this compiled-x86 shared-heap case.

`test/test-waveout-volume-shared-output.js` loads WinMM through public guest
exports and uses device ID 0, without opening a device or queuing playback.
It saves the original volume, sets asymmetric `0x24681357`, then checks literal
little-endian bytes `57 13 68 24` separately in linear memory and actual
`HeapCreate(HEAP_SHARED)` / `HeapAlloc` storage. Both outputs must agree, and
both must return the original value after restoration. Restoration is also
attempted and verified during final cleanup.

The device-ID route and packed channel interpretation are documented by
[waveOutGetVolume](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutgetvolume)
and [waveOutSetVolume](https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutsetvolume).
This is emulated Windows API compatibility work, not an audibility or native
Windows reference measurement.

Each public call checks stdcall ESP, nonvolatile registers, the complete
4096-byte stack, its 128-byte code allocation and released guest spans. Output
checks cover complete active/inactive 64-byte allocations and a separate
73-byte shared decoy. Heap validation, shared allocations/heap destruction,
DLL release and every guest allocation are checked during cleanup. Playback,
device-open and audio-position imports throw if called; volume uses the real
host implementation, whose nonexistent device-ID voice requires no clock.

Validation: mandatory locked build passed (wall-time budget warning only);
all 152 compiler inputs matched the captured canonical module. The new test
passed with 34 public calls and four authored/restored output queries, both on
that module and an existing retained committed-source module with committed
host JS/JSON loaded in memory. The latter is independent of foreign WIP.
The original `test/test-win16-task-args-mmsystem.js` passed all five checks.
`sndvol32.exe` is absent, so the existing mixer UI test was inspected but not
run. Test-tier membership passed. No broader audio/timing or game claim.

Evidence: `scratch/runs/20261204-refill-1226-waveout-volume-shared/` contains
logs, scope receipts, relevant source diffs, owned new-file patches, the
original test's unique module and final `result.json`. Canonical and committed
modules use SHA-verified existing retained references, without duplicate copies.
Initial original-test preparation used a relative artifact path and failed
before execution; corrected absolute-path preparation and fresh execution
passed. No source handler change, workers, Wine, browser, game or box.
