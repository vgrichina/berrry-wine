# waveOutGetDevCaps allocated shared-heap output — 2026-12-04

This is Windows 98 emulator game audio compatibility coverage. The expected
bytes describe the authored emulated output device, not a native Windows
execution or a claim about Win98 Unicode support.

The existing `test/test-wave-caps-bounds.js` checks A/W truncation in direct
memory and manually committed noncontiguous sparse pages through a test WAT
dispatcher. `test/test-wave-in-dev-caps.js` checks the capture device. Searches
of waveform fixtures found no equivalent public compiled-x86 output query on
an actual `HeapCreate(HEAP_SHARED)` / `HeapAlloc` allocation.

`test/test-waveout-devcaps-shared.js` loads an authored deterministic PE,
loads `winmm.dll`, resolves both public output exports with `GetProcAddress`,
and executes x86 PUSH/CALL/RET sequences against the production module.
It compares device ID zero on linear memory and a separately validated
160-byte shared allocation, with a second unrelated 73-byte shared allocation.
No device is opened and no real audio hardware or host account data is used.

The fixed configuration is `Audio`: manufacturer/product IDs 1, driver
version `0x400`, formats `0xfff`, stereo channels 2, reserved word zero, and
support flags 12 (`VOLUME | LRVOLUME`). Independent literal bytes specify the
eight-byte header, ANSI/UTF-16LE name and terminator, zero name padding, and
twelve-byte tail at offsets 40/72. Complete A/W structures are 52/84 bytes.
There is no configurable device-name import in this path; the existing WAT
configuration supplies the fixed name.

As documented in [the caps bounds review](../review-wave-caps-bounds.md),
`cbCaps` requests a byte prefix bounded by the structure size, including
partial WCHARs and fields. Every capacity 0 through size+1, 128 and UINT_MAX
is checked on both destinations. Null/zero succeeds; null/full returns 11.
The test checks all 160 destination bytes, inactive destination, unrelated
allocation, all 4096 stack bytes, stdcall ESP, EBX/ESI/EDI/EBP and span closure.
Cleanup frees both shared allocations, destroys the shared heap, unloads the
DLL and frees every guest fixture allocation, including generated call code.
Selector validation beyond the supported device ID zero is outside this test.

Evidence: `scratch/runs/20261204-refill-1054-waveout-devcaps-shared/`.
No production defect was found, and production files stayed read-only.
Both retained normal and compatibility modules passed 292 queries and 315
public compiled-x86 calls each, including cleanup. The normal module SHA-256
is `b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`.
All 152 compiler inputs matched the retained facts at capture and diff checks;
15 relevant waveform/heap/span functions matched committed HEAD. The shared
tree contains unrelated foreign edits, preserved in the relevant evidence diff.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed, as did
the original caps-bounds test (920 calls), capture-caps control and test-tier
check. Finite supervised scopes retain cleanup and disk-monitor receipts.
This establishes capability-buffer compatibility, not audible playback or
gameplay. Publication details are in the run's terminal metadata.
